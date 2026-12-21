/* اسعار مصر — إعدادات الاتصال بقاعدة البيانات (Supabase).
   المفتاح ده publishable (آمن في المتصفح). لو القيم فضيت، الموقع بيرجع للبيانات المدمجة.
   لما تحط الرابط والمفتاح هنا، الموقع بيقرأ الأسعار الحية تلقائيًا ولو النت وقع بيرجع للملف المدمج. */
window.EGY_CONFIG = {
  apiUrl: "https://iygnolpkrfhzixebfqch.supabase.co",
  apiKey: "sb_publishable_bLJFT8wTFXlb4jtBwLPM6w_7qkoAlAj",
  /* بلاغات «دفعت كام» في قسم القطارات: مقفولة لحد ما قيد price_reports_mode_chk يسمح بـtrain */
  railReports: true,
  /* قراءة الزوار من ملفات ثابتة (snapshot) بدل قاعدة البيانات.
     المؤشر latest.json صغير وبيتقرأ بكاش دقيقة، والملفات اللي هو بيشاور عليها
     اسمها فيه hash وبتتكاش سنة كاملة. لو الملفات مش موجودة، الموقع بيرجع
     لقراءة قاعدة البيانات زي الأول، وبعدها للداتا المدمجة.
     التحويل لأي استضافة تانية = تغيير base لوحده.
     publish:false معناها إن الكارت في الأدمن للعرض بس (البريفير بينشر بالـdeploy). */
  staticData: { base: "/snap/", pointer: "latest.json", publish: false }
};
