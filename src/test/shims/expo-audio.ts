export const IOSOutputFormat = {
  MPEG4AAC: 'aac ',
} as const;

export const AudioQuality = {
  MIN: 0,
  LOW: 32,
  MEDIUM: 64,
  HIGH: 96,
  MAX: 127,
} as const;

export async function requestRecordingPermissionsAsync() {
  return { granted: true, canAskAgain: true, status: 'granted', expires: 'never' };
}

export async function getRecordingPermissionsAsync() {
  return { granted: true, canAskAgain: true, status: 'granted', expires: 'never' };
}

export async function setAudioModeAsync() {}
