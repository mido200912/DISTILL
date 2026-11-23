import type { AppLanguage } from '@/theme';

export interface AnalyticsCopy {
  title: string;
  subtitle: string;
  reelsBlocked: string;
  frictionWins: string;
  sessionsExpired: string;
  focusSection: string;
  highlightWon: string;
  highlightPending: string;
  deepWorkLogged: string;
  screenTimeSection: string;
  opensLabel: string;
  emptyUsageTitle: string;
  emptyUsageBody: string;
  grantUsageBtn: string;
}

const EN_ANALYTICS: AnalyticsCopy = {
  title: 'Insights',
  subtitle: 'Real on-device focus & anti-scrolling telemetry.',
  reelsBlocked: 'Reels / Shorts Blocked',
  frictionWins: 'Friction Pauses Won',
  sessionsExpired: 'Sessions Auto-Closed',
  focusSection: 'Focus Consistency',
  highlightWon: 'Daily Highlight Won',
  highlightPending: 'Highlight In Progress',
  deepWorkLogged: 'Deep Work Planned',
  screenTimeSection: 'Tracked Screen Time Today',
  opensLabel: 'opens',
  emptyUsageTitle: 'No screen time captured yet',
  emptyUsageBody:
    'Grant Usage Access on Android or use tracked apps to see live daily screen time and open counts.',
  grantUsageBtn: 'Enable Usage Access',
};

const AR_ANALYTICS: AnalyticsCopy = {
  title: 'الإحصاءات',
  subtitle: 'قياسات حقيقية للتركيز ومنع التصفح على جهازك.',
  reelsBlocked: 'ريلز / شورتس محظورة',
  frictionWins: 'توقفات ناجحة (أغلقت التطبيق)',
  sessionsExpired: 'جلسات أُغلقت تلقائياً',
  focusSection: 'استمرارية التركيز',
  highlightWon: 'أنجزت أولوية اليوم',
  highlightPending: 'الأولوية قيد التنفيذ',
  deepWorkLogged: 'العمل العميق المخطط',
  screenTimeSection: 'وقت الشاشة اليوم',
  opensLabel: 'مرة فتح',
  emptyUsageTitle: 'لا توجد بيانات استخدام بعد',
  emptyUsageBody:
    'فعّل إذن إحصاءات الاستخدام على أندرويد لعرض وقت الشاشة وعدد مرات فتح التطبيقات اليوم.',
  grantUsageBtn: 'تفعيل إحصاءات الاستخدام',
};

export function getAnalyticsCopy(language: AppLanguage): AnalyticsCopy {
  return language === 'ar' ? AR_ANALYTICS : EN_ANALYTICS;
}
