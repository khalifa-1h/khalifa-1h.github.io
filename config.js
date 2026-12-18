/* إعدادات المنصة
   googleClientId: معرّف عميل OAuth من Google Cloud Console (نوع "Web application").
   اتركه فارغاً لإخفاء تسجيل الدخول بحساب Google (يظهر الزر "قريباً").
   يجب إضافة عنوان الموقع (مثل http://localhost:5173) في "Authorized JavaScript origins".
   معرّف العميل ليس سراً ويجوز وضعه هنا؛ لا تضع هنا أبداً "Client secret".
   googleOrigins: العناوين المسجّلة نفسها في Google Cloud؛ على أي عنوان آخر يظهر الزر "قريباً"
   (عند نشر الموقع على نطاق حقيقي أضفه هنا وفي Google Cloud معاً).
   appleServiceId: معرّف الخدمة (Services ID) من Apple Developer، مثل com.exploreom.web؛ فارغ = زر Apple "قريباً".
   appleRedirectURI: نفس Return URL المسجّل عند Apple (يجب أن يكون https، ولا يعمل localhost).
   appleOrigins: العناوين التي يظهر فيها زر Apple. */
window.EXPLORE_OM_CONFIG = {
  googleClientId: '34482299087-9edp0fkul8908q1vkv5lllh6pdeh587m.apps.googleusercontent.com',
  googleOrigins: ['https://khalifa-1h.github.io', 'http://localhost:5173', 'http://localhost'],
  appleServiceId: '',
  appleRedirectURI: 'https://khalifa-1h.github.io/',
  appleOrigins: ['https://khalifa-1h.github.io']
};
