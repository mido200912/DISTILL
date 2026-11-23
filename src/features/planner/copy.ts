import type { AppLanguage } from '@/theme';

export interface PlannerCopy {
  dayWon: string;
  first60Title: string;
  first60Body: string;
  first60Cta: string;
  first60Unlocked: string;
  highlightSection: string;
  highlightEmptyTitle: string;
  highlightEmptyBody: string;
  setHighlight: string;
  startFocus: string;
  completed: string;
  secondarySection: string;
  secondarySlotEmpty: string;
  secondaryFullTitle: string;
  secondaryFullBody: string;
  addToBacklog: string;
  backlogSection: string;
  backlogEmpty: string;
  promoteHighlight: string;
  promoteSecondary: string;
  timelineSection: string;
  deepWork: string;
  shallowWork: string;
  bufferBlock: string;
  bufferHealthy: string;
  bufferOverpacked: string;
  wakeLabel: string;
  sleepLabel: string;
  editSchedule: string;
  saveSchedule: string;
  cancel: string;
  saveTask: string;
  addTask: string;
  editTask: string;
  deleteTask: string;
  taskTitlePlaceholder: string;
  roleLabel: string;
  roleHighlight: string;
  roleSecondary: string;
  roleBacklog: string;
  blockTypeLabel: string;
  durationLabel: string;
  startTimeLabel: string;
  startTimePlaceholder: string;
  slotLimitDemoteHint: string;
  slotLimitBacklogHint: string;
  minutesShort: string;
  hoursShort: string;
  focusModePomodoro: string;
  focusModeStopwatch: string;
  focusWorkPhase: string;
  focusBreakPhase: string;
  focusStart: string;
  focusPause: string;
  focusResume: string;
  focusFinish: string;
  focusCompleteTitle: string;
  focusMarkDone: string;
  focusKeepInProgress: string;
  focusNoTask: string;
  voiceA11yLabel: string;
}

const EN_COPY: PlannerCopy = {
  dayWon: 'Day won',
  first60Title: 'First-60-Minutes Shield',
  first60Body:
    'Distracting apps stay locked for 60m after waking until you begin your highlight.',
  first60Cta: 'Start First Step',
  first60Unlocked: 'Morning shield cleared',
  highlightSection: 'Daily Highlight',
  highlightEmptyTitle: 'Choose one thing that wins today',
  highlightEmptyBody:
    'Pick a single non-negotiable deep work outcome before filling the rest of your day.',
  setHighlight: 'Set Highlight',
  startFocus: 'Start Focus',
  completed: 'Completed',
  secondarySection: 'Secondary Tasks',
  secondarySlotEmpty: 'Open secondary slot',
  secondaryFullTitle: '2 of 2 secondary slots filled',
  secondaryFullBody:
    'Protect your energy: add extra tasks to Backlog or swap an existing slot.',
  addToBacklog: 'Add to Backlog',
  backlogSection: 'Backlog',
  backlogEmpty: 'Nothing parked in backlog.',
  promoteHighlight: 'Make Highlight',
  promoteSecondary: 'Move to Secondary',
  timelineSection: '3-Block Timeline',
  deepWork: 'Deep Work',
  shallowWork: 'Shallow Work',
  bufferBlock: '20% Buffer',
  bufferHealthy: 'Buffer protected',
  bufferOverpacked: 'Schedule overpacked — exceeds 80% waking capacity',
  wakeLabel: 'Wake',
  sleepLabel: 'Sleep',
  editSchedule: 'Window',
  saveSchedule: 'Save window',
  cancel: 'Cancel',
  saveTask: 'Save changes',
  addTask: 'Add task',
  editTask: 'Edit task',
  deleteTask: 'Delete',
  taskTitlePlaceholder: 'What needs your focus?',
  roleLabel: 'Priority slot',
  roleHighlight: 'Highlight',
  roleSecondary: 'Secondary',
  roleBacklog: 'Backlog',
  blockTypeLabel: 'Energy block',
  durationLabel: 'Duration',
  startTimeLabel: 'Start time (optional)',
  startTimePlaceholder: '09:00',
  slotLimitDemoteHint: 'Current highlight will move to Backlog.',
  slotLimitBacklogHint: '2/2 secondary slots full — will save to Backlog.',
  minutesShort: 'm',
  hoursShort: 'h',
  focusModePomodoro: 'Pomodoro',
  focusModeStopwatch: 'Stopwatch',
  focusWorkPhase: 'Deep Focus',
  focusBreakPhase: 'Recovery Break',
  focusStart: 'Begin',
  focusPause: 'Pause',
  focusResume: 'Resume',
  focusFinish: 'Finish',
  focusCompleteTitle: 'Session wrapped',
  focusMarkDone: 'Mark task done',
  focusKeepInProgress: 'Keep in progress',
  focusNoTask: 'Open Focus Session',
  voiceA11yLabel: 'Open Voice-to-Plan AI',
};

const AR_COPY: PlannerCopy = {
  dayWon: 'أنجزت يومك',
  first60Title: 'درع أول 60 دقيقة',
  first60Body:
    'التطبيقات المشتتة تبقى مقفلة أول ساعة بعد الاستيقاظ حتى تبدأ أول خطوة في هدفك.',
  first60Cta: 'ابدأ الخطوة الأولى',
  first60Unlocked: 'تم فتح درع الصباح',
  highlightSection: 'الأولوية الأساسية',
  highlightEmptyTitle: 'اختر مهمة واحدة تحسم يومك',
  highlightEmptyBody:
    'حدد نتيجة واحدة غير قابلة للتفاوض قبل ملء باقي جدولك.',
  setHighlight: 'تحديد الأولوية',
  startFocus: 'ابدأ التركيز',
  completed: 'مكتملة',
  secondarySection: 'المهام الثانوية',
  secondarySlotEmpty: 'خانة ثانوية متاحة',
  secondaryFullTitle: 'الخانتان الثانويتان ممتلئتان (2/2)',
  secondaryFullBody:
    'حافظ على طاقتك: أضف أي مهام إضافية إلى قائمة الانتظار أو استبدل مهمة حالية.',
  addToBacklog: 'أضف للانتظار',
  backlogSection: 'قائمة الانتظار',
  backlogEmpty: 'لا توجد مهام إضافية في الانتظار.',
  promoteHighlight: 'تعيين كأولوية',
  promoteSecondary: 'نقل للثانوية',
  timelineSection: 'جدول الكتل الثلاث',
  deepWork: 'عمل عميق',
  shallowWork: 'عمل سطحي',
  bufferBlock: 'هامش 20%',
  bufferHealthy: 'الهامش محمي',
  bufferOverpacked: 'الجدول مزدحم — يتجاوز 80% من ساعات اليقظة',
  wakeLabel: 'الاستيقاظ',
  sleepLabel: 'النوم',
  editSchedule: 'الساعات',
  saveSchedule: 'حفظ الساعات',
  cancel: 'إلغاء',
  saveTask: 'حفظ التعديلات',
  addTask: 'إضافة مهمة',
  editTask: 'تعديل مهمة',
  deleteTask: 'حذف',
  taskTitlePlaceholder: 'ما الذي يحتاج تركيزك؟',
  roleLabel: 'موقع المهمة',
  roleHighlight: 'أساسية',
  roleSecondary: 'ثانوية',
  roleBacklog: 'انتظار',
  blockTypeLabel: 'نوع الطاقة',
  durationLabel: 'المدة التقديرية',
  startTimeLabel: 'وقت البدء (اختياري)',
  startTimePlaceholder: '09:00',
  slotLimitDemoteHint: 'ستنتقل الأولوية الحالية تلقائياً إلى قائمة الانتظار.',
  slotLimitBacklogHint: 'خانتا الثانوية ممتلئتان — سيتم الحفظ في قائمة الانتظار.',
  minutesShort: 'د',
  hoursShort: 'س',
  focusModePomodoro: 'بومودورو',
  focusModeStopwatch: 'ساعة إيقاف',
  focusWorkPhase: 'تركيز عميق',
  focusBreakPhase: 'استراحة قصيرة',
  focusStart: 'ابدأ',
  focusPause: 'إيقاف مؤقت',
  focusResume: 'استئناف',
  focusFinish: 'إنهاء',
  focusCompleteTitle: 'انتهت الجلسة',
  focusMarkDone: 'تحديد كمكتملة',
  focusKeepInProgress: 'إبقاء قيد التنفيذ',
  focusNoTask: 'جلسة تركيز حرة',
  voiceA11yLabel: 'فتح مخطط الصوت الذكي',
};

export function getPlannerCopy(language: AppLanguage): PlannerCopy {
  return language === 'ar' ? AR_COPY : EN_COPY;
}

export function formatDurationLabel(
  minutes: number,
  language: AppLanguage,
): string {
  const safe = Math.max(0, Math.round(minutes));
  const copy = getPlannerCopy(language);
  if (safe < 60) {
    return `${safe}${copy.minutesShort}`;
  }
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return m === 0
    ? `${h}${copy.hoursShort}`
    : `${h}${copy.hoursShort} ${m}${copy.minutesShort}`;
}

export function formatDisplayDate(
  date: Date,
  language: AppLanguage,
): string {
  try {
    return new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG' : 'en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}
