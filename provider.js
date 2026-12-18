/* =========================================================
   Explore OM — لوحة تحكم مزوّد الخدمة
   تقرأ الحجوزات من Firestore (bookings) وتسمح للمزوّد بتأكيد الحضور
   والإلغاء وكتابة الملاحظات. الصلاحية: مستند providers/{البريد}
   ========================================================= */
{
  'use strict';

  /* ---------- أدوات ---------- */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n, v = 'ph') => `<i class="${v} ph-${n}" aria-hidden="true"></i>`;
  const LOC = 'ar-OM-u-nu-latn';
  const fmt = n => (Math.round(n * 1000) / 1000).toLocaleString(LOC, { maximumFractionDigits: 3 });
  const omr = n => `${fmt(n)} ر.ع`;
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => iso(new Date());
  const addDays = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return iso(d); };
  const nice = (s, o = { weekday: 'long', day: 'numeric', month: 'long' }) => new Date(s + 'T12:00').toLocaleDateString(LOC, o);
  const byId = id => (typeof EXPERIENCES !== 'undefined' ? EXPERIENCES : []).find(e => e.id === id);
  const guests = b => (b.adults || 0) + (b.kids || 0);
  const LOGO = `<img class="logo" src="assets/logo.svg" alt="">`;

  const CFG = window.EXPLORE_OM_CONFIG || {}, FBCFG = CFG.firebase && CFG.firebase.apiKey ? CFG.firebase : null;
  const ALLOWED = (CFG.cloudOrigins || []).includes(location.origin);
  const GCID = (CFG.googleClientId || '').trim() && (CFG.googleOrigins || []).includes(location.origin) ? CFG.googleClientId.trim() : '';
  const FBASE = 'https://www.gstatic.com/firebasejs/10.14.1/';

  const ST = {
    confirmed: ['مؤكد', 'check-circle', 'ok'],
    checked_in: ['حضر', 'user-check', 'in'],
    completed: ['مكتمل', 'flag-checkered', 'done'],
    no_show: ['لم يحضر', 'user-minus', 'warn'],
    cancelled_provider: ['ألغيته', 'x-circle', 'bad'],
    cancelled_user: ['ألغاه المسافر', 'x-circle', 'bad']
  };
  const ACTIVE = ['confirmed', 'checked_in', 'completed'];
  const PAY = { later: 'يدفع لاحقاً', onsite: 'الدفع عند نقطة التجمع', card: 'بطاقة' };
  const chip = s => { const x = ST[s] || [s, 'circle', '']; return `<span class="st ${x[2]}">${ic(x[1], 'ph-fill')} ${x[0]}</span>`; };

  let toastT;
  function toast(msg, icon = 'check-circle') {
    const t = $('#toast'); t.innerHTML = `${ic(icon, 'ph-fill')}<span>${esc(msg)}</span>`; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3400);
  }

  /* ---------- Firebase ---------- */
  const loadScript = src => new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
  async function loadFB() {
    if (!window.firebase?.firestore) {
      await loadScript(FBASE + 'firebase-app-compat.js'); await loadScript(FBASE + 'firebase-auth-compat.js'); await loadScript(FBASE + 'firebase-firestore-compat.js');
    }
    if (!firebase.apps.length) firebase.initializeApp(FBCFG);
    firebase.auth().languageCode = 'ar';
  }
  const db = () => firebase.firestore();
  const TS = () => firebase.firestore.FieldValue.serverTimestamp();

  /* ---------- الحالة ---------- */
  let user = null, prov = null, all = [], unsub = null, first = true, sel = null;
  const F = { range: 'upcoming', st: 'active', exp: '', q: '' };

  /* =========================================================
     الشاشات: تسجيل الدخول / غير مصرّح / اللوحة
     ========================================================= */
  function shell(inner) {
    $('#app').innerHTML = `<div class="gate"><div class="gate-card">${LOGO}<h1>بوابة مزوّدي الخدمة</h1>${inner}</div>
      <a class="gate-back" href="./">${ic('arrow-right')} العودة إلى استكشف عُمان</a></div>`;
  }

  function renderLogin(err = '') {
    shell(`<p class="muted">سجّل الدخول بالحساب المعتمد لدى المنصة لإدارة حجوزات تجاربك.</p>
      ${GCID ? `<div id="gBtn" class="g-slot"></div><div class="or"><span>أو بالبريد</span></div>` : ''}
      <form id="loginForm" novalidate>
        <label for="lEmail">البريد الإلكتروني</label><input id="lEmail" type="email" dir="ltr" autocomplete="email" required>
        <label for="lPass">كلمة المرور</label><input id="lPass" type="password" dir="ltr" autocomplete="current-password" required>
        <p class="err" role="alert">${esc(err)}</p>
        <button class="btn sun" type="submit">${ic('sign-in')} تسجيل الدخول</button>
      </form>
      <p class="fine">${ic('lock-simple', 'ph-fill')} لا يرى المزوّد إلا حجوزات التجارب المسجّلة باسمه.</p>`);
    if (GCID) loadScript('https://accounts.google.com/gsi/client').then(() => {
      google.accounts.id.initialize({ client_id: GCID, ux_mode: 'popup', callback: r => {
        firebase.auth().signInWithCredential(firebase.auth.GoogleAuthProvider.credential(r.credential)).catch(e => renderLogin(authMsg(e)));
      } });
      const slot = $('#gBtn'); if (slot) google.accounts.id.renderButton(slot, { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', locale: 'ar', width: Math.min(360, slot.clientWidth || 320) });
    }).catch(() => {});
  }
  const authMsg = e => ({
    'auth/invalid-credential': 'البريد أو كلمة المرور غير صحيحة', 'auth/invalid-login-credentials': 'البريد أو كلمة المرور غير صحيحة',
    'auth/wrong-password': 'البريد أو كلمة المرور غير صحيحة', 'auth/user-not-found': 'البريد أو كلمة المرور غير صحيحة',
    'auth/too-many-requests': 'محاولات كثيرة. انتظر قليلاً ثم حاول', 'auth/network-request-failed': 'تعذّر الاتصال بالإنترنت'
  }[e?.code] || 'تعذّر تسجيل الدخول، حاول مرة أخرى');

  function renderDenied() {
    const unverified = !user.emailVerified;
    shell(`<div class="denied">${ic('shield-warning', 'ph-duotone')}<h2>هذا الحساب غير مسجّل كمزوّد خدمة</h2>
      <p>سجّلت الدخول باسم <b dir="ltr">${esc(user.email || 'حساب بدون بريد')}</b>.</p>
      ${unverified ? `<p>بريدك غير مؤكَّد بعد. أكّده ثم أعد المحاولة.</p><button class="btn ghost" data-verify>${ic('envelope-simple')} أرسل رابط التأكيد</button>`
        : `<p>إن كنت مزوّد خدمة، أرسل هذا البريد إلى إدارة المنصة لتفعيل حسابك.</p>`}
      <button class="btn" data-signout>${ic('sign-out')} تسجيل الخروج</button></div>`);
  }

  function renderDash() {
    const exps = (prov.all ? (typeof EXPERIENCES !== 'undefined' ? EXPERIENCES : []) : (prov.exps || []).map(byId).filter(Boolean));
    $('#app').innerHTML = `
      <header class="top">
        <a class="brand" href="./" title="الموقع">${LOGO}<span><b>لوحة المزوّد</b><small>${esc(prov.name || 'استكشف عُمان')}</small></span></a>
        <span class="live" title="تتحدث تلقائياً">${ic('broadcast', 'ph-fill')} مباشر</span>
        <div class="top-act">
          <button class="btn ghost sm" data-export>${ic('file-csv')} <span>تصدير</span></button>
          <button class="btn ghost sm" data-signout title="${esc(user.email || '')}">${ic('sign-out')} <span>خروج</span></button>
        </div>
      </header>
      <main class="wrap">
        <section class="kpis" id="kpis"></section>
        <section class="row2">
          <form class="panel checkin" id="checkinForm" novalidate>
            <h2>${ic('qr-code', 'ph-duotone')} تسجيل حضور</h2>
            <p class="muted">اكتب رمز التذكرة أو امسح رمز QR من جوال المسافر.</p>
            <div class="ci-row"><input id="ciCode" dir="ltr" placeholder="EOM-XXXXXX" autocomplete="off" aria-label="رمز التذكرة">
              <button class="btn sun" type="submit">${ic('user-check')} تسجيل</button>
              ${'BarcodeDetector' in window ? `<button class="btn ghost" type="button" data-scan title="مسح QR بالكاميرا">${ic('camera')}</button>` : ''}</div>
            <p class="ci-msg" id="ciMsg" role="status"></p>
          </form>
          <section class="panel chart"><h2>${ic('chart-bar', 'ph-duotone')} الضيوف في الأيام الـ 14 القادمة</h2><div id="chart"></div></section>
        </section>
        <section class="panel">
          <div class="filters">
            <div class="seg" role="tablist">${[['today', 'اليوم'], ['upcoming', 'القادمة'], ['past', 'السابقة'], ['all', 'الكل']].map(([k, t]) => `<button type="button" role="tab" data-range="${k}" class="${F.range === k ? 'on' : ''}">${t}</button>`).join('')}</div>
            <select id="fSt" aria-label="الحالة"><option value="active">الحجوزات النشطة</option><option value="">كل الحالات</option>${Object.entries(ST).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select>
            <select id="fExp" aria-label="التجربة"><option value="">كل التجارب</option>${exps.map(e => `<option value="${e.id}">${esc(e.title)}</option>`).join('')}</select>
            <label class="search">${ic('magnifying-glass')}<input id="fQ" type="search" placeholder="اسم، جوال، أو رمز الحجز"></label>
          </div>
          <div id="list"></div>
        </section>
      </main>
      <aside class="drawer" id="drawer" aria-hidden="true"><div class="drawer-in" id="drawerIn"></div></aside>
      <div class="scrim" id="scrim"></div>`;
    $('#fSt').value = F.st; $('#fExp').value = F.exp; $('#fQ').value = F.q;
    paint();
  }

  /* ---------- الأرقام والرسم والقائمة ---------- */
  function paint() { if (!$('#kpis')) return; paintKpis(); paintChart(); paintList(); if (sel) paintDrawer(); }

  function paintKpis() {
    const t = today(), wk = addDays(t, 7), mo = t.slice(0, 7), act = b => ACTIVE.includes(b.status);
    const tod = all.filter(b => b.date === t && act(b));
    const tg = tod.reduce((s, b) => s + guests(b), 0), tin = tod.filter(b => b.status === 'checked_in' || b.status === 'completed').reduce((s, b) => s + guests(b), 0);
    const next = all.filter(b => b.date > t && b.date <= wk && act(b));
    const rev = all.filter(b => b.date.startsWith(mo) && act(b)).reduce((s, b) => s + (b.total || 0), 0);
    const last30 = all.filter(b => b.date >= addDays(t, -30) && b.date <= t);
    const canc = last30.length ? Math.round(last30.filter(b => /^cancelled/.test(b.status)).length / last30.length * 100) : 0;
    const k = (icon, label, val, sub = '') => `<div class="kpi">${ic(icon, 'ph-duotone')}<span>${label}</span><b>${val}</b><small>${sub}</small></div>`;
    $('#kpis').innerHTML =
      k('calendar-check', 'حجوزات اليوم', tod.length, `${tg} ضيف`) +
      k('user-check', 'حضروا اليوم', `${tin}<em>/${tg}</em>`, tg ? `${Math.round(tin / tg * 100)}%` : '—') +
      k('calendar-blank', 'الأيام السبعة القادمة', next.length, `${next.reduce((s, b) => s + guests(b), 0)} ضيف`) +
      k('coins', 'إيرادات الشهر', omr(rev), nice(t, { month: 'long', year: 'numeric' })) +
      k('x-circle', 'نسبة الإلغاء', `${canc}%`, 'آخر 30 يوماً');
  }

  function paintChart() {
    const t = today(), days = [...Array(14).keys()].map(i => addDays(t, i));
    const vals = days.map(d => all.filter(b => b.date === d && ACTIVE.includes(b.status)).reduce((s, b) => s + guests(b), 0));
    const max = Math.max(4, ...vals), W = 560, H = 150, bw = W / 14;
    $('#chart').innerHTML = `<svg viewBox="0 -18 ${W} ${H + 52}" role="img" aria-label="عدد الضيوف لكل يوم خلال أسبوعين">
      ${vals.map((v, i) => { const h = Math.round(v / max * H), x = W - (i + 1) * bw + 6; return `<g><title>${nice(days[i], { weekday: 'long', day: 'numeric', month: 'short' })}: ${v} ضيف</title>
        <rect x="${x}" y="${H - h}" width="${bw - 12}" height="${Math.max(h, 2)}" rx="5" class="${i === 0 ? 'b today' : 'b'}"/>
        ${v ? `<text x="${x + (bw - 12) / 2}" y="${H - h - 5}" class="v">${v}</text>` : ''}
        <text x="${x + (bw - 12) / 2}" y="${H + 16}" class="d">${new Date(days[i] + 'T12:00').getDate()}</text>
        <text x="${x + (bw - 12) / 2}" y="${H + 30}" class="w">${new Date(days[i] + 'T12:00').toLocaleDateString(LOC, { weekday: 'narrow' })}</text></g>`; }).join('')}
    </svg>`;
  }

  function filtered() {
    const t = today(), q = F.q.trim().toLowerCase().replace(/^eom-/, '');
    return all.filter(b =>
      (F.range === 'all' || (F.range === 'today' && b.date === t) || (F.range === 'upcoming' && b.date >= t) || (F.range === 'past' && b.date < t)) &&
      (!F.st || (F.st === 'active' ? ACTIVE.includes(b.status) : b.status === F.st)) &&
      (!F.exp || b.expId === F.exp) &&
      (!q || [b.id, b.traveler?.name, b.traveler?.phone, b.traveler?.email, b.expTitle].some(x => String(x || '').toLowerCase().includes(q)))
    ).sort((a, b) => (F.range === 'past' ? -1 : 1) * (a.date.localeCompare(b.date) || a.time.localeCompare(b.time)));
  }

  function paintList() {
    const list = filtered();
    if (!list.length) {
      $('#list').innerHTML = `<div class="empty">${ic('calendar-x', 'ph-duotone')}<h3>${all.length ? 'لا توجد حجوزات بهذه الشروط' : 'لا توجد حجوزات بعد'}</h3><p>${all.length ? 'غيّر الفترة أو الحالة لرؤية حجوزات أخرى.' : 'ستظهر الحجوزات الجديدة هنا فور إتمامها، دون تحديث الصفحة.'}</p></div>`;
      return;
    }
    const groups = {}; list.forEach(b => (groups[b.date] ||= []).push(b));
    $('#list').innerHTML = Object.entries(groups).map(([d, bs]) => `
      <h3 class="day"><span>${d === today() ? 'اليوم · ' : ''}${nice(d)}</span><small>${bs.length} حجز · ${bs.filter(b => ACTIVE.includes(b.status)).reduce((s, b) => s + guests(b), 0)} ضيف</small></h3>
      <div class="rows">${bs.map(b => { const e = byId(b.expId); return `
        <button class="bk ${sel === b.id ? 'sel' : ''}" data-open="${b.id}">
          <span class="tm" dir="ltr">${esc(b.time)}</span>
          ${e ? `<img src="assets/img/${e.img}.jpg" alt="" loading="lazy">` : `<span class="noimg">${ic('compass')}</span>`}
          <span class="who"><b>${esc(b.traveler?.name || 'بدون اسم')}</b><small>${esc(b.expTitle || e?.title || b.expId)}${b.tierName ? ' · ' + esc(b.tierName) : ''}</small></span>
          <span class="g">${ic('users')} ${guests(b)}</span>
          <span class="amt">${omr(b.total || 0)}</span>
          ${chip(b.status)}
          <span class="code" dir="ltr">EOM-${esc(b.id)}</span>
        </button>`; }).join('')}</div>`).join('');
  }

  /* ---------- تفاصيل الحجز والإجراءات ---------- */
  function openDrawer(id) { sel = id; paintDrawer(); $('#drawer').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false'); $('#scrim').classList.add('on'); paintList(); }
  function closeDrawer() { sel = null; $('#drawer')?.classList.remove('open'); $('#drawer')?.setAttribute('aria-hidden', 'true'); $('#scrim')?.classList.remove('on'); paintList(); }

  function paintDrawer() {
    const b = all.find(x => x.id === sel); if (!b) return closeDrawer();
    const e = byId(b.expId), tr = b.traveler || {}, phone = (tr.phone || '').replace(/\D/g, '');
    const addons = (typeof ADDONS !== 'undefined' && e ? (ADDONS[e.cat] || []) : []).filter(a => (b.addons || []).includes(a.id));
    const created = b.createdAt?.toDate ? b.createdAt.toDate().toLocaleString(LOC, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    const act = (st, icon, label, cls = '') => `<button class="btn ${cls}" data-set="${st}">${ic(icon)} ${label}</button>`;
    let actions = '';
    if (b.status === 'confirmed') actions = act('checked_in', 'user-check', 'تسجيل الحضور', 'sun') + act('no_show', 'user-minus', 'لم يحضر', 'ghost');
    else if (b.status === 'checked_in') actions = act('completed', 'flag-checkered', 'إنهاء التجربة', 'sun') + act('confirmed', 'arrow-counter-clockwise', 'تراجع عن الحضور', 'ghost');
    else if (b.status === 'no_show' || b.status === 'completed') actions = act('confirmed', 'arrow-counter-clockwise', 'إرجاع إلى «مؤكد»', 'ghost');
    else if (b.status === 'cancelled_provider') actions = act('confirmed', 'arrow-counter-clockwise', 'إعادة تفعيل الحجز', 'ghost');
    $('#drawerIn').innerHTML = `
      <div class="d-head"><button class="icon" data-close aria-label="إغلاق">${ic('x')}</button><span class="code" dir="ltr">EOM-${esc(b.id)}</span>${chip(b.status)}</div>
      ${e ? `<img class="d-img" src="assets/img/${e.img}.jpg" alt="">` : ''}
      <h2>${esc(b.expTitle || e?.title || '')}</h2>
      <p class="muted">${esc(b.tierName || '')}${b.region ? ' · ' + esc(b.region) : ''}${b.route ? ' · ضمن مسار' : ''}</p>
      <dl class="facts">
        <div><dt>التاريخ</dt><dd>${nice(b.date)}</dd></div>
        <div><dt>الموعد</dt><dd dir="ltr">${esc(b.time)}</dd></div>
        <div><dt>المشاركون</dt><dd>${b.adults || 0} بالغ${b.kids ? ` + ${b.kids} طفل` : ''}</dd></div>
        <div><dt>المبلغ</dt><dd>${omr(b.total || 0)}</dd></div>
        <div><dt>الدفع</dt><dd>${esc(PAY[b.pay] || b.pay || '—')}</dd></div>
        <div><dt>كود الخصم</dt><dd dir="ltr">${esc(b.code || '—')}</dd></div>
        ${addons.length ? `<div class="wide"><dt>الإضافات</dt><dd>${addons.map(a => esc(a.name)).join('، ')}</dd></div>` : ''}
        ${created ? `<div class="wide"><dt>وقت الحجز</dt><dd>${created}</dd></div>` : ''}
      </dl>
      <h3>${ic('user', 'ph-duotone')} المسافر</h3>
      <div class="trav"><b>${esc(tr.name || 'بدون اسم')}</b>
        ${phone ? `<a class="btn ghost sm" href="tel:+968${phone}">${ic('phone')} <span dir="ltr">+968 ${esc(phone)}</span></a><a class="btn ghost sm" href="https://wa.me/968${phone}" target="_blank" rel="noopener">${ic('whatsapp-logo')} واتساب</a>` : ''}
        ${tr.email ? `<a class="btn ghost sm" href="mailto:${esc(tr.email)}">${ic('envelope-simple')} <span dir="ltr">${esc(tr.email)}</span></a>` : ''}
        ${tr.notes ? `<p class="note">${ic('chat-text')} ${esc(tr.notes)}</p>` : ''}</div>
      ${b.cancelReason ? `<p class="reason">${ic('info')} سبب الإلغاء: ${esc(b.cancelReason)}</p>` : ''}
      ${actions ? `<div class="acts">${actions}</div>` : ''}
      <form id="noteForm" class="note-form"><label for="pNote">ملاحظة يراها المسافر في تذكرته</label>
        <textarea id="pNote" rows="2" maxlength="300" placeholder="مثال: نلتقي عند البوابة الشمالية">${esc(b.providerNote || '')}</textarea>
        <button class="btn ghost sm" type="submit">${ic('floppy-disk')} حفظ الملاحظة</button></form>
      ${ACTIVE.includes(b.status) && b.status !== 'completed' ? `<details class="cancel"><summary>${ic('x-circle')} إلغاء الحجز</summary>
        <form id="cancelForm"><label for="cReason">سبب الإلغاء (يظهر للمسافر)</label>
          <textarea id="cReason" rows="2" maxlength="200" required placeholder="مثال: إلغاء الرحلة بسبب الأحوال الجوية"></textarea>
          <button class="btn bad" type="submit">${ic('x-circle')} تأكيد الإلغاء</button></form></details>` : ''}`;
  }

  async function setStatus(id, status, extra = {}) {
    const patch = { status, updatedAt: TS(), ...extra };
    if (status === 'checked_in') patch.checkedInAt = TS();
    if (status !== 'cancelled_provider') patch.cancelReason = '';
    try { await db().collection('bookings').doc(id).update(patch); toast({ checked_in: 'سُجّل الحضور', completed: 'انتهت التجربة', no_show: 'سُجّل: لم يحضر', cancelled_provider: 'أُلغي الحجز، وسيرى المسافر السبب', confirmed: 'عاد الحجز إلى «مؤكد»' }[status] || 'تم', ST[status][1]); return true; }
    catch (e) { console.warn(e); toast(e?.code === 'permission-denied' ? 'ليست لديك صلاحية على هذا الحجز' : 'تعذّر الحفظ، تحقق من الاتصال', 'warning-circle'); return false; }
  }

  /* ---------- تسجيل الحضور بالرمز أو QR ---------- */
  async function checkin(raw) {
    const m = String(raw || '').toUpperCase().match(/(?:EOM-?)?([A-Z0-9]{6})/);
    const msg = (t, cls) => { const el = $('#ciMsg'); el.className = 'ci-msg ' + cls; el.innerHTML = t; };
    if (!m) return msg(`${ic('warning-circle')} اكتب رمزاً مثل EOM-AB12CD`, 'bad');
    const b = all.find(x => x.id === m[1]);
    if (!b) return msg(`${ic('x-circle')} لا يوجد حجز بالرمز EOM-${esc(m[1])} ضمن تجاربك`, 'bad');
    const who = `${esc(b.traveler?.name || '')} · ${guests(b)} ضيف · ${esc(b.expTitle || '')}`;
    if (/^cancelled/.test(b.status)) return msg(`${ic('x-circle')} الحجز ملغى (${ST[b.status][0]}): ${who}`, 'bad');
    if (b.status === 'checked_in' || b.status === 'completed') { openDrawer(b.id); return msg(`${ic('info')} سُجّل حضوره مسبقاً: ${who}`, 'warn'); }
    if (await setStatus(b.id, 'checked_in')) {
      $('#ciCode').value = '';
      msg(`${ic('check-circle', 'ph-fill')} أهلاً بهم! ${who}${b.date !== today() ? ` <em>(تاريخ الحجز ${nice(b.date, { day: 'numeric', month: 'short' })})</em>` : ''}`, 'ok');
    }
  }

  let stream = null, scanning = false;
  async function scan() {
    const box = document.createElement('div'); box.className = 'scan'; box.id = 'scan';
    box.innerHTML = `<div class="scan-in"><video playsinline muted></video><p>${ic('qr-code')} وجّه الكاميرا نحو رمز QR في التذكرة</p><button class="btn ghost" data-scan-close>${ic('x')} إغلاق</button></div>`;
    document.body.appendChild(box);
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const v = $('video', box); v.srcObject = stream; await v.play();
      const det = new BarcodeDetector({ formats: ['qr_code'] }); scanning = true;
      while (scanning) {
        const codes = await det.detect(v).catch(() => []);
        if (codes[0]?.rawValue) { const raw = codes[0].rawValue; stopScan(); $('#ciCode').value = raw.split('|')[0]; checkin(raw.split('|')[0]); return; }
        await new Promise(r => setTimeout(r, 250));
      }
    } catch (e) { stopScan(); toast('تعذّر فتح الكاميرا. اسمح بالوصول إليها أو اكتب الرمز يدوياً', 'camera-slash'); }
  }
  function stopScan() { scanning = false; stream?.getTracks().forEach(t => t.stop()); stream = null; $('#scan')?.remove(); }

  /* ---------- تصدير CSV (يفتح في Excel بالعربية) ---------- */
  function exportCsv() {
    const rows = filtered(), q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const head = ['رمز الحجز', 'التاريخ', 'الموعد', 'التجربة', 'الباقة', 'بالغون', 'أطفال', 'المبلغ (ر.ع)', 'الدفع', 'الحالة', 'الاسم', 'الجوال', 'البريد', 'ملاحظات المسافر', 'ملاحظة المزوّد', 'سبب الإلغاء'];
    const lines = rows.map(b => [`EOM-${b.id}`, b.date, b.time, b.expTitle, b.tierName, b.adults, b.kids, b.total, PAY[b.pay] || b.pay, ST[b.status]?.[0] || b.status, b.traveler?.name, b.traveler?.phone, b.traveler?.email, b.traveler?.notes, b.providerNote, b.cancelReason].map(q).join(','));
    const blob = new Blob(['\ufeff' + [head.map(q).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `حجوزات-استكشف-عمان-${today()}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast(`صُدّر ${rows.length} حجز`, 'file-csv');
  }

  /* ---------- الاشتراك في الحجوزات (تحديث مباشر) ---------- */
  function subscribe() {
    unsub?.(); first = true;
    let q = db().collection('bookings');
    if (!prov.all) q = q.where('expId', 'in', (prov.exps || ['-']).slice(0, 30));
    unsub = q.onSnapshot(snap => {
      if (!first) snap.docChanges().forEach(c => {
        if (c.type === 'added') { const b = c.doc.data(); toast(`حجز جديد: ${b.traveler?.name || ''} · ${b.expTitle || ''}`, 'bell-ringing'); }
        if (c.type === 'modified' && c.doc.data().status === 'cancelled_user') { const b = c.doc.data(); toast(`ألغى ${b.traveler?.name || 'مسافر'} حجزه في ${b.expTitle || ''}`, 'x-circle'); }
      });
      first = false;
      all = snap.docs.map(d => d.data()).filter(b => b.date && b.time);
      paint();
    }, e => { console.warn(e); toast('انقطع الاتصال بالحجوزات. حدّث الصفحة', 'warning-circle'); });
  }

  /* ---------- الأحداث ---------- */
  document.addEventListener('submit', async ev => {
    const f = ev.target; ev.preventDefault();
    if (f.id === 'loginForm') {
      const em = $('#lEmail').value.trim(), pw = $('#lPass').value;
      if (!em || !pw) return ($('.err').textContent = 'اكتب البريد وكلمة المرور');
      f.querySelector('button').disabled = true;
      firebase.auth().signInWithEmailAndPassword(em, pw).catch(e => renderLogin(authMsg(e)));
    }
    if (f.id === 'checkinForm') checkin($('#ciCode').value);
    if (f.id === 'noteForm' && sel) {
      try { await db().collection('bookings').doc(sel).update({ providerNote: $('#pNote').value.trim(), updatedAt: TS() }); toast('حُفظت الملاحظة، ويراها المسافر الآن', 'chat-text'); }
      catch { toast('تعذّر حفظ الملاحظة', 'warning-circle'); }
    }
    if (f.id === 'cancelForm' && sel) {
      const r = $('#cReason').value.trim(); if (!r) return $('#cReason').focus();
      setStatus(sel, 'cancelled_provider', { cancelReason: r });
    }
  });
  document.addEventListener('click', ev => {
    const t = ev.target;
    if (t.closest('[data-signout]')) { unsub?.(); firebase.auth().signOut(); return; }
    if (t.closest('[data-verify]')) { user.sendEmailVerification().then(() => toast('أرسلنا رابط التأكيد إلى بريدك', 'envelope-simple')).catch(() => toast('تعذّر الإرسال الآن', 'warning-circle')); return; }
    if (t.closest('[data-export]')) return exportCsv();
    if (t.closest('[data-scan]')) return scan();
    if (t.closest('[data-scan-close]')) return stopScan();
    const r = t.closest('[data-range]'); if (r) { F.range = r.dataset.range; $$('[data-range]').forEach(x => x.classList.toggle('on', x === r)); paintList(); return; }
    const o = t.closest('[data-open]'); if (o) return openDrawer(o.dataset.open);
    if (t.closest('[data-close]') || t.id === 'scrim') return closeDrawer();
    const s = t.closest('[data-set]'); if (s && sel) return setStatus(sel, s.dataset.set);
  });
  document.addEventListener('change', ev => {
    if (ev.target.id === 'fSt') { F.st = ev.target.value; paintList(); }
    if (ev.target.id === 'fExp') { F.exp = ev.target.value; paintList(); }
  });
  document.addEventListener('input', ev => { if (ev.target.id === 'fQ') { F.q = ev.target.value; paintList(); } });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') { if ($('#scan')) stopScan(); else if (sel) closeDrawer(); } });
  setInterval(() => { if ($('#kpis')) { paintKpis(); paintChart(); } }, 60000); // تغيّر «اليوم» عند منتصف الليل

  /* ---------- البدء ---------- */
  (async () => {
    if (!FBCFG || !ALLOWED) return shell(`<p class="muted">لوحة المزوّد تعمل على الموقع المنشور فقط:</p><a class="btn sun" href="https://khalifa-1h.github.io/provider.html">${ic('arrow-square-out')} افتح لوحة المزوّد</a>`);
    try { await loadFB(); } catch { return shell(`<p class="err">تعذّر الاتصال. تحقق من الإنترنت ثم حدّث الصفحة.</p>`); }
    firebase.auth().onAuthStateChanged(async u => {
      unsub?.(); unsub = null; all = []; sel = null;
      user = u && !u.isAnonymous ? u : null;
      if (!user) return renderLogin();
      try {
        const d = user.email ? await db().collection('providers').doc(user.email.toLowerCase()).get() : null;
        prov = d?.exists && user.emailVerified ? d.data() : null;
      } catch (e) { prov = null; }
      if (!prov) return renderDenied();
      renderDash(); subscribe();
    });
  })();
}
