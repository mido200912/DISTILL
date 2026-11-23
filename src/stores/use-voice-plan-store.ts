import { create } from 'zustand';
import {
  insertVoiceSession,
  listRecentVoiceSessions,
  markVoiceSessionApplied,
  type DetectedLanguage,
  type VoiceSession,
} from '@/data/db';
import { VoicePlanSchema, type VoicePlan } from '@/features/voice/schema';
import { createId } from '@/utils/id';
import {
  formatMinutesToHHMM,
  getTodayIso,
  parseHHMMToMinutes,
} from '@/utils/time';
import { useShieldStore } from './use-shield-store';
import { useTaskStore } from './use-task-store';
import { useTimelineStore } from './use-timeline-store';

export type VoicePipelineStatus =
  | 'idle'
  | 'recording'
  | 'transcribing'
  | 'planning'
  | 'preview'
  | 'applying'
  | 'error';

export interface VoicePlanState {
  status: VoicePipelineStatus;
  rawTranscript: string;
  editableTranscript: string;
  detectedLanguage: DetectedLanguage | null;
  draftPlan: VoicePlan | null;
  activeSessionId: string | null;
  recentSessions: VoiceSession[];
  errorMessage: string | null;
  hydrateSessions: () => void;
  setStatus: (status: VoicePipelineStatus, errorMessage?: string | null) => void;
  setTranscript: (raw: string, detectedLanguage?: DetectedLanguage | null) => void;
  setEditableTranscript: (text: string) => void;
  setDraftPlan: (plan: unknown) => { ok: true; plan: VoicePlan } | { ok: false; error: string };
  updateDraftPlan: (updater: (current: VoicePlan) => VoicePlan) => boolean;
  applyDraftPlan: (
    dateIso?: string,
    options?: { applyLockWindow?: boolean },
  ) => Promise<boolean>;
  resetDraft: () => void;
}

export const useVoicePlanStore = create<VoicePlanState>((set, get) => ({
  status: 'idle',
  rawTranscript: '',
  editableTranscript: '',
  detectedLanguage: null,
  draftPlan: null,
  activeSessionId: null,
  recentSessions: [],
  errorMessage: null,

  hydrateSessions: () => {
    set({ recentSessions: listRecentVoiceSessions(20) });
  },

  setStatus: (status, errorMessage = null) => {
    set({ status, errorMessage });
  },

  setTranscript: (raw, detectedLanguage = null) => {
    set({
      rawTranscript: raw,
      editableTranscript: raw,
      detectedLanguage,
    });
  },

  setEditableTranscript: (text) => {
    set({ editableTranscript: text });
  },

  setDraftPlan: (rawPlan) => {
    const parsed = VoicePlanSchema.safeParse(rawPlan);
    if (!parsed.success) {
      const msg = parsed.error.issues
        .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
        .join('; ');
      set({ status: 'error', errorMessage: msg });
      return { ok: false, error: msg };
    }

    const plan = parsed.data;
    const session = insertVoiceSession({
      id: createId('vs'),
      detected_language: plan.detected_language,
      raw_transcript: get().rawTranscript || plan.cleaned_transcript,
      cleaned_transcript: plan.cleaned_transcript,
      generated_plan_json: JSON.stringify(plan),
      applied: false,
    });

    set({
      draftPlan: plan,
      detectedLanguage: plan.detected_language,
      editableTranscript: plan.cleaned_transcript,
      activeSessionId: session.id,
      recentSessions: listRecentVoiceSessions(20),
      status: 'preview',
      errorMessage: null,
    });

    return { ok: true, plan };
  },

  updateDraftPlan: (updater) => {
    const current = get().draftPlan;
    if (!current) {
      return false;
    }
    const nextCandidate = updater(current);
    const parsed = VoicePlanSchema.safeParse(nextCandidate);
    if (!parsed.success) {
      return false;
    }
    set({ draftPlan: parsed.data, errorMessage: null });
    return true;
  },

  applyDraftPlan: async (dateIso = getTodayIso(), options) => {
    const applyLockWindow = options?.applyLockWindow ?? true;
    const { draftPlan, activeSessionId } = get();
    if (!draftPlan) {
      return false;
    }

    set({ status: 'applying', errorMessage: null });

    const taskStore = useTaskStore.getState();
    const timelineStore = useTimelineStore.getState();
    const shieldStore = useShieldStore.getState();

    taskStore.loadTasksForDate(dateIso);
    timelineStore.hydrateSchedule(dateIso);

    // 1. Commit Daily Highlight (demoting any existing highlight to backlog cleanly)
    const highlightRes = taskStore.addTask({
      title: draftPlan.daily_highlight.title,
      role: 'highlight',
      block_type: 'deep',
      estimated_minutes: draftPlan.daily_highlight.estimated_minutes,
      start_time: draftPlan.daily_highlight.suggested_start_time,
      date_iso: dateIso,
      demoteExistingHighlight: true,
    });

    if (highlightRes.ok) {
      const startMin = parseHHMMToMinutes(
        draftPlan.daily_highlight.suggested_start_time,
      );
      const endHHMM = formatMinutesToHHMM(
        startMin + draftPlan.daily_highlight.estimated_minutes,
      );
      timelineStore.addTimeBlock({
        type: 'deep',
        start_time: draftPlan.daily_highlight.suggested_start_time,
        end_time: endHHMM,
        linked_task_id: highlightRes.task.id,
        date_iso: dateIso,
      });
    }

    // 2. Commit up to 2 Secondary Tasks (overflow automatically routes to backlog)
    for (const item of draftPlan.secondary_tasks) {
      const blockType = item.block_type === 'deep_work' ? 'deep' : 'shallow';
      const secRes = taskStore.addTask({
        title: item.title,
        role: 'secondary',
        block_type: blockType,
        estimated_minutes: item.estimated_minutes,
        start_time: item.suggested_start_time,
        date_iso: dateIso,
      });

      const finalRes = secRes.ok
        ? secRes
        : taskStore.addTask({
            title: item.title,
            role: 'backlog',
            block_type: blockType,
            estimated_minutes: item.estimated_minutes,
            start_time: item.suggested_start_time,
            date_iso: dateIso,
          });

      if (finalRes.ok && secRes.ok) {
        const startMin = parseHHMMToMinutes(item.suggested_start_time);
        const endHHMM = formatMinutesToHHMM(startMin + item.estimated_minutes);
        timelineStore.addTimeBlock({
          type: blockType,
          start_time: item.suggested_start_time,
          end_time: endHHMM,
          linked_task_id: finalRes.task.id,
          date_iso: dateIso,
        });
      }
    }

    // 3. Commit Backlog items
    for (const backlogItem of draftPlan.backlog) {
      taskStore.addTask({
        title: backlogItem.title,
        role: 'backlog',
        block_type: 'shallow',
        estimated_minutes: backlogItem.estimated_minutes,
        date_iso: dateIso,
      });
    }

    // 4. Sync recommended lock window to Android SharedPreferences via Shield Store
    if (applyLockWindow) {
      const lockEndMin = parseHHMMToMinutes(
        draftPlan.recommended_lock_window.end,
      );
      const lockEndDate = new Date();
      lockEndDate.setHours(Math.floor(lockEndMin / 60), lockEndMin % 60, 0, 0);
      if (lockEndDate.getTime() > Date.now()) {
        await shieldStore.setFocusLock(lockEndDate.getTime());
      } else {
        await shieldStore.syncToNative();
      }
    }

    if (activeSessionId) {
      markVoiceSessionApplied(activeSessionId);
    }

    set({
      status: 'idle',
      draftPlan: null,
      activeSessionId: null,
      recentSessions: listRecentVoiceSessions(20),
    });
    return true;
  },

  resetDraft: () => {
    set({
      status: 'idle',
      rawTranscript: '',
      editableTranscript: '',
      detectedLanguage: null,
      draftPlan: null,
      activeSessionId: null,
      errorMessage: null,
    });
  },
}));
