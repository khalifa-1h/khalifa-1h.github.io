/* إعدادات المنصة
   googleClientId: معرّف عميل OAuth من Google Cloud Console (نوع "Web application").
   اتركه فارغاً لإخفاء تسجيل الدخول بحساب Google (يظهر الزر "قريباً").
   يجب إضافة عنوان الموقع (مثل http://localhost:5173) في "Authorized JavaScript origins".
   معرّف العميل ليس سراً ويجوز وضعه هنا؛ لا تضع هنا أبداً "Client secret".
   googleOrigins: العناوين المسجّلة نفسها في Google Cloud؛ على أي عنوان آخر يظهر الزر "قريباً"
   (عند نشر الموقع على نطاق حقيقي أضفه هنا وفي Google Cloud معاً).
   appleServiceId: معرّف الخدمة (Services ID) من Apple Developer، مثل com.exploreom.web؛ فارغ = زر Apple "قريباً".
   appleRedirectURI: نفس Return URL المسجّل عند Apple (يجب أن يكون https، ولا يعمل localhost).
   appleOrigins: العناوين التي يظهر فيها زر Apple.
   firebase: إعدادات تطبيق الويب من Firebase Console لإرسال رموز SMS حقيقية (فارغ = رمز تجريبي يظهر على الشاشة).
   هذه القيم عامة بطبيعتها وليست أسراراً؛ الحماية تكون بقائمة النطاقات المسموح بها في Firebase وبتقييد الرسائل لعُمان.
   smsOrigins: العناوين التي تُرسل منها رسائل SMS حقيقية.
   cloudOrigins: العناوين التي تُحفظ فيها الحسابات والحجوزات في السحابة (Firestore)؛ في غيرها تبقى على الجهاز فقط. */
window.EXPLORE_OM_CONFIG = {
  googleClientId: '34482299087-9edp0fkul8908q1vkv5lllh6pdeh587m.apps.googleusercontent.com',
  googleOrigins: ['https://khalifa-1h.github.io', 'http://localhost:5173', 'http://localhost'],
  appleServiceId: '',
  appleRedirectURI: 'https://khalifa-1h.github.io/',
  appleOrigins: ['https://khalifa-1h.github.io'],
  firebase: { apiKey: 'AIzaSyCsuwjsrSGLgvLAtSgoK9AxQf_WaKP3W90', authDomain: 'explore-om.firebaseapp.com', projectId: 'explore-om', appId: '1:34482299087:web:6648a1c214d4678aabd7ba' },
  // اجعلها true بعد ربط حساب الفوترة في Firebase لتُرسل رسائل SMS حقيقية
  smsLive: false,
  smsOrigins: ['https://khalifa-1h.github.io', 'http://localhost:5173'],
  cloudOrigins: ['https://khalifa-1h.github.io', 'http://localhost:5173'],
  // رابط Google Apps Script (/exec) الذي يرسل بريداً لمزوّد الخدمة عند كل حجز أو إلغاء؛ اتركه فارغاً لإيقاف البريد
  bookingMailHook: 'https://script.google.com/macros/s/AKfycbx-xtiZBtdQMeKXF9JH3fuYma3qyeFm3vuuqOcx8AEqlxao1vpH1ecy6JKVKc9sjRFr9A/exec'
};
