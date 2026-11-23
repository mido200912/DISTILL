import type { AppLanguage } from '@/theme';

export interface ShieldCopy {
  title: string;
  subtitle: string;
  permissionsTitle: string;
  permAccessibility: string;
  permOverlay: string;
  permUsage: string;
  permActive: string;
  permGrant: string;
  rulesSection: string;
  addAppRule: string;
  emptyTitle: string;
  emptyBody: string;
  reelsOnlyBadge: string;
  fullFrictionBadge: string;
  opensPerDay: string;
  sessionMinutes: string;
  windowLabel: string;
  grayscaleTitle: string;
  grayscaleBody: string;
  grayscaleDeepWorkToggle: string;
  grayscaleAction: string;
  sheetAddTitle: string;
  sheetEditTitle: string;
  pickAppLabel: string;
  searchAppsPlaceholder: string;
  customPackageLabel: string;
  appLabelPlaceholder: string;
  packagePlaceholder: string;
  surgicalReelsLabel: string;
  surgicalReelsHint: string;
  dailyOpenLimitLabel: string;
  dailyOpenUnlimitedHint: string;
  sessionLimitLabel: string;
  allowedWindowLabel: string;
  windowStartPlaceholder: string;
  windowEndPlaceholder: string;
  saveRule: string;
  deleteRule: string;
  cancel: string;
}

const EN_SHIELD_COPY: ShieldCopy = {
  title: 'Shield',
  subtitle: 'Surgical Reels blocking & 10-second friction pauses.',
  permissionsTitle: 'Android Engine Permissions',
  permAccessibility: 'Accessibility',
  permOverlay: 'Overlay',
  permUsage: 'Usage Access',
  permActive: 'Active',
  permGrant: 'Grant',
  rulesSection: 'Protected Apps',
  addAppRule: 'Add App',
  emptyTitle: 'No apps protected yet',
  emptyBody:
    'Add Instagram, YouTube, Facebook, or any installed app to enforce 10-second pauses and Reels/Shorts blocking.',
  reelsOnlyBadge: 'Reels/Shorts Blocked',
  fullFrictionBadge: '10s Friction',
  opensPerDay: 'opens/day',
  sessionMinutes: 'min/session',
  windowLabel: 'Allowed',
  grayscaleTitle: 'Grayscale & Bedtime Mode',
  grayscaleBody:
    'Strip color saturation during Deep Work and before sleep to neutralize feed dopamine.',
  grayscaleDeepWorkToggle: 'Remind for Deep Work blocks',
  grayscaleAction: 'Open Grayscale Settings',
  sheetAddTitle: 'Add Protected App',
  sheetEditTitle: 'Edit Shield Rule',
  pickAppLabel: 'Select an app',
  searchAppsPlaceholder: 'Filter installed apps…',
  customPackageLabel: 'App Name & Package',
  appLabelPlaceholder: 'App label (e.g. Instagram)',
  packagePlaceholder: 'com.instagram.android',
  surgicalReelsLabel: 'Surgical Reels / Shorts Blocker',
  surgicalReelsHint:
    'Auto-exits Reels/Shorts views while keeping DMs, Search & long-form videos usable.',
  dailyOpenLimitLabel: 'Daily open limit',
  dailyOpenUnlimitedHint: '0 = Reels-only (no open cap)',
  sessionLimitLabel: 'Session budget (minutes)',
  allowedWindowLabel: 'Allowed scrolling window (optional)',
  windowStartPlaceholder: '21:00',
  windowEndPlaceholder: '22:00',
  saveRule: 'Save & Sync Shield',
  deleteRule: 'Remove',
  cancel: 'Cancel',
};

const AR_SHIELD_COPY: ShieldCopy = {
  title: 'الدرع',
  subtitle: 'حظر الريلز والشورتس الجراحي وتوقف الـ 10 ثوانٍ.',
  permissionsTitle: 'أذونات محرك أندرويد',
  permAccessibility: 'إمكانية الوصول',
  permOverlay: 'الظهور فوق التطبيقات',
  permUsage: 'إحصاءات الاستخدام',
  permActive: 'مفعّل',
  permGrant: 'تفعيل',
  rulesSection: 'التطبيقات المحمية',
  addAppRule: 'إضافة تطبيق',
  emptyTitle: 'لا توجد تطبيقات محمية بعد',
  emptyBody:
    'أضف إنستغرام أو يوتيوب أو فيسبوك أو أي تطبيق مثبت لتفعيل التوقف لـ 10 ثوانٍ وحظر الريلز.',
  reelsOnlyBadge: 'حظر الريلز/الشورتس',
  fullFrictionBadge: 'توقف 10 ثوانٍ',
  opensPerDay: 'مرات/يوم',
  sessionMinutes: 'د/جلسة',
  windowLabel: 'مسموح',
  grayscaleTitle: 'وضع التدرج الرمادي',
  grayscaleBody:
    'أزل الألوان أثناء العمل العميق وقبل النوم لكسر حلقة الدوبامين في التصفح.',
  grayscaleDeepWorkToggle: 'التذكير أثناء جلسات العمل العميق',
  grayscaleAction: 'فتح إعدادات التدرج الرمادي',
  sheetAddTitle: 'إضافة تطبيق للحماية',
  sheetEditTitle: 'تعديل قاعدة الحماية',
  pickAppLabel: 'اختر تطبيقاً',
  searchAppsPlaceholder: 'ابحث في التطبيقات المثبتة…',
  customPackageLabel: 'اسم التطبيق والحزمة',
  appLabelPlaceholder: 'اسم التطبيق (مثل Instagram)',
  packagePlaceholder: 'com.instagram.android',
  surgicalReelsLabel: 'حظر الريلز / الشورتس فقط',
  surgicalReelsHint:
    'يخرج تلقائياً من الريلز والشورتس مع إبقاء الرسائل والبحث والفيديوهات الطويلة متاحة.',
  dailyOpenLimitLabel: 'الحد اليومي لفتح التطبيق',
  dailyOpenUnlimitedHint: '0 = حظر الريلز فقط دون حد يومي',
  sessionLimitLabel: 'مدة الجلسة (بالدقائق)',
  allowedWindowLabel: 'نافذة التصفح المسموحة (اختياري)',
  windowStartPlaceholder: '21:00',
  windowEndPlaceholder: '22:00',
  saveRule: 'حفظ ومزامنة الدرع',
  deleteRule: 'إزالة',
  cancel: 'إلغاء',
};

export function getShieldCopy(language: AppLanguage): ShieldCopy {
  return language === 'ar' ? AR_SHIELD_COPY : EN_SHIELD_COPY;
}

export const POPULAR_SOCIAL_PRESETS = [
  { packageName: 'com.instagram.android', appLabel: 'Instagram' },
  { packageName: 'com.google.android.youtube', appLabel: 'YouTube' },
  { packageName: 'com.facebook.katana', appLabel: 'Facebook' },
  { packageName: 'com.zhiliaoapp.musically', appLabel: 'TikTok' },
  { packageName: 'com.twitter.android', appLabel: 'X' },
] as const;
