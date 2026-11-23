import type { AppLanguage } from '@/theme';

export interface VoiceCopy {
  title: string;
  subtitle: string;
  tapToSpeak: string;
  listening: string;
  tapToStop: string;
  typeInstead: string;
  transcribing: string;
  planning: string;
  transcriptLabel: string;
  transcriptPlaceholder: string;
  distillCta: string;
  recordAgain: string;
  previewTitle: string;
  highlightTag: string;
  secondaryTag: string;
  backlogTag: string;
  lockWindowLabel: string;
  applyLockToggle: string;
  bufferPreviewLabel: string;
  moveToBacklog: string;
  applyPlanCta: string;
  discard: string;
  permissionTitle: string;
  permissionBody: string;
  grantPermission: string;
  aiSettingsTitle: string;
  primaryProviderLabel: string;
  groqKeyLabel: string;
  openrouterKeyLabel: string;
  openrouterModelLabel: string;
  configuredBadge: string;
  notSetBadge: string;
  keyPlaceholder: string;
  saveSettings: string;
  clearKey: string;
  openSettings: string;
  retry: string;
  cancel: string;
  languageMixed: string;
  languageArabic: string;
  languageEnglish: string;
}

const EN_VOICE_COPY: VoiceCopy = {
  title: 'Voice-to-Plan',
  subtitle: 'Speak naturally in Arabic, Egyptian dialect, English, or mixed.',
  tapToSpeak: 'Tap to record',
  listening: 'Listening…',
  tapToStop: 'Tap to finish',
  typeInstead: 'Type instead',
  transcribing: 'Transcribing with Whisper…',
  planning: 'Distilling into 1+2 plan…',
  transcriptLabel: 'Editable transcript',
  transcriptPlaceholder: 'Type or speak what you want to accomplish today…',
  distillCta: 'Distill Plan',
  recordAgain: 'Record again',
  previewTitle: 'Plan Preview',
  highlightTag: 'Daily Highlight',
  secondaryTag: 'Secondary (max 2)',
  backlogTag: 'Backlog',
  lockWindowLabel: 'Recommended Focus Lock',
  applyLockToggle: 'Sync lock window to Shield',
  bufferPreviewLabel: 'Resulting 20% Buffer',
  moveToBacklog: 'Move to Backlog',
  applyPlanCta: 'Apply Plan',
  discard: 'Back to transcript',
  permissionTitle: 'Microphone access needed',
  permissionBody:
    'DISTILL needs microphone access to capture 16kHz voice notes. Audio is deleted right after transcription.',
  grantPermission: 'Allow Microphone',
  aiSettingsTitle: 'AI Providers & Keys',
  primaryProviderLabel: 'Primary Planner LLM',
  groqKeyLabel: 'Groq API Key (Whisper STT + Fast LLM)',
  openrouterKeyLabel: 'OpenRouter API Key (Fallback LLM)',
  openrouterModelLabel: 'OpenRouter Model ID',
  configuredBadge: 'Stored securely',
  notSetBadge: 'Not set',
  keyPlaceholder: 'Paste new key (stored in Keystore/Keychain)',
  saveSettings: 'Save Settings',
  clearKey: 'Clear',
  openSettings: 'AI Settings',
  retry: 'Try again',
  cancel: 'Cancel',
  languageMixed: 'AR / EN Mixed',
  languageArabic: 'Arabic',
  languageEnglish: 'English',
};

const AR_VOICE_COPY: VoiceCopy = {
  title: 'التخطيط بالصوت',
  subtitle: 'تحدث بحرية بالعربية أو العامية المصرية أو الإنجليزية أو مزيج بينهما.',
  tapToSpeak: 'اضغط للتسجيل',
  listening: 'جاري الاستماع…',
  tapToStop: 'اضغط للإنهاء',
  typeInstead: 'اكتب بدلاً من ذلك',
  transcribing: 'جاري تحويل الصوت إلى نص…',
  planning: 'جاري تنظيم خطة 1+2…',
  transcriptLabel: 'النص القابل للتعديل',
  transcriptPlaceholder: 'اكتب أو تحدث عما تريد إنجازه اليوم…',
  distillCta: 'توليد الخطة',
  recordAgain: 'تسجيل مرة أخرى',
  previewTitle: 'معاينة الخطة',
  highlightTag: 'الأولوية الأساسية',
  secondaryTag: 'المهام الثانوية (بحد أقصى 2)',
  backlogTag: 'قائمة الانتظار',
  lockWindowLabel: 'نافذة قفل التركيز المقترحة',
  applyLockToggle: 'مزامنة القفل مع الدرع',
  bufferPreviewLabel: 'هامش 20% الناتج',
  moveToBacklog: 'نقل للانتظار',
  applyPlanCta: 'تطبيق الخطة',
  discard: 'رجوع للنص',
  permissionTitle: 'نحتاج إذن الميكروفون',
  permissionBody:
    'يحتاج DISTILL إلى الميكروفون لتسجيل ملاحظتك الصوتية. يُحذف الملف الصوتي فوراً بعد التحويل.',
  grantPermission: 'السماح بالميكروفون',
  aiSettingsTitle: 'مزودو الذكاء والمفاتيح',
  primaryProviderLabel: 'المزود الأساسي للتخطيط',
  groqKeyLabel: 'مفتاح Groq (لـ Whisper والتخطيط السريع)',
  openrouterKeyLabel: 'مفتاح OpenRouter (المزود الاحتياطي)',
  openrouterModelLabel: 'معرّف نموذج OpenRouter',
  configuredBadge: 'محفوظ بأمان',
  notSetBadge: 'غير مضبوط',
  keyPlaceholder: 'الصق المفتاح الجديد (يُحفظ مشفراً)',
  saveSettings: 'حفظ الإعدادات',
  clearKey: 'مسح',
  openSettings: 'إعدادات الذكاء',
  retry: 'إعادة المحاولة',
  cancel: 'إلغاء',
  languageMixed: 'عربي / إنجليزي',
  languageArabic: 'عربي',
  languageEnglish: 'إنجليزي',
};

export function getVoiceCopy(language: AppLanguage): VoiceCopy {
  return language === 'ar' ? AR_VOICE_COPY : EN_VOICE_COPY;
}
