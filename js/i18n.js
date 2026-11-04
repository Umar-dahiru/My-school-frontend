const LANGUAGE_KEY = 'ss_language';
const SUPPORTED = ['en', 'ar'];

const messages = {
  en: {
    'nav.overview': 'Overview',
    'nav.people': 'People and classes',
    'nav.learning': 'Teaching and learning',
    'nav.communication': 'Communication',
    'nav.administration': 'Administration',
    'page.dashboard': 'Dashboard',
    'page.overview': 'Needs attention',
    'page.students': 'Students',
    'page.teachers': 'Teachers',
    'page.classes': 'Classes',
    'page.subjects': 'Subjects',
    'page.promotions': 'Promotion',
    'page.assessments': 'Assessments',
    'page.review': 'Results review',
    'page.attendance': 'Attendance',
    'page.exams': 'Exam questions',
    'page.reports': 'Results',
    'page.announcements': 'Announcements',
    'page.sms': 'SMS',
    'page.activity': 'Activity log',
    'page.admins': 'Administrators',
    'page.settings': 'Settings',
    'action.changePassword': 'Change password',
    'action.logout': 'Log out',
    'action.menu': 'Menu',
    'action.closeSidebar': 'Close sidebar',
    'action.switchTheme': 'Switch theme',
    'action.language': 'العربية',
    'state.loading': 'Loading...',
    'auth.signIn': 'Sign in',
    'auth.email': 'Email',
    'auth.password': 'Password',
    'auth.show': 'Show',
    'auth.hide': 'Hide',
    'auth.enterEmail': 'Enter your email.',
    'auth.invalidEmail': 'Enter a valid email address.',
    'auth.enterPassword': 'Enter your password.',
    'auth.signingIn': 'Signing in...',
    'auth.accountHelp': 'Sign in with the account created by your administrator.'
  },
  ar: {
    'nav.overview': 'نظرة عامة',
    'nav.people': 'الأفراد والفصول',
    'nav.learning': 'التعليم والتعلّم',
    'nav.communication': 'التواصل',
    'nav.administration': 'الإدارة',
    'page.dashboard': 'لوحة التحكم',
    'page.overview': 'أمور تحتاج إلى متابعة',
    'page.students': 'الطلاب',
    'page.teachers': 'المعلمون',
    'page.classes': 'الفصول',
    'page.subjects': 'المواد الدراسية',
    'page.promotions': 'الترفيع',
    'page.assessments': 'التقييمات',
    'page.review': 'مراجعة النتائج',
    'page.attendance': 'الحضور والغياب',
    'page.exams': 'أسئلة الامتحانات',
    'page.reports': 'النتائج',
    'page.announcements': 'الإعلانات',
    'page.sms': 'الرسائل النصية',
    'page.activity': 'سجل النشاط',
    'page.admins': 'المسؤولون',
    'page.settings': 'الإعدادات',
    'action.changePassword': 'تغيير كلمة المرور',
    'action.logout': 'تسجيل الخروج',
    'action.menu': 'القائمة',
    'action.closeSidebar': 'إغلاق القائمة الجانبية',
    'action.switchTheme': 'تغيير المظهر',
    'action.language': 'English',
    'state.loading': 'جارٍ التحميل...',
    'auth.signIn': 'تسجيل الدخول',
    'auth.email': 'البريد الإلكتروني',
    'auth.password': 'كلمة المرور',
    'auth.show': 'إظهار',
    'auth.hide': 'إخفاء',
    'auth.enterEmail': 'أدخل بريدك الإلكتروني.',
    'auth.invalidEmail': 'أدخل عنوان بريد إلكتروني صحيحًا.',
    'auth.enterPassword': 'أدخل كلمة المرور.',
    'auth.signingIn': 'جارٍ تسجيل الدخول...',
    'auth.accountHelp': 'سجّل الدخول باستخدام الحساب الذي أنشأه مسؤول النظام.'
  }
};

export function getLanguage() {
  const saved = localStorage.getItem(LANGUAGE_KEY);
  return SUPPORTED.includes(saved) ? saved : 'en';
}

export function t(key) {
  const language = getLanguage();
  return messages[language]?.[key] ?? messages.en[key] ?? key;
}

export function setLanguage(language) {
  if (!SUPPORTED.includes(language)) return false;
  localStorage.setItem(LANGUAGE_KEY, language);
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  return true;
}

export function initializeLanguage() {
  setLanguage(getLanguage());
}

export function toggleLanguage() {
  setLanguage(getLanguage() === 'en' ? 'ar' : 'en');
  location.reload();
}
