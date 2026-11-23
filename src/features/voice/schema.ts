import { z } from 'zod';
import { HH_MM_REGEX } from '@/utils/time';

const hhmmSchema = z
  .string()
  .regex(HH_MM_REGEX, 'Expected time in 24-hour HH:mm format');

export const VoiceHighlightSchema = z.object({
  title: z.string().trim().min(1).max(160),
  estimated_minutes: z.number().int().min(10).max(480),
  block_type: z.literal('deep_work'),
  suggested_start_time: hhmmSchema,
});

export const VoiceSecondaryTaskSchema = z.object({
  title: z.string().trim().min(1).max(160),
  estimated_minutes: z.number().int().min(5).max(360),
  block_type: z.enum(['deep_work', 'shallow_work']),
  suggested_start_time: hhmmSchema,
});

export const VoiceBacklogItemSchema = z.object({
  title: z.string().trim().min(1).max(160),
  estimated_minutes: z.number().int().min(5).max(240),
  priority: z.enum(['medium', 'low']),
});

export const RecommendedLockWindowSchema = z.object({
  start: hhmmSchema,
  end: hhmmSchema,
  reason: z.string().trim().min(1).max(240),
});

export const VoicePlanSchema = z.object({
  detected_language: z.enum(['ar', 'en', 'mixed']),
  cleaned_transcript: z.string().trim().min(1),
  daily_highlight: VoiceHighlightSchema,
  secondary_tasks: z.array(VoiceSecondaryTaskSchema).max(2),
  backlog: z.array(VoiceBacklogItemSchema).max(20),
  recommended_lock_window: RecommendedLockWindowSchema,
});

export type VoicePlan = z.infer<typeof VoicePlanSchema>;
export type VoiceHighlight = z.infer<typeof VoiceHighlightSchema>;
export type VoiceSecondaryTask = z.infer<typeof VoiceSecondaryTaskSchema>;
export type VoiceBacklogItem = z.infer<typeof VoiceBacklogItemSchema>;
export type RecommendedLockWindow = z.infer<typeof RecommendedLockWindowSchema>;
