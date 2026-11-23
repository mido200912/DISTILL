import {
  AudioQuality,
  IOSOutputFormat,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  type RecordingOptions,
} from 'expo-audio';
import { File } from 'expo-file-system';

/** Hard 3-minute recording cap to keep Whisper uploads fast and bounded. */
export const MAX_RECORDING_SECONDS = 180;

/**
 * Low-bandwidth 16kHz Mono M4A recording profile tuned for Whisper STT.
 * Uses verified Expo SDK 58 `expo-audio` RecordingOptions.
 */
export const VOICE_RECORDING_OPTIONS: RecordingOptions = {
  directory: 'cache',
  isMeteringEnabled: true,
  extension: '.m4a',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 32000,
  android: {
    extension: '.m4a',
    sampleRate: 16000,
    outputFormat: 'mpeg4',
    audioEncoder: 'aac',
    audioSource: 'voice_recognition',
  },
  ios: {
    extension: '.m4a',
    sampleRate: 16000,
    outputFormat: IOSOutputFormat.MPEG4AAC,
    audioQuality: AudioQuality.MEDIUM,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
  web: {
    mimeType: 'audio/mp4',
    bitsPerSecond: 32000,
  },
};

export interface RecordingPermissionResult {
  granted: boolean;
  canAskAgain: boolean;
}

export async function ensureMicrophonePermission(): Promise<RecordingPermissionResult> {
  const res = await requestRecordingPermissionsAsync();
  return {
    granted: Boolean(res.granted),
    canAskAgain: Boolean(res.canAskAgain),
  };
}

export async function configureRecordingAudioMode(
  recordingActive: boolean,
): Promise<void> {
  await setAudioModeAsync({
    allowsRecording: recordingActive,
    playsInSilentMode: true,
    interruptionMode: 'doNotMix',
  });
}

/**
 * Maps native dBFS metering (typically -60..0 dB) into a clean [0.08..1] scalar
 * suitable for driving Reanimated waveform bars.
 */
export function normalizeMeteringDb(meteringDb?: number): number {
  if (typeof meteringDb !== 'number' || !Number.isFinite(meteringDb)) {
    return 0.12;
  }
  const clamped = Math.max(-60, Math.min(0, meteringDb));
  const linear = (clamped + 60) / 60;
  return Math.max(0.08, Math.min(1, Number(linear.toFixed(3))));
}

export type AudioFileDeleter = (uri: string) => void;

const defaultAudioDeleter: AudioFileDeleter = (uri: string) => {
  const file = new File(uri);
  if (file.exists) {
    file.delete();
  }
};

let activeAudioDeleter: AudioFileDeleter = defaultAudioDeleter;

export function setAudioFileDeleter(deleter: AudioFileDeleter | null): void {
  activeAudioDeleter = deleter ?? defaultAudioDeleter;
}

/**
 * Deletes temporary recorded voice notes from disk immediately after
 * transcription succeeds, fails, or is cancelled. Never throws.
 */
export function deleteTemporaryAudioFile(uri: string | null | undefined): boolean {
  if (!uri || uri.trim().length === 0) {
    return false;
  }
  try {
    activeAudioDeleter(uri);
    return true;
  } catch {
    return false;
  }
}
