/* =========================================================
   MAZAR OMAN — منطق التطبيق v2
   ========================================================= */
{
  'use strict';

  /* ---------- أدوات ---------- */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const L10N = window.EOM_I18N || { en: false, locale: 'ar-OM-u-nu-latn' };
  const EN = L10N.en, LOC = L10N.locale;
  L10N.applyData?.(); // في الوضع الإنجليزي: محتوى التجارب بالإنجليزية قبل أول عرض
  const T = window.T || (s => s);
  const fmt = n => (Math.round(n * 1000) / 1000).toLocaleString(LOC, { maximumFractionDigits: 3 });
  const omr = n => EN ? `${fmt(n)} OMR` : `${fmt(n)} ر.ع`;
  /* الصور محلية بصيغة WebP بحجمين: name.webp (1600px) و name-sm.webp (640px)، وتُحمَّل تدريجياً */
  const local = k => !/^(data:|https?:)/.test(k || '');
  const src = (k, sm) => local(k) ? `assets/img/${k}${sm ? '-sm' : ''}.webp` : k;
  const img = (key, fb, alt, extra = '', sizes = '(max-width: 760px) 94vw, 460px') =>
    `<img src="${src(key, true)}"${local(key) ? ` srcset="${src(key, true)} 640w, ${src(key)} 1600w" sizes="${sizes}"` : ''} alt="${esc(alt)}" loading="lazy" decoding="async" ${extra} onerror="if(!this.dataset.f){this.dataset.f=1;this.removeAttribute('srcset');this.src='${src(fb || 'hero', true)}'}">`;
  const thumb = k => `<img class="cthumb" src="${src(k, true)}" alt="" loading="lazy" decoding="async">`;
  // أيقونات خطّية رفيعة موحّدة؛ التعبئة للنجوم والقلب فقط
  // أيقونات خطّية رفيعة موحّدة؛ التعبئة للنجوم والقلب فقط
  const ic = (n, v) => `<i class="${v === 'ph-fill' && /^(star|heart)/.test(n) ? 'ph-fill' : 'ph-light'} ph-${n}" aria-hidden="true"></i>`;
  const wm = () => '';
  const byId = id => EXPERIENCES.find(e => e.id === id) || PSEEN[id];
  const catName = id => CATEGORIES.find(c => c.id === id)?.name || '';
  const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const DAYS = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => iso(new Date());
  const parse = s => new Date(s + 'T12:00');
  const nice = (s, o = { weekday: 'long', day: 'numeric', month: 'long' }) => parse(s).toLocaleDateString(LOC, o);
  const hash = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const flags = e => FLAGS[e.id] || e.flags || {};
  const rate = e => e.reviews ? `${ic('star', 'ph-fill')} ${e.rating}` : `${ic('sparkle', 'ph-fill')} جديد`;

  /* ---------- الحالة (تحفظ في متصفح الزائر فقط) ---------- */
  const KEY = 'exploreom.v1';
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { saved = {}; }
  const state = Object.assign({ bookings: [], favs: [], bonus: 0, recent: [], reviews: {}, traveler: {} }, saved);
  state.bookings.forEach(b => { b.adults ??= b.guests || 1; b.kids ??= 0; b.tier ??= 'std'; b.addons ??= []; });
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* التخزين غير متاح */ } try { cloudSave(); } catch { /* قبل تهيئة السحابة */ } };

  /* ---------- تجارب الشركاء: يضيفها المزوّدون من لوحتهم وتظهر هنا بعد موافقة الإدارة ---------- */
  const PKEY = 'exploreom.partners.v1';
  const PSEEN = {}; // كل تجربة شريك رأيناها، لتبقى تذاكرها تعمل حتى لو أُخفيت التجربة لاحقاً
  const GOV = { 'مسقط': [23.59, 58.41], 'ظفار': [17.02, 54.09], 'مسندم': [26.18, 56.25], 'البريمي': [24.25, 55.79], 'الداخلية': [22.93, 57.53],
    'شمال الباطنة': [24.35, 56.71], 'جنوب الباطنة': [23.68, 57.88], 'جنوب الشرقية': [22.57, 59.52], 'شمال الشرقية': [22.68, 58.53], 'الظاهرة': [23.23, 56.52], 'الوسطى': [19.65, 57.7] };
  const PFIELDS = ['id', 'ownerUid', 'ownerName', 'cat', 'title', 'en', 'region', 'duration', 'durH', 'price', 'seats', 'level', 'season', 'tagline', 'desc',
    'highlights', 'includes', 'excludes', 'bring', 'meet', 'times', 'days', 'coords', 'family', 'pick', 'cert', 'tiers', 'addons', 'cover'];
  const strs = a => (Array.isArray(a) ? a : []).map(x => String(x ?? '').trim()).filter(Boolean);
  function partnerExp(d) {
    const tiers = (d.tiers || []).filter(t => t && t.name).map((t, i) => ({ id: String(t.id || 't' + i), name: String(t.name), desc: String(t.desc || ''), mult: Number(t.mult) > 0 ? Number(t.mult) : 1 }));
    const days = (d.days || []).map(Number).filter(n => n >= 0 && n <= 6);
    return {
      id: d.id, partner: true, ownerUid: d.ownerUid || '', ownerName: d.ownerName || '', cat: d.cat, title: (EN && d.en) || d.title || '', en: EN ? (d.en ? d.title || '' : '') : d.en || '', arTitle: d.title || '', region: d.region || '',
      duration: d.duration || '', price: Number(d.price) || 0, rating: 0, reviews: 0, seats: Math.max(1, Number(d.seats) | 0),
      img: d.cover || CAT_IMG[d.cat] || 'hero', fb: CAT_IMG[d.cat] || 'hero', gal: [],
      coords: Array.isArray(d.coords) && d.coords.length === 2 && d.coords.every(Number.isFinite) ? d.coords : (GOV[d.region] || [23.59, 58.41]),
      level: d.level || 'سهل', season: d.season || 'طوال العام', tagline: d.tagline || '', desc: d.desc || '',
      highlights: strs(d.highlights), includes: strs(d.includes), excludes: strs(d.excludes), bring: strs(d.bring), meet: d.meet || '',
      times: strs(d.times).length ? strs(d.times) : ['08:00'], days: days.length ? days : [0, 1, 2, 3, 4, 5, 6],
      flags: { family: !!d.family, pick: !!d.pick, durH: Number(d.durH) || 0, cert: d.cert || '' },
      tiers: tiers.length ? tiers : [{ id: 'std', name: 'التذكرة', desc: '', mult: 1 }],
      addons: (d.addons || []).filter(a => a && a.name && Number(a.price) >= 0).map((a, i) => ({ id: String(a.id || 'a' + i), name: String(a.name), price: Number(a.price), icon: 'plus-circle' })),
      raw: d
    };
  }
  /* نضع قائمة التجارب المنشورة مكان السابقة، ونحفظ نسخة لفتح الموقع بسرعة وبدون إنترنت */
  function setPartners(docs) {
    for (let i = EXPERIENCES.length - 1; i >= 0; i--) if (EXPERIENCES[i].partner) EXPERIENCES.splice(i, 1);
    docs.forEach(d => { if (!d || !/^p-[a-z0-9]{8}$/.test(d.id) || !CAT_IMG[d.cat]) return; const e = partnerExp(d); PSEEN[e.id] = e; EXPERIENCES.push(e); });
    const keep = new Set([...EXPERIENCES.filter(e => e.partner).map(e => e.id), ...state.bookings.map(b => b.expId)]);
    const seen = {}; keep.forEach(id => { if (PSEEN[id]) seen[id] = PSEEN[id].raw; });
    try { localStorage.setItem(PKEY, JSON.stringify({ live: EXPERIENCES.filter(e => e.partner).map(e => e.id), seen })); } catch { /* المساحة ممتلئة */ }
  }
  try {
    const c = JSON.parse(localStorage.getItem(PKEY) || '{}');
    Object.values(c.seen || {}).forEach(d => { if (d?.id) PSEEN[d.id] = partnerExp(d); });
    (c.live || []).forEach(id => PSEEN[id] && EXPERIENCES.push(PSEEN[id]));
  } catch { /* نسخة تالفة */ }

  /* قراءة Firestore عبر REST: أخف بكثير من تحميل مكتبة Firebase لكل زائر */
  const FSCFG = (window.EXPLORE_OM_CONFIG || {}).firebase || {};
  const FS_ON = !!(FSCFG.apiKey && ((window.EXPLORE_OM_CONFIG || {}).cloudOrigins || []).includes(location.origin));
  const FS_URL = `https://firestore.googleapis.com/v1/projects/${FSCFG.projectId}/databases/(default)/documents`;
  /* كل قراءة REST تحمل رمز App Check (انظر appcheck.js) */
  const fsHeaders = (h = {}) => window.EOM_APPCHECK ? EOM_APPCHECK.headers(h) : Promise.resolve(h);
  function fsVal(v) {
    if (!v) return null;
    if ('stringValue' in v) return v.stringValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return v.doubleValue;
    if ('booleanValue' in v) return v.booleanValue;
    if ('timestampValue' in v) return v.timestampValue;
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(fsVal);
    if ('mapValue' in v) { const o = {}; Object.entries(v.mapValue.fields || {}).forEach(([k, x]) => { o[k] = fsVal(x); }); return o; }
    return null;
  }
  async function fetchPartners() {
    if (!FS_ON) return;
    const body = { structuredQuery: { from: [{ collectionId: 'experiences' }],
      where: { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'published' } } },
      select: { fields: PFIELDS.map(fieldPath => ({ fieldPath })) }, limit: 300 } };
    const r = await fetch(`${FS_URL}:runQuery?key=${FSCFG.apiKey}`, { method: 'POST', headers: await fsHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(body) });
    if (!r.ok) throw new Error('partners ' + r.status);
    const docs = (await r.json()).filter(x => x.document).map(x => fsVal({ mapValue: { fields: x.document.fields } }));
    const sig = () => EXPERIENCES.filter(e => e.partner).map(e => JSON.stringify(e.raw)).join('|');
    const before = sig();
    setPartners(docs);
    applyRevs();
    if (sig() !== before) { renderServices(); syncHomeCategories(); refresh(); }
  }
  /* الصور الإضافية لا تُحمَّل مع القائمة؛ نجلبها عند فتح التجربة */
  async function loadGal(e) {
    if (!FS_ON || e._gal) return; e._gal = true;
    try {
      const r = await fetch(`${FS_URL}/experiences/${e.id}?key=${FSCFG.apiKey}&mask.fieldPaths=gal`, { headers: await fsHeaders() }); if (!r.ok) return;
      e.gal = strs(fsVal((await r.json()).fields?.gal || null)).filter(x => x.startsWith('data:image/')).slice(0, 4);
      const g = $('#sheetCard .gal'); if (e.gal.length && cur === e && g) g.outerHTML = galHTML(e);
    } catch { e._gal = false; }
  }
  /* ---------- التقييمات الحقيقية ----------
     reviews/{bookingId}: يكتبه صاحب الحجز فقط بعد بدء يوم رحلته (قواعد الأمان تتحقق من الحجز).
     متوسط التجربة يُحسب من هذه التقييمات؛ وإن لم يوجد تقييم حقيقي تبقى الأرقام التجريبية للتجارب المدمجة. */
  const REVS = {}; // معرّف التجربة ← قائمة التقييمات (الأحدث أولاً)
  let revsAt = 0;
  function applyRevs() {
    EXPERIENCES.forEach(e => {
      if (!e._sample) e._sample = { rating: e.rating, reviews: e.reviews };
      const list = REVS[e.id] || [];
      e.realRev = list.length > 0;
      e.rating = e.realRev ? Math.round(list.reduce((a, r) => a + r.stars, 0) / list.length * 10) / 10 : e._sample.rating;
      e.reviews = e.realRev ? list.length : e._sample.reviews;
    });
  }
  async function fetchReviews(force) {
    if (!FS_ON || (!force && Date.now() - revsAt < 60000)) return;
    revsAt = Date.now();
    const body = { structuredQuery: { from: [{ collectionId: 'reviews' }], orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }], limit: 1000 } };
    try {
      const r = await fetch(`${FS_URL}:runQuery?key=${FSCFG.apiKey}`, { method: 'POST', headers: await fsHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(body) });
      if (!r.ok) throw new Error('reviews ' + r.status);
      const docs = (await r.json()).filter(x => x.document).map(x => fsVal({ mapValue: { fields: x.document.fields } }));
      const before = JSON.stringify(REVS);
      Object.keys(REVS).forEach(k => delete REVS[k]);
      docs.forEach(d => { if (d.expId && d.stars >= 1) (REVS[d.expId] ||= []).push(d); });
      if (JSON.stringify(REVS) === before) return;
      applyRevs(); refresh();
      if (cur && $('#revBox') && !$('#rvForm')?.contains(document.activeElement)) $('#revBox').innerHTML = revBoxHTML(cur);
    } catch (e) { revsAt = 0; console.warn('reviews', e); }
  }
  const galHTML = e => { const gal = [e.img, ...(e.gal || [])]; return `<div class="gal ${gal.length < 2 ? 'one' : ''}">${gal.slice(0, 3).map((g, i) => img(g, e.fb, `${e.title} ${i + 1}`, i ? '' : 'fetchpriority="high"', i ? '(max-width: 760px) 1px, 380px' : '(max-width: 760px) 100vw, 780px')).join('')}</div>`; };

  const blankF = () => ({ max: 0, dur: '', level: '', family: false, region: '' });
  const ui = {
    cat: 'all', q: '', date: '', guests: 2, sort: 'popular', view: 'grid', month: new Date().getMonth() + 1,
    f: blankF(), fOpen: false, trailQ: '', trailD: '', gov: 'الكل', mapSel: null,
  };

  /* ---------- الأسعار والنقاط ---------- */
  const SEASON_CATS = ['camping', 'hiking'], SEASON_RATE = 0.15, ROUTE_RATE = 0.10, PTS = 10, KID = 0.5;
  const seasonal = e => !e.partner && SEASON_CATS.includes(e.cat); // أسعار الشركاء كما يحددونها، بدون خصم الموسم
  const unit = e => seasonal(e) ? e.price * (1 - SEASON_RATE) : e.price;
  const addonsOf = e => e.addons || ADDONS[e.cat] || [];
  const tiersOf = e => e.tiers || TIERS[e.cat] || [{ id: 'std', name: 'تذكرة', desc: '', mult: 1 }];
  const points = () => Math.round(state.bookings.reduce((s, b) => s + (b.status === 'unseated' ? 0 : b.total), 0) * PTS) + state.bonus;
  const levelIdx = p => LEVELS.reduce((k, l, i) => (p >= l.min ? i : k), 0);
  const booked = (id, date) => state.bookings.filter(b => b.expId === id && (!date || b.date === date)).reduce((s, b) => s + b.adults + b.kids, 0);
  /* ---------- عدّاد المقاعد الحقيقي ----------
     في السحابة: لكل تجربة وتاريخ وموعد مستند slots/{exp}_{date}_{hhmm} فيه عدد المقاعد المحجوزة (taken).
     قواعد الأمان ترفض أي حجز يتجاوز السعة، وتفرض تحديث العدّاد مع كل حجز أو إلغاء في العملية نفسها. */
  const SLOTS = {}; // معرّف الموعد ← المقاعد المحجوزة
  const CLOSED = new Set(); // مواعيد أغلقها المزوّد (closed: true في مستند الموعد)
  const putSlot = (sid, taken, closed) => { if (closed) CLOSED.add(sid); else CLOSED.delete(sid); SLOTS[sid] = closed ? 1e9 : taken; };
  const slotId = (expId, date, time) => `${expId}_${date}_${String(time).replace(':', '')}`;
  const pax = b => (b.adults | 0) + (b.kids | 0);
  const slotLeft = (e, date, time) => Math.max(0, e.seats - (SLOTS[slotId(e.id, date, time)] || 0));
  const isClosed = (e, date, time) => CLOSED.has(slotId(e.id, date, time));
  const slotRef = sid => `projects/${FSCFG.projectId}/databases/(default)/documents/slots/${sid}`;
  async function fsSlots(where) {
    const r = await fetch(`${FS_URL}:runQuery?key=${FSCFG.apiKey}`, { method: 'POST', headers: await fsHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'slots' }], where, select: { fields: [{ fieldPath: 'taken' }, { fieldPath: 'closed' }] }, limit: 1000 } }) });
    if (!r.ok) throw new Error('slots ' + r.status);
    (await r.json()).forEach(x => { if (x.document) putSlot(x.document.name.split('/').pop(), Number(fsVal(x.document.fields?.taken)) || 0, x.document.fields?.closed?.booleanValue === true); });
  }
  const slotsAt = {};
  /* مواعيد تجربة واحدة من اليوم فصاعداً (نطاق على معرّف المستند، فلا يحتاج فهرساً مركّباً) */
  function loadSlots(e, force) {
    if (!FS_ON) return Promise.resolve();
    const from = today(), key = e.id + from;
    if (!force && Date.now() - (slotsAt[key] || 0) < 30000) return Promise.resolve();
    slotsAt[key] = Date.now();
    const f = (op, sid) => ({ fieldFilter: { field: { fieldPath: '__name__' }, op, value: { referenceValue: slotRef(sid) } } });
    return fsSlots({ compositeFilter: { op: 'AND', filters: [f('GREATER_THAN_OR_EQUAL', `${e.id}_${from}`), f('LESS_THAN', `${e.id}_9`)] } })
      .catch(err => { delete slotsAt[key]; console.warn(err); });
  }
  /* كل المواعيد في تاريخ واحد: لتصفية نتائج البحث حسب التاريخ وعدد الضيوف */
  function loadDateSlots(date) {
    if (!FS_ON || !date) return Promise.resolve();
    if (Date.now() - (slotsAt['@' + date] || 0) < 30000) return Promise.resolve();
    slotsAt['@' + date] = Date.now();
    return fsSlots({ fieldFilter: { field: { fieldPath: 'date' }, op: 'EQUAL', value: { stringValue: date } } })
      .catch(err => { delete slotsAt['@' + date]; console.warn(err); });
  }
  const seatsOn = (e, date, time) => {
    if (e.partner && !e.days.includes(parse(date).getDay())) return 0;
    if (FS_ON) return Math.max(0, ...(time ? [time] : e.times).map(t => slotLeft(e, date, t)));
    // بدون سحابة (نسخة العرض): إشغال تجريبي ثابت + حجوزات هذا الجهاز
    if (e.partner) return Math.max(0, e.seats - booked(e.id, date));
    const h = hash(e.id + date);
    if (e.seats < 20 && h % 9 === 0) return 0; // يوم ممتلئ (بيانات تجريبية)
    return Math.max(0, e.seats - (h % Math.max(2, Math.floor(e.seats / 2))) - booked(e.id, date));
  };

  function calc(e, b, code) {
    const t = tiersOf(e).find(x => x.id === b.tier) || tiersOf(e)[0];
    const base = e.price * t.mult;
    const people = base * b.adults + base * KID * b.kids;
    const addons = addonsOf(e).filter(a => b.addons.includes(a.id)).reduce((s, a) => s + a.price, 0);
    const season = seasonal(e) ? people * SEASON_RATE : 0;
    const lvl = levelIdx(points());
    const perk = (people + addons - season) * PERKS[lvl];
    const after = people + addons - season - perk;
    const P = code && PROMOS[code];
    const promo = P ? (P.type === 'pct' ? after * P.v : Math.min(P.v, after)) : 0;
    return { t, base, people, addons, season, perk, lvl, promo, total: Math.max(0, after - promo) };
  }

  /* =========================================================
     البطل والبحث
     ========================================================= */
  const HERO = [
    { k: 'hero', c: 'هضبة جبل شمس — الداخلية' }, { k: 'h-wahiba', c: 'رمال الشرقية' }, { k: 'h-sur', c: 'صناعة السفن التقليدية — صور' }, { k: 'h-musandam', c: 'خلجان مسندم' }, { k: 'banikhalid', c: 'وادي بني خالد — شمال الشرقية' }, { k: 'misfat', c: 'مسفاة العبريين — الداخلية' }, { k: 'nizwa', c: 'قلعة نزوى — الداخلية' },
  ];
  function initHero() {
    $('#heroSlides').innerHTML = HERO.map(h => `<div style="background-image:url('${src(h.k)}')"></div>`).join('');
    const slides = $$('#heroSlides div');
    let i = 0;
    const show = () => {
      slides.forEach((s, j) => s.classList.toggle('on', j === i));
      $('#heroCaption').innerHTML = `${ic('map-pin', 'ph-fill')} ${HERO[i].c}`;
      i = (i + 1) % slides.length;
    };
    show(); setInterval(show, 7000);

    const expCount = $('[data-count-exps]'); if (expCount) expCount.dataset.count = EXPERIENCES.length; // عدد التجارب الفعلي
    $$('[data-count]').forEach(el => {
      const target = +el.dataset.count; let n = 0;
      const step = () => { n = Math.min(target, n + Math.ceil(target / 28)); el.textContent = n; if (n < target) requestAnimationFrame(step); };
      setTimeout(step, 500);
    });

    $('#svcTabs').innerHTML = CATEGORIES.map(c => `<button type="button" class="svc-tab ${c.id === ui.cat ? 'on' : ''}" data-svc="${c.id}" role="tab">${thumb(CAT_IMG[c.id])}<span>${c.id === 'all' ? 'كل التجارب' : c.name}</span></button>`).join('');
    $('#sDate').min = today();
  }

  /* اقتراحات البحث */
  let sugIdx = -1;
  function suggest(q) {
    const box = $('#suggest');
    q = q.trim();
    if (!q) { box.classList.remove('open'); return; }
    const L = q.toLowerCase();
    const exps = EXPERIENCES.filter(e => (e.title + e.en + (e.arTitle || '') + e.region + catName(e.cat)).toLowerCase().includes(L)).slice(0, 5);
    const regions = [...new Set(EXPERIENCES.map(e => e.region))].filter(r => r.includes(q)).slice(0, 3);
    const trails = Object.entries(TRAILS).flatMap(([g, a]) => a.map(s => [s.split('|')[0], g])).filter(([n]) => n.toLowerCase().includes(L)).slice(0, 4);
    let h = '';
    if (exps.length) h += `<div class="s-head">تجارب</div>` + exps.map(e => `<button type="button" data-open="${e.id}"><span class="s-ico">${img(e.img, e.fb, '')}</span><span><b>${esc(e.title)}</b><small>${catName(e.cat)} · ${e.region}</small></span></button>`).join('');
    if (regions.length) h += `<div class="s-head">محافظات</div>` + regions.map(r => `<button type="button" data-region="${esc(r)}"><span class="s-ico">${ic('map-pin', 'ph-duotone')}</span><span><b>${esc(r)}</b><small>كل التجارب في ${esc(r)}</small></span></button>`).join('');
    if (trails.length) h += `<div class="s-head">مسارات هايكنج</div>` + trails.map(([n, g]) => `<button type="button" data-trail="${esc(n)}"><span class="s-ico">${trailImg(n, g) ? `<img src="${src(trailImg(n, g), true)}" alt="" loading="lazy">` : ic('path')}</span><span><b>${esc(n)}</b><small>${esc(g)}</small></span></button>`).join('');
    box.innerHTML = h || `<div class="s-head">لا نتائج لـ "${esc(q)}"</div>`;
    box.classList.add('open'); sugIdx = -1;
  }

  /* =========================================================
     الخدمات والتصنيفات
     ========================================================= */
  function renderServices() {
    $('#services').innerHTML = CATEGORIES.filter(c => c.id !== 'all').map(c => {
      const list = EXPERIENCES.filter(e => e.cat === c.id);
      const from = Math.min(...list.map(unit));
      return `<button class="svc ${ui.cat === c.id ? 'on' : ''}" data-svc="${c.id}">
        ${img(CAT_IMG[c.id], 'hero', '', 'class="photo"', '(max-width: 760px) 50vw, 33vw')}
        <b>${c.name}</b><small>${CAT_DESC[c.id]} · ${list.length} تجارب</small>
        <span class="from">ابتداءً من ${omr(from)} ${ic('arrow-left')}</span>
      </button>`;
    }).join('');
  }

  function renderChips() {
    $$('.svc-tab').forEach(b => b.classList.toggle('on', b.dataset.svc === ui.cat));
    $$('.svc').forEach(b => b.classList.toggle('on', b.dataset.svc === ui.cat));
  }

  /* ---------- الفلاتر ---------- */
  const maxPrice = Math.ceil(Math.max(...EXPERIENCES.map(unit)));
  const fCount = () => [ui.f.max && ui.f.max < maxPrice, ui.f.dur, ui.f.level, ui.f.family, ui.f.region].filter(Boolean).length;
  function renderFilterPanel() {
    let p = $('#fpanel');
    if (!ui.fOpen) { p?.remove(); return; }
    if (!p) { $('#filterbar').insertAdjacentHTML('afterend', '<div class="fpanel" id="fpanel"></div>'); p = $('#fpanel'); }
    const regions = [...new Set(EXPERIENCES.map(e => e.region))];
    const opt = (k, v, label, i) => `<button class="opt ${ui.f[k] === v ? 'on' : ''}" data-f="${k}" data-v="${esc(v)}">${i ? ic(i) : ''}${label}</button>`;
    p.innerHTML = `
      <div><h4>أقصى سعر للشخص</h4><div class="range"><input type="range" id="fMax" min="2" max="${maxPrice}" value="${ui.f.max || maxPrice}" aria-label="أقصى سعر"><b id="fMaxV">${omr(ui.f.max || maxPrice)}</b></div></div>
      <div><h4>المدة</h4><div class="opts">${opt('dur', 'short', 'حتى 3 ساعات', 'clock')}${opt('dur', 'half', 'نصف يوم', 'sun')}${opt('dur', 'long', 'يوم أو ليلة', 'moon-stars')}</div></div>
      <div><h4>المستوى</h4><div class="opts">${opt('level', 'سهل', 'سهل')}${opt('level', 'متوسط', 'متوسط')}${opt('level', 'صعب', 'صعب ومتقدم')}${opt('level', 'للجميع', 'للجميع')}</div></div>
      <div><h4>أخرى</h4><div class="opts"><button class="opt ${ui.f.family ? 'on' : ''}" data-f="family">${ic('baby')} مناسب للعائلات</button></div></div>
      <div style="grid-column:1/-1"><h4>المحافظة</h4><div class="opts">${opt('region', '', 'الكل')}${regions.map(r => opt('region', r, r)).join('')}</div></div>
      <div class="f-foot"><button class="btn btn-ghost btn-sm" id="fReset">${ic('arrow-counter-clockwise')} إعادة الضبط</button><button class="btn btn-primary btn-sm" id="fApply">عرض ${filtered().length} تجربة</button></div>`;
  }

  function filtered() {
    const q = ui.q.trim().toLowerCase();
    const list = EXPERIENCES.filter(e => {
      const F = flags(e), d = F.durH || 3;
      if (ui.cat !== 'all' && e.cat !== ui.cat) return false;
      if (q && !(e.title + e.en + (e.arTitle || '') + e.region + T(e.region) + e.desc + catName(e.cat)).toLowerCase().includes(q)) return false;
      if (ui.f.region && e.region !== ui.f.region) return false;
      if (ui.f.max && unit(e) > ui.f.max) return false;
      if (ui.f.dur === 'short' && d > 3) return false;
      if (ui.f.dur === 'half' && (d <= 3 || d > 7)) return false;
      if (ui.f.dur === 'long' && d <= 7) return false;
      if (ui.f.level && !(ui.f.level === 'صعب' ? /صعب|متقدم/.test(e.level) : e.level.includes(ui.f.level))) return false;
      if (ui.f.family && !F.family) return false;
      if (ui.date && seatsOn(e, ui.date) < ui.guests) return false;
      return true;
    });
    const S = {
      popular: (a, b) => b.reviews - a.reviews, rating: (a, b) => b.rating - a.rating || b.reviews - a.reviews,
      priceAsc: (a, b) => unit(a) - unit(b), priceDesc: (a, b) => unit(b) - unit(a),
      duration: (a, b) => (flags(a).durH || 3) - (flags(b).durH || 3),
    };
    return list.sort(S[ui.sort] || S.popular);
  }

  /* ---------- البطاقات ---------- */
  function card(e, i) {
    const left = ui.date ? seatsOn(e, ui.date) : FS_ON ? Infinity : e.seats - booked(e.id);
    const F = flags(e);
    const fav = state.favs.includes(e.id);
    const ribbon = e.partner ? `${ic('sparkle', 'ph-fill')} جديد على المنصة` : e.reviews > 800 ? `${ic('fire', 'ph-fill')} الأكثر حجزاً` : e.rating >= 4.9 ? `${ic('crown', 'ph-fill')} اختيار المسافرين` : F.family ? `${ic('baby', 'ph-fill')} للعائلات` : '';
    const imgs = [e.img, ...(e.gal || [])];
    return `<article class="card" data-id="${e.id}" style="animation-delay:${Math.min(i, 8) * 45}ms" tabindex="0" aria-label="${esc(e.title)}">
      <div class="card-media">
        <div class="slides">${imgs.map(k => img(k, e.fb, e.title)).join('')}</div>
        ${imgs.length > 1 ? `<div class="dots">${imgs.map((_, j) => `<span class="${j ? '' : 'on'}"></span>`).join('')}</div>` : ''}
        ${ribbon ? `<span class="ribbon">${ribbon}</span>` : ''}
        <button class="fav ${fav ? 'on' : ''}" data-fav="${e.id}" aria-label="${fav ? 'إزالة من' : 'أضف إلى'} المفضلة">${ic('heart', fav ? 'ph-fill' : 'ph')}</button>
        ${left <= 5 ? `<span class="urgency">${ic('lightning', 'ph-fill')} تبقّى ${Math.max(left, 0)} مقاعد</span>` : ''}
      </div>
      <div class="card-body">
        <div class="card-top"><span class="cat">${ic(CAT_ICON[e.cat], 'ph-duotone')} ${catName(e.cat)} · ${e.region}</span><span class="rating">${rate(e)}${e.reviews ? ` <small>(${e.reviews})</small>` : ''}</span></div>
        <h3>${esc(e.title)}</h3>
        <div class="meta"><span>${ic('clock')} ${e.duration}</span><span>${ic('gauge')} ${e.level}</span></div>
        <div class="perks"><span class="perk">${ic('shield-check')} إلغاء مجاني</span>${F.pick ? `<span class="perk blue">${ic('jeep')} نقل متاح</span>` : `<span class="perk blue">${ic('lightning')} تأكيد فوري</span>`}</div>
        <div class="price-row"><span class="price">${omr(unit(e))} <small>/ للشخص</small></span>${seasonal(e) ? `<s>${omr(e.price)}</s>` : ''}</div>
      </div>
    </article>`;
  }

  function renderGrid() {
    const list = filtered();
    $('#grid').innerHTML = list.length ? list.map(card).join('')
      : `<div class="empty">${ic('binoculars', 'ph-duotone')}<h3>لا توجد تجارب بهذه المعايير</h3><p>جرّب تغيير الفلاتر أو التاريخ.</p><button class="btn btn-outline" data-clear>مسح كل الفلاتر</button></div>`;
    const bits = [`${list.length} تجربة`];
    if (ui.q) bits.push(`تطابق "${esc(ui.q)}"`);
    if (ui.date) bits.push(`متاحة ${nice(ui.date, { day: 'numeric', month: 'long' })} لـ ${ui.guests} أشخاص`);
    $('#resultNote').innerHTML = bits.join(' · ') + (ui.cat !== 'all' || ui.q || ui.date || fCount() ? ` · <button class="linkbtn" data-clear>مسح الفلاتر</button>` : '');
    $('#expTitle').textContent = ui.cat === 'all' ? 'اختر مغامرتك القادمة' : `تجارب ${catName(ui.cat)} في عُمان`;
    const n = fCount(); $('#filterCount').hidden = !n; $('#filterCount').textContent = n;
    if (ui.view === 'map') renderMap(list);
  }

  /* =========================================================
     خريطة عُمان
     ========================================================= */
  const K = 10, LON0 = 51.6, LAT0 = 26.7;
  const P = (lon, lat) => [((lon - LON0) * K).toFixed(2), ((LAT0 - lat) * K).toFixed(2)];
  const path = pts => 'M' + pts.map(([a, b]) => P(a, b).join(' ')).join('L') + 'Z';
  const mapBase = () => `
    <path class="land" d="${path(OMAN_SHAPE)}"/><path class="land" d="${path(MUSANDAM_SHAPE)}"/>
    <ellipse class="land" cx="${P(58.8, 20.45)[0]}" cy="${P(58.8, 20.45)[1]}" rx="1.4" ry="3.4" transform="rotate(20 ${P(58.8, 20.45).join(' ')})"/>
    ${CITIES.map(([n, lo, la]) => { const [x, y] = P(lo, la); return `<circle class="city-dot" cx="${x}" cy="${y}" r=".45"/><text class="city" x="${x}" y="${(+y + 2.4).toFixed(2)}" text-anchor="middle">${n}</text>`; }).join('')}`;

  const omanBounds = [[16.55, 51.75], [26.45, 60.05]];
  const mapService = 'https://services.arcgisonline.com/ArcGIS/rest/services/';
  let terrainMap, mapMarkers, mapPointsKey;

  function initTerrainMap(canvas) {
    canvas.innerHTML = '<div id="terrainSurface" dir="ltr" aria-label="خريطة تضاريس عُمان"></div><p class="terrain-status" role="status" hidden>تعذّر تحميل طبقة الخريطة. جرّب الطبقة الأخرى أو افتح خريطة عُمان. <a href="https://www.openstreetmap.org/#map=6/21.3/56.5" target="_blank" rel="noopener noreferrer">فتح الخريطة ↗</a></p>';
    terrainMap = L.map('terrainSurface', { scrollWheelZoom: false, minZoom: 4 });
    const layers = {};
    for (const [label, service, credit] of [
      ['التضاريس', 'World_Topo_Map', 'Esri, HERE, Garmin, USGS'],
      ['الأقمار الصناعية', 'World_Imagery', 'Esri, Vantor, Earthstar Geographics, GIS User Community']
    ]) {
      layers[label] = L.tileLayer(mapService + service + '/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 17, maxZoom: 19, attribution: credit })
        .on('tileerror', () => { canvas.querySelector('.terrain-status').hidden = false; })
        .on('tileload', () => { canvas.querySelector('.terrain-status').hidden = true; });
    }
    layers['التضاريس'].addTo(terrainMap);
    L.control.layers(layers, null, {collapsed: false, position: 'topright'}).addTo(terrainMap);
    mapMarkers = L.layerGroup().addTo(terrainMap);
  }

  function renderMap(list) {
    const canvas = $('#mapCanvas');
    const places = list.filter(e => Array.isArray(e.coords) && e.coords.length === 2 && e.coords.every(Number.isFinite));
    $('#mapSide').innerHTML = list.map(e => `<button type="button" class="mrow ${ui.mapSel === e.id ? 'on' : ''}" data-mrow="${esc(e.id)}">${img(e.img, e.fb, e.title)}<span><b>${esc(e.title)}</b><small>${catName(e.cat)} · ${e.region}</small><small>${rate(e)} · ${e.duration}</small><span class="price">${omr(unit(e))}</span></span></button>`).join('')
      || '<div class="empty">لا توجد تجارب.</div>';

    if (!window.L) {
      canvas.innerHTML = '<div class="terrain-unavailable"><p>خريطة التضاريس غير متاحة حاليًا.</p><a class="btn btn-outline" href="https://www.openstreetmap.org/#map=6/21.3/56.5" target="_blank" rel="noopener noreferrer">فتح خريطة عُمان ↗</a></div>';
      return;
    }
    if (!terrainMap) initTerrainMap(canvas);
    terrainMap.invalidateSize({pan: false});
    const key = JSON.stringify(places.map(e => [e.id, e.coords]));
    if (key !== mapPointsKey) {
      terrainMap.fitBounds(places.length ? places.map(e => e.coords) : omanBounds, { padding: [35, 35], maxZoom: 11 });
      mapPointsKey = key;
    }
    mapMarkers.clearLayers();
    for (const e of places) {
      const popup = document.createElement('button');
      popup.type = 'button';
      popup.className = 'terrain-detail';
      popup.textContent = e.title + ' · ' + omr(unit(e));
      popup.addEventListener('click', () => openDetail(e.id));
      L.marker(e.coords, {
        title: e.title,
        icon: L.divIcon({className: 'terrain-price', html: esc(omr(unit(e))), iconSize: [88,34], iconAnchor: [44,34], popupAnchor: [0,-34]})
      }).addTo(mapMarkers).bindPopup(popup).on('popupopen', () => {
        ui.mapSel = e.id;
        $$('[data-mrow]').forEach(row => row.classList.toggle('on', row.dataset.mrow === e.id));
      });
    }
  }

  function setView(v) {
    ui.view = v;
    $$('[data-view]').forEach(b => {
      const active = b.dataset.view === v;
      b.classList.toggle('on', active);
      b.setAttribute('aria-pressed', String(active));
    });
    $('#grid').hidden = v !== 'grid';
    $('#mapView').hidden = v !== 'map';
    renderGrid();
  }

  /* =========================================================
     سكك: شوهدت مؤخراً + الموسم
     ========================================================= */
  // n: أي صورة من معرض التجربة تُعرض (حتى لا تتكرر صورة الشبكة في الشرائط)، بدونه الصورة الرئيسية؛ وإن لم توجد فبطاقة نظيفة
  const mini = (e, i, tag = '', n) => { const p = n == null ? e.img : (e.gal || []).filter(g => !String(g).startsWith('data:'))[n]; return `<div class="mini${p ? '' : ' mini-none'}" data-open="${e.id}" style="animation-delay:${i * 50}ms">${p ? img(p, e.fb, e.title) : `<span class="mini-mark">${ic(CAT_ICON[e.cat] || 'compass')}</span>`}${wm(CAT_WM[e.cat])}${tag}<div><b>${esc(e.title)}</b><small>${catName(e.cat)} · من ${omr(unit(e))}</small></div></div>`; };
  function renderRecent() {
    const list = state.recent.map(byId).filter(Boolean);
    $('#recentSec').hidden = !list.length;
    $('#recentRail').innerHTML = list.map((e, i) => mini(e, i, '', -1)).join('');
  }
  function renderSeason() {
    const nowM = new Date().getMonth() + 1;
    $('#monthName').textContent = MONTHS[ui.month - 1];
    $('#months').innerHTML = MONTHS.map((m, i) => `<button data-m="${i + 1}" class="${ui.month === i + 1 ? 'on' : ''} ${nowM === i + 1 ? 'now' : ''}">${m}</button>`).join('');
    const all12 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    const list = EXPERIENCES.filter(e => (SEASONS[e.id] || all12).includes(ui.month))
      .sort((a, b) => (SEASONS[a.id] || all12).length - (SEASONS[b.id] || all12).length || b.rating - a.rating).slice(0, 10);
    $('#seasonRow').innerHTML = list.map((e, i) => mini(e, i, (SEASONS[e.id] || all12).length <= 7 ? `<span class="tagx">${ic('sun', 'ph-fill')} موسمه الآن</span>` : '', -1)).join('');
  }

  /* =========================================================
     المسارات
     ========================================================= */
  function renderRoutes() {
    $('#routesWrap').innerHTML = ROUTES.map(r => {
      const stops = r.stops.map(byId);
      const full = stops.reduce((s, e) => s + unit(e), 0);
      const price = full * (1 - ROUTE_RATE);
      return `<article class="route">
        <div class="route-cover">${img(r.img, 'hero', r.title)}<h3>${r.title}</h3><span class="save">وفّر ${omr(full - price)}</span></div>
        <div class="route-body">
          <p>${r.desc}</p>
          <ol class="stops">${stops.map(e => `<li data-open="${e.id}"><span class="num">${ic(CAT_ICON[e.cat], 'ph-duotone')}</span><div><b>${esc(e.title)}</b><small>${e.duration}</small></div></li>`).join('')}</ol>
          <div class="route-stats"><div><b>${r.days}</b><span>المدة</span></div><div><b>${stops.length}</b><span>محطات</span></div><div><b>${omr(price)}</b><span>للشخص</span></div></div>
          <button class="btn btn-primary btn-block" data-route="${r.id}">${wm('path')}${ic('path')} احجز المسار كاملاً</button>
        </div>
      </article>`;
    }).join('');
  }

  /* =========================================================
     دليل الهايكنج
     ========================================================= */
  const diffCls = d => d.includes('شديد') ? 'd-xhard' : d.includes('صعب') ? 'd-hard' : d.includes('متوسط') ? 'd-mid' : 'd-easy';
  const diffIco = d => d.includes('شديد') || d.includes('صعب') ? 'mountains' : d.includes('متوسط') ? 'person-simple-hike' : 'plant';
  function renderTrails() {
    const q = ui.trailQ.trim().toLowerCase(), D = ui.trailD;
    const match = ([n, , d], g) => (!q || n.toLowerCase().includes(q) || g.includes(q)) &&
      (!D || (D === 'صعب' ? d.includes('صعب') : D === 'سهل' ? d.startsWith('سهل') : d.includes(D)));
    const rowsOf = g => TRAILS[g].map(s => s.split('|')).filter(r => match(r, g));
    const govs = Object.keys(TRAILS);
    const total = govs.reduce((s, g) => s + rowsOf(g).length, 0);
    $('#govTabs').innerHTML = [`<button data-gov="الكل" class="${ui.gov === 'الكل' ? 'on' : ''}">الكل<span>${total}</span></button>`]
      .concat(govs.map(g => `<button data-gov="${g}" class="${ui.gov === g ? 'on' : ''}">${g}<span>${rowsOf(g).length}</span></button>`)).join('');
    const rows = (ui.gov === 'الكل' ? govs : [ui.gov]).flatMap(g => rowsOf(g).map(r => [...r, g]));
    $('#trailsWrap').innerHTML = rows.length ? rows.map(([n, km, d, g], i) => `
      <div class="trail" style="animation-delay:${Math.min(i, 12) * 25}ms">${wm(diffIco(d))}
        ${trailImg(n, g) ? `<img class="t-ph" src="${src(trailImg(n, g), true)}" alt="${esc(n)}" loading="lazy" decoding="async">` : `<span class="t-ph t-none ${diffCls(d)}" aria-hidden="true">${esc(g.replace(/^ال/, '').charAt(0))}</span>`}
        <b>${esc(n)}</b>
        <button class="btn btn-outline btn-sm guide-btn" data-guide="${esc(n)}">${ic('user-circle-check')} مرشد</button>
        <div class="t-meta"><span>${ic('map-pin')} ${g}</span><span>${ic('ruler')} ${km}</span><span class="diff ${diffCls(d)}">${d}</span></div>
      </div>`).join('') : `<div class="empty">${ic('path', 'ph-duotone')}<p>لا توجد مسارات مطابقة.</p></div>`;
  }

  /* =========================================================
     جواز المستكشف
     ========================================================= */
  const FIVE = ['camping', 'diving', 'hiking', 'museums', 'events'];
  function earned() {
    const cats = new Set(state.bookings.map(b => byId(b.expId)?.cat));
    const regions = new Set(state.bookings.map(b => byId(b.expId)?.region));
    const out = FIVE.filter(c => cats.has(c));
    if (state.bookings.some(b => b.route)) out.push('route');
    if (regions.size >= 3) out.push('regions3');
    if (FIVE.every(c => cats.has(c))) out.push('all5');
    return out;
  }
  const BADGE_ICO = { camping: 'tent', diving: 'fish', hiking: 'mountains', museums: 'bank', events: 'ticket', route: 'path', regions3: 'map-trifold', all5: 'crown' };
  const LVL_ICO = ['compass', 'backpack', 'waves', 'mountains', 'crown'];
  function renderPassport() {
    const p = points(), li = levelIdx(p), next = LEVELS[li + 1];
    $('#points').textContent = p.toLocaleString(LOC);
    $('#levelName').textContent = LEVELS[li].name;
    $('#avatarLvl').textContent = li + 1;
    const pct = next ? ((p - LEVELS[li].min) / (next.min - LEVELS[li].min)) * 100 : 100;
    requestAnimationFrame(() => { $('#progressBar').style.width = pct + '%'; });
    $('#nextLevel').textContent = next ? `تبقّى ${(next.min - p).toLocaleString(LOC)} نقطة للوصول إلى "${next.name}"` : 'وصلت إلى أعلى مستوى. أنت سندباد عُمان!';
    const got = earned();
    $('#ppTrips').textContent = state.bookings.length;
    $('#ppRegions').textContent = new Set(state.bookings.map(b => byId(b.expId)?.region).filter(Boolean)).size;
    $('#ppBadges').textContent = got.length;
    $('#levels').innerHTML = LEVELS.map((l, i) => `<div class="lvl ${i < li ? 'got' : ''} ${i === li ? 'cur' : ''}">${ic(LVL_ICO[i], 'ph-duotone')}<b>${l.name}</b>${PERKS[i] ? `خصم ${Math.round(PERKS[i] * 100)}%` : 'البداية'}<br><small>${l.min.toLocaleString(LOC)} نقطة</small></div>`).join('');
    $('#badges').innerHTML = BADGES.map(b => `<div class="badge ${got.includes(b.id) ? 'got' : ''}"><div class="stamp">${ic(BADGE_ICO[b.id], 'ph-duotone')}</div><b>${b.name}</b><small>${got.includes(b.id) ? 'تم الحصول عليها' : b.desc}</small></div>`).join('');
  }

  /* ---------- أسئلة شائعة عامة ---------- */
  const FAQ_MAIN = [
    ['هل الخدمة متاحة خارج سلطنة عُمان؟', 'لا. منصة MAZAR OMAN تقدم تجارب داخل السلطنة فقط، مع شركاء ومرشدين محليين مرخّصين.'],
    ['كيف يعمل "احجز الآن وادفع لاحقاً"؟', 'تثبّت مكانك بدون دفع مسبق، وتدفع قبل الموعد أو عند نقطة التجمع حسب الخيار الذي تختاره.'],
    ['هل يمكنني إلغاء الحجز؟', 'نعم، الإلغاء مجاني حتى 24 ساعة قبل الموعد من صفحة "حجوزاتي".'],
    ['كيف أستخدم تذكرتي؟', 'تظهر تذكرتك برمز QR في "حجوزاتي". أظهرها للمرشد أو عند البوابة.'],
    ['ما هو جواز المستكشف؟', 'برنامج ولاء: كل ريال تنفقه = 10 نقاط. كلما ارتفع مستواك حصلت على خصم أكبر تلقائياً على حجوزاتك القادمة.'],
  ];
  const faqHTML = list => list.map(([q, a]) => `<details><summary>${esc(q)} ${ic('plus')}</summary><p>${esc(a)}</p></details>`).join('');

  /* =========================================================
     صفحة التجربة
     ========================================================= */
  let cur = null, bk = null, ck = null, rvStars = 5;
  const sheet = {
    open() { $('#sheet').classList.add('open'); $('#sheet').setAttribute('aria-hidden', 'false'); document.body.style.overflow = 'hidden'; },
    close() { $('#sheet').classList.remove('open'); $('#sheet').setAttribute('aria-hidden', 'true'); document.body.style.overflow = ''; },
  };
  const LOGO = (cls = '') => `<svg class="cp-logo ${cls}" viewBox="0 0 64 64" aria-hidden="true"><use href="#compassLogo"/></svg>`;
  const backBtn = () => `<button class="back-btn" data-back aria-label="رجوع">${ic('arrow-right', 'ph-bold')}<span>رجوع</span></button>`;
  const top = (title, tools) => `<div class="sheet-top">${backBtn()}
    <span class="t">${LOGO('sm')}<span>${esc(title)}</span></span>
    ${tools && cur ? `<button class="icon-btn soft" data-share="${cur.id}" aria-label="مشاركة">${ic('share-network')}</button><button class="icon-btn soft" data-fav="${cur.id}" aria-label="المفضلة">${ic('heart', state.favs.includes(cur.id) ? 'ph-fill' : 'ph')}</button>` : ''}
    <button class="icon-btn soft" data-close aria-label="إغلاق والعودة للرئيسية">${ic('x')}</button></div>`;

  function locCard(e) {
    const [x, y] = P(e.coords[1], e.coords[0]);
    return `<div class="loc"><svg viewBox="${+x - 22} ${+y - 14} 44 28" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${mapBase()}
      <circle cx="${x}" cy="${y}" r="3" fill="rgba(242,107,56,.3)"><animate attributeName="r" values="1.5;4;1.5" dur="2.4s" repeatCount="indefinite"/></circle><circle cx="${x}" cy="${y}" r="1.1" fill="#f26b38" stroke="#fff" stroke-width=".35"/></svg>
      <b>${esc(e.meet.split('،')[0])}</b><small>${e.region} · <span dir="ltr">${e.coords[0].toFixed(3)}°N, ${e.coords[1].toFixed(3)}°E</span></small>
      <div class="btns"><a class="btn btn-glass btn-sm" href="https://www.google.com/maps/dir/?api=1&destination=${e.coords[0]},${e.coords[1]}" target="_blank" rel="noopener">${ic('navigation-arrow')} الاتجاهات</a><a class="btn btn-glass btn-sm" href="https://www.openstreetmap.org/?mlat=${e.coords[0]}&mlon=${e.coords[1]}#map=12/${e.coords[0]}/${e.coords[1]}" target="_blank" rel="noopener">${ic('map-trifold')} الخريطة</a></div></div>`;
  }

  /* =========================================================
     التنقل بين الصفحات: زر الرجوع + زر رجوع الجوال/المتصفح
     ========================================================= */
  const views = [];
  let histOK = true, curD = 0;
  try { history.replaceState({ d: 0 }, ''); } catch { histOK = false; }

  function show(v) {
    if (v.t === 'drawer') { sheet.close(); renderDrawer(v.mode); return; }
    closeDrawer(); sheet.open();
    if (v.t === 'detail') { cur = byId(v.id); bk = v.bk; ck = null; renderDetail(); }
    else if (v.t === 'ck') { cur = v.cur; ck = v.ck; renderCheckout(); }
    else if (v.t === 'auth') renderAuth(v);
    else if (v.t === 'profile') renderProfile();
    else if (v.t === 'done') { ck = null; $('#sheetCard').innerHTML = v.html; drawQR($('#sheetCard')); }
    $('#sheetCard').scrollTop = v.y || 0;
  }
  function go(v) {
    const topV = views.at(-1);
    if (topV && topV.t !== 'drawer') topV.y = $('#sheetCard').scrollTop;
    views.push(v);
    if (histOK) { try { history.pushState({ d: views.length }, ''); curD = views.length; } catch { histOK = false; } }
    show(v);
  }
  function popViews(n) {
    while (n-- > 0 && views.length) views.pop();
    if (views.length) show(views.at(-1)); else hideAll();
  }
  function hideAll() { views.length = 0; sheet.close(); closeDrawer(); ck = null; }
  /* زر الرجوع داخل الصفحة */
  function uiBack() {
    const v = views.at(-1);
    if (v?.t === 'ck' && v.ck.step === 2) { v.ck.step = 1; renderCheckout(); $('#sheetCard').scrollTop = 0; return; }
    if (histOK && curD > 0) history.back(); else popViews(1);
  }
  /* إغلاق كل الصفحات والعودة للرئيسية */
  function closeAll() {
    if (histOK && curD > 0) history.go(-curD); else hideAll();
  }
  addEventListener('popstate', ev => {
    const d = ev.state?.d ?? 0;
    if (d < curD) popViews(curD - d);
    curD = d;
  });

  function openDetail(id) {
    const e = byId(id); if (!e) return;
    state.recent = [id, ...state.recent.filter(x => x !== id)].slice(0, 8); save();
    const firstOpen = () => { const t = new Date(); for (let i = 0; i < 30; i++) { const s = iso(new Date(t.getFullYear(), t.getMonth(), t.getDate() + i)); if (seatsOn(e, s) > 0) return s; } return today(); };
    const wanted = ui.date && seatsOn(e, ui.date) > 0 ? ui.date : firstOpen();
    const b = { date: wanted, time: e.times.find(t => seatsOn(e, wanted, t) > 0) || e.times[0], adults: Math.min(ui.guests || 2, Math.max(1, seatsOn(e, wanted))), kids: 0, tier: tiersOf(e)[0].id, addons: [] };
    go({ t: 'detail', id, bk: b });
    fetchReviews();
    renderRecent();
    // الأعداد الحقيقية من السحابة: نحدّث الاختيار إن كان الموعد المقترح قد امتلأ
    loadSlots(e).then(() => {
      if (cur !== e || bk !== b || !$('#book')) return;
      if (!seatsOn(e, b.date)) b.date = firstOpen();
      fitBk(); renderBook();
    });
  }
  /* يبقي الاختيار ضمن المتاح: موعد فيه مقاعد، وعدد مشاركين لا يتجاوز المتبقي */
  function fitBk() {
    const e = cur, b = bk;
    if (!seatsOn(e, b.date, b.time)) { const t = e.times.find(x => seatsOn(e, b.date, x) > 0); if (t) b.time = t; }
    const L = seatsOn(e, b.date, b.time);
    while (b.adults + b.kids > L && b.kids) b.kids--;
    b.adults = Math.max(1, Math.min(b.adults, L));
  }

  const REV_OK = ['confirmed', 'checked_in', 'completed'];
  const shortName = n => { const p = String(n || '').trim().split(/\s+/).filter(Boolean); return p.length ? (p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : p[0]).slice(0, 40) : 'مستكشف'; };
  const revById = (e, id) => (REVS[e.id] || []).find(r => r.id === id);
  /* الحجز الذي يحق لصاحبه تقييم التجربة: حجز مثبّت في السحابة، بدأ يومه، ولم يُلغَ */
  function revTarget(e) {
    const list = state.bookings.filter(b => b.expId === e.id && b.sync === 'ok' && REV_OK.includes(b.status || 'confirmed') && b.date <= today());
    const done = list.find(b => revById(e, b.id));
    const open = list.find(b => !revById(e, b.id));
    return { open, done, mine: done ? revById(e, done.id) : null };
  }
  let rvEdit = false, rvDelArm = 0, rvPreset = 0;
  const starsHTML = n => `<span class="stars" aria-label="${n} نجوم">${'★'.repeat(n)}<span class="off">${'★'.repeat(5 - n)}</span></span>`;
  const revItem = r => `<div class="review"><div class="who"><span class="av">${esc((r.name || 'م')[0])}</span><span><b>${esc(r.name || 'مستكشف')}</b> <small class="verified">${ic('seal-check', 'ph-fill')} حجز مؤكد</small><br><small>${starsHTML(r.stars)} · رحلة ${nice(r.tripDate || r.at, { day: 'numeric', month: 'short', year: 'numeric' })}</small></span></div>${r.text ? `<p>${esc(r.text)}</p>` : ''}</div>`;
  function revForm(e, r) {
    rvStars = r ? r.stars : (rvPreset || 5); rvPreset = 0;
    const nm = r ? r.name : shortName(me()?.name || state.traveler?.name);
    return `<form class="rv-form" id="rvForm"><b>${r ? 'تعديل تقييمك' : 'شارك تجربتك'}</b>
      <div class="star-pick" id="starPick">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-star="${n}" class="${n <= rvStars ? 'on' : ''}" aria-label="${n} نجوم">${ic('star', 'ph-fill')}</button>`).join('')}</div>
      <input class="inp" id="rvName" placeholder="اسمك كما يظهر" maxlength="40" aria-label="اسمك" value="${esc(nm)}">
      <textarea id="rvText" rows="3" placeholder="كيف كانت التجربة؟ (اختياري)" maxlength="600" aria-label="تقييمك">${esc(r?.text || '')}</textarea>
      <button class="btn btn-outline" type="submit">${ic('paper-plane-tilt')} ${r ? 'حفظ التعديل' : 'نشر التقييم'}</button>
      <small class="muted">يظهر تقييمك مع الاسم المكتوب أعلاه وتاريخ رحلتك فقط.</small></form>`;
  }
  function revBoxHTML(e) {
    if (!FS_ON) { // نموذج محلي (خارج الموقع المنشور): التقييمات على هذا الجهاز فقط
      const revs = (state.reviews[e.id] || []);
      const avg = revs.length ? revs.reduce((a, r) => a + r.stars, 0) / revs.length : 0;
      return `${e.reviews ? `<div class="reviews-sum"><span class="big">${e.rating}</span><div><div class="stars">${'★'.repeat(Math.round(e.rating))}</div><small>${e.reviews} تقييم (بيانات تجريبية)${revs.length ? ` · تقييم الزوار هنا: ${avg.toFixed(1)} من ${revs.length}` : ''}</small></div></div>` : `<p class="muted">${revs.length ? `تقييم الزوار: ${avg.toFixed(1)} من ${revs.length}` : 'تجربة جديدة على المنصة، كن أول من يقيّمها.'}</p>`}
        <div id="revList">${revs.map(r => revItem({ ...r, tripDate: r.at })).join('')}</div>${revForm(e, null)}`;
    }
    const list = REVS[e.id] || [], t = revTarget(e);
    const sum = e.realRev
      ? `<div class="reviews-sum"><span class="big">${e.rating.toFixed(1)}</span><div>${starsHTML(Math.round(e.rating))}<small>${list.length} تقييم من مسافرين حجزوا عبر المنصة</small></div></div>`
      : e.reviews ? `<div class="reviews-sum"><span class="big">${e.rating}</span><div><div class="stars">${'★'.repeat(Math.round(e.rating))}</div><small>${e.reviews} تقييم (بيانات تجريبية) · لا توجد تقييمات حقيقية بعد</small></div></div>`
      : `<p class="muted">لا توجد تقييمات بعد. التقييمات هنا من مسافرين حجزوا التجربة فعلاً.</p>`;
    let act;
    if (t.mine && !rvEdit) act = `<div class="rv-mine"><b>${ic('user-circle', 'ph-duotone')} تقييمك</b>${revItem(t.mine)}<div class="row"><button class="linkbtn" data-rvedit>${ic('pencil-simple')} تعديل</button><button class="linkbtn bad" data-rvdel="${t.done.id}">${ic('trash')} ${rvDelArm ? 'اضغط للتأكيد' : 'حذف'}</button></div></div>`;
    else if (t.mine) act = revForm(e, t.mine);
    else if (t.open) act = revForm(e, null);
    else act = `<p class="fine rv-note">${ic('seal-check', 'ph-duotone')} التقييم متاح لمن حجز هذه التجربة عبر المنصة، ابتداءً من يوم رحلته.</p>`;
    const others = list.filter(r => r.id !== t.done?.id);
    return `${sum}${act}<div id="revList">${others.slice(0, 30).map(revItem).join('')}</div>`;
  }
  async function sendReview(e) {
    const t = revTarget(e), b = t.done && rvEdit ? t.done : t.open;
    if (!b) return;
    const name = $('#rvName').value.trim().slice(0, 40) || shortName(me()?.name), text = $('#rvText').value.trim().slice(0, 600), stars = rvStars;
    const btn = $('#rvForm button[type=submit]'); btn.disabled = true;
    try {
      const u = await bookingUser();
      const ref = firebase.firestore().collection('reviews').doc(b.id), TS = firebase.firestore.FieldValue.serverTimestamp();
      if (t.mine && rvEdit) await ref.update({ name, stars, text, updatedAt: TS });
      else await ref.set({ id: b.id, expId: e.id, uid: u.uid, name, stars, text, tripDate: b.date, createdAt: TS, updatedAt: TS });
      const list = (REVS[e.id] ||= []), old = list.findIndex(r => r.id === b.id);
      const row = { id: b.id, expId: e.id, uid: u.uid, name, stars, text, tripDate: b.date, createdAt: new Date().toISOString() };
      if (old >= 0) list[old] = { ...list[old], ...row }; else list.unshift(row);
      rvEdit = false; applyRevs(); refresh();
      if (cur === e) $('#revBox').innerHTML = revBoxHTML(e);
      toast(old >= 0 ? 'حُفظ تعديل تقييمك' : 'شكراً! نُشر تقييمك', 'star');
    } catch (err) {
      console.warn('review', err?.code); btn.disabled = false;
      toast(err?.code === 'permission-denied' ? 'تعذّر النشر: التقييم لصاحب الحجز فقط، ابتداءً من يوم الرحلة' : 'تعذّر نشر التقييم، تحقق من الاتصال', 'warning-circle');
    }
  }
  async function deleteReview(e, id) {
    try {
      await bookingUser();
      await firebase.firestore().collection('reviews').doc(id).delete();
      REVS[e.id] = (REVS[e.id] || []).filter(r => r.id !== id); if (!REVS[e.id].length) delete REVS[e.id];
      rvDelArm = 0; applyRevs(); refresh(); if (cur === e) $('#revBox').innerHTML = revBoxHTML(e);
      toast('حُذف تقييمك', 'trash');
    } catch (err) { console.warn('review del', err?.code); toast('تعذّر حذف التقييم الآن', 'warning-circle'); }
  }

  function renderDetail() {
    const e = cur, F = flags(e);
    if (e.partner) loadGal(e);
    const sim = EXPERIENCES.filter(x => x.id !== e.id && (x.cat === e.cat || x.region === e.region)).slice(0, 6);
    const itin = ITINERARY[e.id] || [];
    const tm = t => t.startsWith('+') ? (t === '+0' ? 'البداية' : `+${t.slice(1)}د`) : t;
    rvStars = 5; rvEdit = false; rvDelArm = 0;
    $('#sheetCard').innerHTML = `${top(e.title, true)}
      ${galHTML(e)}
      <div class="d-wrap">
        <div class="d-main">
          <div class="d-title">
            <div class="crumbs">${ic(CAT_ICON[e.cat], 'ph-duotone')} ${catName(e.cat)} ${ic('caret-left')} ${e.region}</div>
            <h2>${esc(e.title)}</h2>
            ${e.en ? `<p class="en"${EN ? ' lang="ar" data-noi18n' : ''}>${esc(e.en)}</p>` : e.tagline ? `<p class="en">${esc(e.tagline)}</p>` : ''}
            <div class="row"><span class="rating">${rate(e)}${e.reviews ? ` <small>(${e.reviews} تقييم)</small>` : ''}</span>${e.partner && e.ownerName ? `<span>${ic('storefront')} ${esc(e.ownerName)}</span>` : ''}<span>${ic('clock')} ${e.duration}</span><span>${ic('gauge')} ${e.level}</span><span>${ic('translate')} العربية، English</span></div>
          </div>
          <div class="feat">
            <div>${ic('shield-check', 'ph-duotone')}<span><b>إلغاء مجاني</b><small>حتى 24 ساعة قبل الموعد واسترداد كامل</small></span></div>
            <div>${ic('wallet', 'ph-duotone')}<span><b>احجز الآن وادفع لاحقاً</b><small>ثبّت مكانك بدون دفع مسبق</small></span></div>
            <div>${ic('qr-code', 'ph-duotone')}<span><b>تذكرة على الجوال</b><small>رمز QR يظهر فوراً بعد الحجز</small></span></div>
            <div>${ic(F.access ? 'wheelchair' : F.family ? 'baby' : 'seal-check', 'ph-duotone')}<span><b>${F.access ? 'مهيأ لذوي الإعاقة' : F.family ? 'مناسب للعائلات' : 'مرشد معتمد'}</b><small>${F.access ? 'القاعات مهيأة للكراسي المتحركة' : F.family ? 'سعر الطفل 50% من سعر البالغ' : 'شريك مرخّص داخل عُمان'}</small></span></div>
          </div>
          <p>${esc(e.desc)}</p>
          <h3>${ic('sparkle', 'ph-duotone')} أبرز ما في التجربة</h3>
          <ul class="ticks">${e.highlights.map(h => `<li>${ic('check-circle', 'ph-fill')}${esc(h)}</li>`).join('')}</ul>
          ${itin.length ? `<h3>${ic('path', 'ph-duotone')} برنامج الرحلة</h3><ol class="timeline">${itin.map(([t, a, b]) => `<li><span class="tm">${tm(t)}</span><span class="dot"></span><span><b>${esc(a)}</b>${b ? `<small>${esc(b)}</small>` : ''}</span></li>`).join('')}</ol>` : ''}
          <h3>${ic('list-checks', 'ph-duotone')} يشمل السعر</h3>
          <ul class="ticks">${e.includes.map(h => `<li>${ic('check-circle', 'ph-fill')}${esc(h)}</li>`).join('')}</ul>
          ${(e.partner ? e.excludes : NOT_INCLUDED[e.cat] || []).length ? `<h3>${ic('prohibit', 'ph-duotone')} لا يشمل</h3>` : ''}
          <ul class="ticks no">${(e.partner ? e.excludes : NOT_INCLUDED[e.cat] || []).map(h => `<li>${ic('x-circle', 'ph-fill')}${esc(h)}</li>`).join('')}</ul>
          ${e.bring.length ? `<h3>${ic('backpack', 'ph-duotone')} ماذا تحضر معك</h3>` : ''}
          <ul class="ticks bring">${e.bring.map(h => `<li>${ic('dot-outline', 'ph-fill')}${esc(h)}</li>`).join('')}</ul>
          ${F.cert ? `<div class="notice">${ic('warning', 'ph-duotone')}<span><b>متطلبات:</b> ${esc(F.cert)}</span></div>` : ''}
          <h3>${ic('map-pin', 'ph-duotone')} نقطة التجمع</h3>
          ${locCard(e)}
          <p class="fine" style="justify-content:flex-start;margin-top:8px">${ic('clock')} ${esc(e.meet)} · أفضل موسم: ${esc(e.season)}</p>
          <h3>${ic('star', 'ph-duotone')} التقييمات</h3>
          <div id="revBox">${revBoxHTML(e)}</div>
          ${e.partner ? '' : `<h3>${ic('question', 'ph-duotone')} أسئلة شائعة</h3>
          <div class="faq">${faqHTML(FAQ[e.cat] || [])}</div>`}
          ${sim.length ? `<h3>${ic('compass', 'ph-duotone')} قد يعجبك أيضاً</h3><div class="rail">${sim.map((x, i) => mini(x, i)).join('')}</div>` : ''}
        </div>
        <aside class="book" id="book"></aside>
      </div>
      <div class="mob-book"><span><span class="price" id="mobPrice"></span><br><small class="fine" style="justify-content:flex-start">${ic('shield-check', 'ph-fill')} إلغاء مجاني</small></span><button class="btn btn-sun" data-scroll-book>${wm(CAT_WM[e.cat])}اختر موعداً</button></div>`;
    renderBook();
  }

  function renderBook() {
    const e = cur, b = bk, F = flags(e);
    const c = calc(e, b);
    const left = seatsOn(e, b.date, b.time);
    const days = Array.from({ length: 21 }, (_, i) => { const t = new Date(); return iso(new Date(t.getFullYear(), t.getMonth(), t.getDate() + i)); });
    const maxPax = Math.min(left, 12);
    $('#book').innerHTML = `
      <div class="p-head"><span class="price">${omr(unit(e))} <small>/ للشخص</small></span>${seasonal(e) ? `<s>${omr(e.price)}</s>` : ''}</div>
      ${e.reviews && !e.realRev ? `<div class="viewing">${ic('eye', 'ph-duotone')} <span>تجربة مطلوبة: حُجزت <b>${e.reviews}</b> مرة</span></div>` : ''}
      <div><span class="l">اختر الباقة</span><div class="tiers">${tiersOf(e).map(t => `<button class="tier ${t.id === b.tier ? 'on' : ''}" data-tier="${t.id}">${wm(CAT_WM[e.cat])}<span><b>${t.name}</b><small>${t.desc}</small></span><span class="tp">${omr(e.price * t.mult * (seasonal(e) ? 1 - SEASON_RATE : 1))}</span></button>`).join('')}</div></div>
      <div><span class="l">التاريخ · ${nice(b.date, { month: 'long', year: 'numeric' })}</span><div class="dates">${days.map(d => { const s = seatsOn(e, d), dt = parse(d); return `<button class="date ${d === b.date ? 'on' : ''}" data-date="${d}" ${s ? '' : 'disabled'} aria-label="${nice(d)}"><small>${DAYS[dt.getDay()]}</small><b>${dt.getDate()}</b><span class="av-dot ${s && s <= 5 ? 'low' : ''}" ${s ? '' : 'style="visibility:hidden"'}></span></button>`; }).join('')}</div></div>
      <div><span class="l">الموعد</span><div class="slots">${e.times.map(t => { const s = seatsOn(e, b.date, t); return `<button data-t="${t}" class="${t === b.time ? 'on' : ''}" ${s ? '' : 'disabled'} aria-label="${t}${s ? '' : isClosed(e, b.date, t) ? ' (مغلق)' : ' (مكتمل)'}">${t}${s ? '' : isClosed(e, b.date, t) ? ' · مغلق' : ' · مكتمل'}</button>`; }).join('')}</div></div>
      <div class="pax"><span class="l" style="margin:0">المشاركون</span>
        <div class="pax-row"><span><b>بالغون</b><small>13 سنة فأكثر</small></span><div class="stepper"><button data-pax="adults" data-d="-1" ${b.adults <= 1 ? 'disabled' : ''} aria-label="أقل">${ic('minus')}</button><b>${b.adults}</b><button data-pax="adults" data-d="1" ${b.adults + b.kids >= maxPax ? 'disabled' : ''} aria-label="أكثر">${ic('plus')}</button></div></div>
        ${F.family ? `<div class="pax-row"><span><b>أطفال</b><small>4–12 سنة · نصف السعر</small></span><div class="stepper"><button data-pax="kids" data-d="-1" ${b.kids <= 0 ? 'disabled' : ''} aria-label="أقل">${ic('minus')}</button><b>${b.kids}</b><button data-pax="kids" data-d="1" ${b.adults + b.kids >= maxPax ? 'disabled' : ''} aria-label="أكثر">${ic('plus')}</button></div></div>` : ''}
        <small style="color:${left <= 5 ? 'var(--bad)' : 'var(--ink-2)'}">${left ? `${ic('users')} متبقٍ ${left} ${left === 1 ? 'مقعد' : 'مقاعد'} في ${FS_ON ? 'هذا الموعد' : 'هذا اليوم'}` : `نفدت المقاعد في ${FS_ON ? 'هذا الموعد' : 'هذا اليوم'}`}</small>
      </div>
      ${addonsOf(e).length ? `<div><span class="l">إضافات اختيارية</span><div class="addons">${addonsOf(e).map(a => `<label class="addon"><input type="checkbox" data-addon="${a.id}" ${b.addons.includes(a.id) ? 'checked' : ''}>${ic(a.icon, 'ph-duotone')}<span>${a.name}</span><b>+${omr(a.price)}</b></label>`).join('')}</div></div>` : ''}
      <div class="sum">
        <div><span>${c.t.name} · ${b.adults} بالغ${b.kids ? ` + ${b.kids} طفل` : ''}</span><span>${omr(c.people)}</span></div>
        ${c.addons ? `<div><span>الإضافات</span><span>${omr(c.addons)}</span></div>` : ''}
        ${c.season ? `<div class="disc"><span>${ic('tag')} عرض الشتاء 15%</span><span>− ${omr(c.season)}</span></div>` : ''}
        ${c.perk ? `<div class="disc"><span>${ic('medal')} ميزة ${LEVELS[c.lvl].name}</span><span>− ${omr(c.perk)}</span></div>` : ''}
        <div class="total"><span>الإجمالي</span><span>${omr(c.total)}</span></div>
      </div>
      <button class="btn btn-sun btn-lg btn-block" id="goCheckout" ${left ? '' : 'disabled'}>${wm(CAT_WM[e.cat])}${ic('lightning', 'ph-fill')} احجز الآن</button>
      <p class="fine">${ic('shield-check', 'ph-fill')} لن يتم خصم أي مبلغ الآن · إلغاء مجاني</p>
      <p class="fine earn">${ic('medal', 'ph-duotone')} ستكسب ${Math.round(c.total * PTS)} نقطة</p>`;
    const mp = $('#mobPrice'); if (mp) mp.textContent = omr(c.total);
  }

  /* =========================================================
     الدفع (3 خطوات)
     ========================================================= */
  function startCheckout(list, route) {
    const c = { step: 1, items: list, route, code: '', pay: 'later', t: Object.assign({ name: '', phone: '', email: '', notes: '' }, state.traveler) };
    go({ t: 'ck', ck: c, cur });
  }
  const itemBase = it => it.route ? it.total : calc(byId(it.expId), it, '').total;
  const ckTotals = () => {
    const sub = ck.items.reduce((s, it) => s + itemBase(it), 0);
    const P = ck.code && PROMOS[ck.code];
    const promo = P ? (P.type === 'pct' ? sub * P.v : Math.min(P.v, sub)) : 0;
    return { sub, promo, total: Math.max(0, sub - promo) };
  };
  function renderCheckout() {
    const T = ckTotals();
    const stepper = ['بياناتك', 'الدفع', 'التأكيد'].map((s, i) => `<span class="${ck.step === i + 1 ? 'on' : ck.step > i + 1 ? 'done' : ''}"><i>${ck.step > i + 1 ? '✓' : i + 1}</i><b>${s}</b></span>`).join('<hr>');
    const items = ck.items.map(it => { const e = byId(it.expId); const t = tiersOf(e).find(x => x.id === it.tier) || tiersOf(e)[0]; return `<div class="ck-item">${img(e.img, e.fb, e.title)}<div><b>${esc(e.title)}</b><small>${nice(it.date, { weekday: 'short', day: 'numeric', month: 'short' })} · <span dir="ltr">${it.time}</span></small><small>${t.name} · ${it.adults} بالغ${it.kids ? ` + ${it.kids} طفل` : ''}</small></div></div>`; }).join('');
    const summary = `<aside class="panel ck-sum"><h3>${ic('receipt', 'ph-duotone')} ملخص الطلب</h3>${items}
      <div class="sum"><div><span>المجموع${ck.route ? ' (بعد خصم المسار 10%)' : ''}</span><span>${omr(T.sub)}</span></div>${T.promo ? `<div class="disc"><span>${ic('ticket')} ${PROMOS[ck.code].label} (${ck.code})</span><span>− ${omr(T.promo)}</span></div>` : ''}<div class="total"><span>الإجمالي</span><span>${omr(T.total)}</span></div></div>
      <p class="fine">${ic('shield-check', 'ph-fill')} إلغاء مجاني حتى 24 ساعة قبل الموعد</p></aside>`;
    let body = '';
    if (ck.step === 1) {
      const t = ck.t;
      const u = me();
      body = `<form class="panel" id="ckForm" novalidate>${u ? `<div class="ck-login in">${ic('seal-check', 'ph-fill')}<span>تحجز باسم <b>${esc(u.name)}</b> وستُضاف النقاط إلى حسابك</span></div>` : `<div class="ck-login">${ic('user-circle', 'ph-duotone')}<span><b>لديك حساب؟</b> سجّل الدخول لتعبئة بياناتك تلقائياً وحفظ نقاطك</span><button type="button" class="btn btn-outline btn-sm" data-account-login>تسجيل الدخول</button></div>`}<h3>${ic('user-circle', 'ph-duotone')} بيانات المسافر الرئيسي</h3>
        <div class="fgrid">
          <div class="f"><label for="ckName">الاسم الكامل *</label><input class="inp" id="ckName" autocomplete="name" value="${esc(t.name)}" required><span class="err" id="eName"></span></div>
          <div class="f"><label for="ckPhone">رقم الجوال (عُمان) *</label><div class="phone"><span>+968</span><input class="inp" id="ckPhone" inputmode="tel" autocomplete="tel-national" maxlength="8" value="${esc(t.phone)}" dir="ltr" placeholder="9XXXXXXX"></div><span class="err" id="ePhone"></span></div>
          <div class="f" style="grid-column:1/-1"><label for="ckEmail">البريد الإلكتروني (اختياري)</label><input class="inp" id="ckEmail" type="email" autocomplete="email" value="${esc(t.email)}" dir="ltr"><span class="err" id="eEmail"></span></div>
          <div class="f" style="grid-column:1/-1"><label for="ckNotes">طلبات خاصة</label><textarea id="ckNotes" rows="2" placeholder="حساسية طعام، احتياجات خاصة…">${esc(t.notes)}</textarea></div>
        </div>
        <p class="fine" style="justify-content:flex-start">${ic('lock-simple', 'ph-fill')} تُحفظ بياناتك على جهازك فقط في هذا النموذج.</p>
        <div class="ck-nav"><button type="button" class="btn btn-ghost" data-back>${ic('arrow-right')} رجوع</button><button class="btn btn-sun" type="submit">${wm('wallet')}متابعة للدفع ${ic('arrow-left')}</button></div></form>`;
    } else {
      body = `<div class="panel"><h3>${ic('wallet', 'ph-duotone')} طريقة الدفع</h3>
        <div class="pay">
          <label>${wm('clock-countdown')}<input type="radio" name="pay" value="later" ${ck.pay === 'later' ? 'checked' : ''}>${ic('clock-countdown', 'ph-duotone')}<span><b>احجز الآن وادفع لاحقاً</b><small>بدون دفع مسبق، ادفع حتى 48 ساعة قبل الموعد</small></span></label>
          <label>${wm('hand-coins')}<input type="radio" name="pay" value="onsite" ${ck.pay === 'onsite' ? 'checked' : ''}>${ic('hand-coins', 'ph-duotone')}<span><b>الدفع عند نقطة التجمع</b><small>نقداً أو بالبطاقة للمرشد</small></span></label>
          <label class="dis">${wm('credit-card')}<input type="radio" name="pay" value="card" disabled>${ic('credit-card', 'ph-duotone')}<span><b>بطاقة بنكية</b><small>قريباً: الدفع الإلكتروني غير مفعّل في هذا النموذج</small></span></label>
        </div>
        <h3>${ic('ticket', 'ph-duotone')} كود الخصم</h3>
        <div class="promo"><input class="inp" id="promoIn" placeholder="OMAN10" value="${esc(ck.code)}" maxlength="12" aria-label="كود الخصم"><button class="btn btn-outline" id="promoBtn">تطبيق</button></div>
        <small class="fine" style="justify-content:flex-start">${ic('info')} أكواد تجريبية: OMAN10 أو WELCOME5</small>
        <small class="fine ck-legal" data-noi18n>${ic('scroll')} ${EN ? 'By confirming you agree to the <a href="terms.html?lang=en" target="_blank" rel="noopener">Terms of Use</a> and the <a href="refund.html?lang=en" target="_blank" rel="noopener">Cancellation Policy</a>.' : 'بتأكيد الحجز توافق على <a href="terms.html" target="_blank" rel="noopener">شروط الاستخدام</a> و<a href="refund.html" target="_blank" rel="noopener">سياسة الإلغاء والاسترداد</a>.'}</small>
        <div class="ck-nav"><button class="btn btn-ghost" data-back>${ic('arrow-right')} رجوع</button><button class="btn btn-sun btn-lg" id="ckConfirm">${wm('seal-check')}${ic('seal-check', 'ph-fill')} تأكيد الحجز · ${omr(T.total)}</button></div></div>`;
    }
    $('#sheetCard').innerHTML = `${top('إتمام الحجز')}<div class="ck"><div class="steps">${stepper}</div><div class="ck-grid">${body}${summary}</div></div>`;
  }

  async function confirmCheckout(btn) {
    if (ck.busy) return;
    const c = ck, before = new Set(earned()), lvlBefore = levelIdx(points());
    const T = ckTotals();
    const ratio = T.sub ? T.total / T.sub : 1;
    let list = c.items.map(it => ({
      ...it, id: Math.random().toString(36).slice(2, 8).toUpperCase(), total: itemBase(it) * ratio,
      at: Date.now(), pay: c.pay, name: c.t.name, code: c.code || undefined,
    }));
    state.bookings.push(...list); save();
    if (CLOUD) {
      // نثبّت المقاعد في السحابة قبل إظهار التذكرة، حتى لا يُحجز المقعد نفسه مرتين
      c.busy = true;
      const label = btn?.innerHTML; if (btn) { btn.disabled = true; btn.innerHTML = `${ic('circle-notch')} جارٍ تثبيت المقاعد…`; }
      const r = await cloudBook(list);
      c.busy = false;
      if (r.full.length) {
        const gone = new Set(r.full.map(b => b.id));
        state.bookings = state.bookings.filter(b => !gone.has(b.id)); save();
        list = list.filter(b => !gone.has(b.id));
        const names = r.full.map(b => `«${byId(b.expId).title}» (${nice(b.date, { day: 'numeric', month: 'short' })} · ${b.time})`).join('، ');
        toast(`عذراً، نفدت المقاعد المتبقية في ${names}. اختر موعداً آخر`, 'warning-circle');
        r.full.forEach(b => loadSlots(byId(b.expId), true));
        if (!list.length) { if (btn?.isConnected) { btn.disabled = false; btn.innerHTML = label; } return; }
      }
    } else cloudBook(list);
    const gained = Math.round(list.reduce((s, b) => s + b.total, 0) * PTS);
    if (ck === c) ck = null;
    showDone(list, gained, before, lvlBefore);
  }

  const ticketHTML = b => {
    const e = byId(b.expId);
    const t = tiersOf(e).find(x => x.id === b.tier) || tiersOf(e)[0];
    return `<div class="ticket"><div class="t-main"><div class="t-head">${img(e.img, e.fb, e.title)}<div><b>${esc(e.title)}</b><br><small>${t.name} · ${e.region}</small>${statusChip(b)}</div></div>
      <div class="t-grid"><div><small>التاريخ</small><b>${nice(b.date, { weekday: 'short', day: 'numeric', month: 'short' })}</b></div><div><small>الموعد</small><b dir="ltr">${b.time}</b></div>
      <div><small>المشاركون</small><b>${b.adults}${b.kids ? ` + ${b.kids} طفل` : ''}</b></div><div><small>المبلغ</small><b>${omr(b.total)}</b></div>
      <div style="grid-column:1/-1"><small>نقطة التجمع</small>${esc(e.meet)}</div></div></div>
      <div class="t-qr">${LOGO('sm')}<div class="qr" data-qr="EOM-${b.id}|${e.id}|${b.date}|${b.time}">${ic('qr-code', 'ph-duotone')}</div><span class="code">EOM-${b.id}</span></div></div>`;
  };
  function drawQR(root) {
    $$('[data-qr]', root).forEach(el => {
      if (typeof QRCode === 'undefined') return;
      el.innerHTML = '';
      try { new QRCode(el, { text: el.dataset.qr, width: 100, height: 100, colorDark: '#062a33', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M }); } catch { el.innerHTML = ic('qr-code', 'ph-duotone'); }
    });
  }
  const gcal = b => {
    const e = byId(b.expId), d = b.date.replace(/-/g, ''), t = b.time.replace(':', '');
    const [h, m] = b.time.split(':').map(Number), endH = pad(Math.min(23, h + Math.ceil(flags(e).durH || 2)));
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(e.title + ' — MAZAR OMAN')}&dates=${d}T${t}00/${d}T${endH}${pad(m)}00&ctz=Asia/Muscat&location=${encodeURIComponent(e.meet)}&details=${encodeURIComponent('رقم الحجز: EOM-' + b.id)}`;
  };

  function showDone(list, gained, before, lvlBefore) {
    const nb = earned().filter(x => !before.has(x));
    const li = levelIdx(points());
    const html = `${top('تم الحجز')}<div class="done">
      <div class="check">${ic('check', 'ph-bold')}</div>
      <h2>تم تأكيد حجزك!</h2>
      <p>احتفظ بالتذكرة وأظهر رمز QR عند نقطة التجمع. استعد لمغامرة لا تُنسى في عُمان.</p>
      <div class="tickets">${list.map(ticketHTML).join('')}</div>
      <div class="gain">${ic('medal', 'ph-duotone')} +${gained} نقطة ${li > lvlBefore ? `· ترقّيت إلى "${LEVELS[li].name}"` : ''}</div>
      ${nb.length ? `<p><b>شارات جديدة:</b> ${nb.map(id => BADGES.find(x => x.id === id).name).join('، ')}</p>` : ''}
      <div class="done-actions">
        <a class="btn btn-outline" href="${gcal(list[0])}" target="_blank" rel="noopener">${ic('calendar-plus')} أضف للتقويم</a>
        <a class="btn btn-outline" href="https://wa.me/?text=${encodeURIComponent(T(`حجزت "${byId(list[0].expId).title}" يوم ${list[0].date} عبر MAZAR OMAN`))}" target="_blank" rel="noopener">${ic('whatsapp-logo')} شارك</a>
        <button class="btn btn-primary" data-drawer="bookings">${ic('ticket')} حجوزاتي</button>
      </div></div>`;
    views.length = 0; views.push({ t: 'done', html });
    show(views[0]);
    confetti();
    refresh();
  }

  function bookRoute(id) {
    const r = ROUTES.find(x => x.id === id);
    const d0 = parse(ui.date || today());
    cur = byId(r.stops[0]);
    const items = r.stops.map((sid, i) => {
      const e = byId(sid);
      const d = new Date(d0); d.setDate(d.getDate() + Math.min(i, (parseInt(r.days) || 2) - 1));
      return { expId: sid, date: iso(d), time: e.times[0], adults: 1, kids: 0, tier: tiersOf(e)[0].id, addons: [], total: unit(e) * (1 - ROUTE_RATE), route: r.id };
    });
    startCheckout(items, r.id);
  }

  /* =========================================================
     الحساب: تسجيل الدخول وإنشاء حساب
     (نموذج على الجهاز: لا تُحفظ كلمات المرور كنص، بل بصمة SHA-256 مع ملح)
     ========================================================= */
  state.users ||= []; state.session ??= null;
  const me = () => state.users.find(u => u.id === state.session) || null;
  const hex = a => [...a].map(x => x.toString(16).padStart(2, '0')).join('');
  const newSalt = () => hex(crypto.getRandomValues(new Uint8Array(12)));
  async function hashPass(pass, salt) {
    const data = new TextEncoder().encode(salt + ':' + pass);
    if (crypto.subtle) return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', data)));
    let h = 5381; for (const x of data) h = ((h * 33) ^ x) >>> 0; return 'w' + h.toString(16);
  }
  const okPhone = p => /^[79]\d{7}$/.test(p);
  const okEmail = e => /^\S+@\S+\.\S+$/.test(e);
  const okPass = p => p.length >= 8 && /[A-Za-z؀-ۿ]/.test(p) && /\d/.test(p);
  const initial = u => (u.name || '؟').trim()[0];
  const avatarHtml = u => u.picture ? `<img src="${esc(u.picture)}" alt="" referrerpolicy="no-referrer">` : esc(initial(u));

  /* تسجيل الدخول بحساب Google (Google Identity Services) */
  const CFG = window.EXPLORE_OM_CONFIG || {};
  const GCID = (CFG.googleClientId || '').trim() && (!CFG.googleOrigins || CFG.googleOrigins.includes(location.origin)) ? CFG.googleClientId.trim() : '';
  let gisReady = null, gisInit = false;
  const loadGIS = () => gisReady ||= new Promise((ok, no) => {
    if (window.google?.accounts?.id) return ok();
    const sc = document.createElement('script');
    sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true;
    sc.onload = () => (window.google?.accounts?.id ? ok() : no(new Error('gis')));
    sc.onerror = () => { gisReady = null; no(new Error('gis')); };
    document.head.appendChild(sc);
  });
  function jwtPayload(t) {
    const p = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(p + '='.repeat((4 - (p.length % 4)) % 4));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
  }
  function renderGoogleBtn(v) {
    const slot = $('#gBtn'); if (!slot) return;
    loadGIS().then(() => {
      if (!gisInit) { google.accounts.id.initialize({ client_id: GCID, callback: onGoogle, ux_mode: 'popup', auto_select: false, cancel_on_tap_outside: true }); gisInit = true; }
      if (!slot.isConnected) return;
      slot.innerHTML = '';
      google.accounts.id.renderButton(slot, { type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: v.mode === 'login' ? 'signin_with' : 'signup_with', logo_alignment: 'center', locale: EN ? 'en' : 'ar', width: Math.max(200, Math.min(400, slot.clientWidth || 320)) });
    }).catch(() => { if (slot.isConnected) slot.innerHTML = `<p class="g-err">${ic('warning-circle')} تعذّر تحميل تسجيل الدخول بـ Google. تحقق من الاتصال وحاول لاحقاً.</p>`; });
  }
  /* تسجيل الدخول بحساب Apple (Sign in with Apple JS) */
  const AID = (CFG.appleServiceId || '').trim() && (!CFG.appleOrigins || CFG.appleOrigins.includes(location.origin)) ? CFG.appleServiceId.trim() : '';
  let appleReady = null, appleInit = false;
  const loadApple = () => appleReady ||= new Promise((ok, no) => {
    if (window.AppleID?.auth) return ok();
    const sc = document.createElement('script');
    sc.src = `https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/${EN ? 'en_US' : 'ar_SA'}/appleid.auth.js`; sc.async = true;
    sc.onload = () => (window.AppleID?.auth ? ok() : no(new Error('apple')));
    sc.onerror = () => { appleReady = null; no(new Error('apple')); };
    document.head.appendChild(sc);
  });
  async function startApple(btn) {
    btn.disabled = true;
    try {
      await loadApple();
      if (!appleInit) { AppleID.auth.init({ clientId: AID, scope: 'name email', redirectURI: CFG.appleRedirectURI || location.origin + '/', state: newSalt(), nonce: newSalt(), usePopup: true }); appleInit = true; }
      const r = await AppleID.auth.signIn();
      onApple(r);
    } catch (e) {
      const err = e && (e.error || e.message);
      if (err !== 'popup_closed_by_user' && err !== 'user_cancelled_authorize') toast('تعذّر تسجيل الدخول بـ Apple، حاول مرة أخرى', 'warning-circle');
    } finally { if (btn.isConnected) btn.disabled = false; }
  }
  function onApple(r) {
    let p;
    try { p = jwtPayload(r.authorization.id_token); } catch { return toast('تعذّر قراءة بيانات Apple، حاول مرة أخرى', 'warning-circle'); }
    /* فحوصات أساسية؛ التحقق الكامل من التوقيع يحتاج خادماً */
    if (p.iss !== 'https://appleid.apple.com' || p.aud !== AID || !p.sub || (p.exp || 0) * 1000 < Date.now()) return toast('رُفض تسجيل الدخول بـ Apple', 'warning-circle');
    const email = (p.email || '').toLowerCase(), verified = p.email_verified === true || p.email_verified === 'true';
    /* Apple ترسل الاسم في أول دخول فقط */
    const nm = r.user?.name ? [r.user.name.firstName, r.user.name.lastName].filter(Boolean).join(' ') : '';
    let u = state.users.find(x => x.apple === p.sub), isNew = false;
    if (!u && email && verified && !/privaterelay\.appleid\.com$/.test(email)) { u = state.users.find(x => x.email === email); if (u) u.apple = p.sub; }
    if (!u) { u = { id: 'u' + newSalt().slice(0, 8), name: nm || (email && !/privaterelay/.test(email) ? email.split('@')[0] : 'مستكشف'), phone: '', email: verified ? email : '', apple: p.sub, created: today() }; state.users.push(u); isNew = true; }
    else if (nm && (!u.name || u.name === 'مستكشف')) u.name = nm;
    signedIn(u, isNew, authView() || {});
  }

  function onGoogle(resp) {
    let p;
    try { p = jwtPayload(resp.credential); } catch { return toast('تعذّر قراءة بيانات Google، حاول مرة أخرى', 'warning-circle'); }
    /* فحوصات أساسية؛ التحقق الكامل من التوقيع يحتاج خادماً */
    const okIss = p.iss === 'accounts.google.com' || p.iss === 'https://accounts.google.com';
    if (!okIss || p.aud !== GCID || !p.sub || (p.exp || 0) * 1000 < Date.now()) return toast('رُفض تسجيل الدخول بـ Google', 'warning-circle');
    const email = (p.email || '').toLowerCase(), verified = p.email_verified === true || p.email_verified === 'true';
    if (CLOUD) {
      /* Firebase يتحقق من توقيع رمز Google على الخادم */
      const av = authView() || {};
      (async () => {
        const a = await loadFB(); await authReady();
        const cred = firebase.auth.GoogleAuthProvider.credential(resp.credential), anon = a.currentUser?.isAnonymous ? a.currentUser : null;
        let c;
        if (anon) {
          try { c = await anon.linkWithCredential(cred); }
          catch (e) {
            if (e?.code !== 'auth/credential-already-in-use') throw e;
            const again = firebase.auth.GoogleAuthProvider.credentialFromError?.(e) || cred;
            await adoptGuest(a2 => a2.signInWithCredential(again).then(x => x.user));
            c = await a.signInWithCredential(again);
          }
        } else c = await a.signInWithCredential(cred);
        return cloudSignIn(c.user, { name: p.name || p.given_name, picture: p.picture, google: true }, av);
      })()
        .catch(e => { console.warn('google→firebase', e?.code); toast(e?.code === 'auth/network-request-failed' ? 'تعذّر الاتصال بالإنترنت' : 'تعذّر تسجيل الدخول بـ Google، حاول مرة أخرى', 'warning-circle'); });
      return;
    }
    let u = state.users.find(x => x.google === p.sub), isNew = false;
    if (!u && email && verified) { u = state.users.find(x => x.email === email); if (u) u.google = p.sub; }
    if (!u) { u = { id: 'u' + newSalt().slice(0, 8), name: p.name || p.given_name || email.split('@')[0] || 'مستكشف', phone: '', email: verified ? email : '', google: p.sub, created: today() }; state.users.push(u); isNew = true; }
    if (p.picture) u.picture = p.picture;
    signedIn(u, isNew, authView() || {});
  }
  const authView = () => (views.at(-1)?.t === 'auth' ? views.at(-1) : null);
  const openAuth = (mode = 'login', after) => go({ t: 'auth', mode, method: 'phone', step: 'form', f: { name: '', phone: '', email: '', pass: '' }, err: {}, after });
  const openAccount = () => (me() ? go({ t: 'profile' }) : openAuth('login'));

  function renderAuth(v) {
    const login = v.mode === 'login', phone = v.method === 'phone', f = v.f, E = v.err;
    const err = k => `<span class="err">${E[k] ? esc(E[k]) : ''}</span>`;
    const perks = [['ticket', 'كل حجوزاتك وتذاكرك في مكان واحد'], ['medal', 'اجمع النقاط وارتقِ في جواز المستكشف'], ['gift', '50 نقطة ترحيبية فور إنشاء الحساب'], ['lightning', 'حجز أسرع ببياناتك المحفوظة']];
    let form;
    if (v.step === 'otp') {
      form = `<form id="otpForm" class="auth-form" novalidate>
        <div class="otp-head">${ic('chat-circle-dots', 'ph-duotone')}<div><b>أدخل رمز التحقق</b><small>أرسلنا رمزاً من ${OTP_LEN} أرقام إلى <span dir="ltr">+968 ${esc(f.phone)}</span></small></div></div>
        <div class="otp" dir="ltr">${[...Array(OTP_LEN).keys()].map(i => `<input class="inp" inputmode="numeric" maxlength="1" autocomplete="${i ? 'off' : 'one-time-code'}" aria-label="الرقم ${i + 1}" data-otp="${i}">`).join('')}</div>
        ${err('otp')}
        ${FB ? `<p class="hint sms-hint">${ic('device-mobile')} وصلتك رسالة SMS؟ قد تستغرق دقيقة. يمكنك طلب رمز جديد بعد 60 ثانية.</p>` : `<div class="notice">${ic('info', 'ph-duotone')}<span>نسخة تجريبية بدون رسائل SMS. رمزك هو <b dir="ltr">${v.code}</b></span></div>`}
        <button class="btn btn-sun btn-lg btn-block" type="submit">${wm('shield-check')}${ic('shield-check', 'ph-fill')} تأكيد</button>
        <div class="auth-links"><button type="button" class="linkbtn" data-otp-resend>${ic('arrow-clockwise')} إعادة إرسال الرمز</button><button type="button" class="linkbtn" data-otp-edit>${ic('pencil-simple')} تغيير الرقم</button></div>
      </form>`;
    } else {
      form = `<div class="auth-methods" role="tablist">
          <button type="button" class="${phone ? 'on' : ''}" data-auth-method="phone">${ic('device-mobile', 'ph-duotone')} رقم الجوال</button>
          <button type="button" class="${phone ? '' : 'on'}" data-auth-method="email">${ic('envelope-simple', 'ph-duotone')} البريد الإلكتروني</button>
        </div>
        <form id="authForm" class="auth-form" novalidate>
          ${login ? '' : `<div class="f"><label for="authName">الاسم الكامل</label><input class="inp" id="authName" autocomplete="name" value="${esc(f.name)}" placeholder="مثال: سالم البلوشي">${err('name')}</div>`}
          ${phone ? `<div class="f"><label for="authPhone">رقم الجوال</label><div class="phone"><span>+968</span><input class="inp" id="authPhone" inputmode="tel" autocomplete="tel-national" maxlength="8" dir="ltr" placeholder="9XXXXXXX" value="${esc(f.phone)}"></div>${err('phone')}</div>`
            : `<div class="f"><label for="authEmail">البريد الإلكتروني</label><input class="inp" id="authEmail" type="email" autocomplete="email" dir="ltr" value="${esc(f.email)}">${err('email')}</div>
               <div class="f"><label for="authPass">كلمة المرور</label><div class="pass"><input class="inp" id="authPass" type="password" autocomplete="${login ? 'current-password' : 'new-password'}" dir="ltr" value="${esc(f.pass)}"><button type="button" class="icon-btn soft" data-pass-toggle aria-label="إظهار كلمة المرور">${ic('eye', null, true)}</button></div>${err('pass')}
               ${login ? `<button type="button" class="linkbtn" data-forgot>نسيت كلمة المرور؟</button>` : `<small class="hint">8 أحرف على الأقل، وتحتوي على حروف وأرقام</small>`}</div>`}
          ${err('form')}
          <button class="btn btn-sun btn-lg btn-block" type="submit">${wm('compass')}${phone ? `${ic('chat-circle-dots')} أرسل رمز التحقق` : login ? `${ic('sign-in')} تسجيل الدخول` : `${ic('user-plus')} إنشاء الحساب`}</button>
        </form>
        <div class="or"><span>أو تابع باستخدام</span></div>
        <div class="social">${GCID ? `<div id="gBtn" class="g-slot"><span class="g-load">${ic('google-logo')} جارٍ تحميل Google…</span></div>` : `<button class="btn btn-outline" disabled>${ic('google-logo')} Google <small>قريباً</small></button>`}${AID ? `<button type="button" class="btn btn-apple" data-apple-signin>${ic('apple-logo', 'ph-fill')} ${v.mode === 'login' ? 'تسجيل الدخول باستخدام Apple' : 'التسجيل باستخدام Apple'}</button>` : `<button class="btn btn-outline" disabled>${ic('apple-logo', 'ph-fill')} Apple <small>قريباً</small></button>`}</div>`;
    }
    $('#sheetCard').innerHTML = `${top(login ? 'تسجيل الدخول' : 'إنشاء حساب')}
      <div class="auth">
        <aside class="auth-art">${img('a-night', 'hero', '', '', '(max-width: 860px) 100vw, 50vw')}
          <div class="auth-art-in">${LOGO('xl')}<h2>MAZAR OMAN</h2><p>حسابك بوابتك لكل مغامرات السلطنة.</p>
            <ul>${perks.map(([i, t]) => `<li>${ic(i, 'ph-duotone')}<span>${t}</span></li>`).join('')}</ul></div>
        </aside>
        <section class="auth-card">
          <div class="auth-head">${LOGO('md')}<h2>${login ? 'مرحباً بعودتك' : 'أنشئ حسابك'}</h2><p>${login ? 'سجّل الدخول لمتابعة حجوزاتك ونقاطك' : 'دقيقة واحدة وتبدأ رحلتك في عُمان'}</p></div>
          <div class="seg auth-tabs"><button type="button" class="${login ? 'on' : ''}" data-auth-mode="login">تسجيل الدخول</button><button type="button" class="${login ? '' : 'on'}" data-auth-mode="signup">حساب جديد</button></div>
          ${form}
          <p class="fine auth-note">${ic('lock-simple', 'ph-fill')} ${CLOUD ? 'حسابك محمي عبر Google Firebase، وتظهر حجوزاتك ونقاطك على أي جهاز تسجّل الدخول منه.' : 'نموذج تجريبي: الحساب محفوظ على هذا الجهاز فقط، وكلمة المرور مشفّرة ولا تُحفظ كنص.'}</p>
        </section>
      </div>`;
    if (v.step === 'otp') setTimeout(() => $('[data-otp="0"]')?.focus(), 50);
    else if (GCID) renderGoogleBtn(v);
  }

  /* رسائل SMS حقيقية عبر Firebase Authentication (تسجيل الدخول برقم الهاتف) */
  const FBCFG = CFG.firebase && CFG.firebase.apiKey ? CFG.firebase : null;
  const FB = CFG.smsLive && FBCFG && (!CFG.smsOrigins || CFG.smsOrigins.includes(location.origin)) ? FBCFG : null;
  /* الحسابات والحجوزات في السحابة: فقط على العناوين المسموح بها، وإلا تبقى على الجهاز */
  const CLOUD = !!(FBCFG && (CFG.cloudOrigins || []).includes(location.origin));
  const OTP_LEN = FB ? 6 : 4;
  let fbReady = null, fsReady = null, fbVerifier = null;
  const FBASE = 'https://www.gstatic.com/firebasejs/10.14.1/';
  const loadScript = src => new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
  const loadFB = () => fbReady ||= (async () => {
    if (CLOUD) await window.EOM_APPCHECK?.init(); // App Check قبل أي طلب لـ Auth أو Firestore
    if (!window.firebase?.initializeApp) await loadScript(FBASE + 'firebase-app-compat.js');
    if (!firebase.auth) await loadScript(FBASE + 'firebase-auth-compat.js');
    if (!firebase.apps.length) firebase.initializeApp(FBCFG);
    firebase.auth().languageCode = EN ? 'en' : 'ar';
    return firebase.auth();
  })().catch(e => { fbReady = null; throw e; });
  const loadFS = () => fsReady ||= (async () => {
    await loadFB();
    if (!firebase.firestore) await loadScript(FBASE + 'firebase-firestore-compat.js');
    return firebase.firestore();
  })().catch(e => { fsReady = null; throw e; });
  function fbHost() {
    let el = document.getElementById('recaptchaBox');
    if (!el) { el = document.createElement('div'); el.id = 'recaptchaBox'; document.body.appendChild(el); }
    return el;
  }
  async function sendSms(v) {
    const auth = await loadFB();
    if (!fbVerifier) { fbVerifier = new firebase.auth.RecaptchaVerifier(fbHost(), { size: 'invisible' }); await fbVerifier.render(); }
    // إن أغلق المستخدم نافذة «لست روبوتاً» لا يرجع Firebase بأي نتيجة، فننهي الانتظار بعد مدة
    let timer;
    const stuck = new Promise((_, no) => { timer = setTimeout(() => no({ code: 'app/captcha-timeout' }), 90000); });
    try { v.conf = await Promise.race([auth.signInWithPhoneNumber('+968' + v.f.phone, fbVerifier), stuck]); }
    catch (e) { try { fbVerifier.clear(); } catch {} fbVerifier = null; fbHost().innerHTML = ''; throw e; }
    finally { clearTimeout(timer); }
  }
  const SMS_ERR = {
    'auth/invalid-phone-number': 'رقم الجوال غير صحيح',
    'auth/too-many-requests': 'محاولات كثيرة من هذا الجهاز. انتظر قليلاً ثم حاول',
    'auth/quota-exceeded': 'تجاوزنا حد الرسائل اليوم. جرّب الدخول بالبريد أو Google',
    'auth/invalid-verification-code': 'الرمز غير صحيح، حاول مرة أخرى',
    'auth/code-expired': 'انتهت صلاحية الرمز. اطلب رمزاً جديداً',
    'auth/captcha-check-failed': 'فشل التحقق الأمني، حاول مرة أخرى',
    'auth/network-request-failed': 'تعذّر الاتصال بالإنترنت',
    'auth/operation-not-allowed': 'إرسال الرسائل غير مفعّل لهذه المنطقة بعد',
    'auth/billing-not-enabled': 'خدمة الرسائل غير مفعّلة بعد',
    'auth/invalid-app-credential': 'فشل التحقق الأمني، حدّث الصفحة وحاول مرة أخرى',
    'auth/error-code:-39': 'تعذّر إيصال الرسالة لهذا الرقم الآن. جرّب لاحقاً أو استخدم طريقة أخرى',
    'app/captcha-timeout': 'لم يكتمل التحقق «لست روبوتاً». اضغط «أرسل رمز التحقق» مرة أخرى وأكمل اختيار الصور'
  };
  const smsErr = e => SMS_ERR[e?.code] || 'تعذّر إرسال الرمز، حاول لاحقاً أو استخدم طريقة أخرى';

  /* ---------- مزامنة الحساب مع السحابة (Firebase Auth + Firestore) ----------
     مستند واحد لكل مستخدم: users/{uid} = { profile, bonus, favs, traveler, bookings, updated }
     قواعد الأمان في Firestore تسمح لكل مستخدم بقراءة مستنده وتعديله فقط */
  const AUTH_ERR = {
    'auth/email-already-in-use': ['email', 'هذا البريد مسجّل مسبقاً. سجّل الدخول بدلاً من ذلك'],
    'auth/invalid-email': ['email', 'بريد إلكتروني غير صحيح'],
    'auth/weak-password': ['pass', '8 أحرف على الأقل مع حروف وأرقام'],
    'auth/invalid-credential': ['form', 'البريد أو كلمة المرور غير صحيحة'],
    'auth/invalid-login-credentials': ['form', 'البريد أو كلمة المرور غير صحيحة'],
    'auth/wrong-password': ['form', 'البريد أو كلمة المرور غير صحيحة'],
    'auth/user-not-found': ['form', 'البريد أو كلمة المرور غير صحيحة'],
    'auth/user-disabled': ['form', 'هذا الحساب موقوف. تواصل مع الدعم'],
    'auth/too-many-requests': ['form', 'محاولات كثيرة. انتظر قليلاً ثم حاول'],
    'auth/network-request-failed': ['form', 'تعذّر الاتصال بالإنترنت']
  };
  const authErr = e => AUTH_ERR[e?.code] || ['form', 'تعذّر إتمام العملية، حاول مرة أخرى'];
  const userRef = uid => firebase.firestore().collection('users').doc(uid);
  const cloudMe = () => { const u = me(); return u && u.cloud ? u : null; };
  const plain = o => JSON.parse(JSON.stringify(o ?? null)); // Firestore لا يقبل قيم undefined
  let cloudUnsub = null, cloudT = null, cloudDirty = false, cloudWarned = false;

  function cloudPayload(u) {
    const { name = '', phone = '', email = '', notes = '' } = state.traveler || {};
    return {
      profile: plain({ name: u.name || '', phone: u.phone || '', email: u.email || '', picture: u.picture || '', created: u.created || today(), google: !!u.google, apple: !!u.apple, phoneVerified: !!u.phoneVerified }),
      bonus: Math.max(0, Math.round(state.bonus || 0)),
      favs: state.favs.slice(-200),
      traveler: { name, phone, email, notes },
      bookings: state.bookings.slice(-300).map(b => plain(b)),
      updated: firebase.firestore.FieldValue.serverTimestamp()
    };
  }
  /* يُستدعى من save(): يرفع التغييرات بعد لحظة (تجميع عدة تغييرات في كتابة واحدة) */
  function cloudSave() {
    if (!CLOUD || !cloudMe() || !window.firebase?.firestore) return;
    cloudDirty = true; clearTimeout(cloudT);
    cloudT = setTimeout(async () => {
      const u = cloudMe(); if (!u) return;
      try { await userRef(u.uid).set(cloudPayload(u)); cloudDirty = false; cloudWarned = false; }
      catch (e) { console.warn('cloud save', e?.code); if (!cloudWarned) { cloudWarned = true; toast('تعذّر حفظ بياناتك في السحابة الآن، سنحاول مرة أخرى', 'cloud-slash'); } }
    }, 700);
  }
  addEventListener('online', () => { if (cloudDirty) cloudSave(); });

  /* متابعة المستند: أي تغيير من جهاز آخر يظهر هنا فوراً */
  function cloudWatch(uid) {
    cloudUnsub?.();
    cloudUnsub = userRef(uid).onSnapshot(s => {
      if (s.metadata.hasPendingWrites || !s.exists || cloudDirty) return;
      const u = cloudMe(); if (!u || u.uid !== uid) return;
      const d = s.data();
      Object.assign(u, d.profile || {});
      state.bookings = d.bookings || []; state.favs = d.favs || []; state.bonus = d.bonus || 0;
      if (d.traveler) state.traveler = { ...state.traveler, ...d.traveler };
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
      refresh();
    }, e => console.warn('cloud watch', e?.code));
  }

  /* بعد أي تسجيل دخول عبر Firebase: ندمج بيانات هذا الجهاز مع السحابة */
  async function cloudSignIn(fu, extra, v) {
    await loadFS();
    const snap = await userRef(fu.uid).get();
    const d = snap.exists ? snap.data() : null, p = d?.profile || {};
    const id = 'fb:' + fu.uid;
    let u = state.users.find(x => x.id === id);
    if (!u) { u = { id, uid: fu.uid, cloud: true }; state.users.push(u); }
    Object.assign(u, {
      name: p.name || extra.name || fu.displayName || (fu.email || '').split('@')[0] || 'مستكشف',
      email: p.email || (fu.email || '').toLowerCase(),
      phone: p.phone || extra.phone || (fu.phoneNumber || '').replace(/^\+968/, ''),
      picture: extra.picture || p.picture || fu.photoURL || '',
      created: p.created || today(),
      google: !!(p.google || extra.google), apple: !!(p.apple || extra.apple), phoneVerified: !!(p.phoneVerified || extra.phoneVerified)
    });
    if (d) {
      const all = new Map((d.bookings || []).map(b => [b.id, b]));
      state.bookings.forEach(b => { if (!all.has(b.id)) all.set(b.id, b); });
      state.bookings = [...all.values()];
      state.favs = [...new Set([...(d.favs || []), ...state.favs])];
      state.bonus = Math.max(d.bonus || 0, state.bonus || 0);
      if (d.traveler?.name) state.traveler = { ...state.traveler, ...d.traveler };
    }
    delete state.anonUid;
    signedIn(u, !snap.exists, v); // يحفظ ويرفع إلى السحابة
    cloudWatch(fu.uid); watchBookings(fu.uid); retryBookings();
  }

  /* تسجيل الخروج من حساب سحابي: بياناته تبقى في حسابه وتُمسح من هذا الجهاز */
  function cloudSignOut() {
    cloudUnsub?.(); cloudUnsub = null; clearTimeout(cloudT); cloudDirty = false; stopBookingsWatch(); delete state.anonUid;
    const id = state.session;
    state.users = state.users.filter(x => x.id !== id);
    state.bookings = []; state.favs = []; state.bonus = 0; state.traveler = {};
    if (window.firebase?.auth) firebase.auth().signOut().catch(() => {});
  }

  /* حذف الحساب نهائياً: المستند أولاً ثم حساب Firebase (وإن طلبت Firebase دخولاً حديثاً نعيد المستند) */
  async function deleteAccount(btn) {
    const u = cloudMe(); if (!u) return;
    btn.disabled = true; btn.innerHTML = ic('hourglass') + ' جارٍ الحذف…';
    try {
      await loadFS(); cloudUnsub?.(); cloudUnsub = null; clearTimeout(cloudT);
      const fu = firebase.auth().currentUser;
      if (!fu || fu.uid !== u.uid) throw { code: 'auth/requires-recent-login' };
      const backup = cloudPayload(u);
      await userRef(u.uid).delete();
      try { await fu.delete(); }
      catch (e) { await userRef(u.uid).set(backup).catch(() => {}); cloudWatch(u.uid); throw e; }
      cloudSignOut(); state.session = null; save(); refresh(); closeAll();
      toast('حُذف حسابك وكل بياناته نهائياً', 'trash');
    } catch (e) {
      if (btn.isConnected) { btn.disabled = false; delete btn.dataset.sure; btn.innerHTML = ic('trash') + ' حذف حسابي نهائياً'; }
      toast(e?.code === 'auth/requires-recent-login' ? 'لحمايتك: سجّل الخروج ثم الدخول مرة أخرى، ثم احذف الحساب' : 'تعذّر حذف الحساب الآن، حاول مرة أخرى', 'warning-circle');
    }
  }

  /* ---------- الحجوزات المشتركة مع مزوّد الخدمة: bookings/{id} ----------
     كل حجز يُرسل إلى قائمة مشتركة يراها المزوّد من لوحة التحكم (provider.html)،
     ويرى المسافر حالة حجزه (مؤكد، تم الحضور، ألغاه المزوّد…) فور تغييرها */
  const STATUS = {
    confirmed: ['مؤكد', 'check-circle', 'ok'], checked_in: ['تم الحضور', 'user-check', 'ok'], completed: ['مكتمل', 'flag-checkered', 'ok'],
    no_show: ['لم يحضر', 'user-minus', 'warn'], cancelled_provider: ['ألغاه المزوّد', 'x-circle', 'bad'], cancelled_user: ['ألغيته', 'x-circle', 'bad'],
    unseated: ['لم يُثبَّت: نفدت المقاعد', 'x-circle', 'bad']
  };
  const statusChip = b => { const s = STATUS[b.status]; return s && b.status !== 'confirmed' ? `<span class="bk-st ${s[2]}">${ic(s[1], 'ph-fill')} ${s[0]}</span>` : ''; };
  const authReady = () => new Promise(r => { const off = firebase.auth().onAuthStateChanged(u => { off(); r(u); }); });
  let bkUnsub = null, bkUid = null;
  /* مستخدم Firebase صاحب الحجز: الحساب المسجّل، أو زائر مجهول الهوية إن لم يسجّل الدخول */
  async function bookingUser() {
    const auth = await loadFB(); await loadFS(); await authReady();
    if (auth.currentUser) return auth.currentUser;
    return (await auth.signInAnonymously()).user;
  }
  function bookingDoc(b, uid) {
    const e = byId(b.expId) || {}, t = e.id ? (tiersOf(e).find(x => x.id === b.tier) || {}) : {}, tr = state.traveler || {};
    return {
      ...(e.partner ? { providerUid: e.ownerUid } : {}),
      ...plain({
        id: b.id, uid, expId: b.expId, expTitle: e.arTitle || e.title || '', region: e.region || '', cat: e.cat || '', date: b.date, time: b.time,
        adults: b.adults, kids: b.kids, tier: b.tier, tierName: t.name || '', addons: b.addons || [], total: Math.round((b.total || 0) * 1000) / 1000,
        pay: b.pay || '', code: b.code || '', route: b.route || '',
        traveler: { name: tr.name || b.name || '', phone: tr.phone || '', email: tr.email || '', notes: tr.notes || '' },
        status: 'confirmed', providerNote: '', cancelReason: ''
      }),
      createdAt: firebase.firestore.FieldValue.serverTimestamp(), updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
  }
  /* حجز واحد في معاملة: نقرأ عدّاد الموعد، ونرفض إن لم تكفِ المقاعد، ثم نكتب الحجز والعدّاد معاً.
     إن سبقنا حاجز آخر إلى المقعد نفسه تُعاد المعاملة تلقائياً بالعدد الجديد، وقواعد الأمان ترفض أي تجاوز للسعة */
  /* تحت الزحام قد تُرفض الكتابة لأن العدّاد تغيّر لحظتها (القواعد تراه قبل كشف التعارض)؛ نعيد قراءته ونحاول ثانية */
  async function seatTx(db, fn) {
    for (let i = 0; ; i++) {
      try { return await db.runTransaction(fn); }
      catch (e) { if (e?.code !== 'permission-denied' || i >= 4) throw e; await new Promise(r => setTimeout(r, 150 + Math.random() * 350 * (i + 1))); }
    }
  }
  async function bookOne(db, b, u) {
    const e = byId(b.expId), sid = slotId(b.expId, b.date, b.time), n = pax(b);
    const bRef = db.collection('bookings').doc(b.id), sRef = db.collection('slots').doc(sid);
    if (b.sync === 'pending' && b.tried) { // محاولة سابقة ربما نجحت ولم يصل الرد
      const old = await bRef.get().catch(() => null);
      if (old?.exists) { b.slot = old.data().slot; return; }
    }
    b.tried = 1;
    await seatTx(db, async tx => {
      const s = await tx.get(sRef), taken = s.exists ? (s.data().taken | 0) : 0;
      putSlot(sid, taken, s.exists && s.data().closed === true);
      if (CLOSED.has(sid) || taken + n > e.seats) throw Object.assign(new Error('seats full'), { code: 'seats-full' });
      tx.set(bRef, { ...bookingDoc(b, u.uid), slot: sid });
      if (s.exists) tx.update(sRef, { taken: taken + n, last: b.id });
      else tx.set(sRef, { expId: b.expId, date: b.date, time: b.time, taken: n, last: b.id });
    });
    SLOTS[sid] = (SLOTS[sid] || 0) + n; b.slot = sid;
  }
  /* يُرسل الحجوزات الجديدة. الموعد الممتلئ يُرفض فوراً؛ وإن انقطع الاتصال يبقى الحجز «بانتظار الإرسال» ونعيد المحاولة لاحقاً */
  async function cloudBook(list) {
    const out = { ok: [], full: [], wait: [] };
    if (!CLOUD || !list.length) return out;
    list.forEach(b => { if (b.sync !== 'ok') b.sync = 'pending'; });
    let u;
    try { u = await bookingUser(); } catch (e) { console.warn('booking auth', e?.code); out.wait = list; save(); return out; }
    const db = firebase.firestore();
    for (const b of list) {
      try {
        await bookOne(db, b, u);
        b.sync = 'ok'; b.status ||= 'confirmed'; out.ok.push(b);
        mailProvider(b.id, 'new', u);
      } catch (e) {
        if (e?.code === 'seats-full') { b.sync = 'full'; b.status = 'unseated'; out.full.push(b); }
        else { console.warn('booking sync', e?.code); out.wait.push(b); }
      }
    }
    if (out.ok.length) { if (u.isAnonymous) state.anonUid = u.uid; watchBookings(u.uid); }
    save();
    return out;
  }
  /* سياسة الإلغاء: مجاني حتى 24 ساعة قبل البدء، و«متأخر» بعدها، ولا إلغاء بعد بدء الرحلة (بتوقيت عُمان) */
  const startMs = b => Date.parse(`${b.date}T${/^\d\d:\d\d$/.test(b.time) ? b.time : '00:00'}:00+04:00`);
  const hoursLeft = b => (startMs(b) - Date.now()) / 36e5;
  const isLate = b => hoursLeft(b) < 24.1; // هامش 6 دقائق يطابق القواعد
  /* إلغاء المسافر: يعيد مقاعده إلى الموعد في العملية نفسها */
  async function cloudCancel(b) {
    const db = firebase.firestore(), bRef = db.collection('bookings').doc(b.id);
    const patch = { status: 'cancelled_user', updatedAt: firebase.firestore.FieldValue.serverTimestamp() };
    if (isLate(b)) patch.late = true;
    if (!b.slot) { await bRef.update(patch); dropReview(b); return; } // حجز أقدم من عدّاد المقاعد
    const sRef = db.collection('slots').doc(b.slot);
    await seatTx(db, async tx => {
      const s = await tx.get(sRef);
      tx.update(bRef, patch);
      tx.update(sRef, { taken: Math.max(0, (s.data()?.taken | 0) - pax(b)), last: b.id });
    });
    SLOTS[b.slot] = Math.max(0, (SLOTS[b.slot] || 0) - pax(b));
    dropReview(b);
  }
  /* حجز أُلغي: لا يبقى له تقييم (إن وُجد) */
  function dropReview(b) {
    const e = byId(b.expId); if (!e || !revById(e, b.id)) return;
    firebase.firestore().collection('reviews').doc(b.id).delete().then(() => {
      REVS[e.id] = (REVS[e.id] || []).filter(r => r.id !== b.id); applyRevs(); refresh();
    }).catch(err => console.warn('review drop', err?.code));
  }
  /* بريد لمزوّد الخدمة: نرسل رقم الحجز ورمز الدخول فقط، والخادم يقرأ الحجز من Firestore بنفسه */
  async function mailProvider(id, type, u) {
    const hook = (CFG.bookingMailHook || '').trim(); if (!hook) return;
    try {
      const token = await (u || firebase.auth().currentUser)?.getIdToken(); if (!token) return;
      const ac = window.EOM_APPCHECK ? await EOM_APPCHECK.token() : ''; // يمرّره السكربت إلى Firestore
      await fetch(hook, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ id, type, token, ac }), keepalive: true });
    } catch (e) { console.warn('provider mail', e); }
  }
  const retryBookings = () => cloudBook(state.bookings.filter(b => b.sync === 'pending')).then(r => {
    if (r.full.length) { toast(`تعذّر تثبيت ${r.full.length === 1 ? 'حجز' : r.full.length + ' حجوزات'} أُرسل دون اتصال: نفدت المقاعد قبل وصوله`, 'warning-circle'); refresh(); }
  });
  addEventListener('online', retryBookings);

  /* متابعة حالة حجوزاتي كما يغيّرها المزوّد */
  function watchBookings(uid) {
    if (bkUid === uid) return;
    bkUnsub?.(); bkUid = uid;
    let first = true;
    bkUnsub = firebase.firestore().collection('bookings').where('uid', '==', uid).onSnapshot(qs => {
      let changed = false;
      qs.forEach(d => {
        const x = d.data(), b = state.bookings.find(y => y.id === x.id); if (!b) return;
        if (b.status === x.status && (b.providerNote || '') === (x.providerNote || '') && (b.cancelReason || '') === (x.cancelReason || '')) return;
        const was = b.status;
        Object.assign(b, { status: x.status, providerNote: x.providerNote || '', cancelReason: x.cancelReason || '', sync: 'ok' }); changed = true;
        if (!first && was !== x.status) {
          const t = byId(b.expId)?.title || 'حجزك';
          if (x.status === 'cancelled_provider') toast(`ألغى المزوّد حجز «${t}»${x.cancelReason ? ': ' + x.cancelReason : ''}`, 'x-circle');
          else if (x.status === 'checked_in') toast(`تم تسجيل حضورك في «${t}». استمتع!`, 'user-check');
        }
      });
      first = false;
      if (changed) { save(); refresh(); if (views.at(-1)?.t === 'drawer' && $('#drawer').classList.contains('open') && $('#drawerTitle').textContent === 'حجوزاتي') renderDrawer('bookings'); }
    }, e => console.warn('bookings watch', e?.code));
  }
  function stopBookingsWatch() { bkUnsub?.(); bkUnsub = null; bkUid = null; }

  /* زائر حجز بدون حساب ثم سجّل الدخول إلى حساب موجود: ننقل حجوزاته إلى هذا الحساب */
  async function adoptGuest(signInOther) {
    const auth = await loadFB(); await authReady();
    const anon = auth.currentUser;
    if (!anon || !anon.isAnonymous) return;
    await loadFS();
    const app2 = firebase.initializeApp(FBCFG, 'adopt' + Date.now());
    try {
      const target = await signInOther(app2.auth()); // أخطاء كلمة المرور تظهر للمستخدم كالمعتاد
      try {
        const qs = await firebase.firestore().collection('bookings').where('uid', '==', anon.uid).get();
        if (!qs.empty) { const bt = firebase.firestore().batch(); qs.forEach(d => bt.update(d.ref, { uid: target.uid, updatedAt: firebase.firestore.FieldValue.serverTimestamp() })); await bt.commit(); }
      } catch (e) { console.warn('adopt guest bookings', e?.code); }
    } finally { app2.delete().catch(() => {}); }
  }

  /* عند فتح الصفحة: نتأكد أن جلسة Firebase ما زالت صالحة ونبدأ المتابعة */
  function cloudResume() {
    if (!CLOUD) return;
    const guest = !cloudMe() && state.anonUid;
    if (!cloudMe() && !guest && !state.bookings.some(b => b.sync === 'pending')) return;
    loadFS().then(() => {
      const off = firebase.auth().onAuthStateChanged(fu => {
        off();
        if (!cloudMe()) { if (fu && fu.uid === state.anonUid) watchBookings(fu.uid); retryBookings(); return; }
        const u = cloudMe();
        if (fu && fu.uid === u.uid) { cloudWatch(fu.uid); watchBookings(fu.uid); retryBookings(); if (cloudDirty) cloudSave(); }
        else { cloudSignOut(); state.session = null; save(); refresh(); toast('انتهت جلستك، سجّل الدخول مرة أخرى', 'sign-in'); }
      });
    }).catch(() => {}); // بدون إنترنت: نبقى على النسخة المحفوظة في الجهاز
  }

  async function submitAuth(v) {
    const f = v.f, E = (v.err = {});
    const login = v.mode === 'login';
    f.phone = f.phone.replace(/\D/g, '').replace(/^968/, '');
    f.email = f.email.trim().toLowerCase(); f.name = f.name.trim();
    if (!login && f.name.length < 3) E.name = 'اكتب اسمك الكامل';
    if (v.method === 'phone') {
      if (!okPhone(f.phone)) E.phone = 'رقم عُماني من 8 أرقام يبدأ بـ 7 أو 9';
      const u = state.users.find(x => x.phone === f.phone);
      if (!E.phone && login && !u && !FB) E.phone = 'لا يوجد حساب بهذا الرقم. أنشئ حساباً جديداً';
      if (!E.phone && !login && u) E.phone = 'هذا الرقم مسجّل مسبقاً. سجّل الدخول بدلاً من ذلك';
      if (Object.keys(E).length) return renderAuth(v);
      if (FB) {
        const btn = $('#authForm [type=submit]'); if (btn) { btn.disabled = true; btn.lastChild.textContent = ' جارٍ إرسال الرمز…'; }
        try { await sendSms(v); } catch (e) { E.phone = smsErr(e); return renderAuth(v); }
      } else v.code = String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000));
      v.step = 'otp'; v.tries = 0; v.sentAt = Date.now(); renderAuth(v); return;
    }
    if (!okEmail(f.email)) E.email = 'بريد إلكتروني غير صحيح';
    if (!login && !okPass(f.pass)) E.pass = '8 أحرف على الأقل مع حروف وأرقام';
    if (login && !f.pass) E.pass = 'اكتب كلمة المرور';
    if (CLOUD) {
      if (Object.keys(E).length) return renderAuth(v);
      const btn = $('#authForm [type=submit]'); if (btn) { btn.disabled = true; btn.lastChild.textContent = login ? ' جارٍ تسجيل الدخول…' : ' جارٍ إنشاء الحساب…'; }
      try {
        const auth = await loadFB();
        await authReady();
        const anon = auth.currentUser?.isAnonymous ? auth.currentUser : null;
        if (login) {
          if (anon) await adoptGuest(a2 => a2.signInWithEmailAndPassword(f.email, f.pass).then(c => c.user));
          const c = await auth.signInWithEmailAndPassword(f.email, f.pass); await cloudSignIn(c.user, {}, v);
        } else {
          /* زائر حجز سابقاً: نحوّل هويته المجهولة إلى حساب، فتبقى حجوزاته معه */
          const c = anon ? await anon.linkWithCredential(firebase.auth.EmailAuthProvider.credential(f.email, f.pass)) : await auth.createUserWithEmailAndPassword(f.email, f.pass);
          await c.user.updateProfile({ displayName: f.name }).catch(() => {}); await cloudSignIn(c.user, { name: f.name }, v);
        }
      } catch (e) { const [k, m] = authErr(e); E[k] = m; if (k === 'form') f.pass = ''; renderAuth(v); }
      return;
    }
    const u = state.users.find(x => x.email === f.email);
    if (!E.email && !login && u) E.email = 'هذا البريد مسجّل مسبقاً. سجّل الدخول بدلاً من ذلك';
    if (Object.keys(E).length) return renderAuth(v);
    if (login) {
      if (!u || !u.hash || (await hashPass(f.pass, u.salt)) !== u.hash) { E.form = 'البريد أو كلمة المرور غير صحيحة'; f.pass = ''; return renderAuth(v); }
      return signedIn(u, false, v);
    }
    const salt = newSalt();
    const nu = { id: 'u' + newSalt().slice(0, 8), name: f.name, phone: '', email: f.email, salt, hash: await hashPass(f.pass, salt), created: today() };
    state.users.push(nu); signedIn(nu, true, v);
  }

  async function verifyOtp(v) {
    const code = $$('[data-otp]').map(i => i.value).join('');
    if (FB) {
      if (code.length !== OTP_LEN) { v.err = { otp: 'أدخل الرمز كاملاً' }; return renderAuth(v); }
      if (v.busy) return; v.busy = true;
      let r;
      try { r = await v.conf.confirm(code); }
      catch (e) { v.busy = false; v.err = { otp: smsErr(e) }; return renderAuth(v); }
      v.busy = false;
      if (CLOUD) {
        try { await cloudSignIn(r.user, { name: v.f.name, phone: v.f.phone, phoneVerified: true }, v); }
        catch { v.err = { otp: 'تعذّر تحميل حسابك، تحقق من الاتصال وحاول مرة أخرى' }; renderAuth(v); }
        return;
      }
      firebase.auth().signOut().catch(() => {});
    } else if (code !== v.code) {
      v.tries = (v.tries || 0) + 1;
      v.err = { otp: v.tries >= 5 ? 'محاولات كثيرة. أرسلنا رمزاً جديداً' : 'الرمز غير صحيح، حاول مرة أخرى' };
      if (v.tries >= 5) { v.code = String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000)); v.tries = 0; }
      return renderAuth(v);
    }
    const f = v.f;
    let u = state.users.find(x => x.phone === f.phone), isNew = false;
    if (!u) { u = { id: 'u' + newSalt().slice(0, 8), name: f.name || 'مستكشف', phone: f.phone, email: '', created: today() }; state.users.push(u); isNew = true; }
    if (FB) u.phoneVerified = true;
    signedIn(u, isNew, v);
    if (isNew && !f.name) setTimeout(() => toast('أضف اسمك من «تعديل بياناتي»', 'pencil-simple'), 2600);
  }

  function signedIn(u, isNew, v) {
    state.session = u.id;
    state.traveler = { ...state.traveler, name: u.name || state.traveler.name || '', phone: u.phone || state.traveler.phone || '', email: u.email || state.traveler.email || '' };
    if (isNew) state.bonus += 50;
    save(); refresh();
    toast(isNew ? `أهلاً ${u.name}! أضفنا 50 نقطة ترحيبية إلى جوازك` : `مرحباً بعودتك يا ${u.name}`, isNew ? 'gift' : 'hand-waving');
    if (v.after === 'checkout') {
      const ckv = views.findLast(x => x.t === 'ck');
      if (ckv) Object.assign(ckv.ck.t, { name: ckv.ck.t.name || u.name, phone: ckv.ck.t.phone || u.phone, email: ckv.ck.t.email || u.email });
      uiBack(); return;
    }
    views[views.length - 1] = { t: 'profile' }; show(views.at(-1));
  }

  function renderProfile(editing) {
    const u = me(); if (!u) { views[views.length - 1] = { t: 'auth', mode: 'login', method: 'phone', step: 'form', f: { name: '', phone: '', email: '', pass: '' }, err: {} }; return show(views.at(-1)); }
    const p = points(), li = levelIdx(p), up = state.bookings.filter(b => b.date >= today()).length;
    const row = (attr, icon, t, s) => `<button class="pf-row" ${attr}>${ic(icon, 'ph-duotone')}<span><b>${t}</b><small>${s}</small></span>${ic('caret-left')}</button>`;
    $('#sheetCard').innerHTML = `${top('حسابي')}
      <div class="profile">
        <div class="pf-cover">${LOGO('wmk')}
          <div class="pf-av">${avatarHtml(u)}<span>${li + 1}</span></div>
          <div><h2>${esc(u.name)}</h2>${u.google ? `<span class="pf-g">${ic('google-logo')} مرتبط بحساب Google</span>` : ''}${u.apple ? `<span class="pf-g">${ic('apple-logo', 'ph-fill')} مرتبط بحساب Apple</span>` : ''}<p dir="ltr">${u.phone ? '+968 ' + esc(u.phone) : esc(u.email)}</p><span class="pf-lvl">${ic('medal', 'ph-fill')} ${LEVELS[li].name}${PERKS[li] ? ` · خصم ${Math.round(PERKS[li] * 100)}%` : ''}</span></div>
        </div>
        <div class="pf-stats"><div><b>${p.toLocaleString(LOC)}</b><span>نقطة</span></div><div><b>${up}</b><span>رحلة قادمة</span></div><div><b>${state.bookings.length}</b><span>كل الحجوزات</span></div><div><b>${state.favs.length}</b><span>في المفضلة</span></div></div>
        ${editing ? `<form class="panel" id="profileForm" novalidate><h3>${ic('pencil-simple', 'ph-duotone')} تعديل بياناتي</h3>
            <div class="fgrid">
              <div class="f"><label for="pfName">الاسم الكامل</label><input class="inp" id="pfName" value="${esc(u.name)}"><span class="err" id="epfName"></span></div>
              <div class="f"><label for="pfPhone">رقم الجوال</label><div class="phone"><span>+968</span><input class="inp" id="pfPhone" inputmode="tel" maxlength="8" dir="ltr" value="${esc(u.phone)}"></div><span class="err" id="epfPhone"></span></div>
              <div class="f" style="grid-column:1/-1"><label for="pfEmail">البريد الإلكتروني</label><input class="inp" id="pfEmail" type="email" dir="ltr" value="${esc(u.email)}"><span class="err" id="epfEmail"></span></div>
            </div>
            <div class="ck-nav"><button type="button" class="btn btn-ghost" data-pf-cancel>إلغاء</button><button class="btn btn-primary" type="submit">${ic('check')} حفظ</button></div></form>` : ''}
        <div class="pf-list">
          ${row('data-drawer="bookings"', 'ticket', 'حجوزاتي وتذاكري', up ? `${up} رحلة قادمة` : 'لا توجد رحلات قادمة')}
          ${row('data-drawer="favs"', 'heart', 'المفضلة', `${state.favs.length} تجربة محفوظة`)}
          ${row('data-go-passport', 'identification-badge', 'جواز المستكشف', `${LEVELS[li].name} · ${p.toLocaleString(LOC)} نقطة`)}
          ${editing ? '' : row('data-pf-edit', 'user-gear', 'تعديل بياناتي', 'الاسم، الجوال، البريد')}
          ${row('data-drawer="about"', 'info', 'عن المنصة', 'MAZAR OMAN · داخل السلطنة فقط')}
        </div>
        <button class="btn btn-outline btn-block pf-out" data-signout>${ic('sign-out')} تسجيل الخروج</button>
        ${u.cloud ? `<button class="linkbtn bad pf-del" data-delete-account>${ic('trash')} حذف حسابي نهائياً</button>` : ''}
        <p class="fine">عضو منذ ${nice(u.created, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
      </div>`;
  }

  function renderAccountBtn() {
    const u = me(), li = levelIdx(points());
    $('#passportBtn').innerHTML = `${u ? (u.picture ? avatarHtml(u) : `<b class="ini">${esc(initial(u))}</b>`) : ic('user', null, true)}<span id="avatarLvl">${li + 1}</span>`;
    $('#passportBtn').setAttribute('aria-label', u ? `حسابي: ${u.name}` : 'تسجيل الدخول');
    $('#passportBtn').classList.toggle('in', !!u);
  }

  /* =========================================================
     الدرج الجانبي
     ========================================================= */
  let dTab = 'up';
  const openDrawer = mode => go({ t: 'drawer', mode });
  function renderDrawer(mode) {
    const body = $('#drawerBody'), foot = $('#drawerFoot');
    foot.innerHTML = '';
    if (mode === 'bookings') {
      $('#drawerTitle').textContent = 'حجوزاتي';
      const t = today();
      const all = [...state.bookings].sort((a, b) => a.date.localeCompare(b.date));
      const list = all.filter(b => dTab === 'up' ? b.date >= t : b.date < t);
      body.innerHTML = `<div class="seg" style="width:100%;margin-bottom:14px"><button style="flex:1;justify-content:center" class="${dTab === 'up' ? 'on' : ''}" data-dtab="up">القادمة (${all.filter(b => b.date >= t).length})</button><button style="flex:1;justify-content:center" class="${dTab === 'past' ? 'on' : ''}" data-dtab="past">السابقة (${all.filter(b => b.date < t).length})</button></div>` +
        (list.length ? list.map(b => { const e = byId(b.expId); if (!e) return ''; return `<div class="bk">${img(e.img, e.fb, e.title)}<div>
          <b>${esc(e.title)}</b><small>${nice(b.date)} · <span dir="ltr">${b.time}</span></small>
          <small>${b.adults + b.kids} أشخاص · <span class="code">EOM-${b.id}</span>${b.route ? ' · ضمن مسار' : ''}</small>${statusChip(b)}${dTab === 'up' && !/^cancelled|no_show|unseated/.test(b.status || '') && hoursLeft(b) > 0 && isLate(b) ? `<small class="bk-late">${ic('clock-countdown')} أقل من 24 ساعة على الموعد: الإلغاء الآن «متأخر» وفق <a href="${EN ? 'refund.html?lang=en' : 'refund.html'}" target="_blank" rel="noopener" data-noi18n>${EN ? 'the cancellation policy' : 'سياسة الإلغاء'}</a></small>` : ''}${b.providerNote ? `<small class="bk-note">${ic('chat-text')} ${esc(b.providerNote)}</small>` : ''}
          <div class="row"><b>${omr(b.total)}</b><span><button class="linkbtn" data-ticket="${b.id}">${ic('qr-code')} التذكرة</button> ${/^cancelled|no_show|unseated/.test(b.status || '') ? '' : dTab === 'up' ? (hoursLeft(b) <= 0 ? `<small class="bk-lock">${ic('lock-simple')} بدأت الرحلة</small>` : `<button class="linkbtn bad" data-cancel="${b.id}"${isLate(b) ? ' data-late="1"' : ''}>${ic('x-circle')} ${isLate(b) ? 'إلغاء متأخر' : 'إلغاء'}</button>`) : `<button class="linkbtn" data-open="${e.id}">${ic('star')} قيّم</button>`}</span></div>
        </div></div>`; }).join('') : `<div class="empty-d">${ic(dTab === 'up' ? 'compass' : 'clock-counter-clockwise', 'ph-duotone')}<h3>${dTab === 'up' ? 'لا توجد رحلات قادمة' : 'لا توجد رحلات سابقة'}</h3><p>مغامرتك القادمة في عُمان بانتظارك.</p><a href="#experiences" class="btn btn-sun" data-close>${ic('compass')} استكشف التجارب</a></div>`);
      if (all.length) foot.innerHTML = `<span>إجمالي الحجوزات</span><span>${omr(all.reduce((s, b) => s + b.total, 0))}</span>`;
    } else if (mode === 'favs') {
      $('#drawerTitle').textContent = 'المفضلة';
      const list = state.favs.map(byId).filter(Boolean);
      body.innerHTML = list.length ? list.map(e => `<div class="bk" data-open="${e.id}" style="cursor:pointer">${img(e.img, e.fb, e.title)}<div><b>${esc(e.title)}</b><small>${catName(e.cat)} · ${e.region}</small><small>${rate(e)} · ${e.duration}</small><div class="row"><b>${omr(unit(e))}</b><span class="linkbtn">احجز ${ic('arrow-left')}</span></div></div></div>`).join('')
        : `<div class="empty-d">${ic('heart', 'ph-duotone')}<h3>قائمة المفضلة فارغة</h3><p>اضغط على القلب في أي تجربة لحفظها هنا.</p></div>`;
    } else if (mode === 'credits') {
      $('#drawerTitle').textContent = 'حقوق الصور';
      body.innerHTML = `<p style="color:var(--ink-2)">صور من Wikimedia Commons و Unsplash منشورة بتراخيص حرّة. شكراً للمصوّرين:</p>` +
        Object.values(typeof PHOTO_CREDITS !== 'undefined' ? PHOTO_CREDITS : {}).filter(c => c.page).map(c => `<div class="credit-row"><a href="${esc(c.page)}" target="_blank" rel="noopener">${esc(c.title.replace('File:', ''))}</a><br>${esc(c.artist || '—')} · ${esc(c.license)}</div>`).join('') +
        `<h4 style="margin:20px 0 6px;color:var(--deep)">صور أضافها صاحب المنصة</h4><div class="notice">${ic('info', 'ph-duotone')}<span>يجب التأكد من حقوق استخدام هذه الصور قبل إطلاق المنصة للعامة.</span></div>` +
        Object.values(typeof PHOTO_CREDITS !== 'undefined' ? PHOTO_CREDITS : {}).filter(c => !c.page).map(c => `<div class="credit-row">${esc(c.title)}${c.artist ? ` · ${esc(c.artist)}` : ''}</div>`).join('') +
        `<h4 style="margin:20px 0 6px;color:var(--head)">الأيقونات</h4><div class="credit-row"><a href="https://phosphoricons.com" target="_blank" rel="noopener">Phosphor Icons</a><br>Phosphor Icons · MIT License</div>`;
    } else if (mode === 'about') {
      $('#drawerTitle').textContent = 'عن المنصة';
      body.innerHTML = `<p><b>MAZAR OMAN</b> منصة لحجز التجارب السياحية داخل سلطنة عُمان فقط.</p><p style="color:var(--ink-2)">مستوحاة من أفضل الممارسات في منصات التجارب العالمية: البحث الذكي، عرض الخريطة، الباقات والإضافات، الدفع اللاحق، التذاكر الرقمية، وبرنامج الولاء.</p><div class="notice">${ic('info', 'ph-duotone')}<span>هذا نموذج تفاعلي. الأسعار والمواعيد والمقاعد والتقييمات أمثلة تجريبية، ولا يتم أي دفع فعلي.</span></div>`;
    } else if (mode.startsWith('ticket:')) {
      const b = state.bookings.find(x => x.id === mode.slice(7)); if (!b) return;
      $('#drawerTitle').textContent = 'تذكرتك';
      body.innerHTML = `<div class="tickets">${ticketHTML(b)}</div><div class="done-actions"><a class="btn btn-outline btn-sm" href="${gcal(b)}" target="_blank" rel="noopener">${ic('calendar-plus')} أضف للتقويم</a><a class="btn btn-outline btn-sm" href="https://www.google.com/maps/dir/?api=1&destination=${byId(b.expId).coords.join(',')}" target="_blank" rel="noopener">${ic('navigation-arrow')} الاتجاهات</a><button class="btn btn-ghost btn-sm" data-drawer="bookings">${ic('arrow-right')} كل الحجوزات</button></div>`;
      drawQR(body);
    }
    $('#drawer').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false');
    $('#drawerBody').scrollTop = 0;
  }
  const closeDrawer = () => { $('#drawer').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); };

  /* ---------- إشعار واحتفال ---------- */
  let toastT;
  function toast(msg, icon = 'check-circle') {
    const t = $('#toast'); t.innerHTML = `${ic(icon, 'ph-fill')}<span>${esc(msg)}</span>`; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3200);
  }
  function confetti() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const c = $('#confetti'), x = c.getContext('2d');
    c.width = innerWidth; c.height = innerHeight;
    const col = ['#f26b38', '#d9a441', '#0b5563', '#1f8a5c', '#c43d2f', '#f3e4c6'];
    const ps = Array.from({ length: 170 }, () => ({ x: innerWidth / 2, y: innerHeight / 3, vx: (Math.random() - .5) * 17, vy: Math.random() * -15 - 4, s: 4 + Math.random() * 6, c: col[Math.random() * col.length | 0], r: Math.random() * 6 }));
    let f = 0;
    (function draw() {
      x.clearRect(0, 0, c.width, c.height);
      ps.forEach(p => { p.vy += .45; p.x += p.vx; p.y += p.vy; p.r += .2; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * .6); x.restore(); });
      if (++f < 150) requestAnimationFrame(draw); else x.clearRect(0, 0, c.width, c.height);
    })();
  }
  /* نصيحة اليوم (بدل الأسماء الوهمية) */
  function tipOfDay() {
    const el = $('#tipLine'); if (!el) return;
    let i = new Date().getDate() % TIPS.length;
    const show = () => { el.innerHTML = `${ic('lightbulb', 'ph-duotone')} ${esc(TIPS[i])}`; i = (i + 1) % TIPS.length; };
    show(); setInterval(show, 8000);
  }

  function refresh() {
    $('#bookingCount').textContent = state.bookings.length;
    $('#favCount').textContent = state.favs.length;
    $('#favCount').hidden = !state.favs.length;
    $('#favBtn').classList.toggle('has', state.favs.length > 0);
    renderGrid(); renderPassport(); renderSeason(); renderRecent(); renderAccountBtn();
  }

  function clearFilters() {
    ui.q = ''; ui.date = ''; ui.f = blankF();
    $('#sQuery').value = ''; $('#sDate').value = '';
    renderFilterPanel(); renderGrid();
  }
  const goExp = () => $('#experiences').scrollIntoView({ behavior: 'smooth' });

  /* =========================================================
     الأحداث
     ========================================================= */
  function bind() {
    const onScroll = () => { $('#topbar').classList.toggle('solid', scrollY > 60); $('#toTop').hidden = scrollY < 700; };
    $('#toTop').addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
    $('#miniSearch').addEventListener('click', () => { scrollTo({ top: 0, behavior: 'smooth' }); setTimeout(() => $('#sQuery').focus(), 500); });
    $('#bookingsBtn').addEventListener('click', () => openDrawer('bookings'));
    $('#favBtn').addEventListener('click', () => openDrawer('favs'));
    $('#passportBtn').addEventListener('click', openAccount);
    $('#sortBy').addEventListener('change', e => { ui.sort = e.target.value; renderGrid(); });
    $('#filterBtn').addEventListener('click', () => { ui.fOpen = !ui.fOpen; renderFilterPanel(); });
    $('#trailSearch').addEventListener('input', e => { ui.trailQ = e.target.value; renderTrails(); });

    const q = $('#sQuery');
    q.addEventListener('input', () => suggest(q.value));
    q.addEventListener('focus', () => q.value && suggest(q.value));
    q.addEventListener('keydown', ev => {
      const items = $$('#suggest button');
      if (!items.length) return;
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); sugIdx = (sugIdx + (ev.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items.forEach((b, i) => b.classList.toggle('hl', i === sugIdx)); }
      if (ev.key === 'Enter' && sugIdx >= 0) { ev.preventDefault(); items[sugIdx].click(); }
    });
    $('#searchForm').addEventListener('submit', ev => {
      ev.preventDefault();
      ui.q = q.value.trim(); ui.date = $('#sDate').value;
      $('#suggest').classList.remove('open');
      renderChips(); renderGrid(); goExp();
      if (ui.date) { const d = ui.date; loadDateSlots(d).then(() => { if (ui.date === d) renderGrid(); }); }
    });

    document.addEventListener('input', ev => {
      if (ev.target.id === 'fMax') { ui.f.max = +ev.target.value; $('#fMaxV').textContent = omr(ui.f.max); renderGrid(); $('#fApply').textContent = `عرض ${filtered().length} تجربة`; }
      const av = authView(), am = { authName: 'name', authPhone: 'phone', authEmail: 'email', authPass: 'pass' };
      if (av && am[ev.target.id]) av.f[am[ev.target.id]] = ev.target.value;
      const o = ev.target.closest('[data-otp]');
      if (o) {
        const digits = o.value.replace(/\D/g, '');
        const all = $$('[data-otp]');
        if (digits.length > 1) { digits.slice(0, OTP_LEN).split('').forEach((d, i) => { if (all[i]) all[i].value = d; }); all[Math.min(digits.length, OTP_LEN) - 1]?.focus(); if (digits.length >= OTP_LEN) $('#otpForm').requestSubmit(); return; }
        o.value = digits;
        if (digits) { const nx = all[+o.dataset.otp + 1]; if (nx) nx.focus(); else $('#otpForm').requestSubmit(); }
      }
      const map = { ckName: 'name', ckPhone: 'phone', ckEmail: 'email', ckNotes: 'notes' };
      if (ck && map[ev.target.id]) ck.t[map[ev.target.id]] = ev.target.value;
    });
    document.addEventListener('change', ev => {
      const a = ev.target.closest('[data-addon]');
      if (a) { const id = a.dataset.addon; bk.addons = a.checked ? [...bk.addons, id] : bk.addons.filter(x => x !== id); renderBook(); return; }
      if (ev.target.name === 'pay' && ck) ck.pay = ev.target.value;
    });
    document.addEventListener('submit', ev => {
      if (ev.target.id === 'ckForm') {
        ev.preventDefault();
        const t = ck.t; let ok = true;
        const set = (id, m) => { $('#' + id).textContent = m; if (m) ok = false; };
        set('eName', t.name.trim().length >= 3 ? '' : 'اكتب اسمك الكامل');
        set('ePhone', /^[79]\d{7}$/.test(t.phone.trim()) ? '' : 'رقم عُماني من 8 أرقام يبدأ بـ 7 أو 9');
        set('eEmail', !t.email || /^\S+@\S+\.\S+$/.test(t.email) ? '' : 'بريد إلكتروني غير صحيح');
        if (!ok) return;
        state.traveler = { ...t }; save();
        ck.step = 2; renderCheckout(); $('#sheetCard').scrollTop = 0;
      }
      if (ev.target.id === 'authForm') { ev.preventDefault(); submitAuth(authView()); return; }
      if (ev.target.id === 'otpForm') { ev.preventDefault(); verifyOtp(authView()); return; }
      if (ev.target.id === 'profileForm') {
        ev.preventDefault();
        const u = me(), n = $('#pfName').value.trim(), ph = $('#pfPhone').value.replace(/\D/g, ''), em = $('#pfEmail').value.trim().toLowerCase();
        let ok = true; const set = (id, m) => { $('#' + id).textContent = m; if (m) ok = false; };
        set('epfName', n.length >= 3 ? '' : 'اكتب اسمك الكامل');
        set('epfPhone', ph && !okPhone(ph) ? 'رقم عُماني من 8 أرقام' : ph && state.users.some(x => x.id !== u.id && x.phone === ph) ? 'الرقم مستخدم في حساب آخر' : '');
        set('epfEmail', em && !okEmail(em) ? 'بريد غير صحيح' : em && state.users.some(x => x.id !== u.id && x.email === em) ? 'البريد مستخدم في حساب آخر' : '');
        if (ok && !ph && !em) set('epfPhone', 'أبقِ الجوال أو البريد على الأقل');
        if (!ok) return;
        Object.assign(u, { name: n, phone: ph, email: em }); state.traveler = { ...state.traveler, name: n, phone: ph, email: em };
        save(); renderAccountBtn(); renderProfile(); toast('حُفظت بياناتك'); return;
      }
      if (ev.target.id === 'rvForm') {
        ev.preventDefault();
        if (FS_ON) { sendReview(cur); return; }
        const text = $('#rvText').value.trim(); if (!text) return;
        (state.reviews[cur.id] ||= []).unshift({ name: $('#rvName').value.trim(), stars: rvStars, text, at: today() }); save();
        renderDetail(); toast('شكراً! نُشر تقييمك');
      }
    });

    document.addEventListener('click', ev => {
      const t = ev.target;
      if (!t.closest('.where')) $('#suggest').classList.remove('open');

      /* الحساب */
      if (t.closest('[data-account]')) { ev.preventDefault(); openAccount(); return; }
      if (t.closest('[data-account-login]')) { openAuth('login', 'checkout'); return; }
      const ap = t.closest('[data-apple-signin]');
      if (ap) { startApple(ap); return; }
      const amode = t.closest('[data-auth-mode]');
      if (amode) { const v = authView(); v.mode = amode.dataset.authMode; v.err = {}; v.step = 'form'; renderAuth(v); return; }
      const amt = t.closest('[data-auth-method]');
      if (amt) { const v = authView(); v.method = amt.dataset.authMethod; v.err = {}; renderAuth(v); return; }
      const pt = t.closest('[data-pass-toggle]');
      if (pt) { const i = $('#authPass'); const vis = i.type === 'password'; i.type = vis ? 'text' : 'password'; pt.innerHTML = ic(vis ? 'eye-slash' : 'eye', null, true); pt.setAttribute('aria-label', vis ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'); return; }
      if (t.closest('[data-forgot]')) { const v = authView();
        if (CLOUD) {
          const em = (v.f.email || '').trim().toLowerCase();
          if (!okEmail(em)) { v.err = { email: 'اكتب بريدك أولاً ثم اضغط «نسيت كلمة المرور؟»' }; renderAuth(v); return; }
          loadFB().then(a => a.sendPasswordResetEmail(em)).then(() => toast('إن كان البريد مسجّلاً، سيصلك رابط لتعيين كلمة مرور جديدة', 'envelope-simple'))
            .catch(e => { v.err = { email: authErr(e)[1] }; renderAuth(v); });
          return;
        }
        v.method = 'phone'; v.err = {}; renderAuth(v); toast('سجّل الدخول برقم جوالك وسنرسل لك رمز تحقق', 'device-mobile'); return; }
      if (t.closest('[data-otp-resend]')) {
        const v = authView();
        if (FB) {
          const wait = Math.ceil((60000 - (Date.now() - (v.sentAt || 0))) / 1000);
          if (wait > 0) { toast(`انتظر ${wait} ثانية قبل طلب رمز جديد`, 'clock'); return; }
          sendSms(v).then(() => { v.sentAt = Date.now(); v.err = {}; renderAuth(v); toast('أرسلنا رمزاً جديداً', 'chat-circle-dots'); }).catch(e => { v.err = { otp: smsErr(e) }; renderAuth(v); });
          return;
        }
        v.code = String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000)); v.tries = 0; v.err = {}; renderAuth(v); toast('أرسلنا رمزاً جديداً', 'chat-circle-dots'); return;
      }
      if (t.closest('[data-otp-edit]')) { const v = authView(); v.step = 'form'; v.err = {}; renderAuth(v); return; }
      if (t.closest('[data-pf-edit]')) { renderProfile(true); $('#pfName')?.focus(); return; }
      if (t.closest('[data-pf-cancel]')) { renderProfile(); return; }
      if (t.closest('[data-go-passport]')) { closeAll(); setTimeout(() => $('#passport').scrollIntoView({ behavior: 'smooth' }), 150); return; }
      const del = t.closest('[data-delete-account]');
      if (del) {
        if (!del.dataset.sure) { del.dataset.sure = 1; del.innerHTML = ic('warning') + ' اضغط مرة أخرى: سيُحذف حسابك وكل حجوزاتك ونقاطك نهائياً'; setTimeout(() => { if (del.isConnected) { delete del.dataset.sure; del.innerHTML = ic('trash') + ' حذف حسابي نهائياً'; } }, 4000); return; }
        deleteAccount(del); return;
      }
      const so = t.closest('[data-signout]');
      if (so) {
        if (!so.dataset.sure) { so.dataset.sure = 1; so.innerHTML = ic('warning') + ' اضغط مرة أخرى لتأكيد الخروج'; setTimeout(() => { if (so.isConnected) { delete so.dataset.sure; so.innerHTML = ic('sign-out') + ' تسجيل الخروج'; } }, 3000); return; }
        const n = me()?.name, wasCloud = !!cloudMe(); if (window.google?.accounts?.id) google.accounts.id.disableAutoSelect(); if (wasCloud) cloudSignOut(); state.session = null; state.traveler = {}; save(); refresh(); closeAll(); toast('إلى اللقاء' + (n ? ' يا ' + n : '') + (wasCloud ? '! حجوزاتك محفوظة في حسابك' : '! سُجّل خروجك'), 'sign-out'); return;
      }

      const fav = t.closest('[data-fav]');
      if (fav) {
        ev.stopPropagation();
        const id = fav.dataset.fav, i = state.favs.indexOf(id);
        if (i >= 0) state.favs.splice(i, 1); else state.favs.push(id);
        save(); toast(i >= 0 ? 'أُزيلت من المفضلة' : 'أُضيفت إلى المفضلة', 'heart');
        $$(`[data-fav="${id}"]`).forEach(f => { f.classList.toggle('on', i < 0); f.innerHTML = ic('heart', i < 0 ? 'ph-fill' : 'ph'); f.classList.remove('pop'); void f.offsetWidth; f.classList.add('pop'); });
        $('#favCount').textContent = state.favs.length; $('#favCount').hidden = !state.favs.length; $('#favBtn').classList.toggle('has', state.favs.length > 0);
        return;
      }
      const svc = t.closest('[data-svc]');
      if (svc) { ui.cat = svc.dataset.svc; renderChips(); renderGrid(); if (svc.classList.contains('svc')) goExp(); return; }
      const sg = t.closest('[data-sg]');
      if (sg) { ui.guests = Math.max(1, Math.min(12, ui.guests + +sg.dataset.sg)); $('#sGuests').textContent = ui.guests; return; }
      const reg = t.closest('[data-region]');
      if (reg) { ui.f.region = reg.dataset.region; $('#sQuery').value = ''; ui.q = ''; $('#suggest').classList.remove('open'); renderGrid(); goExp(); return; }
      const tr = t.closest('[data-trail]');
      if (tr) { ui.trailQ = tr.dataset.trail; $('#trailSearch').value = ui.trailQ; ui.gov = 'الكل'; $('#suggest').classList.remove('open'); renderTrails(); $('#trails').scrollIntoView({ behavior: 'smooth' }); return; }
      if (t.closest('[data-clear]')) { clearFilters(); return; }
      const f = t.closest('[data-f]');
      if (f) { const k = f.dataset.f; ui.f[k] = k === 'family' ? !ui.f.family : (ui.f[k] === f.dataset.v ? '' : f.dataset.v); renderFilterPanel(); renderGrid(); return; }
      if (t.closest('#fReset')) { ui.f = blankF(); renderFilterPanel(); renderGrid(); return; }
      if (t.closest('#fApply')) { ui.fOpen = false; renderFilterPanel(); return; }
      const v = t.closest('[data-view]');
      if (v) { setView(v.dataset.view); return; }
      if (t.closest('[data-tab="map"]')) { ev.preventDefault(); setView('map'); goExp(); return; }
      const mrow = t.closest('[data-mrow]');
      if (mrow) { openDetail(mrow.dataset.mrow); return; }
      const cardEl = t.closest('.card[data-id]');
      if (cardEl) { openDetail(cardEl.dataset.id); return; }
      const op = t.closest('[data-open]');
      if (op) { $('#suggest').classList.remove('open'); openDetail(op.dataset.open); return; }
      const m = t.closest('[data-m]');
      if (m) { ui.month = +m.dataset.m; renderSeason(); return; }
      const gv = t.closest('[data-gov]');
      if (gv) { ui.gov = gv.dataset.gov; renderTrails(); return; }
      const df = t.closest('#diffFilter [data-d]');
      if (df) { ui.trailD = df.dataset.d; $$('#diffFilter button').forEach(x => x.classList.toggle('on', x === df)); renderTrails(); return; }
      const route = t.closest('[data-route]');
      if (route) { bookRoute(route.dataset.route); return; }

      /* صفحة التجربة */
      const tier = t.closest('[data-tier]');
      if (tier) { bk.tier = tier.dataset.tier; renderBook(); return; }
      const dt = t.closest('[data-date]');
      if (dt) { bk.date = dt.dataset.date; fitBk(); renderBook(); return; }
      const sl = t.closest('[data-t]');
      if (sl) { bk.time = sl.dataset.t; fitBk(); renderBook(); return; }
      const px = t.closest('[data-pax]');
      if (px) { const k = px.dataset.pax; bk[k] = Math.max(k === 'adults' ? 1 : 0, bk[k] + +px.dataset.d); renderBook(); return; }
      const star = t.closest('[data-star]');
      if (star) { rvStars = +star.dataset.star; $$('#starPick button').forEach(b => b.classList.toggle('on', +b.dataset.star <= rvStars)); return; }
      if (t.closest('[data-rvedit]')) { rvEdit = true; $('#revBox').innerHTML = revBoxHTML(cur); $('#rvText')?.focus(); return; }
      const rvd = t.closest('[data-rvdel]');
      if (rvd) { if (!rvDelArm) { rvDelArm = 1; $('#revBox').innerHTML = revBoxHTML(cur); setTimeout(() => { if (rvDelArm && cur && $('#revBox')) { rvDelArm = 0; $('#revBox').innerHTML = revBoxHTML(cur); } }, 4000); } else deleteReview(cur, rvd.dataset.rvdel); return; }
      if (t.closest('[data-scroll-book]')) { $('#book').scrollIntoView({ behavior: 'smooth' }); return; }
      if (t.closest('#goCheckout')) { startCheckout([{ expId: cur.id, ...bk, addons: [...bk.addons] }]); return; }
      const back = t.closest('[data-back]');
      if (back) { uiBack(); return; }
      const cs = t.closest('[data-ckstep]');
      if (cs) { ck.step = +cs.dataset.ckstep; renderCheckout(); return; }
      if (t.closest('#promoBtn')) {
        const code = $('#promoIn').value.trim().toUpperCase();
        if (PROMOS[code]) { ck.code = code; toast(`تم تطبيق ${PROMOS[code].label}`, 'ticket'); } else { ck.code = ''; toast('كود الخصم غير صحيح', 'warning'); }
        renderCheckout(); return;
      }
      const ckc = t.closest('#ckConfirm'); if (ckc) { confirmCheckout(ckc); return; }
      const sh = t.closest('[data-share]');
      if (sh) {
        const e = byId(sh.dataset.share);
        // التجارب المدمجة لها صفحة ثابتة بمعاينة جميلة عند المشاركة؛ تجارب الشركاء تفتح من الرابط المباشر
        const base = new URL('./', location.href).href;
        const link = e.partner ? `${base}#exp=${e.id}` : `${base}${EN ? 'en/' : ''}x/${e.id}/`;
        const text = `${e.title}: ${e.tagline} (MAZAR OMAN)`;
        if (navigator.share) { navigator.share({ title: e.title, text, url: link }).catch(() => {}); return; }
        const all = text + '\n' + link;
        if (navigator.clipboard) navigator.clipboard.writeText(all).then(() => toast('نُسخ رابط التجربة للمشاركة', 'copy')).catch(() => toast(all, 'share-network'));
        else toast(all, 'share-network');
        return;
      }

      /* الدرج */
      const dtab = t.closest('[data-dtab]');
      if (dtab) { dTab = dtab.dataset.dtab; renderDrawer('bookings'); return; }
      const tk = t.closest('[data-ticket]');
      if (tk) { openDrawer('ticket:' + tk.dataset.ticket); return; }
      const cancel = t.closest('[data-cancel]');
      if (cancel) {
        const late = !!cancel.dataset.late;
        if (!cancel.dataset.sure) { cancel.dataset.sure = 1; cancel.innerHTML = `${ic('warning')} ${late ? 'إلغاء متأخر، اضغط للتأكيد' : 'اضغط للتأكيد'}`; setTimeout(() => { if (cancel.isConnected) { delete cancel.dataset.sure; cancel.innerHTML = `${ic('x-circle')} ${late ? 'إلغاء متأخر' : 'إلغاء'}`; } }, 3000); return; }
        const cb = state.bookings.find(b => b.id === cancel.dataset.cancel);
        if (!cb) return;
        if (hoursLeft(cb) <= 0) { toast('بدأت الرحلة، لا يمكن إلغاء الحجز الآن', 'lock-simple'); renderDrawer('bookings'); return; }
        const done = () => { state.bookings = state.bookings.filter(b => b.id !== cb.id); save(); refresh(); renderDrawer('bookings'); toast(late ? 'أُلغي الحجز (إلغاء متأخر). لم يُخصم أي مبلغ' : 'أُلغي الحجز. لن يُخصم أي مبلغ'); };
        if (CLOUD && cb.sync === 'ok' && window.firebase?.firestore) {
          cancel.disabled = true;
          cloudCancel(cb).then(() => { done(); mailProvider(cb.id, 'cancel'); })
            .catch(e => { console.warn('cancel sync', e?.code); cancel.disabled = false; renderDrawer('bookings'); toast(e?.code === 'permission-denied' ? 'لا يمكن إلغاء هذا الحجز الآن: بدأت الرحلة أو تغيّرت حالته' : 'تعذّر الإلغاء، تحقق من الاتصال وحاول مرة أخرى', 'warning-circle'); });
          return;
        }
        done(); return;
      }
      const dr = t.closest('[data-drawer]');
      if (dr) { ev.preventDefault(); openDrawer(dr.dataset.drawer); return; }
      const guide = t.closest('[data-guide]');
      if (guide) { toast(`استلمنا طلب مرشد لمسار "${guide.dataset.guide}". سنتواصل معك خلال 24 ساعة`, 'user-circle-check'); return; }
      const cl = t.closest('[data-close]');
      if (cl) {
        const href = cl.getAttribute('href');
        if (href?.startsWith('#')) { ev.preventDefault(); setTimeout(() => $(href)?.scrollIntoView({ behavior: 'smooth' }), 150); }
        closeAll();
      }
    });

    /* نقاط شرائح صور البطاقات */
    document.addEventListener('scroll', ev => {
      const s = ev.target; if (!s.classList?.contains('slides')) return;
      const i = Math.round(Math.abs(s.scrollLeft) / s.clientWidth);
      $$('.dots span', s.parentElement).forEach((d, j) => d.classList.toggle('on', i === j));
    }, true);

    document.addEventListener('keydown', ev => {
      const ot = ev.target.closest?.('[data-otp]');
      if (ot && ev.key === 'Backspace' && !ot.value) $$('[data-otp]')[+ot.dataset.otp - 1]?.focus();
      if (ev.key === 'Escape') { $('#suggest').classList.remove('open'); if (views.length) uiBack(); }
      if (ev.key === 'Enter' && ev.target.matches('.card[data-id]')) openDetail(ev.target.dataset.id);
    });
  }

  /* ---------- البدء ---------- */
  initHero(); renderServices(); renderChips(); renderRoutes(); renderTrails();
  $('#faqMain').innerHTML = faqHTML(FAQ_MAIN);
  bind(); refresh(); tipOfDay(); cloudResume();
  /* ظهور ناعم للأقسام وعناوينها عند التمرير */
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }), { rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('.section-head, .services, .routes, .passport, .faq, .trust-row').forEach(el => { el.classList.add('reveal'); io.observe(el); });
  }
  if (EN) document.querySelectorAll('[data-pages]').forEach(a => { a.href = 'en/x/'; });
  fetchPartners().catch(e => console.warn('partners', e));
  fetchReviews();

  /* رابط «عرض التذكرة» من بريد التأكيد: ‎#ticket=XXXXXX */
  function ticketFromLink() {
    // رابط تجربة محددة (من لوحة المزوّد): ‎#exp=ID
    const x = location.hash.match(/^#exp=([a-z0-9-]{2,40})$/);
    if (x) {
      history.replaceState(null, '', location.pathname + location.search);
      const tryX = () => EXPERIENCES.some(e => e.id === x[1]) && (openDetail(x[1]), true);
      if (!tryX()) fetchPartners().catch(() => {}).then(() => { if (!tryX()) toast('هذه التجربة غير متاحة حالياً', 'compass'); });
      return;
    }
    // رابط «قيّم رحلتك» من بريد ما بعد الرحلة: ‎#review=ID:EXP[:نجوم]
    const rv = location.hash.match(/^#review=([A-Z0-9]{6}):([a-z0-9-]{2,40})(?::([1-5]))?$/);
    if (rv) { history.replaceState(null, '', location.pathname + location.search); reviewFromLink(rv[1], rv[2], +rv[3] || 0); return; }
    const m = location.hash.match(/^#ticket=([A-Z0-9]{6})$/);
    if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    const tryOpen = () => state.bookings.some(b => b.id === m[1]) && (openDrawer('ticket:' + m[1]), true);
    // الحساب السحابي قد يحتاج ثوانٍ لتحميل الحجوزات
    if (!tryOpen()) setTimeout(() => { if (!tryOpen()) toast(cloudMe() ? 'لم نجد هذا الحجز في حسابك' : 'افتح الرابط من الجهاز الذي حجزت منه، أو سجّل الدخول لعرض تذكرتك', 'ticket'); }, 3500);
  }
  function reviewFromLink(id, expId, stars) {
    const show = () => {
      if (!byId(expId)) return false;
      rvPreset = stars; openDetail(expId);
      setTimeout(() => {
        const box = document.querySelector('#revBox'); box?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        const t = document.querySelector('#rvText'); if (t) t.focus({ preventScroll: true });
        else if (!state.bookings.some(b => b.id === id)) toast(cloudMe() ? 'لم نجد هذا الحجز في حسابك' : 'افتح الرابط من الجهاز الذي حجزت منه، أو سجّل الدخول لتقييم رحلتك', 'star');
      }, 700);
      return true;
    };
    // الحجوزات السحابية والتقييمات قد تحتاج ثوانٍ لتحميلها
    const go2 = () => { if (!show()) fetchPartners().catch(() => {}).then(() => { if (!show()) toast('هذه التجربة غير متاحة حالياً', 'compass'); }); };
    if (state.bookings.some(b => b.id === id)) Promise.resolve(fetchReviews(true)).finally(go2); else setTimeout(() => Promise.resolve(fetchReviews(true)).finally(go2), 2500);
  }
  ticketFromLink();
  addEventListener('hashchange', ticketFromLink);

  /* تطبيق قابل للتثبيت ويعمل بدون إنترنت (فقط على الموقع المنشور أو localhost) */
  if ('serviceWorker' in navigator && /^https:\/\/khalifa-1h\.github\.io$|^http:\/\/localhost(:\d+)?$/.test(location.origin)) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  addEventListener('offline', () => toast('أنت غير متصل بالإنترنت. يمكنك تصفّح التجارب وتذاكرك المحفوظة', 'wifi-slash'));
  addEventListener('online', () => toast('عاد الاتصال بالإنترنت', 'wifi-high'));
}
