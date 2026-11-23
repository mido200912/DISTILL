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
  tabGroqStt: string;
  tabOpenRouterLlm: string;
  groqPoolSubtitle: string;
  openRouterPoolSubtitle: string;
  keySlotLabel: string;
  keyInputPlaceholder: string;
  primaryModelLabel: string;
  fallbackModelsLabel: string;
  fallbackModelsHint: string;
  statusActive: string;
  statusReady: string;
  statusCooldown: string;
  statusExhausted: string;
  statusInvalid: string;
  statusEmpty: string;
  saveSlot: string;
  clearSlot: string;
  resetPoolStatus: string;
  saveModels: string;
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
  transcribing: 'Transcribing with Groq Whisper…',
  planning: 'Rewriting & distilling via OpenRouter…',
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
  aiSettingsTitle: 'AI Key Pools',
  tabGroqStt: 'Groq · Voice to Text',
  tabOpenRouterLlm: 'OpenRouter · AI Plan',
  groqPoolSubtitle:
    'Used strictly for Whisper Speech-to-Text. Rotates automatically across up to 5 keys.',
  openRouterPoolSubtitle:
    'Used strictly for transcript cleanup, 1+2 planning, and Zod auto-repair. Rotates across up to 5 keys.',
  keySlotLabel: 'Key',
  keyInputPlaceholder: 'Paste key (stored encrypted)',
  primaryModelLabel: 'Primary OpenRouter Model',
  fallbackModelsLabel: 'Fallback OpenRouter Models',
  fallbackModelsHint: 'Comma-separated model IDs',
  statusActive: 'Active',
  statusReady: 'Ready',
  statusCooldown: 'Cooldown',
  statusExhausted: 'Exhausted',
  statusInvalid: 'Invalid',
  statusEmpty: 'Empty',
  saveSlot: 'Save',
  clearSlot: 'Clear',
  resetPoolStatus: 'Reset Pool Status',
  saveModels: 'Save Models',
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
  transcribing: 'جاري تحويل الصوت عبر Groq Whisper…',
  planning: 'جاري تنقيح النص وتوليد خطة 1+2 عبر OpenRouter…',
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
  aiSettingsTitle: 'مجمّع مفاتيح الذكاء',
  tabGroqStt: 'Groq · الصوت إلى نص',
  tabOpenRouterLlm: 'OpenRouter · التخطيط',
  groqPoolSubtitle:
    'مخصص حصرياً لتحويل الصوت إلى نص عبر Whisper مع التبديل التلقائي بين 5 مفاتيح.',
  openRouterPoolSubtitle:
    'مخصص حصرياً لتنقيح النص وتوليد خطة 1+2 مع التبديل التلقائي بين 5 مفاتيح.',
  keySlotLabel: 'مفتاح',
  keyInputPlaceholder: 'الصق المفتاح (يُحفظ مشفراً)',
  primaryModelLabel: 'نموذج OpenRouter الأساسي',
  fallbackModelsLabel: 'نماذج OpenRouter الاحتياطية',
  fallbackModelsHint: 'معرّفات النماذج مفصولة بفاصلة',
  statusActive: 'نشط',
  statusReady: 'جاهز',
  statusCooldown: 'تهدئة مؤقتة',
  statusExhausted: 'منتهي الرصيد',
  statusInvalid: 'غير صالح',
  statusEmpty: 'فارغ',
  saveSlot: 'حفظ',
  clearSlot: 'مسح',
  resetPoolStatus: 'إعادة ضبط حالة المفاتيح',
  saveModels: 'حفظ النماذج',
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
