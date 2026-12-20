/* MAZAR OMAN — اللغة: العربية افتراضياً، والإنجليزية اختيارياً.
   - يُحفظ الاختيار في المتصفح (mazar.lang)، ويمكن فتح أي صفحة بـ ?lang=en أو ?lang=ar.
   - في الوضع الإنجليزي يُحمَّل قاموس i18n-en.js، وتُترجَم النصوص عند ظهورها في الصفحة
     (نص كامل، أو قالب بأرقام #، أو نمط فيه قيم متغيرة)، ويُقلب اتجاه الصفحة إلى LTR.
   - ما لا يوجد له ترجمة يبقى بالعربية كما هو (مثل نصوص يكتبها المزوّدون). */
(() => {
  'use strict';
  const KEY = 'mazar.lang';
  let lang = 'ar';
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'en' || q === 'ar') localStorage.setItem(KEY, q);
    lang = localStorage.getItem(KEY) === 'en' ? 'en' : 'ar';
  } catch { /* التخزين غير متاح */ }
  const en = lang === 'en';
  const root = document.documentElement;
  root.lang = lang; root.dir = en ? 'ltr' : 'rtl';

  /* الوضع الليلي/النهاري: اختيار المستخدم (mazar.theme) أو إعداد الجهاز، قبل رسم الصفحة لتجنّب الوميض.
     أي عنصر يحمل data-theme-toggle يبدّل بين الوضعين. */
  const THEME = 'mazar.theme';
  const sysDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const applyTheme = t => {
    root.dataset.theme = t;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#061a1f' : '#062a33');
  };
  let saved = null; try { saved = localStorage.getItem(THEME); } catch { /* */ }
  applyTheme(saved === 'dark' || saved === 'light' ? saved : sysDark() ? 'dark' : 'light');
  document.addEventListener('DOMContentLoaded', () => applyTheme(root.dataset.theme)); // لون شريط المتصفح بعد قراءة الوسوم
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', e => { let s2 = null; try { s2 = localStorage.getItem(THEME); } catch { /* */ } if (!s2) applyTheme(e.matches ? 'dark' : 'light'); });
  document.addEventListener('click', ev => {
    if (!ev.target.closest?.('[data-theme-toggle]')) return;
    const t = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(THEME, t); } catch { /* */ }
    applyTheme(t);
  });

  const AR = /[\u0600-\u06FF]/;
  const I = window.EOM_I18N = {
    lang, en,
    locale: en ? 'en-GB' : 'ar-OM-u-nu-latn',
    set(l) { try { localStorage.setItem(KEY, l); } catch { /* */ } const u = new URL(location.href); u.searchParams.delete('lang'); location.replace(u.href); },
    toggle() { I.set(en ? 'ar' : 'en'); },
    dict: {}, nums: {}, pats: [], data: null,
    t: s => s,
  };
  window.T = s => I.t(s);

  /* زر/رابط تبديل اللغة: أي عنصر يحمل data-lang-toggle */
  document.addEventListener('click', ev => {
    const b = ev.target.closest?.('[data-lang-toggle]');
    if (b) { ev.preventDefault(); I.toggle(); }
  });
  const labelToggles = () => document.querySelectorAll('[data-lang-toggle]').forEach(b => {
    b.lang = en ? 'ar' : 'en';
    b.setAttribute('aria-label', en ? 'العربية' : 'English');
    b.title = en ? 'العربية' : 'English';
    b.textContent = b.tagName === 'BUTTON' && !b.dataset.full ? (en ? 'ع' : 'EN') : (en ? 'العربية' : 'English');
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', labelToggles); else labelToggles();
  if (!en) return;

  /* إخفاء قصير حتى تُترجم الصفحة لتجنّب وميض النص العربي */
  root.classList.add('i18n-wait');
  const st = document.createElement('style');
  st.textContent = 'html.i18n-wait body{visibility:hidden}';
  document.head.appendChild(st);
  const reveal = () => root.classList.remove('i18n-wait');
  setTimeout(reveal, 2500);

  const me = document.currentScript?.src || 'i18n.js?v=1';
  document.write(`<script src="${me.replace(/i18n\.js/, 'i18n-en.js')}"><\/script>`);

  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let compiled = null;
  const compile = () => {
    compiled = I.pats.map(([a, e]) => {
      const parts = a.split('{}').map(p => esc(p).replace(/\s+/g, '\\s*'));
      return [new RegExp('^' + parts.join('([\\s\\S]+?)') + '$'), e];
    });
  };

  /* ترجمة نص واحد: كامل ← قالب أرقام ← نمط بقيم متغيرة (تُترجم القيم بدورها) */
  const one = (s, depth = 0) => {
    if (!s || !AR.test(s)) return s;
    const k = s.replace(/\s+/g, ' ').trim();
    if (I.dict[k] != null) return I.dict[k];
    const ns = k.match(/\d+(?:[.,]\d+)*/g);
    if (ns) {
      const tk = k.replace(/\d+(?:[.,]\d+)*/g, '#');
      const tv = I.nums[tk];
      if (tv != null) {
        if (typeof tv === 'function') return tv(...ns.map(Number), ns);
        let i = 0; return tv.replace(/#/g, () => ns[i++] ?? '');
      }
    }
    if (depth > 2) return s;
    if (!compiled) compile();
    for (const [re, e] of compiled) {
      const m = k.match(re);
      if (!m) continue;
      const g = m.slice(1).map(x => one(x, depth + 1));
      let i = 0;
      return typeof e === 'function' ? e(...g) : e.replace(/\{(\d?)\}/g, (_, n) => g[n === '' ? i++ : +n] ?? '');
    }
    /* نص مركّب بفواصل: ترجمة كل جزء على حدة */
    if (depth < 2 && /[·،|]/.test(k)) {
      const parts = k.split(/(\s*[·|]\s*|،\s*)/);
      if (parts.length > 1) {
        const out = parts.map(p => /^\s*[·|]\s*$/.test(p) ? p : /^،\s*$/.test(p) ? ', ' : one(p, depth + 1));
        const r = out.join('');
        if (r !== k) return r;
      }
    }
    return s;
  };
  I.t = s => {
    if (!AR.test(s || '')) return s;
    const lead = s.match(/^\s*/)[0], tail = s.match(/\s*$/)[0];
    const r = one(s);
    return r === s ? s : lead + r + tail;
  };

  const ATTRS = ['placeholder', 'aria-label', 'title', 'alt', 'data-label', 'content'];
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'NOSCRIPT']);
  const doEl = el => {
    for (const a of ATTRS) {
      const val = el.getAttribute?.(a);
      if (val && AR.test(val)) {
        if (a === 'content' && !/^(description|og:|twitter:)/.test(el.getAttribute('name') || el.getAttribute('property') || '')) continue;
        const r = I.t(val); if (r !== val) el.setAttribute(a, r);
      }
    }
    if (el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit') && AR.test(el.value)) el.value = I.t(el.value);
  };
  const doText = n => {
    const p = n.parentNode;
    if (!p || SKIP.has(p.nodeName) || p.closest?.('[data-noi18n],[contenteditable]')) return;
    const d = n.data;
    if (!AR.test(d)) return;
    const r = I.t(d);
    if (r !== d) n.data = r;
  };
  const walk = node => {
    if (node.nodeType === 3) return doText(node);
    if (node.nodeType !== 1) return;
    doEl(node);
    if (SKIP.has(node.nodeName)) return;
    const tw = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let c;
    while ((c = tw.nextNode())) c.nodeType === 3 ? doText(c) : doEl(c);
  };
  I.walk = walk;

  let ready = false;
  const queue = [];
  const mo = new MutationObserver(list => {
    if (!ready) { queue.push(...list); return; }
    for (const m of list) {
      if (m.type === 'characterData') doText(m.target);
      else if (m.type === 'attributes') doEl(m.target);
      else m.addedNodes.forEach(walk);
    }
  });
  mo.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });

  /* يستدعيها i18n-en.js بعد تحميل القاموس */
  I.ready = () => {
    ready = true; compiled = null;
    walk(root);
    queue.length = 0;
    const done = () => { walk(document.body || root); reveal(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', done); else done();
  };

  /* تطبيق ترجمة المحتوى على بيانات data.js (تُستدعى من app.js وprovider.js قبل أول عرض) */
  I.applyData = () => {
    const D = I.data;
    if (!D || I.applied) return; I.applied = true;
    const put = (obj, tr) => { if (obj && tr) for (const k in tr) if (tr[k] != null) obj[k] = tr[k]; };
    if (typeof EXPERIENCES !== 'undefined') EXPERIENCES.forEach(e => {
      const t = D.exp[e.id]; if (!t) return;
      e.arTitle = e.title; e.arEn = e.en;
      put(e, t); e.title = e.en || e.title; e.en = e.arTitle;
      I.dict[e.arTitle] = e.title; // عناوين محفوظة بالعربية في الحجوزات
    });
    if (typeof ROUTES !== 'undefined') ROUTES.forEach(r => put(r, D.routes[r.id]));
    if (typeof CATEGORIES !== 'undefined') CATEGORIES.forEach(c => put(c, D.cats[c.id]));
    if (typeof BADGES !== 'undefined') BADGES.forEach(b => put(b, D.badges[b.id]));
    if (typeof LEVELS !== 'undefined') LEVELS.forEach((l, i) => put(l, D.levels[i]));
    if (typeof TIERS !== 'undefined') for (const c in TIERS) TIERS[c].forEach(t => put(t, D.tiers[c]?.[t.id]));
    if (typeof ADDONS !== 'undefined') for (const c in ADDONS) ADDONS[c].forEach(a => put(a, D.addons[c]?.[a.id]));
    if (typeof CAT_DESC !== 'undefined') put(CAT_DESC, D.catDesc);
    if (typeof NOT_INCLUDED !== 'undefined') put(NOT_INCLUDED, D.notIncluded);
    if (typeof FAQ !== 'undefined') put(FAQ, D.faq);
    if (typeof ITINERARY !== 'undefined') for (const id in ITINERARY) ITINERARY[id].forEach((s, i) => { const t = D.itinerary[id]?.[i]; if (t) { s[1] = t[0]; s[2] = t[1] ?? s[2]; } });
    if (typeof FLAGS !== 'undefined') for (const id in D.cert) if (FLAGS[id]) FLAGS[id].cert = D.cert[id];
    if (typeof PROMOS !== 'undefined') for (const k in D.promos) if (PROMOS[k]) PROMOS[k].label = D.promos[k];
    if (typeof TIPS !== 'undefined') D.tips.forEach((t, i) => { TIPS[i] = t; });
    if (typeof CITIES !== 'undefined') CITIES.forEach(c => { c[0] = D.cities[c[0]] || c[0]; });
    if (typeof TRAILS !== 'undefined') for (const g in TRAILS) TRAILS[g] = TRAILS[g].map(s => {
      const [n, d, l] = s.split('|');
      return [D.trails[n] || n, d.replace('كم', 'km').replace('حسب المسار', 'Varies'), l].join('|');
    });
  };
})();
