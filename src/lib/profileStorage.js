export const PROFILE_AVATAR_CACHE_PREFIX = '@studyprep/profile-avatar-v1:';
export const COMPLETED_LECTURES_CACHE_PREFIX = '@studyprep/completed-lectures-v1:';
export const COMPLETED_LECTURES_QUEUE_PREFIX = '@studyprep/completed-lectures-pending-v1:';

export function profileAvatarCacheKey(userId) {
  return `${PROFILE_AVATAR_CACHE_PREFIX}${userId}`;
}

export function completedLecturesCacheKey(userId = 'device') {
  return `${COMPLETED_LECTURES_CACHE_PREFIX}${userId}`;
}

export function completedLecturesQueueKey(userId) {
  return `${COMPLETED_LECTURES_QUEUE_PREFIX}${userId}`;
}
