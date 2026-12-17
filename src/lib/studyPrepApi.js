import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system";
import { Platform } from "react-native";

export const SESSION_STORAGE_KEY = "@studyprep/session-v1";
const CLOUD_QUEUE_PREFIX = "@studyprep/cloud-ops-v1:";
// Expo statically inlines EXPO_PUBLIC_* only for direct property access.
const configuredBaseUrl = process.env.EXPO_PUBLIC_API_URL
  ? process.env.EXPO_PUBLIC_API_URL.trim().replace(/\/+$/, "")
  : "";

export class StudyPrepApiError extends Error {
  constructor(code, message, status = 0, details = null) {
    super(message);
    this.name = "StudyPrepApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export const isApiConfigured = () => Boolean(configuredBaseUrl);

export async function apiRequest(path, { method = "GET", token, body } = {}) {
  if (!configuredBaseUrl) {
    throw new StudyPrepApiError(
      "API_NOT_CONFIGURED",
      "Cloud features are not configured. Set EXPO_PUBLIC_API_URL to your StudyPrep API; local study features still work.",
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  let response;
  try {
    response = await fetch(`${configuredBaseUrl}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: controller.signal,
    });
  } catch (error) {
    throw new StudyPrepApiError(
      error?.name === "AbortError" ? "API_TIMEOUT" : "API_UNREACHABLE",
      error?.name === "AbortError"
        ? "The StudyPrep server took too long to respond. Your local materials are still available."
        : "Cannot reach the StudyPrep server. Check Docker, your network, and EXPO_PUBLIC_API_URL; local materials are still available.",
    );
  } finally {
    clearTimeout(timer);
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    // A non-JSON or empty response is reported below without exposing server internals.
  }
  if (!response.ok) {
    const detail = payload?.error;
    const retryAfterSeconds = Number.parseInt(
      response.headers.get("Retry-After") || "",
      10,
    );
    const fallbackMessage =
      response.status === 429
        ? Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
          ? `Too many requests. Please wait about ${retryAfterSeconds} seconds, then try again.`
          : "Too many requests. Please wait before trying again."
        : `StudyPrep API returned ${response.status}. Try again later.`;
    throw new StudyPrepApiError(
      typeof detail?.code === "string"
        ? detail.code
        : response.status === 429
          ? "RATE_LIMITED"
          : "API_ERROR",
      typeof detail?.message === "string" ? detail.message : fallbackMessage,
      response.status,
      Array.isArray(detail?.details) ? detail.details : null,
    );
  }
  return payload;
}

function getUploadError(status, headers, payload) {
  const retryAfterHeader =
    typeof headers?.get === "function"
      ? headers.get("Retry-After")
      : headers?.["Retry-After"] || headers?.["retry-after"];
  const retryAfterSeconds = Number.parseInt(retryAfterHeader || "", 10);
  const detail = payload?.error;
  return new StudyPrepApiError(
    typeof detail?.code === "string"
      ? detail.code
      : status === 429
        ? "RATE_LIMITED"
        : "API_ERROR",
    typeof detail?.message === "string"
      ? detail.message
      : status === 413
        ? "The profile picture is too large. Try another image."
        : status === 429
          ? Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
            ? `Too many requests. Please wait about ${retryAfterSeconds} seconds, then try again.`
            : "Too many requests. Please wait before trying again."
          : `StudyPrep API returned ${status}. Try again later.`,
    status,
    Array.isArray(detail?.details) ? detail.details : null,
  );
}

export async function getProfile(token) {
  return apiRequest("/api/profile", { token });
}

export async function updateProfile(token, displayName) {
  return apiRequest("/api/profile", {
    method: "PUT",
    token,
    body: { displayName },
  });
}

export async function uploadProfileAvatar(token, imageUri) {
  if (!configuredBaseUrl) {
    throw new StudyPrepApiError(
      "API_NOT_CONFIGURED",
      "Cloud features are not configured. The profile picture was not uploaded.",
    );
  }

  const url = `${configuredBaseUrl}/api/profile/avatar`;
  const headers = {
    Accept: "application/json",
    "Content-Type": "image/jpeg",
    Authorization: `Bearer ${token}`,
  };

  try {
    if (Platform.OS === "web") {
      const localImageResponse = await fetch(imageUri);
      if (!localImageResponse.ok) {
        throw new StudyPrepApiError(
          "IMAGE_READ_FAILED",
          "Could not read the selected picture. Choose it again and retry.",
        );
      }
      const imageBlob = await localImageResponse.blob();
      const response = await fetch(url, {
        method: "PUT",
        headers,
        body: imageBlob,
      });
      let payload = null;
      try {
        payload = await response.json();
      } catch {
        // The status still provides a useful fallback if the API returned no JSON.
      }
      if (!response.ok) {
        throw getUploadError(response.status, response.headers, payload);
      }
      return payload;
    }

    const result = await FileSystem.uploadAsync(url, imageUri, {
      httpMethod: "PUT",
      uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
      headers,
    });
    let payload = null;
    try {
      payload = JSON.parse(result.body || "null");
    } catch {
      // Report the HTTP status below if the API did not return JSON.
    }
    if (result.status < 200 || result.status >= 300) {
      throw getUploadError(result.status, result.headers, payload);
    }
    return payload;
  } catch (error) {
    if (error instanceof StudyPrepApiError) throw error;
    throw new StudyPrepApiError(
      "AVATAR_UPLOAD_FAILED",
      "Could not upload the profile picture. Check your connection and try again.",
    );
  }
}

export async function deleteProfileAvatar(token) {
  return apiRequest("/api/profile/avatar", { method: "DELETE", token });
}

export async function getFriendInviteCode(token) {
  return apiRequest("/api/friends/invite-code", { token });
}

export async function getFriends(token) {
  return apiRequest("/api/friends", { token });
}

export async function sendFriendRequest(token, inviteCode) {
  return apiRequest("/api/friends/requests", {
    method: "POST",
    token,
    body: { inviteCode },
  });
}

export async function respondToFriendRequest(token, requestId, action) {
  return apiRequest(`/api/friends/requests/${encodeURIComponent(requestId)}`, {
    method: "PUT",
    token,
    body: { action },
  });
}

export async function removeFriend(token, friendId) {
  return apiRequest(`/api/friends/${encodeURIComponent(friendId)}`, {
    method: "DELETE",
    token,
  });
}

export async function getFriendProfile(token, friendId) {
  return apiRequest(`/api/friends/${encodeURIComponent(friendId)}/profile`, {
    token,
  });
}

export async function setLectureCompletion(token, lessonId, isCompleted) {
  return apiRequest(
    `/api/profile/completed-lectures/${encodeURIComponent(lessonId)}`,
    { method: isCompleted ? "PUT" : "DELETE", token },
  );
}

export async function loadStoredSession() {
  try {
    const raw = await AsyncStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (
      typeof session?.token !== "string" ||
      typeof session?.user?.id !== "string" ||
      typeof session?.user?.email !== "string"
    ) {
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export async function saveStoredSession(session) {
  await AsyncStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

export async function clearStoredSession() {
  await AsyncStorage.removeItem(SESSION_STORAGE_KEY);
}

function getQueueKey(userId) {
  return `${CLOUD_QUEUE_PREFIX}${userId}`;
}

export async function loadCloudQueue(userId) {
  try {
    const raw = await AsyncStorage.getItem(getQueueKey(userId));
    const queue = raw ? JSON.parse(raw) : [];
    return Array.isArray(queue) ? queue : [];
  } catch {
    return [];
  }
}

export async function enqueueCloudOperations(userId, operations) {
  if (!userId || !Array.isArray(operations) || operations.length === 0) return;
  const queue = await loadCloudQueue(userId);
  await AsyncStorage.setItem(
    getQueueKey(userId),
    JSON.stringify([...queue, ...operations]),
  );
}

export async function clearCloudQueue(userId) {
  await AsyncStorage.removeItem(getQueueKey(userId));
}

export async function applyCloudOperation(token, operation) {
  if (operation?.type === "delete" && typeof operation.id === "string") {
    return apiRequest(`/api/materials/${encodeURIComponent(operation.id)}`, {
      method: "DELETE",
      token,
    });
  }
  if (operation?.type === "put" && operation.material?.id) {
    const { updatedAt: _updatedAt, ...material } = operation.material;
    return apiRequest(`/api/materials/${encodeURIComponent(material.id)}`, {
      method: "PUT",
      token,
      body: material,
    });
  }
  throw new StudyPrepApiError(
    "INVALID_CLOUD_OPERATION",
    "A local sync operation could not be read. Your on-device materials are unchanged.",
  );
}

export async function syncMaterialCollection(token, localMaterials, userId) {
  const queued = await loadCloudQueue(userId);
  for (const operation of queued) {
    await applyCloudOperation(token, operation);
  }
  if (queued.length) await clearCloudQueue(userId);

  const remoteBefore = await apiRequest("/api/materials", { token });
  const remoteIds = new Set(
    Array.isArray(remoteBefore) ? remoteBefore.map((item) => item.id) : [],
  );
  // First sign-in is a local-first merge: send only device records not already in this account.
  for (const material of localMaterials) {
    if (!remoteIds.has(material.id)) {
      const { updatedAt: _updatedAt, ...materialBody } = material;
      await apiRequest(`/api/materials/${encodeURIComponent(material.id)}`, {
        method: "PUT",
        token,
        body: materialBody,
      });
    }
  }

  const remoteAfter = await apiRequest("/api/materials", { token });
  const merged = new Map();
  for (const material of Array.isArray(remoteAfter) ? remoteAfter : []) {
    if (material?.id) merged.set(material.id, material);
  }
  // Cloud version wins for matching IDs; device-only materials remain available and are uploaded above.
  for (const material of localMaterials) {
    if (material?.id && !merged.has(material.id))
      merged.set(material.id, material);
  }
  return [...merged.values()];
}
