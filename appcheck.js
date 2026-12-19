/* =========================================================
   MAZAR OMAN — Firebase App Check
   يثبت لقاعدة البيانات أن الطلب قادم من موقعنا الحقيقي (reCAPTCHA Enterprise، بدون أي سؤال للزائر)،
   فلا يستطيع سكربت آلي استعمال مفتاح المشروع لقراءة البيانات أو إغراق الحجوزات.
   يعمل فقط على العناوين في cloudOrigins، ويجب أن يكون النطاق مضافاً إلى مفتاح reCAPTCHA.
   ========================================================= */
(() => {
  const CFG = window.EXPLORE_OM_CONFIG || {};
  const KEY = CFG.appCheckKey || '', FB = CFG.firebase || {};
  const ON = !!(KEY && FB.apiKey && (CFG.cloudOrigins || []).includes(location.origin));
  const BASE = 'https://www.gstatic.com/firebasejs/10.14.1/';
  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  let ready = null;

  /* يُستدعى قبل أي استخدام لـ Firestore أو Auth: ينشئ تطبيق Firebase ويفعّل App Check عليه مرة واحدة */
  const init = () => ready ||= (async () => {
    if (!ON) return false;
    if (!window.firebase?.initializeApp) await load(BASE + 'firebase-app-compat.js');
    if (!firebase.appCheck) await load(BASE + 'firebase-app-check-compat.js');
    if (!firebase.apps.length) firebase.initializeApp(FB);
    firebase.appCheck().activate(new firebase.appCheck.ReCaptchaEnterpriseProvider(KEY), true);
    return true;
  })().catch(e => { ready = null; console.warn('app check', e); return false; });

  /* رمز App Check لطلبات REST ولسكربت البريد. إن تعذّر نُكمل بدونه: قبل فرض الحماية لا يمنع شيئاً */
  async function token() {
    try {
      if (!(await init())) return '';
      const t = await Promise.race([firebase.appCheck().getToken(), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 8000))]);
      return t.token || '';
    } catch (e) { console.warn('app check token', e?.code || e?.message || e); return ''; }
  }
  const headers = async (h = {}) => { const t = await token(); return t ? { ...h, 'X-Firebase-AppCheck': t } : h; };

  window.EOM_APPCHECK = { on: ON, init, token, headers };
})();
