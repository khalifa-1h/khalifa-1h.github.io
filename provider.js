/* =========================================================
   MAZAR OMAN — لوحة تحكم مزوّد الخدمة
   تقرأ الحجوزات من Firestore (bookings) وتسمح للمزوّد بتأكيد الحضور
   والإلغاء وكتابة الملاحظات. الصلاحية: مستند providers/{البريد}
   ========================================================= */
{
  'use strict';

  /* ---------- أدوات ---------- */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ic = (n, v) => `<i class="${v === 'ph-fill' && /^(star|heart)/.test(n) ? 'ph-fill' : 'ph-light'} ph-${n}" aria-hidden="true"></i>`;
  const L10N = window.EOM_I18N || { en: false, locale: 'ar-OM-u-nu-latn' };
  const LOC = L10N.locale;
  L10N.applyData?.();
  const fmt = n => (Math.round(n * 1000) / 1000).toLocaleString(LOC, { maximumFractionDigits: 3 });
  const omr = n => L10N.en ? `${fmt(n)} OMR` : `${fmt(n)} ر.ع`;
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
  const chip = (s, late) => { const x = ST[s] || [s, 'circle', '']; return `<span class="st ${x[2]}">${ic(x[1], 'ph-fill')} ${x[0]}</span>${late && s === 'cancelled_user' ? ` <span class="st warn">${ic('clock-countdown', 'ph-fill')} إلغاء متأخر</span>` : ''}`; };

  let toastT;
  function toast(msg, icon = 'check-circle') {
    const t = $('#toast'); t.innerHTML = `${ic(icon, 'ph-fill')}<span>${esc(msg)}</span>`; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3400);
  }

  /* ---------- Firebase ---------- */
  const loadScript = src => new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
  async function loadFB() {
    await window.EOM_APPCHECK?.init(); // App Check قبل أي طلب لـ Auth أو Firestore
    if (!window.firebase?.initializeApp) await loadScript(FBASE + 'firebase-app-compat.js');
    if (!firebase.auth) await loadScript(FBASE + 'firebase-auth-compat.js');
    if (!firebase.firestore) await loadScript(FBASE + 'firebase-firestore-compat.js');
    if (!firebase.apps.length) firebase.initializeApp(FBCFG);
    firebase.auth().languageCode = window.EOM_I18N?.en ? 'en' : 'ar';
  }
  const db = () => firebase.firestore();
  const TS = () => firebase.firestore.FieldValue.serverTimestamp();

  /* ---------- الحالة ---------- */
  let user = null, prov = null, all = [], unsub = null, first = true, sel = null;
  const F = { range: 'upcoming', st: 'active', exp: '', q: '' };

  /* =========================================================
     الشاشات: تسجيل الدخول / غير مصرّح / اللوحة
     ========================================================= */
  function shell(inner, cls = '') {
    $('#app').innerHTML = `<div class="gate"><div class="gate-card ${cls}">${LOGO}<h1>بوابة مزوّدي الخدمة</h1>${inner}</div>
      <a class="gate-back" href="./">${ic('arrow-right')} العودة إلى MAZAR OMAN</a><a class="gate-back" href="#" data-lang-toggle data-noi18n lang="${L10N.en ? 'ar' : 'en'}">${ic('translate')} ${L10N.en ? 'العربية' : 'English'}</a></div>`;
  }

  let signup = false;
  function renderLogin(err = '') {
    shell(`<p class="muted">سجّل الدخول لإدارة تجاربك وحجوزاتك، أو لتسجيل منشأتك كمزوّد خدمة جديد.</p>
      ${GCID ? `<div id="gBtn" class="g-slot"></div><div class="or"><span>أو بالبريد</span></div>` : ''}
      <form id="loginForm" novalidate>
        <label for="lEmail">البريد الإلكتروني</label><input id="lEmail" type="email" dir="ltr" autocomplete="email" required>
        <label for="lPass">كلمة المرور${signup ? ' <small>8 أحرف على الأقل</small>' : ''}</label><input id="lPass" type="password" dir="ltr" autocomplete="${signup ? 'new-password' : 'current-password'}" minlength="${signup ? 8 : 1}" required>
        <p class="err" role="alert">${esc(err)}</p>
        <button class="btn sun" type="submit">${signup ? ic('user-plus') + ' إنشاء حساب مزوّد' : ic('sign-in') + ' تسجيل الدخول'}</button>
        <button class="linkbtn swap" type="button" data-swap>${signup ? 'لديك حساب؟ سجّل الدخول' : 'مزوّد جديد؟ أنشئ حساباً بالبريد'}</button>
      </form>
      <p class="fine">${ic('lock-simple', 'ph-fill')} لا يرى المزوّد إلا حجوزات التجارب المسجّلة باسمه.</p>`);
    if (GCID) loadScript('https://accounts.google.com/gsi/client').then(() => {
      google.accounts.id.initialize({ client_id: GCID, ux_mode: 'popup', callback: r => {
        firebase.auth().signInWithCredential(firebase.auth.GoogleAuthProvider.credential(r.credential)).catch(e => renderLogin(authMsg(e)));
      } });
      const slot = $('#gBtn'); if (slot) google.accounts.id.renderButton(slot, { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', locale: window.EOM_I18N?.en ? 'en' : 'ar', width: Math.min(360, slot.clientWidth || 320) });
    }).catch(() => {});
  }
  const authMsg = e => ({
    'auth/invalid-credential': 'البريد أو كلمة المرور غير صحيحة', 'auth/invalid-login-credentials': 'البريد أو كلمة المرور غير صحيحة',
    'auth/wrong-password': 'البريد أو كلمة المرور غير صحيحة', 'auth/user-not-found': 'البريد أو كلمة المرور غير صحيحة',
    'auth/email-already-in-use': 'هذا البريد مسجّل من قبل، سجّل الدخول به', 'auth/weak-password': 'كلمة المرور ضعيفة، استخدم 8 أحرف على الأقل',
    'auth/invalid-email': 'البريد الإلكتروني غير صحيح',
    'auth/too-many-requests': 'محاولات كثيرة. انتظر قليلاً ثم حاول', 'auth/network-request-failed': 'تعذّر الاتصال بالإنترنت'
  }[e?.code] || 'تعذّر تسجيل الدخول، حاول مرة أخرى');

  function renderDenied() {
    shell(`<div class="denied">${ic('envelope-simple', 'ph-duotone')}<h2>أكّد بريدك الإلكتروني أولاً</h2><p>أرسلنا رابط التأكيد إلى بريدك عند إنشاء الحساب.</p>
      <p>سجّلت الدخول باسم <b dir="ltr">${esc(user.email || 'حساب بدون بريد')}</b>. افتح رابط التأكيد في بريدك، ثم اضغط «تحديث».</p>
      <button class="btn ghost" data-verify>${ic('envelope-simple')} أرسل رابط التأكيد</button>
      <button class="btn ghost" data-recheck>${ic('arrow-clockwise')} تحديث</button>
      <button class="btn" data-signout>${ic('sign-out')} تسجيل الخروج</button></div>`);
  }

  const tabBtn = (k, icon, t, extra = '') => `<button type="button" role="tab" data-view="${k}" class="${view === k || (view === 'edit' && k === 'exps') ? 'on' : ''}">${ic(icon)} <span>${t}</span>${extra}</button>`;
  function renderDash() {
    $('#app').innerHTML = `
      <header class="top">
        <a class="brand" href="./" title="الموقع">${LOGO}<span><b>لوحة المزوّد</b><small>${esc(prov.name || 'MAZAR OMAN')}</small></span></a>
        ${partner?.status === 'approved' || isAdm || calExps().length ? `<nav class="tabs" role="tablist">${tabBtn('bookings', 'calendar-check', 'الحجوزات')}${calExps().length ? tabBtn('cal', 'calendar-dots', 'التقويم') : ''}${partner?.status === 'approved' ? tabBtn('exps', 'compass', 'تجاربي') : ''}${isAdm ? tabBtn('review', 'seal-check', 'المراجعة', '<b class="tab-n" id="revN" hidden></b>') : ''}</nav>` : ''}
        <span class="live" title="تتحدث تلقائياً">${ic('broadcast', 'ph-fill')} مباشر</span>
        <div class="top-act">
          <button class="btn ghost sm theme-btn" type="button" data-theme-toggle title="${L10N.en ? 'Day / night' : 'الوضع الليلي أو النهاري'}" aria-label="${L10N.en ? 'Day / night' : 'الوضع الليلي أو النهاري'}">${ic('moon-stars')}${ic('sun')}</button>
          <button class="btn ghost sm" data-lang-toggle data-noi18n lang="${L10N.en ? 'ar' : 'en'}" title="${L10N.en ? 'العربية' : 'English'}">${L10N.en ? 'ع' : 'EN'}</button>
          <div class="bell-wrap"><button class="btn ghost sm bell" data-bell aria-haspopup="true" aria-expanded="false" title="التنبيهات">${ic('bell', 'ph-fill')}<b class="bell-n" id="bellN" hidden></b></button><div class="bell-pop" id="bellPop" hidden></div></div>
          <button class="btn ghost sm" data-export>${ic('file-csv')} <span>تصدير</span></button>
          <button class="btn ghost sm" data-signout title="${esc(user.email || '')}">${ic('sign-out')} <span>خروج</span></button>
        </div>
      </header>
      <main class="wrap" id="main"></main>
      <aside class="drawer" id="drawer" aria-hidden="true"><div class="drawer-in" id="drawerIn"></div></aside>
      <div class="scrim" id="scrim"></div>`;
    paintView();
  }

  function paintView() {
    $$('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === view || (view === 'edit' && b.dataset.view === 'exps')));
    if (view === 'exps') renderMine();
    else if (view === 'edit') renderEditor();
    else if (view === 'review') renderReview();
    else if (view === 'cal') renderCal();
    else { view = 'bookings'; renderBookings(); }
    paintRevN();
  }

  function renderBookings() {
    const exps = prov.all ? (typeof EXPERIENCES !== 'undefined' ? EXPERIENCES : []) : prov.partner ? myExps : (prov.exps || []).map(byId).filter(Boolean);
    $('#main').innerHTML = `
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
        </section>`;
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
    if (!$('#list')) return;
    const list = filtered();
    if (!list.length) {
      $('#list').innerHTML = `<div class="empty">${ic('calendar-x', 'ph-duotone')}<h3>${all.length ? 'لا توجد حجوزات بهذه الشروط' : 'لا توجد حجوزات بعد'}</h3><p>${all.length ? 'غيّر الفترة أو الحالة لرؤية حجوزات أخرى.' : 'ستظهر الحجوزات الجديدة هنا فور إتمامها، دون تحديث الصفحة.'}</p></div>`;
      return;
    }
    const groups = {}; list.forEach(b => (groups[b.date] ||= []).push(b));
    $('#list').innerHTML = Object.entries(groups).map(([d, bs]) => `
      <h3 class="day"><span>${d === today() ? 'اليوم · ' : ''}${nice(d)}</span><small>${bs.length} حجز · ${bs.filter(b => ACTIVE.includes(b.status)).reduce((s, b) => s + guests(b), 0)} ضيف</small></h3>
      <div class="rows">${bs.map(b => { const e = findExp(b.expId); return `
        <button class="bk ${sel === b.id ? 'sel' : ''} ${N.items.some(x => x.id === b.id) ? 'unread' : ''}" data-open="${b.id}">
          <span class="tm" dir="ltr">${esc(b.time)}</span>
          ${e ? `<img src="${pic(e)}" alt="" loading="lazy">` : `<span class="noimg">${ic('compass')}</span>`}
          <span class="who"><b>${esc(b.traveler?.name || 'بدون اسم')}</b><small>${esc(b.expTitle || e?.title || b.expId)}${b.tierName ? ' · ' + esc(b.tierName) : ''}</small></span>
          <span class="g">${ic('users')} ${guests(b)}</span>
          <span class="amt">${omr(b.total || 0)}</span>
          ${chip(b.status, b.late)}
          <span class="code" dir="ltr">EOM-${esc(b.id)}</span>
        </button>`; }).join('')}</div>`).join('');
  }

  /* ---------- تفاصيل الحجز والإجراءات ---------- */
  function openDrawer(id) { markRead(id); sel = id; paintDrawer(); $('#drawer').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false'); $('#scrim').classList.add('on'); paintList(); }
  function closeDrawer() { sel = null; $('#drawer')?.classList.remove('open'); $('#drawer')?.setAttribute('aria-hidden', 'true'); $('#scrim')?.classList.remove('on'); paintList(); }

  function paintDrawer() {
    const b = all.find(x => x.id === sel); if (!b) return closeDrawer();
    const e = findExp(b.expId), tr = b.traveler || {}, phone = (tr.phone || '').replace(/\D/g, '');
    const addons = (e?.addons || (typeof ADDONS !== 'undefined' && e ? (ADDONS[e.cat] || []) : [])).filter(a => (b.addons || []).includes(a.id));
    const created = b.createdAt?.toDate ? b.createdAt.toDate().toLocaleString(LOC, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    const act = (st, icon, label, cls = '') => `<button class="btn ${cls}" data-set="${st}">${ic(icon)} ${label}</button>`;
    let actions = '';
    if (b.status === 'confirmed') actions = act('checked_in', 'user-check', 'تسجيل الحضور', 'sun') + act('no_show', 'user-minus', 'لم يحضر', 'ghost');
    else if (b.status === 'checked_in') actions = act('completed', 'flag-checkered', 'إنهاء التجربة', 'sun') + act('confirmed', 'arrow-counter-clockwise', 'تراجع عن الحضور', 'ghost');
    else if (b.status === 'no_show' || b.status === 'completed') actions = act('confirmed', 'arrow-counter-clockwise', 'إرجاع إلى «مؤكد»', 'ghost');
    else if (b.status === 'cancelled_provider') actions = act('confirmed', 'arrow-counter-clockwise', 'إعادة تفعيل الحجز', 'ghost');
    $('#drawerIn').innerHTML = `
      <div class="d-head"><button class="icon" data-close aria-label="إغلاق">${ic('x')}</button><span class="code" dir="ltr">EOM-${esc(b.id)}</span>${chip(b.status, b.late)}</div>
      ${e ? `<img class="d-img" src="${pic(e)}" alt="">` : ''}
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
    try { await moveSeats(id, status, patch); if (['no_show', 'cancelled_provider'].includes(status)) db().collection('reviews').doc(id).delete().catch(() => {}); toast({ checked_in: 'سُجّل الحضور', completed: 'انتهت التجربة', no_show: 'سُجّل: لم يحضر', cancelled_provider: 'أُلغي الحجز، وسيرى المسافر السبب', confirmed: 'عاد الحجز إلى «مؤكد»' }[status] || 'تم', ST[status][1]); return true; }
    catch (e) { console.warn(e); toast(e?.code === 'seats-full' ? 'لا تكفي المقاعد المتبقية في هذا الموعد لإعادة تفعيل الحجز' : e?.code === 'permission-denied' ? 'ليست لديك صلاحية على هذا الحجز' : 'تعذّر الحفظ، تحقق من الاتصال', 'warning-circle'); return false; }
  }
  /* عدّاد المقاعد: الإلغاء يعيد مقاعد الحجز إلى الموعد، وإعادة التفعيل تأخذها من جديد إن بقي متسع.
     يحدث ذلك مع تغيير الحالة في معاملة واحدة، وقواعد الأمان تتحقق من التطابق ومن السعة */
  const HOLD = ['confirmed', 'checked_in', 'completed', 'no_show'];
  async function moveSeats(id, status, patch) {
    const ref = db().collection('bookings').doc(id);
    for (let i = 0; ; i++) {
      try { return await seatTx(ref, id, status, patch); }
      catch (e) { if (e?.code !== 'permission-denied' || i >= 4) throw e; await new Promise(r => setTimeout(r, 150 + Math.random() * 350 * (i + 1))); }
    }
  }
  function seatTx(ref, id, status, patch) {
    return db().runTransaction(async tx => {
      const b = (await tx.get(ref)).data() || {};
      const was = HOLD.includes(b.status), will = HOLD.includes(status);
      if (!b.slot || was === will) { tx.update(ref, patch); return; }
      const sRef = db().collection('slots').doc(b.slot), s = await tx.get(sRef);
      const n = (b.adults | 0) + (b.kids | 0), taken = s.exists ? (s.data().taken | 0) : 0;
      if (will) {
        const cap = findExp(b.expId)?.seats;
        if (cap && taken + n > cap) throw Object.assign(new Error('seats full'), { code: 'seats-full' });
      }
      tx.update(ref, patch);
      const next = { taken: will ? taken + n : Math.max(0, taken - n), last: id };
      if (s.exists) tx.update(sRef, next); else tx.set(sRef, { expId: b.expId, date: b.date, time: b.time, ...next });
    });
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
    const head = ['رمز الحجز', 'التاريخ', 'الموعد', 'التجربة', 'الباقة', 'بالغون', 'أطفال', 'المبلغ (ر.ع)', 'الدفع', 'الحالة', 'الاسم', 'الجوال', 'البريد', 'ملاحظات المسافر', 'ملاحظة المزوّد', 'سبب الإلغاء'].map(s => (window.T || (x => x))(s));
    const lines = rows.map(b => [`EOM-${b.id}`, b.date, b.time, b.expTitle, b.tierName, b.adults, b.kids, b.total, PAY[b.pay] || b.pay, (ST[b.status]?.[0] || b.status) + (b.late && b.status === 'cancelled_user' ? ' (متأخر)' : ''), b.traveler?.name, b.traveler?.phone, b.traveler?.email, b.traveler?.notes, b.providerNote, b.cancelReason].map(q).join(','));
    const blob = new Blob(['\ufeff' + [head.map(q).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `حجوزات-استكشف-عمان-${today()}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast(`صُدّر ${rows.length} حجز`, 'file-csv');
  }

  /* =========================================================
     التنبيهات: إشعار الجهاز + صوت + عدّاد على التبويب وأيقونة التطبيق
     تعمل ما دامت اللوحة مفتوحة، ولو كانت في الخلفية أو مصغّرة
     ========================================================= */
  const NKEY = 'exploreom.provider.v1';
  const N = (() => { const d = { sound: true, items: [], lastSeen: Date.now() }; try { return { ...d, ...JSON.parse(localStorage.getItem(NKEY) || '{}') }; } catch { return d; } })();
  const saveN = () => { N.items = N.items.slice(0, 50); try { localStorage.setItem(NKEY, JSON.stringify(N)); } catch {} };
  const BASE_TITLE = document.title.replace(/^\(\d+\+?\)\s*/, '');
  const canNotify = 'Notification' in window;
  let pendingOpen = (location.hash.match(/^#b=([A-Z0-9]{6})$/) || [])[1] || null, swReg = null;

  if ('serviceWorker' in navigator && ALLOWED) {
    navigator.serviceWorker.register('sw.js').then(r => { swReg = r; }).catch(() => {});
    navigator.serviceWorker.addEventListener('message', e => {
      if (e.data?.type !== 'open-booking') return;
      if (all.some(b => b.id === e.data.id)) openDrawer(e.data.id); else pendingOpen = e.data.id;
    });
  }

  /* نغمة قصيرة بدون ملفات صوتية؛ المتصفح لا يسمح بالصوت قبل أول نقرة على الصفحة */
  let actx = null;
  const unlockAudio = () => { try { actx ||= new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch {} };
  addEventListener('pointerdown', unlockAudio);
  function chime(kind = 'new') {
    if (!N.sound || !actx || actx.state !== 'running') return;
    (kind === 'new' ? [784, 1047, 1319] : [523, 392]).forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * 0.14;
      o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(actx.destination);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.start(t); o.stop(t + 0.4);
    });
  }

  async function systemNotify(title, body, id) {
    if (!canNotify || Notification.permission !== 'granted') return;
    const opt = { body, tag: 'eom-' + id, renotify: true, icon: 'assets/icon-192.png', badge: 'assets/icon-192.png', lang: 'ar', dir: 'rtl', vibrate: [120, 60, 120], data: { id, url: 'provider.html#b=' + id } };
    try { const reg = swReg || await navigator.serviceWorker?.getRegistration(); if (reg) return await reg.showNotification(title, opt); } catch {}
    try { const n = new Notification(title, opt); n.onclick = () => { focus(); if (all.some(b => b.id === id)) openDrawer(id); n.close(); }; } catch {}
  }

  function alertBooking(type, b, loud) {
    if (N.items.some(x => x.id === b.id && x.type === type)) return;
    N.items.unshift({ id: b.id, type, at: Date.now(), name: b.traveler?.name || '', exp: b.expTitle || '', date: b.date, time: b.time, guests: guests(b) });
    saveN();
    if (!loud) return;
    const who = b.traveler?.name || 'مسافر', when = `${nice(b.date, { weekday: 'short', day: 'numeric', month: 'short' })} · ${b.time}`;
    if (type === 'new') {
      toast(`حجز جديد: ${who} · ${b.expTitle || ''}`, 'bell-ringing');
      systemNotify(`حجز جديد: ${b.expTitle || ''}`, `${who} · ${guests(b)} ضيف · ${when} · ${omr(b.total || 0)}`, b.id);
    } else {
      toast(`ألغى ${who} حجزه في ${b.expTitle || ''}`, 'x-circle');
      systemNotify('ألغى مسافر حجزه', `${who} · ${b.expTitle || ''} · ${when}`, b.id);
    }
    chime(type);
  }

  function markRead(id) { const n = N.items.length; N.items = N.items.filter(x => x.id !== id); if (N.items.length !== n) { saveN(); paintBell(); } }
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'الآن' : m < 60 ? `قبل ${m} د` : m < 1440 ? `قبل ${Math.round(m / 60)} س` : new Date(t).toLocaleDateString(LOC, { day: 'numeric', month: 'short' }); };

  function paintBell() {
    const n = N.items.length;
    document.title = n ? `(${n}) ${BASE_TITLE}` : BASE_TITLE;
    try { n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.(); } catch {}
    const el = $('#bellN'), pop = $('#bellPop'); if (!el) return;
    el.hidden = !n; el.textContent = n > 99 ? '99+' : n;
    $('[data-bell]').classList.toggle('ring', n > 0);
    if (pop.hidden) return;
    const perm = canNotify ? Notification.permission : 'none';
    pop.innerHTML = `
      <div class="bp-head"><b>التنبيهات</b>${n ? `<button class="linkbtn" data-read-all>تعليم الكل كمقروء</button>` : ''}</div>
      ${perm === 'default' ? `<button class="bp-perm" data-notify-on>${ic('bell-ringing', 'ph-duotone')}<span><b>فعّل إشعارات الجهاز</b><small>ليصلك تنبيه حتى لو كانت اللوحة في الخلفية</small></span></button>`
        : perm === 'denied' ? `<p class="bp-note">${ic('bell-slash')} الإشعارات محظورة لهذا الموقع. فعّلها من إعدادات المتصفح (رمز القفل بجانب العنوان).</p>`
        : perm === 'none' ? `<p class="bp-note">${ic('info')} متصفحك لا يدعم إشعارات الجهاز؛ ستصلك التنبيهات داخل اللوحة مع الصوت.</p>` : ''}
      <div class="bp-list">${n ? N.items.map(x => `
        <button class="bp-item ${x.type}" data-open="${esc(x.id)}">${ic(x.type === 'new' ? 'calendar-plus' : 'x-circle', 'ph-duotone')}
          <span><b>${x.type === 'new' ? 'حجز جديد' : 'ألغى حجزه'}: ${esc(x.name)}</b><small>${esc(x.exp)} · ${nice(x.date, { day: 'numeric', month: 'short' })} <span dir="ltr">${esc(x.time)}</span> · ${x.guests} ضيف</small></span>
          <em>${ago(x.at)}</em></button>`).join('') : `<p class="bp-empty">${ic('check-circle', 'ph-duotone')} لا توجد تنبيهات جديدة</p>`}</div>
      <label class="bp-sound"><input type="checkbox" data-sound ${N.sound ? 'checked' : ''}> ${ic(N.sound ? 'speaker-high' : 'speaker-slash', null, true)} صوت التنبيه</label>`;
  }
  function toggleBell(open) {
    const pop = $('#bellPop'); if (!pop) return;
    pop.hidden = open === undefined ? !pop.hidden : !open;
    $('[data-bell]').setAttribute('aria-expanded', String(!pop.hidden));
    paintBell();
  }
  async function askPermission() {
    unlockAudio();
    if (!canNotify) return;
    const p = await Notification.requestPermission();
    if (p === 'granted') { toast('تم تفعيل الإشعارات', 'bell-ringing'); systemNotify('التنبيهات تعمل ✓', 'سيصلك إشعار مثل هذا عند كل حجز جديد', 'TEST00'); chime(); }
    else toast('لم تُفعَّل الإشعارات', 'bell-slash');
    paintBell();
  }

  /* ---------- الاشتراك في الحجوزات (تحديث مباشر) ---------- */
  function subscribe() {
    unsub?.(); first = true;
    let q = db().collection('bookings');
    if (prov.partner) q = q.where('providerUid', '==', user.uid);
    else if (!prov.all) q = q.where('expId', 'in', (prov.exps || ['-']).slice(0, 30));
    unsub = q.onSnapshot(snap => {
      const prev = new Map(all.map(b => [b.id, b.status])), since = N.lastSeen;
      snap.docChanges().forEach(c => {
        const b = c.doc.data(); if (!b.date || !b.time) return;
        const at = b.createdAt?.toMillis ? b.createdAt.toMillis() : Date.now();
        // أول تحميل: الحجوزات التي وصلت منذ آخر زيارة تظهر كغير مقروءة، بدون صوت
        if (c.type === 'added' && at > since) alertBooking('new', b, !first);
        if (c.type === 'modified' && b.status === 'cancelled_user' && prev.get(b.id) && prev.get(b.id) !== 'cancelled_user') alertBooking('cancel', b, true);
      });
      if (first) { const k = N.items.filter(x => x.type === 'new').length; if (k) toast(`${k} حجز جديد منذ زيارتك السابقة`, 'bell-ringing'); }
      first = false;
      N.lastSeen = Date.now(); saveN();
      all = snap.docs.map(d => d.data()).filter(b => b.date && b.time);
      paint(); paintBell();
      if (pendingOpen && all.some(b => b.id === pendingOpen)) { openDrawer(pendingOpen); pendingOpen = null; }
    }, e => { console.warn(e); toast('انقطع الاتصال بالحجوزات. حدّث الصفحة', 'warning-circle'); });
  }

  /* =========================================================
     الشركاء: تسجيل ذاتي ← موافقة الإدارة ← إضافة التجارب ← مراجعة ونشر
     ========================================================= */
  const REGIONS = ['مسقط', 'ظفار', 'مسندم', 'البريمي', 'الداخلية', 'شمال الباطنة', 'جنوب الباطنة', 'جنوب الشرقية', 'شمال الشرقية', 'الظاهرة', 'الوسطى'];
  const GOVC = { 'مسقط': [23.59, 58.41], 'ظفار': [17.02, 54.09], 'مسندم': [26.18, 56.25], 'البريمي': [24.25, 55.79], 'الداخلية': [22.93, 57.53],
    'شمال الباطنة': [24.35, 56.71], 'جنوب الباطنة': [23.68, 57.88], 'جنوب الشرقية': [22.57, 59.52], 'شمال الشرقية': [22.68, 58.53], 'الظاهرة': [23.23, 56.52], 'الوسطى': [19.65, 57.7] };
  const CATS = (typeof CATEGORIES !== 'undefined' ? CATEGORIES : []).filter(c => c.id !== 'all');
  const catName = id => (CATS.find(c => c.id === id) || {}).name || id;
  const WD = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const EST = { pending: ['قيد المراجعة', 'hourglass-medium', 'warn'], published: ['منشورة', 'check-circle', 'in'], rejected: ['تحتاج تعديل', 'pencil-simple-line', 'bad'], hidden: ['مخفية', 'eye-slash', 'done'],
    approved: ['مفعّل', 'check-circle', 'in'], suspended: ['موقوف', 'prohibit', 'bad'] };
  const echip = st => { const x = EST[st] || [st, 'circle', '']; return `<span class="st ${x[2]}">${ic(x[1], 'ph-fill')} ${x[0]}</span>`; };
  const lines = v => String(v || '').split('\n').map(x => x.trim()).filter(Boolean);
  const pic = e => !e ? '' : e.cover || (/^(data:|https?:)/.test(e.img || '') ? e.img : `assets/img/${e.img}-sm.webp`);
  const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
  const r3 = n => Math.round(n * 1000) / 1000;
  let partner = null, isAdm = false, view = 'bookings', myExps = [], unsubMine = null, unsubRev = [], ed = null;
  const rev = { partners: [], exps: [], live: [], active: [], reviews: [] };
  const findExp = id => byId(id) || myExps.find(x => x.id === id) || [...rev.exps, ...rev.live].find(x => x.id === id);

  /* يبلّغ سكربت البريد (طلب جديد للمراجعة، أو قرار للشريك) */
  async function mailHook(body) {
    const hook = (CFG.bookingMailHook || '').trim(); if (!hook) return;
    try {
      const token = await user.getIdToken();
      await fetch(hook, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...body, token }), keepalive: true });
    } catch (e) { console.warn('mail hook', e); }
  }

  /* من يدخل اللوحة: مزوّد معتمد قديم، أو شريك مفعّل، أو صاحب طلب، أو مستخدم جديد */
  async function enter() {
    unsub?.(); unsub = null; unsubMine?.(); unsubMine = null; unsubRev.forEach(f => f()); unsubRev = [];
    cal.unsub?.(); Object.assign(cal, { exp: '', month: '', day: '', slots: {}, key: '', unsub: null, busy: false, others: [] });
    all = []; sel = null; myExps = []; ed = null; view = 'bookings'; partner = null; isAdm = false; prov = null;
    Object.keys(rev).forEach(k => { rev[k] = []; });
    if (!user) return renderLogin();
    try {
      const d = user.email ? await db().collection('providers').doc(user.email.toLowerCase()).get() : null;
      prov = d?.exists && user.emailVerified ? d.data() : null;
    } catch { prov = null; }
    try { const d = await db().collection('partners').doc(user.uid).get(); partner = d.exists ? d.data() : null; } catch { partner = null; }
    if (!prov && !partner) return user.emailVerified ? renderApply() : renderDenied();
    if (!prov && partner.status !== 'approved') return renderPartnerState();
    if (!prov) prov = { name: partner.name, partner: true };
    // تنبيهات اللوحة محفوظة في هذا المتصفح: لا نعرض تنبيهات حساب آخر سجّل الدخول عليه
    if (N.uid !== user.uid) { N.items = []; N.lastSeen = Date.now(); N.uid = user.uid; saveN(); }
    // صلاحية المراجعة تُعرف من قواعد الأمان نفسها: لا يقرأ الطلبات إلا صاحب المنصة
    if (prov.all) { try { await db().collection('partners').where('status', '==', 'pending').limit(1).get(); isAdm = true; } catch { isAdm = false; } }
    renderDash(); subscribe(); paintBell();
    if (partner?.status === 'approved') watchMine();
    if (isAdm) watchReview();
    if (prov.all) db().collection('experiences').where('status', '==', 'published').get().then(sn => { cal.others = sn.docs.map(d => d.data()); if (view === 'cal') renderCal(); }).catch(() => {});
    if (canNotify && Notification.permission === 'default' && !N.asked) { N.asked = true; saveN(); setTimeout(() => toggleBell(true), 900); }
  }

  /* ---------- طلب الانضمام ---------- */
  function renderApply() {
    const pa = partner || {}, edit = !!partner;
    shell(`<p class="muted">${edit ? 'عدّل بيانات منشأتك ثم احفظ.' : 'سجّل منشأتك لتعرض تجاربك على MAZAR OMAN وتستقبل حجوزاتها مباشرة. نراجع الطلب ونفعّل حسابك، ثم تضيف تجاربك بأسعارك.'}</p>
      <form id="applyForm" class="form" novalidate>
        <label>اسم المنشأة أو العلامة التجارية<input id="aName" maxlength="80" required value="${esc(pa.name || '')}"></label>
        <div class="two"><label>اسم المسؤول<input id="aContact" maxlength="60" required value="${esc(pa.contact || user.displayName || '')}"></label>
          <label>رقم الجوال<input id="aPhone" type="tel" dir="ltr" maxlength="20" required placeholder="9XXXXXXX" value="${esc(pa.phone || '')}"></label></div>
        <label>المحافظة<select id="aRegion">${REGIONS.map(r => `<option ${r === pa.region ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
        <div class="two"><label>رقم السجل التجاري <small>اختياري</small><input id="aCr" dir="ltr" maxlength="30" value="${esc(pa.cr || '')}"></label>
          <label>رقم الترخيص السياحي <small>اختياري</small><input id="aLic" dir="ltr" maxlength="40" value="${esc(pa.license || '')}"></label></div>
        <label>نبذة عن خدماتك<textarea id="aAbout" rows="3" maxlength="600" placeholder="ما التجارب التي تقدّمها؟ ومنذ متى؟">${esc(pa.about || '')}</textarea></label>
        ${edit ? '' : `<label class="chk" data-noi18n><input type="checkbox" id="aOk"> <span>${L10N.en ? 'I confirm these details are accurate, that I hold the permits needed to run my experiences in Oman, and I accept the <a href="partners.html?lang=en" target="_blank" rel="noopener">Service Provider Agreement</a>.' : 'أقرّ بصحة البيانات، وبأن لدي التصاريح اللازمة لتقديم تجاربي داخل سلطنة عُمان، وأوافق على <a href="partners.html" target="_blank" rel="noopener">اتفاقية مزوّدي الخدمة</a>.'}</span></label>`}
        <p class="err" role="alert"></p>
        <button class="btn sun" type="submit">${ic('paper-plane-tilt')} ${edit ? (pa.status === 'rejected' ? 'حفظ وإعادة الإرسال' : 'حفظ التعديلات') : 'إرسال طلب الانضمام'}</button>
        ${edit ? `<button class="btn ghost" type="button" data-recheck>${ic('arrow-right')} رجوع</button>` : ''}
      </form>
      <p class="fine">${ic('user-circle')} <span dir="ltr">${esc(user.email || '')}</span> · <button class="linkbtn" data-signout>تسجيل الخروج</button></p>`, 'wide');
  }
  async function submitApply() {
    const v = id => $('#' + id).value.trim(), err = t => { $('#applyForm .err').textContent = t; };
    const d = { name: v('aName'), contact: v('aContact'), phone: v('aPhone').replace(/[^\d+]/g, ''), region: $('#aRegion').value, cr: v('aCr'), license: v('aLic'), about: v('aAbout') };
    if (d.name.length < 2) return err('اكتب اسم المنشأة');
    if (d.contact.length < 2) return err('اكتب اسم المسؤول');
    if (d.phone.length < 8) return err('اكتب رقم جوال صحيحاً');
    if (!partner && !$('#aOk').checked) return err('يلزم الإقرار قبل الإرسال');
    const btn = $('#applyForm [type=submit]'); btn.disabled = true;
    try {
      const ref = db().collection('partners').doc(user.uid), resubmit = partner?.status === 'rejected';
      if (partner) await ref.update({ ...d, ...(resubmit ? { status: 'pending' } : {}), updatedAt: TS() });
      else await ref.set({ uid: user.uid, email: user.email, ...d, status: 'pending', note: '', createdAt: TS(), updatedAt: TS() });
      if (!partner || resubmit) mailHook({ type: 'review', kind: 'partner', id: user.uid });
      partner = (await ref.get()).data();
      if (partner.status === 'approved') return enter();
      renderPartnerState();
    } catch (e) { console.warn(e); btn.disabled = false; err(e?.code === 'permission-denied' ? 'رُفض الحفظ. تأكد من أن بريدك مؤكَّد وأن الحقول صحيحة' : 'تعذّر الإرسال، تحقق من الاتصال وحاول مرة أخرى'); }
  }
  function renderPartnerState() {
    const pa = partner, st = pa.status;
    const head = { pending: ['hourglass-medium', 'طلبك قيد المراجعة'], rejected: ['pencil-simple-line', 'طلبك يحتاج إلى تعديل'], suspended: ['prohibit', 'الحساب موقوف مؤقتاً'] }[st] || ['info', 'حالة الحساب'];
    shell(`<div class="denied">${ic(head[0], 'ph-duotone')}<h2>${head[1]}</h2>
      <p>${st === 'pending' ? `شكراً ${esc(pa.contact)}! نراجع بيانات <b>${esc(pa.name)}</b> ونفعّل حسابك قريباً، وتصلك رسالة على بريدك عند التفعيل.`
        : st === 'rejected' ? 'اقرأ ملاحظة الإدارة، عدّل بياناتك ثم أعد الإرسال.' : 'تواصل مع إدارة المنصة لمعرفة التفاصيل.'}</p>
      ${pa.note ? `<p class="note">${ic('chat-text')} ${esc(pa.note)}</p>` : ''}
      ${st !== 'suspended' ? `<button class="btn ghost" data-apply-edit>${ic('pencil-simple')} ${st === 'rejected' ? 'تعديل وإعادة الإرسال' : 'تعديل البيانات'}</button>` : ''}
      <button class="btn ghost" data-recheck>${ic('arrow-clockwise')} تحديث الحالة</button>
      <button class="btn" data-signout>${ic('sign-out')} تسجيل الخروج</button></div>`);
  }

  /* ---------- تجاربي ---------- */
  function watchMine() {
    unsubMine = db().collection('experiences').where('ownerUid', '==', user.uid).onSnapshot(sn => {
      myExps = sn.docs.map(d => d.data()).sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
      if (view === 'exps') renderMine(); else if (view === 'bookings' && $('#list')) renderBookings();
      if (!$('.tabs [data-view="cal"]') && calExps().length) renderDash(); else if (view === 'cal') renderCal();
    }, e => console.warn('my experiences', e));
  }
  function renderMine() {
    $('#main').innerHTML = `<section class="panel">
      <div class="ph"><h2>${ic('compass', 'ph-duotone')} تجاربي</h2>${myExps.length ? `<button class="btn sun sm" data-new-exp>${ic('plus')} إضافة تجربة</button>` : ''}</div>
      <p class="muted">كل تجربة جديدة تراجعها إدارة المنصة قبل نشرها. تعديلاتك على التجارب المنشورة تظهر للمسافرين فوراً.</p>
      ${myExps.length ? `<div class="ecards">${myExps.map(x => expCard(x, false)).join('')}</div>`
        : `<div class="empty">${ic('mountains', 'ph-duotone')}<h3>لم تضف أي تجربة بعد</h3><p>أضف تجربتك الأولى بصورها وأسعارها ومواعيدها.</p><button class="btn sun" data-new-exp>${ic('plus')} أضف تجربتك الأولى</button></div>`}
    </section>`;
  }
  function expCard(x, admin) {
    const btn = (attr, icon, t, cls = 'ghost') => `<button class="btn ${cls} sm" ${attr}>${ic(icon, null, true)} ${t}</button>`;
    let acts = '';
    if (admin) {
      if (x.status === 'pending') acts = btn(`data-decide="exp|${x.id}|published"`, 'check', 'نشر على الموقع', 'sun') + btn(`data-decide="exp|${x.id}|rejected"`, 'x', 'رفض مع ملاحظة');
      else if (x.status === 'published') acts = btn(`data-decide="exp|${x.id}|hidden"`, 'eye-slash', 'إخفاء') + `<a class="btn ghost sm" href="./#exp=${x.id}" target="_blank" rel="noopener">${ic('arrow-square-out')} في الموقع</a>`;
    } else {
      acts = btn(`data-edit-exp="${x.id}"`, 'pencil-simple', 'تعديل');
      if (x.status === 'published') acts += btn(`data-exp-status="${x.id}|hidden"`, 'eye-slash', 'إخفاء مؤقتاً') + `<a class="btn ghost sm" href="./#exp=${x.id}" target="_blank" rel="noopener">${ic('arrow-square-out')} في الموقع</a>`;
      if (x.status === 'hidden') acts += x.approved ? btn(`data-exp-status="${x.id}|published"`, 'eye', 'إظهار', 'sun') : btn(`data-exp-status="${x.id}|pending"`, 'paper-plane-tilt', 'إرسال للمراجعة', 'sun');
    }
    const tiers = (x.tiers || []).slice(1), addons = x.addons || [];
    return `<article class="ecard">
      <img src="${x.cover}" alt="" loading="lazy">
      <div class="ec-b">
        <div class="ec-t">${echip(x.status)}<span class="muted">${esc(catName(x.cat))} · ${esc(x.region)}</span></div>
        <h3>${esc(x.title)}</h3>
        ${admin ? `<p class="muted">${ic('storefront')} ${esc(x.ownerName || '')}</p>` : ''}
        <p class="muted">${omr(x.price)} للشخص · ${x.seats} مقعد لكل موعد · <span dir="ltr">${(x.times || []).join(' ، ')}</span></p>
        ${x.reviewNote && x.status === 'rejected' ? `<p class="reason">${ic('chat-text')} ملاحظة الإدارة: ${esc(x.reviewNote)}</p>` : ''}
        ${admin ? `<details class="more"><summary>كل التفاصيل</summary>
          ${x.tagline ? `<p><b>${esc(x.tagline)}</b></p>` : ''}<p>${esc(x.desc)}</p>
          <dl class="facts">
            <div><dt>المدة</dt><dd>${esc(x.duration)}</dd></div><div><dt>المستوى</dt><dd>${esc(x.level)}</dd></div>
            <div class="wide"><dt>أيام التشغيل</dt><dd>${(x.days || []).map(d => WD[d]).join('، ')}</dd></div>
            <div class="wide"><dt>نقطة التجمع</dt><dd>${esc(x.meet)}</dd></div>
            ${tiers.length ? `<div class="wide"><dt>الباقات</dt><dd>${esc(x.tiers[0].name)} ${omr(x.price)}، ${tiers.map(t => `${esc(t.name)} ${omr(r3(t.mult * x.price))}`).join('، ')}</dd></div>` : ''}
            ${addons.length ? `<div class="wide"><dt>الإضافات</dt><dd>${addons.map(a => `${esc(a.name)} +${omr(a.price)}`).join('، ')}</dd></div>` : ''}
            ${(x.includes || []).length ? `<div class="wide"><dt>يشمل</dt><dd>${x.includes.map(esc).join('، ')}</dd></div>` : ''}
            ${x.family ? `<div class="wide"><dt>العائلات</dt><dd>الأطفال بنصف السعر</dd></div>` : ''}
          </dl>
          ${(x.gal || []).length ? `<div class="thumbs">${x.gal.map(g => `<img src="${g}" alt="">`).join('')}</div>` : ''}
        </details>` : ''}
        ${admin && x.status === 'pending' ? `<textarea class="dnote" rows="2" maxlength="300" placeholder="ملاحظة للشريك (مطلوبة عند الرفض)"></textarea>` : ''}
        <div class="acts">${acts}</div>
      </div></article>`;
  }

  /* ---------- محرّر التجربة ---------- */
  const blankExp = () => ({ _new: true, title: '', en: '', cat: 'hiking', region: partner?.region || 'مسقط', tagline: '', desc: '', price: '', seats: 10, family: false,
    baseName: 'التذكرة', pkgs: [], adds: [], times: ['08:00'], days: [0, 1, 2, 3, 4, 5, 6], duration: '', durH: '', level: 'سهل', season: 'طوال العام',
    meet: '', map: '', pick: false, highlights: [], includes: [], excludes: [], bring: [], cert: '', cover: '', gal: [] });
  function openEditor(id) {
    const x = id && myExps.find(e => e.id === id);
    ed = x ? { ...JSON.parse(JSON.stringify(x)), _new: false, baseName: x.tiers?.[0]?.name || 'التذكرة',
      pkgs: (x.tiers || []).slice(1).map(t => ({ name: t.name, desc: t.desc || '', price: r3(t.mult * x.price) })),
      adds: (x.addons || []).map(a => ({ name: a.name, price: a.price })), map: (x.coords || []).join(', ') } : blankExp();
    view = 'edit'; paintView(); scrollTo(0, 0);
  }
  function syncEd() {
    if (!ed || !$('#expForm')) return;
    const v = id => $('#' + id).value.trim();
    Object.assign(ed, { title: v('eTitle'), en: v('eEn'), cat: $('#eCat').value, region: $('#eRegion').value, tagline: v('eTag'), desc: v('eDesc'),
      price: v('ePrice'), seats: v('eSeats'), family: $('#eFamily').checked, baseName: v('eBase'),
      duration: v('eDur'), durH: v('eDurH'), level: $('#eLevel').value, season: v('eSeason'), meet: v('eMeet'), map: v('eMap'), pick: $('#ePick').checked,
      highlights: lines(v('eHigh')), includes: lines(v('eInc')), excludes: lines(v('eExc')), bring: lines(v('eBring')), cert: v('eCert'),
      times: $$('.eTime').map(i => i.value).filter(Boolean), days: $$('[data-day]').filter(i => i.checked).map(i => +i.dataset.day),
      pkgs: $$('.pkg-row').map(r => ({ name: $('.pn', r).value.trim(), desc: $('.pd', r).value.trim(), price: $('.pp', r).value })),
      adds: $$('.add-row').map(r => ({ name: $('.an', r).value.trim(), price: $('.ap', r).value })) });
  }
  function renderEditor() {
    const x = ed, sel = (id, opts, val) => `<select id="${id}">${opts.map(([k, t]) => `<option value="${esc(k)}" ${k === val ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    const ta = (id, label, arr, ph, hint = 'سطر لكل بند') => `<label>${label} <small>${hint}</small><textarea id="${id}" rows="3" placeholder="${ph}">${esc((arr || []).join('\n'))}</textarea></label>`;
    $('#main').innerHTML = `<form class="panel editor" id="expForm" novalidate>
      <div class="ph"><h2>${ic(x._new ? 'plus-circle' : 'pencil-simple', 'ph-duotone')} ${x._new ? 'تجربة جديدة' : 'تعديل: ' + esc(x.title)}</h2>${x._new ? '' : echip(x.status)}</div>
      ${x.status === 'rejected' && x.reviewNote ? `<p class="reason">${ic('chat-text')} ملاحظة الإدارة: ${esc(x.reviewNote)}</p>` : ''}

      <fieldset><legend>${ic('info')} الأساسيات</legend>
        <label>عنوان التجربة<input id="eTitle" maxlength="80" required value="${esc(x.title)}" placeholder="مثال: رحلة غروب في وادي بني خالد"></label>
        <div class="two"><label>الفئة${sel('eCat', CATS.map(c => [c.id, c.name]), x.cat)}</label><label>المحافظة${sel('eRegion', REGIONS.map(r => [r, r]), x.region)}</label></div>
        <label>وصف مختصر <small>يظهر تحت العنوان</small><input id="eTag" maxlength="140" value="${esc(x.tagline)}" placeholder="جملة واحدة تشد المسافر"></label>
        <label>الوصف الكامل<textarea id="eDesc" rows="5" maxlength="2500" placeholder="ماذا سيعيش المسافر؟ ما البرنامج؟">${esc(x.desc)}</textarea></label>
        <label>الاسم بالإنجليزية <small>اختياري</small><input id="eEn" dir="ltr" maxlength="80" value="${esc(x.en)}"></label>
      </fieldset>

      <fieldset><legend>${ic('coins')} السعر والمقاعد</legend>
        <div class="three"><label>السعر للشخص (ر.ع)<input id="ePrice" type="number" min="0.1" max="2000" step="0.1" dir="ltr" value="${esc(x.price)}"></label>
          <label>المقاعد لكل موعد<input id="eSeats" type="number" min="1" max="300" step="1" dir="ltr" value="${esc(x.seats)}"></label>
          <label>اسم الباقة الأساسية<input id="eBase" maxlength="60" value="${esc(x.baseName)}"></label></div>
        <label class="chk"><input type="checkbox" id="eFamily" ${x.family ? 'checked' : ''}> مناسبة للعائلات (الأطفال من 4 إلى 12 سنة بنصف السعر)</label>
        <div class="sub"><b>باقات إضافية</b> <small>اختياري، حتى 3 (مثل: خاصة، VIP)</small></div>
        <div id="pkgRows">${x.pkgs.map((pk, i) => `<div class="x-row pkg-row"><input class="pn" maxlength="60" placeholder="اسم الباقة" value="${esc(pk.name)}"><input class="pd" maxlength="120" placeholder="وصف قصير" value="${esc(pk.desc)}"><input class="pp" type="number" min="0.1" step="0.1" dir="ltr" placeholder="السعر" value="${esc(pk.price)}"><button type="button" class="icon" data-rm-pkg="${i}" aria-label="حذف">${ic('trash')}</button></div>`).join('')}</div>
        ${x.pkgs.length < 3 ? `<button type="button" class="btn ghost sm" data-add-pkg>${ic('plus')} باقة</button>` : ''}
        <div class="sub"><b>إضافات اختيارية</b> <small>حتى 6 (مثل: نقل من الفندق، مصوّر)</small></div>
        <div id="addRows">${x.adds.map((a, i) => `<div class="x-row add-row"><input class="an" maxlength="60" placeholder="اسم الإضافة" value="${esc(a.name)}"><input class="ap" type="number" min="0" step="0.1" dir="ltr" placeholder="السعر" value="${esc(a.price)}"><button type="button" class="icon" data-rm-add="${i}" aria-label="حذف">${ic('trash')}</button></div>`).join('')}</div>
        ${x.adds.length < 6 ? `<button type="button" class="btn ghost sm" data-add-add>${ic('plus')} إضافة</button>` : ''}
      </fieldset>

      <fieldset><legend>${ic('clock')} المواعيد والمدة</legend>
        <div class="sub"><b>مواعيد الانطلاق</b> <small>حتى 6 في اليوم</small></div>
        <div class="times">${x.times.map((t, i) => `<span class="time"><input class="eTime" type="time" dir="ltr" value="${esc(t)}">${x.times.length > 1 ? `<button type="button" class="icon" data-rm-time="${i}" aria-label="حذف">${ic('x')}</button>` : ''}</span>`).join('')}
          ${x.times.length < 6 ? `<button type="button" class="btn ghost sm" data-add-time>${ic('plus')} موعد</button>` : ''}</div>
        <div class="sub"><b>أيام التشغيل</b></div>
        <div class="days">${WD.map((d, i) => `<label class="day-chip"><input type="checkbox" data-day="${i}" ${x.days.includes(i) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</div>
        <div class="three"><label>المدة كما تظهر<input id="eDur" maxlength="40" value="${esc(x.duration)}" placeholder="مثال: 4 ساعات، ليلة واحدة"></label>
          <label>المدة بالساعات <small>للفلترة</small><input id="eDurH" type="number" min="0" max="240" step="0.5" dir="ltr" value="${esc(x.durH)}"></label>
          <label>المستوى${sel('eLevel', [['سهل', 'سهل'], ['متوسط', 'متوسط'], ['صعب', 'صعب']], x.level)}</label></div>
        <label>أفضل موسم<input id="eSeason" maxlength="60" value="${esc(x.season)}" placeholder="مثال: أكتوبر – أبريل"></label>
      </fieldset>

      <fieldset><legend>${ic('map-pin')} المكان</legend>
        <label>نقطة التجمع<input id="eMeet" maxlength="200" value="${esc(x.meet)}" placeholder="مثال: موقف بداية الوادي، الساعة 7:45 صباحاً"></label>
        <label>موقع نقطة التجمع <small>الصق رابط خرائط Google أو الإحداثيات؛ وإلا نستخدم مركز المحافظة</small><input id="eMap" dir="ltr" value="${esc(x.map)}" placeholder="https://maps.google.com/...  أو  22.95, 57.53"></label>
        <label class="chk"><input type="checkbox" id="ePick" ${x.pick ? 'checked' : ''}> يتوفر نقل للمسافرين</label>
      </fieldset>

      <fieldset><legend>${ic('list-checks')} التفاصيل</legend>
        ${ta('eHigh', 'أبرز ما في التجربة', x.highlights, 'سباحة في البرك الصافية')}
        <div class="two">${ta('eInc', 'يشمل السعر', x.includes, 'مرشد محلي')}${ta('eExc', 'لا يشمل', x.excludes, 'الوجبات')}</div>
        ${ta('eBring', 'ماذا يحضر المسافر', x.bring, 'حذاء مائي')}
        <label>متطلبات خاصة <small>اختياري</small><input id="eCert" maxlength="140" value="${esc(x.cert)}" placeholder="مثال: القدرة على السباحة"></label>
      </fieldset>

      <fieldset><legend>${ic('images')} الصور</legend>
        <p class="muted">صورة غلاف واضحة وأفقية، وحتى 3 صور إضافية. نصغّر الصور تلقائياً قبل رفعها.</p>
        <div class="thumbs big">
          ${x.cover ? `<figure class="cover"><img src="${x.cover}" alt="الغلاف"><figcaption>الغلاف</figcaption></figure>` : ''}
          <label class="add-img">${ic(x.cover ? 'arrows-clockwise' : 'image')}<span>${x.cover ? 'تغيير الغلاف' : 'صورة الغلاف'}</span><input type="file" accept="image/*" id="eCoverFile" hidden></label>
          ${x.gal.map((g, i) => `<figure><img src="${g}" alt=""><button type="button" class="icon" data-gal-rm="${i}" aria-label="حذف">${ic('trash')}</button></figure>`).join('')}
          ${x.gal.length < 3 ? `<label class="add-img">${ic('plus')}<span>صورة إضافية</span><input type="file" accept="image/*" id="eGalFile" multiple hidden></label>` : ''}
        </div>
      </fieldset>

      <p class="err" id="edErr" role="alert"></p>
      <div class="acts end">
        <button type="button" class="btn ghost" data-ed-cancel>${ic('x')} إلغاء</button>
        <button type="submit" class="btn sun" id="edSave">${ic(x._new || x.status === 'rejected' ? 'paper-plane-tilt' : 'floppy-disk')} ${x._new ? 'إرسال للمراجعة' : x.status === 'rejected' ? 'حفظ وإعادة الإرسال' : 'حفظ التعديلات'}</button>
      </div>
    </form>`;
  }
  /* تصغير الصورة في المتصفح قبل الحفظ (تُخزَّن داخل مستند التجربة) */
  function shrink(file, max, q) {
    return new Promise((ok, no) => {
      const im = new Image(), url = URL.createObjectURL(file);
      im.onload = () => {
        const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas');
        c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', q));
      };
      im.onerror = () => { URL.revokeObjectURL(url); no(new Error('image')); };
      im.src = url;
    });
  }
  async function fitImage(file, limit) {
    for (const [max, q] of [[1280, 0.74], [1100, 0.66], [900, 0.6], [720, 0.55]]) { const d = await shrink(file, max, q); if (d.length <= limit) return d; }
    throw new Error('too-big');
  }
  function parseCoords(v) {
    const m = String(v || '').match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/) || String(v || '').match(/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/);
    if (!m) return null;
    const lat = +m[1], lng = +m[2];
    return lat > 16 && lat < 27 && lng > 51 && lng < 60.5 ? [Math.round(lat * 1e4) / 1e4, Math.round(lng * 1e4) / 1e4] : null; // داخل عُمان فقط
  }
  function buildDoc() {
    const x = ed, miss = [];
    const price = r3(parseFloat(x.price)), seats = parseInt(x.seats, 10), durH = Math.max(0, Math.min(240, parseFloat(x.durH) || 0));
    const pk = x.pkgs.filter(q => q.name), ad = x.adds.filter(a => a.name);
    if (x.title.length < 3) miss.push('عنوان التجربة');
    if (x.desc.length < 20) miss.push('الوصف الكامل (20 حرفاً على الأقل)');
    if (!(price > 0 && price <= 2000)) miss.push('السعر للشخص');
    if (!(seats >= 1 && seats <= 300)) miss.push('المقاعد لكل موعد');
    if (!x.times.length) miss.push('موعد انطلاق واحد على الأقل');
    if (!x.days.length) miss.push('يوم تشغيل واحد على الأقل');
    if (!x.duration) miss.push('المدة');
    if (x.meet.length < 3) miss.push('نقطة التجمع');
    if (!x.cover) miss.push('صورة الغلاف');
    if (pk.some(q => !(parseFloat(q.price) > 0))) miss.push('سعر كل باقة إضافية');
    if (ad.some(a => !(parseFloat(a.price) >= 0))) miss.push('سعر كل إضافة');
    if (x.map && !parseCoords(x.map)) miss.push('موقع صحيح داخل عُمان (أو اترك الحقل فارغاً)');
    if (miss.length) return { miss };
    const cut = (arr, n, len) => arr.slice(0, n).map(t => t.slice(0, len));
    const doc = {
      cat: x.cat, title: x.title.slice(0, 80), en: x.en.slice(0, 80), region: x.region, duration: x.duration.slice(0, 40), durH, price, seats,
      level: x.level, season: (x.season || 'طوال العام').slice(0, 60), tagline: x.tagline.slice(0, 140), desc: x.desc.slice(0, 2500),
      highlights: cut(x.highlights, 10, 140), includes: cut(x.includes, 12, 100), excludes: cut(x.excludes, 12, 100), bring: cut(x.bring, 10, 100),
      meet: x.meet.slice(0, 200), times: [...new Set(x.times)].sort().slice(0, 6), days: [...new Set(x.days)].sort(), coords: parseCoords(x.map) || GOVC[x.region],
      family: !!x.family, pick: !!x.pick, cert: x.cert.slice(0, 140),
      tiers: [{ id: 'std', name: (x.baseName || 'التذكرة').slice(0, 60), desc: '', mult: 1 },
        ...pk.slice(0, 3).map((q, i) => ({ id: 't' + (i + 1), name: q.name.slice(0, 60), desc: q.desc.slice(0, 120), mult: Math.round(parseFloat(q.price) / price * 10000) / 10000 }))],
      addons: ad.slice(0, 6).map((a, i) => ({ id: 'a' + (i + 1), name: a.name.slice(0, 60), price: r3(parseFloat(a.price)) })),
      cover: x.cover, gal: x.gal.slice(0, 3), ownerName: (partner?.name || prov?.name || 'شريك').slice(0, 80)
    };
    if (JSON.stringify(doc).length > 950000) return { miss: ['صور أصغر (المجموع كبير جداً، احذف صورة إضافية)'] };
    return { doc };
  }
  async function saveExp() {
    syncEd();
    const { doc, miss } = buildDoc(), err = $('#edErr');
    if (miss) { err.textContent = 'أكمل ما يلي: ' + miss.join('، '); err.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    const btn = $('#edSave'); btn.disabled = true; err.textContent = '';
    try {
      if (ed._new) {
        const id = 'p-' + rid();
        await db().collection('experiences').doc(id).set({ id, ownerUid: user.uid, status: 'pending', approved: false, reviewNote: '', ...doc, createdAt: TS(), updatedAt: TS() });
        mailHook({ type: 'review', kind: 'exp', id });
        toast('أُرسلت التجربة للمراجعة، وسنخبرك بالبريد عند نشرها', 'paper-plane-tilt');
      } else {
        const resubmit = ed.status === 'rejected';
        await db().collection('experiences').doc(ed.id).update({ ...doc, ...(resubmit ? { status: 'pending' } : {}), updatedAt: TS() });
        if (resubmit) mailHook({ type: 'review', kind: 'exp', id: ed.id });
        toast(resubmit ? 'أُعيدت التجربة للمراجعة' : ed.status === 'published' ? 'حُفظت التعديلات وظهرت للمسافرين' : 'حُفظت التعديلات', 'check-circle');
      }
      ed = null; view = 'exps'; paintView(); scrollTo(0, 0);
    } catch (e) {
      console.warn(e); btn.disabled = false;
      err.textContent = e?.code === 'permission-denied' ? 'رُفض الحفظ. تحقق من الحقول، أو أن حسابك ما زال مفعّلاً' : 'تعذّر الحفظ، تحقق من الاتصال ثم حاول مرة أخرى';
    }
  }
  async function setExpStatus(id, status) {
    try {
      await db().collection('experiences').doc(id).update({ status, updatedAt: TS() });
      if (status === 'pending') mailHook({ type: 'review', kind: 'exp', id });
      toast({ hidden: 'أُخفيت التجربة عن المسافرين', published: 'عادت التجربة للظهور', pending: 'أُرسلت التجربة للمراجعة' }[status] || 'تم', 'check-circle');
    } catch (e) { console.warn(e); toast('تعذّر التحديث', 'warning-circle'); }
  }

  /* ---------- المراجعة (صاحب المنصة) ---------- */
/* ---------- تقويم المواعيد: يغلق المزوّد يوماً أو موعداً فلا يُقبل عليه حجز جديد ----------
     الإغلاق علامة closed في مستند الموعد نفسه (slots)، وقواعد الأمان ترفض أي حجز على موعد مغلق */
  const cal = { exp: '', month: '', day: '', slots: {}, key: '', unsub: null, busy: false, others: [] };
  const expName = x => (L10N.en && x.en) || x.title || x.id;
  function calExps() {
    if (!prov) return [];
    const base = typeof EXPERIENCES !== 'undefined' ? EXPERIENCES : [];
    const L = prov.all ? [...base, ...cal.others] : prov.partner ? [] : (prov.exps || []).map(byId).filter(Boolean);
    myExps.filter(x => x.status === 'published').forEach(x => { if (!L.some(e => e.id === x.id)) L.push(x); });
    return L.filter((x, i) => L.findIndex(y => y.id === x.id) === i && (x.times || []).length);
  }
  const sidOf = (e, d, t) => `${e.id}_${d}_${t.replace(':', '')}`;
  const capOf = e => e.seats | 0;
  function watchCal(e) {
    const key = e.id + '|' + cal.month; if (cal.key === key) return;
    cal.unsub?.(); cal.key = key; cal.slots = {};
    const FP = firebase.firestore.FieldPath.documentId();
    cal.unsub = db().collection('slots').where(FP, '>=', `${e.id}_${cal.month}-01`).where(FP, '<', `${e.id}_${cal.month}-32`).onSnapshot(sn => {
      cal.slots = {}; sn.docs.forEach(d => { cal.slots[d.id] = d.data(); });
      if (view === 'cal') renderCal();
    }, err => console.warn('calendar', err));
  }
  function dayInfo(e, d) {
    const days = Array.isArray(e.days) && e.days.length ? e.days : [0, 1, 2, 3, 4, 5, 6];
    const off = !days.includes(new Date(d + 'T12:00').getDay());
    const sl = e.times.map(t => cal.slots[sidOf(e, d, t)] || {});
    const closed = sl.filter(x => x.closed === true).length, taken = sl.reduce((n, x) => n + (x.taken | 0), 0);
    return { off, past: d < today(), closed, all: closed === e.times.length, taken };
  }
  function renderCal() {
    const L = calExps();
    if (!L.length) { $('#main').innerHTML = `<section class="panel"><div class="empty">${ic('calendar-x', 'ph-duotone')}<h3>لا توجد تجارب منشورة لإدارة مواعيدها</h3></div></section>`; return; }
    if (!L.some(e => e.id === cal.exp)) { cal.exp = L[0].id; cal.day = ''; }
    const e = L.find(x => x.id === cal.exp), now = today().slice(0, 7);
    if (!cal.month || cal.month < now) cal.month = now;
    watchCal(e);
    const [y, m] = cal.month.split('-').map(Number), first = new Date(y, m - 1, 1), nDays = new Date(y, m, 0).getDate();
    const lastMonth = iso(new Date(new Date().getFullYear(), new Date().getMonth() + 11, 1)).slice(0, 7);
    const heads = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(LOC, { weekday: 'short' }));
    let cells = '<span class="cal-pad"></span>'.repeat(first.getDay());
    for (let i = 1; i <= nDays; i++) {
      const d = `${cal.month}-${String(i).padStart(2, '0')}`, f = dayInfo(e, d);
      const st = f.past ? 'past' : f.off ? 'off' : f.all ? 'closed' : f.closed ? 'part' : 'open';
      const lab = { past: '', off: 'لا تعمل', closed: 'مغلق', part: 'مغلق جزئياً', open: '' }[st];
      cells += `<button type="button" class="cal-day ${st}${d === cal.day ? ' sel' : ''}" data-cal-day="${d}" ${f.past || f.off ? 'disabled' : ''} aria-label="${nice(d)}${lab ? ' · ' + lab : ''}">
        <b>${i}</b>${lab ? `<small>${lab}</small>` : ''}${f.taken ? `<em>${ic('user', 'ph-fill')}${f.taken}</em>` : ''}</button>`;
    }
    $('#main').innerHTML = `<section class="panel">
      <div class="ph"><h2>${ic('calendar-dots', 'ph-duotone')} تقويم المواعيد</h2>
        <select class="inp sel" id="calExp" aria-label="التجربة">${L.map(x => `<option value="${esc(x.id)}" ${x.id === e.id ? 'selected' : ''}>${esc(expName(x))}</option>`).join('')}</select></div>
      <p class="muted">أغلق يوماً أو موعداً لا تستطيع تقديم التجربة فيه، فلا يُقبل عليه أي حجز جديد. الحجوزات القائمة تبقى كما هي.</p>
      <div class="cal-nav">
        <button class="btn ghost sm" data-cal-month="-1" ${cal.month <= now ? 'disabled' : ''} aria-label="الشهر السابق">${ic('caret-right')}</button>
        <b>${first.toLocaleDateString(LOC, { month: 'long', year: 'numeric' })}</b>
        <button class="btn ghost sm" data-cal-month="1" ${cal.month >= lastMonth ? 'disabled' : ''} aria-label="الشهر التالي">${ic('caret-left')}</button>
      </div>
      <div class="cal-grid">${heads.map(h => `<span class="cal-h">${h}</span>`).join('')}${cells}</div>
      <div class="cal-key"><span><i class="k open"></i> متاح</span><span><i class="k part"></i> مغلق جزئياً</span><span><i class="k closed"></i> مغلق</span><span><i class="k off"></i> لا تعمل</span></div>
      ${cal.day ? dayPanel(e, cal.day) : `<p class="muted cal-hint">${ic('hand-pointing')} اختر يوماً لإغلاق مواعيده أو فتحها.</p>`}
    </section>`;
  }
  function dayPanel(e, d) {
    const f = dayInfo(e, d), cap = capOf(e);
    const rows = e.times.map(t => {
      const x = cal.slots[sidOf(e, d, t)] || {}, c = x.closed === true, n = x.taken | 0;
      return `<div class="cal-slot ${c ? 'closed' : ''}"><b dir="ltr">${esc(t)}</b>
        <span>${n} / ${cap} محجوز${c ? ` · <strong>مغلق</strong>` : ''}${c && n ? `<small class="warn">${ic('warning')} عليه حجوزات قائمة لم تُلغَ</small>` : ''}</span>
        <button class="btn ${c ? 'ghost' : 'bad'} sm" data-cal-slot="${esc(t)}|${c ? 'open' : 'close'}" ${cal.busy ? 'disabled' : ''}>${ic(c ? 'lock-open' : 'lock')} ${c ? 'فتح' : 'إغلاق'}</button></div>`;
    }).join('');
    return `<div class="cal-panel"><div class="ph"><h3>${esc(nice(d))}</h3>
      <button class="btn ${f.all ? 'ghost' : 'bad'} sm" data-cal-all="${f.all ? 'open' : 'close'}" ${cal.busy ? 'disabled' : ''}>${ic(f.all ? 'lock-open' : 'lock')} ${f.all ? 'فتح اليوم كاملاً' : 'إغلاق اليوم كاملاً'}</button></div>
      ${rows}</div>`;
  }
  async function setClosed(e, d, times, closed) {
    cal.busy = true; renderCal();
    try {
      for (const t of times) {
        const ref = db().collection('slots').doc(sidOf(e, d, t));
        await db().runTransaction(async tx => {
          const s = await tx.get(ref);
          if (s.exists) { if ((s.data().closed === true) !== closed) tx.update(ref, { closed }); }
          else if (closed) tx.set(ref, { expId: e.id, date: d, time: t, taken: 0, last: '', closed: true });
        });
      }
      toast(closed ? 'أُغلق الموعد ولن يُقبل عليه حجز جديد' : 'فُتح الموعد للحجز', closed ? 'lock' : 'lock-open');
    } catch (err) {
      console.warn(err);
      toast(err?.code === 'permission-denied' ? 'لا تملك صلاحية إدارة مواعيد هذه التجربة' : 'تعذّر الحفظ، تحقق من الاتصال وحاول مرة أخرى', 'warning-circle');
    } finally { cal.busy = false; if (view === 'cal') renderCal(); }
  }

  function watchReview() {
    const on = (q, k) => unsubRev.push(q.onSnapshot(sn => {
      rev[k] = sn.docs.map(d => d.data()).sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
      if (view === 'review') renderReview(); paintRevN();
    }, e => console.warn('review ' + k, e)));
    on(db().collection('partners').where('status', '==', 'pending'), 'partners');
    on(db().collection('experiences').where('status', '==', 'pending'), 'exps');
    on(db().collection('experiences').where('status', '==', 'published'), 'live');
    on(db().collection('partners').where('status', '==', 'approved'), 'active');
    on(db().collection('reviews').orderBy('createdAt', 'desc').limit(50), 'reviews');
  }
  function paintRevN() { const n = rev.partners.length + rev.exps.length, el = $('#revN'); if (el) { el.hidden = !n; el.textContent = n; } }
  /* آخر 50 تقييماً: صاحب المنصة يحذف المسيء أو المخالف */
  const reviewRow = r => `<div class="rvrow"><div><b>${'★'.repeat(r.stars || 0)}<span class="off">${'★'.repeat(5 - (r.stars || 0))}</span></b> · ${esc(findExp(r.expId)?.title || r.expId)}
      <small class="muted">${esc(r.name || '')} · ${esc(r.tripDate || '')} · EOM-${esc(r.id)}</small>${r.text ? `<p>${esc(r.text)}</p>` : ''}</div>
      <button class="btn ghost sm bad" data-rvdel="${esc(r.id)}">${ic('trash')} ${rvArm === r.id ? 'اضغط للتأكيد' : 'حذف'}</button></div>`;
  let rvArm = '';
  function partnerCard(pa) {
    const btn = (st, icon, t, cls) => `<button class="btn ${cls} sm" data-decide="partner|${pa.uid}|${st}">${ic(icon)} ${t}</button>`;
    return `<article class="rcard">
      <div class="ec-t">${echip(pa.status)}<span class="muted">${esc(pa.region || '')}</span></div>
      <h3>${esc(pa.name)}</h3>
      <dl class="facts">
        <div><dt>المسؤول</dt><dd>${esc(pa.contact)}</dd></div><div><dt>الجوال</dt><dd dir="ltr">${esc(pa.phone)}</dd></div>
        <div class="wide"><dt>البريد</dt><dd dir="ltr">${esc(pa.email)}</dd></div>
        <div><dt>السجل التجاري</dt><dd dir="ltr">${esc(pa.cr || '—')}</dd></div><div><dt>الترخيص السياحي</dt><dd dir="ltr">${esc(pa.license || '—')}</dd></div>
        ${pa.about ? `<div class="wide"><dt>نبذة</dt><dd>${esc(pa.about)}</dd></div>` : ''}
      </dl>
      <textarea class="dnote" rows="2" maxlength="300" placeholder="${pa.status === 'approved' ? 'سبب الإيقاف (يصل للشريك)' : 'ملاحظة للشريك (مطلوبة عند الرفض)'}"></textarea>
      <div class="acts">${pa.status === 'approved' ? btn('suspended', 'prohibit', 'إيقاف الحساب', 'bad') : btn('approved', 'check', 'قبول وتفعيل', 'sun') + btn('rejected', 'x', 'رفض مع ملاحظة', 'ghost')}</div>
    </article>`;
  }
  function renderReview() {
    const sec = (icon, title, list, html, empty) => `<section class="panel"><h2>${ic(icon, 'ph-duotone')} ${title} <span class="cnt">${list.length}</span></h2>${list.length ? html : `<p class="muted">${empty}</p>`}</section>`;
    const open = document.activeElement?.classList.contains('dnote') ? null : 1; // لا نعيد الرسم أثناء كتابة ملاحظة
    if (!open && $('#main .dnote')) return;
    $('#main').innerHTML =
      sec('storefront', 'طلبات انضمام الشركاء', rev.partners, `<div class="rcards">${rev.partners.map(partnerCard).join('')}</div>`, 'لا توجد طلبات جديدة.') +
      sec('compass', 'تجارب بانتظار المراجعة', rev.exps, `<div class="ecards">${rev.exps.map(x => expCard(x, true)).join('')}</div>`, 'لا توجد تجارب بانتظار المراجعة.') +
      sec('check-circle', 'تجارب الشركاء المنشورة', rev.live, `<div class="ecards">${rev.live.map(x => expCard(x, true)).join('')}</div>`, 'لم تُنشر تجارب شركاء بعد.') +
      sec('users-three', 'الشركاء المفعّلون', rev.active, `<div class="rcards">${rev.active.map(partnerCard).join('')}</div>`, 'لا يوجد شركاء مفعّلون بعد.') +
      sec('star', 'التقييمات الحقيقية', rev.reviews, `<div class="rvlist">${rev.reviews.map(reviewRow).join('')}</div>`, 'لا توجد تقييمات.');
  }
  async function decide(kind, id, status, note) {
    if ((status === 'rejected' || status === 'suspended') && !note) { toast('اكتب ملاحظة توضّح السبب للشريك', 'chat-text'); return; }
    try {
      if (kind === 'partner') await db().collection('partners').doc(id).update({ status, note: note || '', updatedAt: TS() });
      else {
        const x = findExp(id);
        await db().collection('experiences').doc(id).update({ status, approved: status === 'published' ? true : status === 'rejected' ? false : x?.approved === true, reviewNote: note || '', updatedAt: TS() });
      }
      if (status !== 'hidden') mailHook({ type: 'decision', kind, id });
      toast({ approved: 'فُعِّل حساب الشريك، وأبلغناه بالبريد', rejected: 'أُرسلت ملاحظتك للشريك', suspended: 'أُوقف الحساب', published: 'نُشرت التجربة على الموقع', hidden: 'أُخفيت التجربة' }[status] || 'تم', 'check-circle');
    } catch (e) { console.warn(e); toast('تعذّر الحفظ', 'warning-circle'); }
  }

  /* ---------- أحداث الشركاء ---------- */
  document.addEventListener('click', async ev => {
    const t = ev.target, q = sel => t.closest(sel);
    const rvd = q('[data-rvdel]');
    if (rvd && isAdm) {
      const id = rvd.dataset.rvdel;
      if (rvArm !== id) { rvArm = id; renderReview(); setTimeout(() => { if (rvArm === id) { rvArm = ''; if (view === 'review') renderReview(); } }, 4000); return; }
      rvArm = '';
      try { await db().collection('reviews').doc(id).delete(); toast('حُذف التقييم', 'trash'); } catch (e) { console.warn(e); toast('تعذّر حذف التقييم', 'warning-circle'); }
      return;
    }
    if (q('[data-recheck]')) { try { await user.reload(); await user.getIdToken(true); } catch {} return enter(); }
    if (q('[data-apply-edit]')) return renderApply();
    const v = q('[data-view]');
    if (v) {
      if (view === 'edit' && v.dataset.view !== 'exps' && !confirm((window.T || (s => s))('ستفقد التعديلات غير المحفوظة. هل تريد المتابعة؟'))) return;
      if (view === 'edit' && v.dataset.view === 'exps') return;
      closeDrawer(); view = v.dataset.view; ed = null; paintView(); return;
    }
    const cd = q('[data-cal-day]'); if (cd) { cal.day = cal.day === cd.dataset.calDay ? '' : cd.dataset.calDay; return renderCal(); }
    const cm = q('[data-cal-month]'); if (cm) { const [y, m] = cal.month.split('-').map(Number); cal.month = iso(new Date(y, m - 1 + +cm.dataset.calMonth, 1)).slice(0, 7); cal.day = ''; return renderCal(); }
    const cs = q('[data-cal-slot]'), ca = q('[data-cal-all]');
    if ((cs || ca) && !cal.busy) {
      const e = calExps().find(x => x.id === cal.exp); if (!e || !cal.day) return;
      if (cs) { const [t, act] = cs.dataset.calSlot.split('|'); return setClosed(e, cal.day, [t], act === 'close'); }
      return setClosed(e, cal.day, e.times, ca.dataset.calAll === 'close');
    }
    if (q('[data-new-exp]')) return openEditor();
    const ee = q('[data-edit-exp]'); if (ee) return openEditor(ee.dataset.editExp);
    const es = q('[data-exp-status]'); if (es) { const [id, st] = es.dataset.expStatus.split('|'); return setExpStatus(id, st); }
    if (q('[data-ed-cancel]')) { ed = null; view = 'exps'; return paintView(); }
    const dc = q('[data-decide]');
    if (dc) { const [kind, id, st] = dc.dataset.decide.split('|'); const note = dc.closest('.rcard, .ecard')?.querySelector('.dnote')?.value.trim() || ''; dc.disabled = true; await decide(kind, id, st, note); dc.disabled = false; return; }
    if (!ed) return;
    const edit = fn => { syncEd(); fn(); renderEditor(); };
    if (q('[data-add-time]')) return edit(() => ed.times.push(ed.times.at(-1) ? '' : '08:00'));
    const rt = q('[data-rm-time]'); if (rt) return edit(() => ed.times.splice(+rt.dataset.rmTime, 1));
    if (q('[data-add-pkg]')) return edit(() => ed.pkgs.push({ name: '', desc: '', price: '' }));
    const rp = q('[data-rm-pkg]'); if (rp) return edit(() => ed.pkgs.splice(+rp.dataset.rmPkg, 1));
    if (q('[data-add-add]')) return edit(() => ed.adds.push({ name: '', price: '' }));
    const ra = q('[data-rm-add]'); if (ra) return edit(() => ed.adds.splice(+ra.dataset.rmAdd, 1));
    const rg = q('[data-gal-rm]'); if (rg) return edit(() => ed.gal.splice(+rg.dataset.galRm, 1));
  });
  document.addEventListener('change', async ev => {
    const t = ev.target;
    if (t.id === 'calExp') { cal.exp = t.value; cal.day = ''; return renderCal(); }
    if (!ed || !(t.id === 'eCoverFile' || t.id === 'eGalFile') || !t.files?.length) return;
    syncEd();
    const files = [...t.files].filter(f => f.type.startsWith('image/'));
    toast('جارٍ تجهيز الصور…', 'image');
    try {
      if (t.id === 'eCoverFile') ed.cover = await fitImage(files[0], 280000);
      else for (const f of files.slice(0, 3 - ed.gal.length)) ed.gal.push(await fitImage(f, 200000));
      toast('أُضيفت الصورة', 'check-circle');
    } catch { toast('تعذّر قراءة الصورة. جرّب صورة JPG أو PNG أخرى', 'warning-circle'); }
    renderEditor();
  });

  /* ---------- الأحداث ---------- */
  document.addEventListener('submit', async ev => {
    const f = ev.target; ev.preventDefault();
    if (f.id === 'loginForm') {
      const em = $('#lEmail').value.trim(), pw = $('#lPass').value;
      if (!em || !pw) return ($('.err').textContent = 'اكتب البريد وكلمة المرور');
      if (signup && pw.length < 8) return ($('.err').textContent = 'كلمة المرور 8 أحرف على الأقل');
      f.querySelector('button').disabled = true;
      if (signup) firebase.auth().createUserWithEmailAndPassword(em, pw).then(c => c.user.sendEmailVerification().catch(() => {})).catch(e => renderLogin(authMsg(e)));
      else firebase.auth().signInWithEmailAndPassword(em, pw).catch(e => renderLogin(authMsg(e)));
    }
    if (f.id === 'checkinForm') checkin($('#ciCode').value);
    if (f.id === 'applyForm') submitApply();
    if (f.id === 'expForm') saveExp();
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
    if (t.closest('[data-signout]')) { unsub?.(); unsubMine?.(); unsubRev.forEach(f => f()); firebase.auth().signOut(); return; }
    if (t.closest('[data-swap]')) { signup = !signup; const em = $('#lEmail').value; renderLogin(); $('#lEmail').value = em; return; }
    if (t.closest('[data-verify]')) { user.sendEmailVerification().then(() => toast('أرسلنا رابط التأكيد إلى بريدك', 'envelope-simple')).catch(() => toast('تعذّر الإرسال الآن', 'warning-circle')); return; }
    if (t.closest('[data-export]')) return exportCsv();
    if (t.closest('[data-bell]')) return toggleBell();
    if (t.closest('[data-notify-on]')) return askPermission();
    if (t.closest('[data-read-all]')) { N.items = []; saveN(); paintBell(); paintList(); return; }
    if (t.closest('[data-sound]')) { N.sound = t.closest('[data-sound]').checked; saveN(); if (N.sound) { unlockAudio(); setTimeout(chime, 50); } paintBell(); return; }
    if (t.closest('.bp-item')) toggleBell(false);
    else if ($('#bellPop') && !$('#bellPop').hidden && !t.closest('.bell-wrap')) toggleBell(false);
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
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') { if ($('#bellPop') && !$('#bellPop').hidden) toggleBell(false); else if ($('#scan')) stopScan(); else if (sel) closeDrawer(); } });
  setInterval(() => { if ($('#kpis')) { paintKpis(); paintChart(); } }, 60000); // تغيّر «اليوم» عند منتصف الليل

  /* ---------- البدء ---------- */
  (async () => {
    if (!FBCFG || !ALLOWED) return shell(`<p class="muted">لوحة المزوّد تعمل على الموقع المنشور فقط:</p><a class="btn sun" href="https://khalifa-1h.github.io/provider.html">${ic('arrow-square-out')} افتح لوحة المزوّد</a>`);
    try { await loadFB(); } catch { return shell(`<p class="err">تعذّر الاتصال. تحقق من الإنترنت ثم حدّث الصفحة.</p>`); }
    firebase.auth().onAuthStateChanged(u => { user = u && !u.isAnonymous ? u : null; enter(); });
  })();
}
