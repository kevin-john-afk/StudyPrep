import React, { useEffect, useRef, useState } from "react";
import AppIcon from '../components/AppIcon';
import useResponsiveLayout, { widthForColumns } from '../hooks/responsive';
import { controlSize, interaction, palette, radii } from '../theme/designTokens';
import { Linking, Platform, StyleSheet } from "react-native";
import {
  ThemedImage as Image,
  ThemedPressable as Pressable,
  ThemedScrollView as ScrollView,
  ThemedText as Text,
  ThemedTextInput as TextInput,
  ThemedView as View,
} from '../theme/ThemeRuntime';
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as DocumentPicker from "expo-document-picker";
import DocumentImportPreview from './DocumentImportPreview';
import {
  createImportedMaterialDrafts,
  createLearningDrafts,
  DEFAULT_IMPORT_SELECTION,
} from '../lib/learningDrafts';
import {
  DOCUMENT_MIME_TYPES,
  DocumentImportError,
  extractDocumentText,
} from '../lib/documentImport';
import {
  getCorrectAnswer,
  isAnswerCorrect,
  normalizeAnswer,
  resolveAnswerSubmission,
} from '../lib/materialQuizLogic';
import FlipCard from '../components/FlipCard';
import Entrance from './Entrance';
import {
  apiRequest,
  applyCloudOperation,
  clearCloudQueue,
  clearStoredSession,
  enqueueCloudOperations,
  isApiConfigured,
  loadCloudQueue,
  loadStoredSession,
  saveStoredSession,
  syncMaterialCollection,
} from '../lib/studyPrepApi';

const STORAGE_KEY = "@prepcrux/materials-v1";
const CLOUD_OWNER_KEY = "@studyprep/cloud-owner-v1";
const CLOUD_CACHE_PREFIX = "@studyprep/materials-for-user-v1:";
const cloudCacheKey = (userId) => `${CLOUD_CACHE_PREFIX}${userId}`;
const emptyQuestion = (type = "multiple") => ({
  type,
  prompt: "",
  options: type === "true_false" ? ["True", "False"] : ["", "", "", ""],
  correctIndex: 0,
  answer: type === "true_false" ? "True" : "",
  explanation: "",
});
const emptyCard = () => ({ front: "", back: "" });
const createMaterialId = () =>
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const isValidAccountEmail = (value) => {
  const email = value.trim();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};

function isImageAsset(asset) {
  const extension =
    typeof asset?.name === "string"
      ? asset.name.split(".").pop().toLowerCase()
      : "";
  return ["png", "jpg", "jpeg"].includes(extension);
}
function createImagePreview(asset) {
  if (
    Platform.OS === "web" &&
    asset?.file &&
    typeof URL !== "undefined" &&
    typeof URL.createObjectURL === "function"
  ) {
    const imageUri = URL.createObjectURL(asset.file);
    return { imageUri, shouldRevokeImageUri: true };
  }

  return { imageUri: asset?.uri || "", shouldRevokeImageUri: false };
}
function getOcrProgressLabel(progress) {
  if (
    progress?.status === "recognizing text" &&
    Number.isFinite(progress.progress)
  ) {
    return `Reading text from picture · ${Math.round(progress.progress * 100)}%`;
  }
  return "Getting the picture ready…";
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}
function isValidQuestion(question) {
  if (
    !isRecord(question) ||
    !isNonEmptyString(question.prompt) ||
    !Array.isArray(question.options) ||
    question.options.length < 2 ||
    question.options.length > 4 ||
    !question.options.every((option) => typeof option === "string") ||
    !Number.isInteger(question.correctIndex) ||
    question.correctIndex < 0 ||
    question.correctIndex >= question.options.length ||
    typeof question.answer !== "string" ||
    (question.explanation !== undefined &&
      (typeof question.explanation !== "string" ||
        question.explanation.length > 1200))
  ) {
    return false;
  }

  if (question.type === "identification") {
    return question.options.length === 4 && isNonEmptyString(question.answer);
  }
  if (question.type === "true_false") {
    return (
      question.options.length === 2 &&
      normalizeAnswer(question.options[0]) === "true" &&
      normalizeAnswer(question.options[1]) === "false" &&
      normalizeAnswer(question.answer) ===
        normalizeAnswer(question.options[question.correctIndex])
    );
  }
  if (
    question.type !== "multiple" ||
    question.options.length !== 4 ||
    !question.options.every(isNonEmptyString)
  ) {
    return false;
  }

  return new Set(question.options.map(normalizeAnswer)).size === 4;
}
function isValidMaterial(material) {
  if (
    !isRecord(material) ||
    !isNonEmptyString(material.id) ||
    !isNonEmptyString(material.title)
  ) {
    return false;
  }

  if (material.kind === "notes") {
    return (
      isNonEmptyString(material.notes) &&
      (material.noteType === undefined ||
        ["notes", "summary", "reviewer"].includes(material.noteType))
    );
  }
  if (material.kind === "flashcards") {
    return (
      Array.isArray(material.cards) &&
      material.cards.length > 0 &&
      material.cards.every(
        (card) =>
          isRecord(card) &&
          isNonEmptyString(card.front) &&
          isNonEmptyString(card.back),
      )
    );
  }
  if (material.kind === "quiz") {
    return (
      Array.isArray(material.questions) &&
      material.questions.length > 0 &&
      material.questions.every(isValidQuestion)
    );
  }

  return false;
}
function getMaterialTypeLabel(material) {
  if (material?.kind === "quiz") return "QUIZ";
  if (material?.kind === "flashcards") return "FLASHCARDS";
  if (material?.noteType === "summary") return "SUMMARY";
  if (material?.noteType === "reviewer") return "REVIEWER";
  return "NOTES";
}
function getMaterialIconName(material) {
  if (material?.kind === "quiz") return "list-checks";
  if (material?.kind === "flashcards") return "layers";
  return "file-text";
}
// Browser storage can be edited or damaged; validate records before the UI reads nested fields.
function parseMaterials(raw) {
  const materials = JSON.parse(raw);
  const ids = Array.isArray(materials)
    ? materials.map((material) => material?.id)
    : [];

  if (
    !Array.isArray(materials) ||
    !materials.every(isValidMaterial) ||
    new Set(ids).size !== ids.length
  ) {
    throw new Error("Invalid saved materials");
  }

  return materials;
}
function Action({ label, onPress, secondary, disabled, style, iconLeft, iconRight }) {
  const iconColor = secondary ? "#5523bf" : "#fff";
  const buttonText = (
    <Text
      style={[
        styles.buttonText,
        secondary && styles.secondaryText,
        (iconLeft || iconRight) && styles.buttonTextWithIcon,
      ]}
    >
      {label}
    </Text>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed, hovered, focused }) => [
        styles.button,
        secondary && styles.secondary,
        style,
        hovered && !disabled && styles.buttonHovered,
        focused && !disabled && interaction.focus,
        pressed && !disabled && interaction.pressed,
        disabled && interaction.disabled,
      ]}
    >
      {iconLeft || iconRight ? (
        <View style={styles.buttonContent}>
          {iconLeft ? <AppIcon name={iconLeft} size={16} color={iconColor} /> : null}
          {buttonText}
          {iconRight ? <AppIcon name={iconRight} size={16} color={iconColor} /> : null}
        </View>
      ) : buttonText}
    </Pressable>
  );
}
function Field({
  label,
  value,
  onChangeText,
  multiline = false,
  placeholder,
  secureTextEntry = false,
  keyboardType,
  autoCapitalize,
  autoCorrect,
  onSubmitEditing,
  returnKeyType,
  blurOnSubmit,
  helperText,
  warning,
  maxLength,
}) {
  const [focused, setFocused] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={secureTextEntry ? styles.passwordInputWrap : undefined}>
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={warning || helperText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#80758e"
          multiline={multiline}
          maxLength={maxLength}
          secureTextEntry={secureTextEntry && !passwordVisible}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          onSubmitEditing={onSubmitEditing}
          returnKeyType={returnKeyType}
          blurOnSubmit={blurOnSubmit}
          style={[
            styles.input,
            secureTextEntry && styles.passwordInput,
            multiline && styles.multiline,
            focused && styles.inputFocused,
          ]}
        />
        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={passwordVisible ? "Hide password" : "Show password"}
            accessibilityHint={passwordVisible ? "Hides the password" : "Shows the password"}
            accessibilityState={{ selected: passwordVisible }}
            hitSlop={8}
            onPress={() => setPasswordVisible((visible) => !visible)}
            style={({ pressed, hovered, focused: toggleFocused }) => [
              styles.passwordToggle,
              hovered && styles.controlHovered,
              toggleFocused && interaction.focus,
              pressed && interaction.pressed,
            ]}
          >
            <AppIcon
              name={passwordVisible ? "eye-off" : "eye"}
              size={18}
              color="#7a6b8b"
            />
          </Pressable>
        ) : null}
      </View>
      {warning ? (
        <Text accessibilityRole="alert" style={styles.fieldWarning}>
          {warning}
        </Text>
      ) : helperText ? (
        <Text style={styles.fieldHint}>{helperText}</Text>
      ) : null}
    </View>
  );
}
function Header({ title, subtitle, back, style }) {
  return (
    <View style={[styles.header, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Go back"
        onPress={back}
        hitSlop={4}
        style={({ pressed, hovered, focused }) => [
          styles.back,
          hovered && styles.backHovered,
          focused && interaction.focus,
          pressed && interaction.pressed,
        ]}
      >
        <AppIcon name="chevron-left" size={22} color="#fff" />
      </Pressable>
      <View style={styles.headerCopy}>
        <Text style={styles.headerTitle}>{title}</Text>
        {subtitle ? (
          <Text style={styles.headerSubtitle}>{subtitle}</Text>
        ) : null}
      </View>
    </View>
  );
}
function getHeaderTitle(page, materialKind, noteType, selectedMaterial) {
  if (page === "list") return "Your materials";
  if (page === "import") return "Import document";
  if (page === "account") return "Cloud account & AI";
  if (page === "passwordReset") return "Reset password";
  if (page === "ai") return "Generate with AI";
  if (page === "rename") return "Edit material title";
  if (page !== "create") return selectedMaterial?.title || "My materials";

  if (materialKind === "flashcards") return "New flashcard deck";
  if (materialKind === "notes") {
    if (noteType === "summary") return "New summary";
    if (noteType === "reviewer") return "New reviewer";
    return "New notes";
  }
  return "New quiz";
}

export default function MyMaterials({
  onExit,
  onPageChange,
  bottomNavVisible = false,
  initialPage = "list",
  initialAccountMode = "login",
}) {
  const layout = useResponsiveLayout();
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [storageError, setStorageError] = useState("");
  const [saving, setSaving] = useState(false);
  const [session, setSession] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState("");
  const [accountMode, setAccountMode] = useState(
    initialAccountMode === "register" ? "register" : "login",
  );
  const [accountEmail, setAccountEmail] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [adultProfessionalAttested, setAdultProfessionalAttested] =
    useState(false);
  const [cloudSyncConsent, setCloudSyncConsent] = useState(false);
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountValidationAttempted, setAccountValidationAttempted] =
    useState(false);
  const [passwordResetEmail, setPasswordResetEmail] = useState("");
  const [passwordResetCode, setPasswordResetCode] = useState("");
  const [passwordResetNewPassword, setPasswordResetNewPassword] = useState("");
  const [passwordResetCodeSent, setPasswordResetCodeSent] = useState(false);
  const [passwordResetComplete, setPasswordResetComplete] = useState(false);
  const [passwordResetBusy, setPasswordResetBusy] = useState(false);
  const [passwordResetMessage, setPasswordResetMessage] = useState("");
  const [titleDraft, setTitleDraft] = useState("");
  const [selectionDraftText, setSelectionDraftText] = useState("");
  const [selectionFocused, setSelectionFocused] = useState(false);
  const [selectionCandidate, setSelectionCandidate] = useState("");
  const [confirmedSelectedText, setConfirmedSelectedText] = useState("");
  const [aiConsent, setAiConsent] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiGenerated, setAiGenerated] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState("");
  const [importedDocument, setImportedDocument] = useState(null);
  const [importSelection, setImportSelection] = useState(
    DEFAULT_IMPORT_SELECTION,
  );
  const [page, setPage] = useState(initialPage);
  useEffect(() => {
    onPageChange?.(page);
  }, [onPageChange, page]);
  const [materialKind, setMaterialKind] = useState("quiz");
  const [noteType, setNoteType] = useState("notes");
  const [materialTitle, setMaterialTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [quizQuestions, setQuizQuestions] = useState([emptyQuestion()]);
  const [flashcards, setFlashcards] = useState([emptyCard()]);
  const [error, setError] = useState("");
  const [selectedMaterial, setSelectedMaterial] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(false);
  const [studyIndex, setStudyIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [answerResponse, setAnswerResponse] = useState(null);
  const [answerResults, setAnswerResults] = useState([]);
  const [answerChecked, setAnswerChecked] = useState(false);
  // Serialize imports and ignore results from OCR runs invalidated by navigation.
  const importRequestIdRef = useRef(0);
  const activeImportIdRef = useRef(null);
  const isMountedRef = useRef(true);
  const currentQuestion =
    selectedMaterial?.kind === "quiz"
      ? selectedMaterial.questions[studyIndex]
      : null;
  const importPreviewUri = importedDocument?.imageUri;
  const revokeImportPreviewUri = importedDocument?.shouldRevokeImageUri;

  function beginImportRequest() {
    if (activeImportIdRef.current !== null) return null;

    const requestId = importRequestIdRef.current + 1;
    importRequestIdRef.current = requestId;
    activeImportIdRef.current = requestId;
    setImporting(true);
    return requestId;
  }
  function isCurrentImportRequest(requestId) {
    return isMountedRef.current && requestId === importRequestIdRef.current;
  }
  function finishImportRequest(requestId) {
    if (activeImportIdRef.current !== requestId) return;

    activeImportIdRef.current = null;
    if (!isMountedRef.current) return;
    setImporting(false);
    setImportProgress("");
  }

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      importRequestIdRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (
      !revokeImportPreviewUri ||
      !importPreviewUri ||
      typeof URL === "undefined" ||
      typeof URL.revokeObjectURL !== "function"
    ) {
      return undefined;
    }

    // Release browser-only preview URLs when another file replaces this preview or it closes.
    return () => URL.revokeObjectURL(importPreviewUri);
  }, [importPreviewUri, revokeImportPreviewUri]);

  useEffect(() => {
    let active = true;
    Promise.all([AsyncStorage.getItem(STORAGE_KEY), loadStoredSession()])
      .then(([raw, savedSession]) => {
        if (!active) return;
        setSession(savedSession);
        if (raw !== null) setMaterials(parseMaterials(raw));
      })
      .catch(() => {
        if (active)
          setStorageError(
            "Could not safely load your saved materials. Existing data was left untouched, and creating or deleting is disabled to protect it.",
          );
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setSessionLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function syncCloudMaterials(
    localItems = materials,
    activeSession = session,
  ) {
    if (!activeSession?.token || !activeSession?.user?.id) return false;
    setSyncing(true);
    setSyncError("");
    try {
      const merged = await syncMaterialCollection(
        activeSession.token,
        localItems,
        activeSession.user.id,
      );
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      await AsyncStorage.setItem(CLOUD_OWNER_KEY, activeSession.user.id);
      await AsyncStorage.setItem(
        cloudCacheKey(activeSession.user.id),
        JSON.stringify(merged),
      );
      setMaterials(merged);
      return true;
    } catch (syncFailure) {
      setSyncError(
        syncFailure?.message ||
          "Cloud sync is unavailable. Your on-device materials remain available.",
      );
      return false;
    } finally {
      setSyncing(false);
    }
  }

  const autoSyncUserRef = useRef("");
  useEffect(() => {
    if (loading || sessionLoading) return;
    if (!session?.token || !session?.user?.id) {
      autoSyncUserRef.current = "";
      return;
    }
    if (autoSyncUserRef.current === session.user.id) return;
    autoSyncUserRef.current = session.user.id;
    void syncCloudMaterials(materials, session);
  }, [loading, sessionLoading, session, materials]);

  async function persist(next, cloudOperations = []) {
    setSaving(true);
    setError("");
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setMaterials(next);
      try {
        const ownerId =
          session?.user?.id || (await AsyncStorage.getItem(CLOUD_OWNER_KEY));
        if (ownerId) {
          await AsyncStorage.setItem(
            cloudCacheKey(ownerId),
            JSON.stringify(next),
          );
        }
      } catch {
        setSyncError(
          "Saved on this device, but its per-account local cache could not be updated. Check device storage.",
        );
      }
      const operations = Array.isArray(cloudOperations)
        ? cloudOperations.filter(Boolean)
        : cloudOperations
          ? [cloudOperations]
          : [];
      if (session?.token && session?.user?.id && operations.length) {
        try {
          const queued = await loadCloudQueue(session.user.id);
          if (queued.length) {
            await enqueueCloudOperations(session.user.id, operations);
            void syncCloudMaterials(next, session);
          } else {
            for (const operation of operations) {
              await applyCloudOperation(session.token, operation);
            }
            setSyncError("");
          }
        } catch (syncFailure) {
          try {
            await enqueueCloudOperations(session.user.id, operations);
            setSyncError(
              `Saved on this device; cloud sync is pending. ${syncFailure?.message || "Reconnect and use Sync now."}`,
            );
          } catch {
            setSyncError(
              "Saved on this device, but the pending cloud operation could not be queued. Connect to the server and use Sync now before signing out.",
            );
          }
        }
      }
      return true;
    } catch {
      setError(
        "Could not save to this device. Please check available storage and try again.",
      );
      return false;
    } finally {
      setSaving(false);
    }
  }
  async function connectAccount() {
    setError("");
    if (!isApiConfigured()) {
      setError(
        "Account creation requires a running StudyPrep API. Set EXPO_PUBLIC_API_URL to its base URL before connecting; local study features still work without the server.",
      );
      return;
    }
    setAccountValidationAttempted(true);
    if (!isValidAccountEmail(accountEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (!accountPassword) {
      setError("Enter your password.");
      return;
    }
    if (accountPassword.length > 128) {
      setError("Password must be 128 characters or fewer.");
      return;
    }
    if (accountMode === "register" && accountPassword.length < 12) {
      setError("For a new account, use a password with at least 12 characters.");
      return;
    }
    if (!cloudSyncConsent) {
      setError(
        "Select the cloud-sync consent box to connect this account. Source images and PDFs are never uploaded.",
      );
      return;
    }
    if (accountMode === "register" && !adultProfessionalAttested) {
      setError(
        "The adult/professional-use attestation is required to create a cloud account. Only confirm it if both statements are true.",
      );
      return;
    }
    setAccountBusy(true);
    try {
      const result = await apiRequest(
        accountMode === "register" ? "/api/auth/register" : "/api/auth/login",
        {
          method: "POST",
          body: {
            email: accountEmail.trim(),
            password: accountPassword,
            ...(accountMode === "register"
              ? { adultProfessionalAttested: true }
              : {}),
          },
        },
      );
      const newUserId = result?.user?.id;
      if (typeof newUserId !== "string") {
        throw new Error("The API did not return a valid account session.");
      }
      const previousOwnerId = await AsyncStorage.getItem(CLOUD_OWNER_KEY);
      let materialsForAccount = materials;
      if (previousOwnerId && previousOwnerId !== newUserId) {
        await AsyncStorage.setItem(
          cloudCacheKey(previousOwnerId),
          JSON.stringify(materials),
        );
        const otherAccountCache = await AsyncStorage.getItem(
          cloudCacheKey(newUserId),
        );
        materialsForAccount = otherAccountCache
          ? parseMaterials(otherAccountCache)
          : [];
        await AsyncStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(materialsForAccount),
        );
        setMaterials(materialsForAccount);
      }
      await AsyncStorage.setItem(CLOUD_OWNER_KEY, newUserId);
      await AsyncStorage.setItem(
        cloudCacheKey(newUserId),
        JSON.stringify(materialsForAccount),
      );
      await saveStoredSession(result);
      setSession(result);
      setAccountPassword("");
      setAdultProfessionalAttested(false);
      setAccountValidationAttempted(false);
      setError("");
      setPage("list");
    } catch (accountError) {
      const fieldMessages = Array.isArray(accountError?.details)
        ? accountError.details
            .map((issue) => {
              if (issue?.path === "email") return "Enter a valid email address.";
              if (issue?.path === "password") {
                return accountMode === "register"
                  ? "Password must be 12–128 characters."
                  : "Password must be 1–128 characters.";
              }
              if (issue?.path === "adultProfessionalAttested") {
                return "Confirm the adult/professional-use attestation only if it is true for you.";
              }
              return typeof issue?.message === "string" ? issue.message : "";
            })
            .filter(Boolean)
        : [];
      const distinctFieldMessages = [...new Set(fieldMessages)];
      setError(
        accountError?.code === "VALIDATION_ERROR" && distinctFieldMessages.length
          ? `Check the account fields: ${distinctFieldMessages.join(" ")}`
          : accountError?.message ||
              "Could not connect this account. Check the server and account details.",
      );
    } finally {
      setAccountBusy(false);
    }
  }

  function openPasswordReset() {
    setPasswordResetEmail(accountEmail);
    setPasswordResetCode("");
    setPasswordResetNewPassword("");
    setPasswordResetCodeSent(false);
    setPasswordResetComplete(false);
    setPasswordResetMessage("");
    setError("");
    setPage("passwordReset");
  }

  async function requestPasswordReset() {
    setError("");
    setPasswordResetMessage("");
    if (!isValidAccountEmail(passwordResetEmail)) {
      setError("Enter the valid email address for your account.");
      return;
    }
    if (!isApiConfigured()) {
      setError("Password reset requires a configured StudyPrep API.");
      return;
    }

    setPasswordResetBusy(true);
    try {
      const result = await apiRequest("/api/auth/password/forgot", {
        method: "POST",
        body: { email: passwordResetEmail.trim() },
      });
      setPasswordResetCodeSent(true);
      setPasswordResetMessage(
        result?.message ||
          "If an account exists for that email, a reset code will be sent. Check your inbox and spam folder.",
      );
    } catch (resetError) {
      setError(
        resetError?.message ||
          "Could not request a reset code. Try again later or contact the project administrator.",
      );
    } finally {
      setPasswordResetBusy(false);
    }
  }

  async function completePasswordReset() {
    setError("");
    setPasswordResetMessage("");
    if (!isValidAccountEmail(passwordResetEmail)) {
      setError("Enter the valid email address for your account.");
      return;
    }
    if (!/^\d{12}$/.test(passwordResetCode.trim())) {
      setError("Enter the 12-digit code from the reset email.");
      return;
    }
    if (passwordResetNewPassword.length < 12) {
      setError("Use a new password with at least 12 characters.");
      return;
    }
    if (passwordResetNewPassword.length > 128) {
      setError("Password must be 128 characters or fewer.");
      return;
    }

    setPasswordResetBusy(true);
    try {
      const result = await apiRequest("/api/auth/password/reset", {
        method: "POST",
        body: {
          email: passwordResetEmail.trim(),
          code: passwordResetCode.trim(),
          newPassword: passwordResetNewPassword,
        },
      });
      setPasswordResetComplete(true);
      setPasswordResetCodeSent(false);
      setPasswordResetCode("");
      setPasswordResetNewPassword("");
      setAccountPassword("");
      setAccountEmail(passwordResetEmail.trim());
      setAccountMode("login");
      setPasswordResetMessage(
        result?.message || "Password reset complete. Sign in with your new password.",
      );
    } catch (resetError) {
      setError(
        resetError?.message ||
          "Could not reset the password. The code may be invalid or expired; request a new one and try again.",
      );
    } finally {
      setPasswordResetBusy(false);
    }
  }

  async function signOut() {
    await clearStoredSession();
    setSession(null);
    setCloudSyncConsent(false);
    setAdultProfessionalAttested(false);
    setAccountValidationAttempted(false);
    setSyncError("");
    setError("");
    setPage("list");
  }

  function openRename() {
    if (!selectedMaterial) return;
    setTitleDraft(selectedMaterial.title);
    setError("");
    setPage("rename");
  }

  async function saveTitleUpdate() {
    const title = titleDraft.trim();
    if (!title) {
      setError("Please enter a title.");
      return;
    }
    if (title.length > 120) {
      setError("Keep the title under 120 characters.");
      return;
    }
    const updated = { ...selectedMaterial, title };
    if (
      await persist(
        materials.map((material) =>
          material.id === updated.id ? updated : material,
        ),
        { type: "put", material: updated },
      )
    ) {
      setSelectedMaterial(updated);
      setPage("detail");
    }
  }

  function openAiQuiz() {
    if (!selectedMaterial || selectedMaterial.kind !== "notes") return;
    setSelectionDraftText(selectedMaterial.notes);
    setSelectionCandidate("");
    setConfirmedSelectedText("");
    setAiConsent(false);
    setError("");
    setPage("ai");
  }

  function captureSelection(event) {
    const selection = event?.nativeEvent?.selection;
    const start = Number(selection?.start);
    const end = Number(selection?.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)
      return;
    const exactText = selectionDraftText.slice(start, end);
    if (exactText.trim()) {
      setSelectionCandidate(exactText);
      setConfirmedSelectedText("");
      setAiConsent(false);
    }
  }

  function updateSelectionDraft(text) {
    setSelectionDraftText(text);
    setSelectionCandidate("");
    setConfirmedSelectedText("");
    setAiConsent(false);
  }

  async function generateSelectedTextQuiz() {
    setError("");
    if (!session?.user?.adultProfessionalAttested) {
      setError(
        "Sign in with an eligible 18+ professional-use account before using Gemini.",
      );
      return;
    }
    if (confirmedSelectedText.trim().length < 80) {
      setError(
        "Select and confirm at least 80 characters of useful text. Only that selection is sent.",
      );
      return;
    }
    if (!aiConsent) {
      setError(
        "Confirm the Gemini free-tier data notice for this request before continuing.",
      );
      return;
    }
    setAiGenerating(true);
    try {
      const result = await apiRequest("/api/ai/quiz", {
        method: "POST",
        token: session.token,
        body: {
          selectedText: confirmedSelectedText,
          onlySelectedText: true,
          consentToGeminiFreeTier: true,
        },
      });
      const generatedQuestions = result?.quiz?.questions;
      if (
        !Array.isArray(generatedQuestions) ||
        generatedQuestions.length !== 5
      ) {
        throw new Error(
          "The server returned an incomplete quiz. You can use the local quiz editor instead.",
        );
      }
      setMaterialKind("quiz");
      setMaterialTitle(
        result.quiz.title || `${selectedMaterial.title} — AI quiz`,
      );
      setQuizQuestions(
        generatedQuestions.map((question) => ({
          type: "multiple",
          prompt: question.prompt,
          options: question.options,
          correctIndex: question.correctIndex,
          answer: question.answer || question.options[question.correctIndex],
          explanation: question.explanation || "",
        })),
      );
      setAiGenerated(true);
      setError("");
      setPage("create");
    } catch (aiError) {
      setError(
        aiError?.message ||
          "Couldn't make an AI quiz. You can still create a quiz on this device.",
      );
    } finally {
      setAiGenerating(false);
    }
  }

  async function pickDocument() {
    const requestId = beginImportRequest();
    if (requestId === null) return;

    setError("");
    setImportedDocument(null);
    setImportProgress("");
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: DOCUMENT_MIME_TYPES,
        copyToCacheDirectory: true,
        multiple: false,
        base64: false,
      });
      if (
        !isCurrentImportRequest(requestId) ||
        result?.canceled ||
        !result?.assets?.[0]
      ) {
        return;
      }

      const asset = result.assets[0];
      const imageFile = isImageAsset(asset);
      const { text, format, wasOcr, needsManualTranscription } =
        await extractDocumentText(asset, {
          useImageOcr: Platform.OS !== "web",
          onProgress: (progress) => {
            if (isCurrentImportRequest(requestId)) {
              setImportProgress(getOcrProgressLabel(progress));
            }
          },
        });
      if (!isCurrentImportRequest(requestId)) return;

      const imagePreview = imageFile ? createImagePreview(asset) : {};
      const title =
        asset.name
          .replace(/\.[^.]+$/, "")
          .trim()
          .slice(0, 100) || "Imported document";
      const drafts = createLearningDrafts(text);
      setImportSelection(DEFAULT_IMPORT_SELECTION);
      setImportedDocument({
        fileName: asset.name,
        title,
        text,
        format,
        wasOcr,
        needsManualTranscription,
        imageUri: imagePreview.imageUri,
        shouldRevokeImageUri: imagePreview.shouldRevokeImageUri,
        imageAsset: Platform.OS === "web" && imageFile ? asset : null,
        draftsText: text,
        ...drafts,
      });
      setPage("import");
    } catch (importError) {
      if (isCurrentImportRequest(requestId)) {
        setError(
          importError instanceof DocumentImportError
            ? importError.message
            : "Could not import this file. Please try a different document.",
        );
      }
    } finally {
      finishImportRequest(requestId);
    }
  }
  async function runImportedImageOcr() {
    const asset = importedDocument?.imageAsset;
    if (
      !asset ||
      importing ||
      activeImportIdRef.current !== null ||
      importedDocument.text.trim()
    ) {
      return;
    }

    const requestId = beginImportRequest();
    if (requestId === null) return;

    setError("");
    setImportProgress("Getting the picture ready…");
    try {
      const result = await extractDocumentText(asset, {
        useImageOcr: true,
        onProgress: (progress) => {
          if (isCurrentImportRequest(requestId)) {
            setImportProgress(getOcrProgressLabel(progress));
          }
        },
      });
      if (!isCurrentImportRequest(requestId)) return;
      if (!result.text) {
        setError(
          "We couldn't read text from this picture. Type or paste the words below.",
        );
        return;
      }

      const drafts = createLearningDrafts(result.text);
      setImportedDocument((current) =>
        current
          ? {
              ...current,
              text: result.text,
              wasOcr: result.wasOcr,
              needsManualTranscription: false,
              draftsText: result.text,
              ...drafts,
            }
          : current,
      );
    } catch (ocrError) {
      if (isCurrentImportRequest(requestId)) {
        setError(
          ocrError instanceof DocumentImportError
            ? ocrError.message
            : "Automatic reading didn't work. You can type or paste the words below.",
        );
      }
    } finally {
      finishImportRequest(requestId);
    }
  }
  function updateImportedText(text) {
    setImportedDocument((current) =>
      current ? { ...current, text } : current,
    );
  }
  function refreshImportedDrafts() {
    setImportedDocument((current) => {
      if (!current || current.draftsText === current.text) return current;
      return {
        ...current,
        ...createLearningDrafts(current.text),
        draftsText: current.text,
      };
    });
  }
  function startImportedCreate(nextMaterialKind) {
    if (!importedDocument) return;

    const drafts = createLearningDrafts(importedDocument.text);
    setMaterialKind(nextMaterialKind);
    setNoteType("notes");
    setMaterialTitle(
      nextMaterialKind === "notes"
        ? importedDocument.title
        : `${importedDocument.title} — ${nextMaterialKind === "flashcards" ? "Flashcards" : "Quiz"}`,
    );
    setNoteContent(nextMaterialKind === "notes" ? importedDocument.text : "");
    setQuizQuestions(
      nextMaterialKind === "quiz" && drafts.questions.length
        ? drafts.questions
        : [emptyQuestion()],
    );
    setFlashcards(
      nextMaterialKind === "flashcards" && drafts.cards.length
        ? drafts.cards
        : [emptyCard()],
    );
    setError("");
    setAiGenerated(false);
    setPage("create");
  }
  function toggleImportMaterialType(type) {
    setImportSelection((current) =>
      current.includes(type)
        ? current.filter((value) => value !== type)
        : [...current, type],
    );
    setError("");
  }
  async function createSelectedImportedMaterials() {
    if (!importedDocument) return;

    const { materials: drafts, skippedTypes } = createImportedMaterialDrafts(
      importedDocument.title,
      importedDocument.text,
      importSelection,
    );
    if (!drafts.length) {
      setError(
        skippedTypes.length
          ? "We couldn't make study suggestions from this text. Add more text or choose a different material."
          : "Choose at least one study material to make.",
      );
      return;
    }
    const importedMaterials = drafts.map((draft) => ({
      id: createMaterialId(),
      ...draft,
    }));

    if (
      await persist(
        [...importedMaterials, ...materials],
        importedMaterials.map((material) => ({ type: "put", material })),
      )
    ) {
      setImportedDocument(null);
      setAiGenerated(false);
      setError("");
      setPage("list");
    }
  }
  function startCreate(nextMaterialKind) {
    setImportedDocument(null);
    setMaterialKind(nextMaterialKind);
    setNoteType("notes");
    setMaterialTitle("");
    setNoteContent("");
    setQuizQuestions([emptyQuestion()]);
    setFlashcards([emptyCard()]);
    setError("");
    setAiGenerated(false);
    setPage("create");
  }
  function startCreateNote(nextNoteType) {
    startCreate("notes");
    setNoteType(nextNoteType);
    if (nextNoteType !== "notes") {
      setMaterialTitle(`New ${nextNoteType}`);
    }
  }
  function startCreateQuizShortcut(questionType) {
    startCreate("quiz");
    const typeLabel = {
      multiple: "multiple-choice",
      identification: "identification",
      true_false: "true-or-false",
    }[questionType];
    setMaterialTitle(`New ${typeLabel} quiz`);
    setQuizQuestions([emptyQuestion(questionType)]);
  }
  function updateQuestion(questionIndex, field, value) {
    setQuizQuestions((currentQuestions) =>
      currentQuestions.map((question, currentIndex) => {
        if (currentIndex !== questionIndex) return question;
        if (field === "type") {
          if (value === "true_false") {
            return {
              ...question,
              type: value,
              options: ["True", "False"],
              correctIndex: 0,
              answer: "True",
            };
          }
          if (value === "identification") {
            return {
              ...question,
              type: value,
              options: ["", "", "", ""],
              correctIndex: 0,
              answer: question.answer || "",
            };
          }
          if (value === "multiple") {
            const options =
              question.options.length === 4
                ? question.options
                : ["", "", "", ""];
            const correctIndex = Math.min(question.correctIndex, 3);
            return {
              ...question,
              type: value,
              options,
              correctIndex,
              answer: options[correctIndex] || "",
            };
          }
          return { ...question, type: value };
        }
        if (field === "correctIndex" && question.type !== "identification") {
          return {
            ...question,
            correctIndex: value,
            answer: question.options[value] || "",
          };
        }
        return { ...question, [field]: value };
      }),
    );
  }
  function updateOption(questionIndex, optionIndex, value) {
    setQuizQuestions((currentQuestions) =>
      currentQuestions.map((question, currentQuestionIndex) => {
        if (currentQuestionIndex !== questionIndex) return question;
        const options = question.options.map((option, currentOptionIndex) =>
          currentOptionIndex === optionIndex ? value : option,
        );
        return {
          ...question,
          options,
          answer: options[question.correctIndex] || "",
        };
      }),
    );
  }
  function updateCard(cardIndex, field, value) {
    setFlashcards((currentCards) =>
      currentCards.map((card, currentIndex) =>
        currentIndex === cardIndex ? { ...card, [field]: value } : card,
      ),
    );
  }
  function validateDraft() {
    if (!materialTitle.trim()) return "Please enter a title.";
    if (materialKind === "notes" && !noteContent.trim()) {
      if (noteType === "summary") return "Please enter your summary.";
      if (noteType === "reviewer") return "Please enter your reviewer.";
      return "Please enter your notes.";
    }
    if (
      materialKind === "flashcards" &&
      flashcards.some((card) => !card.front.trim() || !card.back.trim())
    ) {
      return "Please fill in both sides of every flashcard.";
    }

    if (materialKind === "quiz") {
      const hasIncompleteQuestion = quizQuestions.some(
        (question) =>
          !question.prompt.trim() ||
          (question.type === "identification"
            ? !question.answer.trim()
            : question.options.some((option) => !option.trim())),
      );
      if (hasIncompleteQuestion)
        return "Please complete each question and all answer fields.";

      const hasDuplicateOptions = quizQuestions.some(
        (question) =>
          question.type === "multiple" &&
          new Set(question.options.map(normalizeAnswer)).size !==
            question.options.length,
      );
      if (hasDuplicateOptions)
        return "Multiple-choice options must be distinct.";
    }

    return "";
  }
  async function save() {
    const validationError = validateDraft();
    if (validationError) {
      setError(validationError);
      return;
    }

    const materialContent =
      materialKind === "notes"
        ? { notes: noteContent.trim(), noteType }
        : materialKind === "quiz"
          ? { questions: quizQuestions }
          : { cards: flashcards };
    const newMaterial = {
      id: createMaterialId(),
      kind: materialKind,
      title: materialTitle.trim(),
      ...materialContent,
    };
    if (
      await persist([newMaterial, ...materials], {
        type: "put",
        material: newMaterial,
      })
    ) {
      setImportedDocument(null);
      setAiGenerated(false);
      setPage("list");
    }
  }
  function openMaterial(material) {
    setSelectedMaterial(material);
    setStudyIndex(0);
    setFlipped(false);
    setAnswerResponse(null);
    setAnswerResults([]);
    setAnswerChecked(false);
    setPendingDelete(false);
    setError("");
    setPage("detail");
  }
  async function removeMaterial() {
    if (
      await persist(
        materials.filter((material) => material.id !== selectedMaterial.id),
        { type: "delete", id: selectedMaterial.id },
      )
    ) {
      setPendingDelete(false);
      setPage("list");
    }
  }
  function checkAnswer(response) {
    if (answerChecked) return;
    const submittedResponse = resolveAnswerSubmission(response, answerResponse);
    if (
      submittedResponse === null ||
      (typeof submittedResponse === "string" && !submittedResponse.trim())
    ) {
      setError("Choose or enter an answer first.");
      return;
    }

    const isCorrect = isAnswerCorrect(currentQuestion, submittedResponse);
    setAnswerResponse(submittedResponse);
    setAnswerResults((currentResults) => [...currentResults, isCorrect]);
    setAnswerChecked(true);
    setError("");
  }
  function nextQuestion() {
    if (studyIndex + 1 === selectedMaterial.questions.length) {
      setPage("result");
      return;
    }
    setStudyIndex(studyIndex + 1);
    setAnswerResponse(null);
    setAnswerChecked(false);
    setError("");
  }
  function goBack() {
    // The OCR worker cannot be canceled, so ignore its result if the user leaves this flow.
    if (activeImportIdRef.current !== null) importRequestIdRef.current += 1;
    setError("");
    if (page === "list") onExit();
    else if (page === "detail") {
      setPendingDelete(false);
      setPage("list");
    } else if (page === "result") setPage("detail");
    else if (page === "account") {
      if (initialPage === "account") onExit();
      else setPage("list");
    }
    else if (page === "passwordReset") {
      setPasswordResetComplete(false);
      setPage("account");
    } else if (page === "ai") {
      setAiConsent(false);
      setPage("detail");
    } else if (page === "rename") setPage("detail");
    else {
      setImportedDocument(null);
      setPage("list");
    }
  }
  return (
    <View style={styles.container}>
      <Header
        title={getHeaderTitle(page, materialKind, noteType, selectedMaterial)}
        subtitle={
          page === "create"
            ? aiGenerated
              ? "AI quiz suggestions · check every question and answer before saving."
              : "Saved on this device; syncs to your account when connected."
            : page === "import"
              ? "Your original file stays on this device."
              : page === "ai"
                ? "Only the text you select and confirm can be sent."
                : page === "account"
                  ? "Local study features work without an account."
                  : page === "passwordReset"
                    ? "Email code expires after 15 minutes."
                    : ""
        }
        back={goBack}
        style={{ paddingHorizontal: layout.pagePadding }}
      />
      <Entrance key={page} fill>
        <ScrollView
          contentContainerStyle={[
            styles.body,
            {
              paddingHorizontal: layout.pagePadding,
              paddingBottom: bottomNavVisible ? 124 : 45,
              maxWidth: layout.contentMaxWidth,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        >
          {page === "list" && (
            <>
              <Text style={styles.heading}>Create study material</Text>
              <View style={{ marginTop: 12 }}>
                <Action
                  iconLeft="upload"
                  label={
                    importing
                      ? importProgress || "Reading your file…"
                      : "Import PDF, Word, PowerPoint, or image"
                  }
                  onPress={pickDocument}
                  disabled={loading || !!storageError || importing || saving}
                />
              </View>
              <Text style={styles.small}>
                PDF, Word, PowerPoint, PNG, or JPG · up to 10 MB · text is read
                on this device
              </Text>
              {storageError ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {storageError}
                </Text>
              ) : null}
              {error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              ) : null}
              <View style={styles.createGrid}>
                {[
                  {
                    label: "Reviewer",
                    onPress: () => startCreateNote("reviewer"),
                  },
                  {
                    label: "Summary",
                    onPress: () => startCreateNote("summary"),
                  },
                  {
                    label: "Flashcards",
                    onPress: () => startCreate("flashcards"),
                  },
                  { label: "Quiz", onPress: () => startCreate("quiz") },
                  {
                    label: "Notes",
                    onPress: () => startCreateNote("notes"),
                  },
                  {
                    label: "Multiple choice",
                    onPress: () => startCreateQuizShortcut("multiple"),
                  },
                  {
                    label: "Identification",
                    onPress: () =>
                      startCreateQuizShortcut("identification"),
                  },
                  {
                    label: "True / False",
                    onPress: () => startCreateQuizShortcut("true_false"),
                  },
                ].map(({ label, onPress }) => (
                  <View
                    key={label}
                    style={[styles.createGridItem, { width: widthForColumns(layout.gridColumns) }]}
                  >
                    <Action
                      iconLeft="plus"
                      label={label}
                      onPress={onPress}
                      disabled={loading || !!storageError || importing || saving}
                    />
                  </View>
                ))}
              </View>
              <Text style={[styles.heading, { marginTop: 32 }]}>
                Your collection
              </Text>
              <Text style={styles.intro}>
                {loading
                  ? "Loading your materials…"
                  : materials.length
                    ? "Tap an item to study it."
                    : "Nothing here yet. Create your first study material above."}
              </Text>
              {materials.map((item) => (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${item.title}`}
                  onPress={() => openMaterial(item)}
                  style={({ pressed, hovered, focused }) => [
                    styles.material,
                    hovered && styles.materialHovered,
                    focused && interaction.focus,
                    pressed && interaction.pressed,
                  ]}
                >
                  <View style={styles.materialIcon}>
                    <AppIcon name={getMaterialIconName(item)} size={22} color="#5a24d4" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.materialType}>
                      {getMaterialTypeLabel(item)}
                    </Text>
                    <Text style={styles.materialTitle}>{item.title}</Text>
                  </View>
                  <AppIcon name="arrow-up-right" size={16} color="#846ba8" />
                </Pressable>
              ))}
            </>
          )}
          {page === "account" && (
            <>
              {session?.user?.email ? (
                <>
                  <Text style={styles.heading}>Account connected</Text>
                  <Text style={styles.intro}>{session.user.email}</Text>
                  <View style={styles.noticeCard}>
                    <Text style={styles.noticeCardText}>
                      Saved materials sync to this account when the API is
                      online. The server stores your email, a password hash, and
                      the materials you choose to sync. Notes remain local
                      unless you create an account and sync them.
                    </Text>
                  </View>
                  {syncError ? (
                    <Text accessibilityRole="alert" style={styles.error}>
                      {syncError}
                    </Text>
                  ) : null}
                  <Action
                    label={syncing ? "Syncing…" : "Sync materials now"}
                    onPress={() => syncCloudMaterials(materials, session)}
                    disabled={syncing || loading}
                  />
                  <View style={{ height: 10 }} />
                  <Action secondary label="Sign out" onPress={signOut} />
                  <Text style={styles.small}>
                    Signing out keeps this device's local materials. Cloud
                    copies remain in your account.
                  </Text>
                  <Text style={styles.small}>
                    Gemini quiz generation is restricted to accounts that attest
                    they are 18+ and using the feature for professional or
                    business learning.
                  </Text>
                </>
              ) : (
                <>
                  <Text style={styles.heading}>
                    {accountMode === "register"
                      ? "Create a cloud account"
                      : "Sign in to StudyPrep"}
                  </Text>
                  <Text style={styles.intro}>
                    You can create notes, import files, make quizzes, and study
                    without an account. Connect an account to sync saved
                    materials or use the optional Gemini quiz feature.
                  </Text>
                  <View style={styles.accountModeRow}>
                    {[
                      { value: "login", label: "Sign in" },
                      { value: "register", label: "Create account" },
                    ].map((mode) => (
                      <Pressable
                        key={mode.value}
                        accessibilityRole="button"
                        accessibilityState={{
                          selected: accountMode === mode.value,
                        }}
                        onPress={() => {
                          setAccountMode(mode.value);
                          setAccountValidationAttempted(false);
                          setError("");
                        }}
                        style={({ pressed, hovered, focused }) => [
                          styles.accountMode,
                          accountMode === mode.value && styles.accountModeSelected,
                          hovered && styles.controlHovered,
                          focused && interaction.focus,
                          pressed && interaction.pressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.accountModeText,
                            accountMode === mode.value &&
                              styles.accountModeTextSelected,
                          ]}
                        >
                          {mode.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <Field
                    label="Email"
                    value={accountEmail}
                    onChangeText={(value) => {
                      setAccountEmail(value);
                      setError("");
                    }}
                    placeholder="you@example.com"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    warning={
                      accountValidationAttempted && !isValidAccountEmail(accountEmail)
                        ? "Enter a valid email address (254 characters maximum)."
                        : undefined
                    }
                  />
                  <Field
                    label={
                      accountMode === "register"
                        ? "Password · 12–128 characters"
                        : "Password"
                    }
                    value={accountPassword}
                    onChangeText={(value) => {
                      setAccountPassword(value);
                      setError("");
                    }}
                    placeholder="Enter your password"
                    secureTextEntry
                    autoCapitalize="none"
                    autoCorrect={false}
                    helperText={
                      accountMode === "register"
                        ? "New accounts require a password between 12 and 128 characters."
                        : "Enter the password for this account."
                    }
                    warning={
                      accountValidationAttempted && !accountPassword
                        ? "Enter your password."
                        : accountValidationAttempted && accountPassword.length > 128
                          ? "Password must be 128 characters or fewer."
                          : accountValidationAttempted &&
                              accountMode === "register" &&
                              accountPassword.length < 12
                            ? "Use at least 12 characters to create an account."
                            : undefined
                    }
                  />
                  {accountMode === "login" ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Forgot password"
                      onPress={openPasswordReset}
                      style={({ pressed, hovered, focused }) => [
                        styles.forgotPassword,
                        hovered && styles.controlHovered,
                        focused && interaction.focus,
                        pressed && interaction.pressed,
                      ]}
                    >
                      <Text style={styles.forgotPasswordText}>
                        Forgot password?
                      </Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: cloudSyncConsent }}
                    onPress={() => {
                      setCloudSyncConsent((value) => !value);
                      setError("");
                    }}
                    style={({ pressed, hovered, focused }) => [
                      styles.checkboxRow,
                      hovered && styles.controlHovered,
                      focused && interaction.focus,
                      pressed && interaction.pressed,
                    ]}
                  >
                    <View
                      style={[
                        styles.checkbox,
                        cloudSyncConsent && styles.checkboxSelected,
                      ]}
                    >
                      {cloudSyncConsent ? <AppIcon name="check" size={14} color="#fff" /> : null}
                    </View>
                    <Text style={styles.checkboxText}>
                      I want to sync my saved notes, quizzes, and flashcards to
                      the configured StudyPrep API/MongoDB. I understand those
                      text records are stored on that server; original images
                      and PDFs are never uploaded. I will not sync sensitive or
                      confidential material.
                    </Text>
                  </Pressable>
                  {accountValidationAttempted && !cloudSyncConsent ? (
                    <Text accessibilityRole="alert" style={styles.fieldWarning}>
                      Cloud-sync consent is required to connect this account.
                    </Text>
                  ) : null}
                  {accountMode === "register" ? (
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{
                        checked: adultProfessionalAttested,
                      }}
                      onPress={() => {
                        setAdultProfessionalAttested((value) => !value);
                        setError("");
                      }}
                      style={({ pressed, hovered, focused }) => [
                        styles.checkboxRow,
                        hovered && styles.controlHovered,
                        focused && interaction.focus,
                        pressed && interaction.pressed,
                      ]}
                    >
                      <View
                        style={[
                          styles.checkbox,
                          adultProfessionalAttested && styles.checkboxSelected,
                        ]}
                      >
                        {adultProfessionalAttested ? <AppIcon name="check" size={14} color="#fff" /> : null}
                      </View>
                      <Text style={styles.checkboxText}>
                        I attest that I am 18 or older and will use Gemini only
                        for professional or business learning, not as a consumer
                        service or for under-18 users.
                      </Text>
                    </Pressable>
                  ) : null}
                  {accountMode === "register" &&
                  accountValidationAttempted &&
                  !adultProfessionalAttested ? (
                    <Text accessibilityRole="alert" style={styles.fieldWarning}>
                      This attestation is required only if you are 18+ and will
                      use Gemini for professional or business learning.
                    </Text>
                  ) : null}
                  {accountMode === "register" ? (
                    <Text style={styles.fieldHint}>
                      Only attest if both statements are true. If they do not
                      apply, leave this unchecked; local study features remain
                      available without a cloud account.
                    </Text>
                  ) : null}
                  {error ? (
                    <Text accessibilityRole="alert" style={styles.error}>
                      {error}
                    </Text>
                  ) : null}
                  <Action
                    label={
                      accountBusy
                        ? "Connecting…"
                        : accountMode === "register"
                          ? "Create account"
                          : "Sign in"
                    }
                    onPress={connectAccount}
                    disabled={accountBusy || !isApiConfigured()}
                  />
                  {!isApiConfigured() ? (
                    <Text style={styles.small}>
                      Account creation requires a running StudyPrep API. This
                      build has no EXPO_PUBLIC_API_URL. For GitHub Pages, deploy
                      the API and MongoDB separately, then add the repository
                      variable EXPO_PUBLIC_API_URL with the API's HTTPS base
                      URL. Local study features still work.
                    </Text>
                  ) : null}
                  <Text style={styles.small}>
                    StudyPrep stores an email and password hash for sign-in. It
                    does not collect date of birth; account creation relies on
                    your truthful adult/professional attestation. Email reset
                    codes work when the API has SMTP configured. Email
                    verification is not included; contact the project
                    administrator if a reset email does not arrive.
                  </Text>
                  <Text
                    accessibilityRole="link"
                    onPress={() =>
                      Linking.openURL("https://ai.google.dev/gemini-api/terms")
                    }
                    style={styles.termsLink}
                  >
                    Review Google's current Gemini API terms
                  </Text>
                </>
              )}
            </>
          )}
          {page === "passwordReset" && (
            <>
              {passwordResetComplete ? (
                <>
                  <Text style={styles.heading}>Password updated</Text>
                  <View style={styles.noticeCard}>
                    <Text style={styles.noticeCardText}>
                      {passwordResetMessage ||
                        "Your password was reset. Sign in with the new password."}
                    </Text>
                  </View>
                  <Action
                    label="Back to sign in"
                    onPress={() => {
                      setPasswordResetComplete(false);
                      setPasswordResetMessage("");
                      setError("");
                      setPage("account");
                    }}
                  />
                </>
              ) : (
                <>
                  <Text style={styles.heading}>Reset your password</Text>
                  <Text style={styles.intro}>
                    Enter the email address for your account. We’ll send a
                    one-time reset code if an account matches; it expires after
                    15 minutes.
                  </Text>
                  <Field
                    label="Email"
                    value={passwordResetEmail}
                    onChangeText={(value) => {
                      setPasswordResetEmail(value);
                      setError("");
                    }}
                    placeholder="you@example.com"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    helperText="Check your inbox and spam folder. If the message does not arrive, contact the project administrator."
                  />
                  {passwordResetCodeSent ? (
                    <>
                      <View style={styles.noticeCard}>
                        <Text style={styles.noticeCardText}>
                          {passwordResetMessage}
                        </Text>
                      </View>
                      <Field
                        label="12-digit reset code"
                        value={passwordResetCode}
                        onChangeText={(value) => {
                          setPasswordResetCode(value.replace(/\D/g, ""));
                          setError("");
                        }}
                        placeholder="Enter the code from your email"
                        keyboardType="number-pad"
                        autoCapitalize="none"
                        autoCorrect={false}
                        maxLength={12}
                      />
                      <Field
                        label="New password · 12–128 characters"
                        value={passwordResetNewPassword}
                        onChangeText={(value) => {
                          setPasswordResetNewPassword(value);
                          setError("");
                        }}
                        placeholder="Choose a new password"
                        secureTextEntry
                        autoCapitalize="none"
                        autoCorrect={false}
                        maxLength={128}
                        helperText="Use at least 12 characters and no more than 128."
                      />
                      <Action
                        label={passwordResetBusy ? "Resetting…" : "Reset password"}
                        onPress={completePasswordReset}
                        disabled={passwordResetBusy || !isApiConfigured()}
                      />
                      <View style={{ marginTop: 10 }}>
                        <Action
                          secondary
                          label={passwordResetBusy ? "Sending…" : "Send another code"}
                          onPress={requestPasswordReset}
                          disabled={passwordResetBusy || !isApiConfigured()}
                        />
                      </View>
                    </>
                  ) : (
                    <Action
                      label={passwordResetBusy ? "Sending…" : "Send reset code"}
                      onPress={requestPasswordReset}
                      disabled={passwordResetBusy || !isApiConfigured()}
                    />
                  )}
                  {error ? (
                    <Text accessibilityRole="alert" style={styles.error}>
                      {error}
                    </Text>
                  ) : null}
                  {!isApiConfigured() ? (
                    <Text style={styles.small}>
                      Password reset needs the StudyPrep API to be configured.
                      Local study materials remain available on this device.
                    </Text>
                  ) : null}
                  <View style={{ marginTop: 10 }}>
                    <Action
                      secondary
                      label="Back to sign in"
                      onPress={() => {
                        setError("");
                        setPasswordResetComplete(false);
                        setPage("account");
                      }}
                    />
                  </View>
                </>
              )}
            </>
          )}
          {page === "import" && importedDocument && (
            <DocumentImportPreview
              documentFile={importedDocument}
              onTextChange={updateImportedText}
              onRefreshDrafts={refreshImportedDrafts}
              onRunOcr={Platform.OS === "web" ? runImportedImageOcr : undefined}
              ocrRunning={importing}
              ocrProgress={importProgress}
              onCreateNotes={() => startImportedCreate("notes")}
              onCreateFlashcards={() => startImportedCreate("flashcards")}
              onCreateQuiz={() => startImportedCreate("quiz")}
              selectedTypes={importSelection}
              onToggleMaterialType={toggleImportMaterialType}
              onCreateSelectedMaterials={createSelectedImportedMaterials}
              saving={saving}
              error={error}
            />
          )}
          {page === "ai" && (
            <>
              <Text style={styles.heading}>Select a passage for your quiz</Text>
              <Text style={styles.intro}>
                Highlight a passage in the text, then confirm exactly what you
                want to send. Editing this selector does not change your saved
                note.
              </Text>
              <View style={styles.noticeCard}>
                <Text style={styles.noticeCardText}>
                  Gemini is available only for an attested 18+
                  professional/business account. The free tier may use prompts
                  and responses to improve Google products and human reviewers
                  may process them. Do not send personal, confidential, or
                  sensitive information. StudyPrep sends no image or PDF, and
                  the API rejects attachment fields.
                </Text>
              </View>
              {!session?.user?.adultProfessionalAttested ? (
                <View style={{ marginBottom: 16 }}>
                  <Text style={styles.small}>
                    Sign in with an eligible account to continue. Local/manual
                    study tools remain available without Gemini.
                  </Text>
                  <Action
                    secondary
                    label="Open cloud account settings"
                    onPress={() => setPage("account")}
                  />
                </View>
              ) : null}
              <Text style={styles.label}>SOURCE NOTE · SELECT TEXT ONLY</Text>
              <TextInput
                accessibilityLabel="Select text from the saved note"
                onFocus={() => setSelectionFocused(true)}
                onBlur={() => setSelectionFocused(false)}
                multiline
                maxLength={100_000}
                onChangeText={updateSelectionDraft}
                onSelectionChange={captureSelection}
                scrollEnabled
                selectTextOnFocus={false}
                textAlignVertical="top"
                value={selectionDraftText}
                style={[styles.selectionInput, selectionFocused && styles.inputFocused]}
              />
              <Text style={styles.small}>
                Highlight at least 80 characters. Only the highlighted passage
                you confirm below is sent to Gemini.
              </Text>
              {selectionCandidate ? (
                <View style={styles.selectionCard}>
                  <Text style={styles.label}>
                    CURRENT SELECTION ·{" "}
                    {selectionCandidate.trim().length.toLocaleString()}{" "}
                    CHARACTERS
                  </Text>
                  <Text selectable style={styles.selectionText}>
                    {selectionCandidate}
                  </Text>
                  <View style={{ height: 10 }} />
                  <Action
                    label={`Confirm only this selection · ${selectionCandidate.trim().length.toLocaleString()} chars`}
                    onPress={() => {
                      setConfirmedSelectedText(selectionCandidate);
                      setAiConsent(false);
                      setError("");
                    }}
                    disabled={aiGenerating}
                  />
                </View>
              ) : null}
              {confirmedSelectedText ? (
                <View style={styles.noticeCard}>
                  <Text style={styles.label}>TEXT TO BE SENT</Text>
                  <Text selectable style={styles.selectionText}>
                    {confirmedSelectedText}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setConfirmedSelectedText("");
                      setAiConsent(false);
                    }}
                    style={({ pressed, hovered, focused }) => [
                      styles.clearSelection,
                      hovered && styles.controlHovered,
                      focused && interaction.focus,
                      pressed && interaction.pressed,
                    ]}
                  >
                    <Text style={styles.termsLink}>Clear confirmed text</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: aiConsent }}
                    onPress={() => setAiConsent((value) => !value)}
                    style={({ pressed, hovered, focused }) => [
                      styles.checkboxRow,
                      hovered && styles.controlHovered,
                      focused && interaction.focus,
                      pressed && interaction.pressed,
                    ]}
                  >
                    <View
                      style={[
                        styles.checkbox,
                        aiConsent && styles.checkboxSelected,
                      ]}
                    >
                      {aiConsent ? <AppIcon name="check" size={14} color="#fff" /> : null}
                    </View>
                    <Text style={styles.checkboxText}>
                      I confirm this is only my selected text, I am 18+ and
                      using Gemini for professional/business learning, and I
                      explicitly consent to send this text to Google's free
                      Gemini API for this request. I understand free-tier data
                      may be used to improve Google products and reviewed by
                      humans. I have removed any personal, confidential, or
                      sensitive information.
                    </Text>
                  </Pressable>
                  <Text
                    accessibilityRole="link"
                    onPress={() =>
                      Linking.openURL("https://ai.google.dev/gemini-api/terms")
                    }
                    style={styles.termsLink}
                  >
                    Read Google's Gemini API terms
                  </Text>
                </View>
              ) : null}
              {error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              ) : null}
              <Action
                label={
                  aiGenerating
                    ? "Generating quiz…"
                    : "Generate 5-question AI quiz"
                }
                onPress={generateSelectedTextQuiz}
                disabled={
                  aiGenerating ||
                  !session?.user?.adultProfessionalAttested ||
                  !isApiConfigured() ||
                  !aiConsent ||
                  confirmedSelectedText.trim().length < 80
                }
              />
              <Text style={styles.small}>
                Generated questions are suggestions. They appear in the editor
                for review and correction; nothing is saved until you press Save
                material. If Gemini isn't available, make your own quiz or use
                StudyPrep's simple flashcard and quiz suggestions.
              </Text>
            </>
          )}
          {page === "rename" && (
            <>
              <Text style={styles.heading}>Update this material</Text>
              <Text style={styles.intro}>
                This edit is saved on this device and queued for your account
                when cloud sync is enabled.
              </Text>
              <Field
                label="Title"
                value={titleDraft}
                onChangeText={setTitleDraft}
                placeholder="Material title"
              />
              {error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              ) : null}
              <Action
                label={saving ? "Saving…" : "Save title update"}
                onPress={saveTitleUpdate}
                disabled={saving}
              />
            </>
          )}
          {page === "create" && (
            <>
              {aiGenerated ? (
                <View style={styles.noticeCard}>
                  <Text style={styles.noticeCardText}>
                    Gemini made these questions as a starting point. Check
                    every question, answer, and explanation against your notes
                    before saving or studying.
                  </Text>
                </View>
              ) : null}
              <Field
                label="Title"
                value={materialTitle}
                onChangeText={setMaterialTitle}
                placeholder="Give it a name"
              />
              {materialKind === "notes" && (
                <Field
                  label={
                    noteType === "summary"
                      ? "Summary"
                      : noteType === "reviewer"
                        ? "Reviewer"
                        : "Notes / reviewer"
                  }
                  value={noteContent}
                  onChangeText={setNoteContent}
                  multiline
                  placeholder={
                    noteType === "summary"
                      ? "Write a concise overview of the topic"
                      : noteType === "reviewer"
                        ? "Add key points, terms, and recall cues"
                        : "Write your study notes here"
                  }
                />
              )}
              {materialKind === "flashcards" && (
                <>
                  {flashcards.map((card, cardIndex) => (
                    <View key={cardIndex} style={styles.editorCard}>
                      <Text style={styles.cardHeading}>
                        FLASHCARD {cardIndex + 1}
                      </Text>
                      <Field
                        label={`Card ${cardIndex + 1} front`}
                        value={card.front}
                        onChangeText={(value) =>
                          updateCard(cardIndex, "front", value)
                        }
                        multiline
                        placeholder="Question or term"
                      />
                      <Field
                        label={`Card ${cardIndex + 1} back`}
                        value={card.back}
                        onChangeText={(value) =>
                          updateCard(cardIndex, "back", value)
                        }
                        multiline
                        placeholder="Answer or definition"
                      />
                      {flashcards.length > 1 && (
                        <Action
                          secondary
                          label="Remove card"
                          onPress={() =>
                            setFlashcards(
                              flashcards.filter(
                                (_, currentIndex) => currentIndex !== cardIndex,
                              ),
                            )
                          }
                        />
                      )}
                    </View>
                  ))}
                  <Action
                    secondary
                    label="+ Add another card"
                    onPress={() => setFlashcards([...flashcards, emptyCard()])}
                  />
                </>
              )}
              {materialKind === "quiz" && (
                <>
                  {quizQuestions.map((question, questionIndex) => (
                    <View key={questionIndex} style={styles.editorCard}>
                      <Text style={styles.cardHeading}>
                        QUESTION {questionIndex + 1}
                      </Text>
                      <Text style={styles.label}>Question type</Text>
                      <View style={styles.typeRow}>
                        {[
                          { value: "multiple", label: "Multiple choice" },
                          { value: "identification", label: "Identification" },
                          { value: "true_false", label: "True or false" },
                        ].map(({ value, label }) => (
                          <Pressable
                            key={value}
                            accessibilityRole="button"
                            accessibilityState={{
                              selected: question.type === value,
                            }}
                            onPress={() =>
                              updateQuestion(questionIndex, "type", value)
                            }
                            style={({ pressed, hovered, focused }) => [
                              styles.chip,
                              question.type === value && styles.chipSelected,
                              hovered && styles.controlHovered,
                              focused && interaction.focus,
                              pressed && interaction.pressed,
                            ]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                question.type === value &&
                                  styles.chipTextSelected,
                              ]}
                            >
                              {label}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                      <Field
                        label={`Question ${questionIndex + 1}`}
                        value={question.prompt}
                        onChangeText={(value) =>
                          updateQuestion(questionIndex, "prompt", value)
                        }
                        multiline
                        placeholder="Write your question"
                      />
                      {question.type === "identification" ? (
                        <Field
                          label={`Question ${questionIndex + 1} correct answer`}
                          value={question.answer}
                          onChangeText={(value) =>
                            updateQuestion(questionIndex, "answer", value)
                          }
                          placeholder="Expected answer"
                        />
                      ) : (
                        <>
                          <Text style={styles.label}>
                            Options · tap the correct answer
                          </Text>
                          {question.options.map((option, optionIndex) => (
                            <View key={optionIndex} style={styles.optionEdit}>
                              <Pressable
                                accessibilityRole="radio"
                                accessibilityLabel={`Mark option ${String.fromCharCode(65 + optionIndex)} correct`}
                                accessibilityState={{
                                  checked:
                                    question.correctIndex === optionIndex,
                                }}
                                onPress={() =>
                                  updateQuestion(
                                    questionIndex,
                                    "correctIndex",
                                    optionIndex,
                                  )
                                }
                                style={({ pressed, hovered, focused }) => [
                                  styles.radio,
                                  question.correctIndex === optionIndex &&
                                    styles.radioSelected,
                                  hovered && styles.controlHovered,
                                  focused && interaction.focus,
                                  pressed && interaction.pressed,
                                ]}
                              >
                                {question.correctIndex === optionIndex ? (
                                  <AppIcon name="check" size={12} color="#fff" />
                                ) : null}
                              </Pressable>
                              {question.type === "true_false" ? (
                                <Text style={[styles.answerText, { flex: 1 }]}>
                                  {option}
                                </Text>
                              ) : (
                                <TextInput
                                  accessibilityLabel={`Question ${questionIndex + 1} option ${String.fromCharCode(65 + optionIndex)}`}
                                  value={option}
                                  onChangeText={(value) =>
                                    updateOption(
                                      questionIndex,
                                      optionIndex,
                                      value,
                                    )
                                  }
                                  placeholder={`Option ${String.fromCharCode(65 + optionIndex)}`}
                                  placeholderTextColor="#80758e"
                                  style={[styles.input, { flex: 1 }]}
                                />
                              )}
                            </View>
                          ))}
                        </>
                      )}
                      <Field
                        label={`Question ${questionIndex + 1} explanation (optional)`}
                        value={question.explanation || ""}
                        onChangeText={(value) =>
                          updateQuestion(questionIndex, "explanation", value)
                        }
                        multiline
                        placeholder="Explain why the answer is correct"
                      />
                      {quizQuestions.length > 1 && (
                        <Action
                          secondary
                          label="Remove question"
                          onPress={() =>
                            setQuizQuestions(
                              quizQuestions.filter(
                                (_, currentIndex) =>
                                  currentIndex !== questionIndex,
                              ),
                            )
                          }
                        />
                      )}
                    </View>
                  ))}
                  <Action
                    secondary
                    label="+ Add another question"
                    onPress={() =>
                      setQuizQuestions([...quizQuestions, emptyQuestion()])
                    }
                  />
                </>
              )}
              {error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              ) : null}
              <View style={{ marginTop: 20 }}>
                <Action
                  label={saving ? "Saving…" : "Save material"}
                  onPress={save}
                  disabled={saving}
                />
              </View>
            </>
          )}
          {page === "detail" && selectedMaterial && (
            <>
              <Text style={styles.eyebrow}>
                {getMaterialTypeLabel(selectedMaterial)}
              </Text>
              <View style={{ marginBottom: 14 }}>
                <Action
                  secondary
                  label="Edit material title"
                  onPress={openRename}
                  disabled={saving}
                />
              </View>
              {selectedMaterial.kind === "notes" ? (
                <>
                  <View style={styles.reading}>
                    <Text selectable style={styles.readingText}>
                      {selectedMaterial.notes}
                    </Text>
                  </View>
                  <View style={{ marginTop: 14 }}>
                    <Action
                      label="Generate AI quiz from selected text"
                      onPress={openAiQuiz}
                      disabled={saving || aiGenerating}
                    />
                  </View>
                  <Text style={styles.small}>
                    You must highlight and confirm a passage on the next screen.
                    The entire note is never sent automatically.
                  </Text>
                </>
              ) : selectedMaterial.kind === "flashcards" ? (
                <>
                  <Text style={styles.intro}>
                    Card {studyIndex + 1} of {selectedMaterial.cards.length} ·
                    tap to flip
                  </Text>
                  <FlipCard
                    key={`${selectedMaterial.id}-${studyIndex}`}
                    flipped={flipped}
                    onFlip={() => setFlipped((value) => !value)}
                    front={selectedMaterial.cards[studyIndex].front}
                    back={selectedMaterial.cards[studyIndex].back}
                    frontLabel="FRONT"
                    backLabel="BACK"
                    cardStyle={styles.flashcard}
                    labelStyle={styles.flashLabel}
                    textStyle={styles.flashText}
                  />
                  <View style={styles.navRow}>
                    <Action
                      secondary
                      iconLeft="arrow-left"
                      label="Previous"
                      disabled={studyIndex === 0}
                      onPress={() => {
                        setStudyIndex(studyIndex - 1);
                        setFlipped(false);
                      }}
                    />
                    <Action
                      secondary
                      iconRight="arrow-right"
                      label="Next"
                      disabled={
                        studyIndex === selectedMaterial.cards.length - 1
                      }
                      onPress={() => {
                        setStudyIndex(studyIndex + 1);
                        setFlipped(false);
                      }}
                    />
                  </View>
                </>
              ) : (
                <>
                  <Text style={styles.intro}>
                    Question {studyIndex + 1} of{" "}
                    {selectedMaterial.questions.length} ·{" "}
                    {currentQuestion.type === "multiple"
                      ? "Multiple choice"
                      : currentQuestion.type === "true_false"
                        ? "True or false"
                        : "Identification"}
                  </Text>
                  <Text style={styles.question}>{currentQuestion.prompt}</Text>
                  {currentQuestion.type !== "identification" ? (
                    currentQuestion.options.map((option, optionIndex) => (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{
                          selected: answerResponse === optionIndex,
                          disabled: answerChecked,
                        }}
                        disabled={answerChecked}
                        onPress={() => checkAnswer(optionIndex)}
                        key={optionIndex}
                        style={({ pressed, hovered, focused }) => [
                          styles.answer,
                          answerResponse === optionIndex && styles.answerSelected,
                          answerChecked && optionIndex === currentQuestion.correctIndex && styles.answerCorrect,
                          answerChecked && answerResponse === optionIndex && answerResponse !== currentQuestion.correctIndex && styles.answerIncorrect,
                          hovered && styles.controlHovered,
                          focused && interaction.focus,
                          pressed && !answerChecked && interaction.pressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.answerText,
                            answerChecked && optionIndex === currentQuestion.correctIndex && styles.answerTextCorrect,
                            answerChecked && answerResponse === optionIndex && answerResponse !== currentQuestion.correctIndex && styles.answerTextIncorrect,
                          ]}
                        >
                          {currentQuestion.type === "true_false"
                            ? option
                            : `${String.fromCharCode(65 + optionIndex)}. ${option}`}
                        </Text>
                      </Pressable>
                    ))
                  ) : (
                    <Field
                      label="Your answer"
                      value={
                        typeof answerResponse === "string" ? answerResponse : ""
                      }
                      onChangeText={(value) => {
                        if (!answerChecked) setAnswerResponse(value);
                      }}
                      placeholder="Type your answer"
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType="done"
                      blurOnSubmit
                      onSubmitEditing={() => checkAnswer()}
                      helperText="Type any answer, then submit to check it."
                    />
                  )}
                  {answerChecked ? (
                    <>
                      <Entrance>
                        <View style={styles.feedbackRow}>
                          {answerResults[answerResults.length - 1] ? (
                            <AppIcon name="circle-check" size={18} color="#21734e" />
                          ) : null}
                          <Text accessibilityLiveRegion="polite" style={styles.feedback}>
                            {answerResults[answerResults.length - 1]
                              ? "Correct!"
                              : `Not quite. Correct answer: ${getCorrectAnswer(currentQuestion)}`}
                          </Text>
                        </View>
                      </Entrance>
                      {currentQuestion.explanation ? (
                        <Text style={styles.answerExplanation}>
                          {currentQuestion.explanation}
                        </Text>
                      ) : null}
                      <Action
                        iconRight="arrow-right"
                        label={
                          studyIndex + 1 === selectedMaterial.questions.length
                            ? "See results"
                            : "Next question"
                        }
                        onPress={nextQuestion}
                      />
                    </>
                  ) : currentQuestion.type === "identification" ? (
                    <Action
                      label="Submit answer"
                      disabled={typeof answerResponse !== "string" || !answerResponse.trim()}
                      onPress={() => checkAnswer()}
                    />
                  ) : null}
                </>
              )}
              {error ? (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              ) : null}
              <View style={styles.deleteArea}>
                {pendingDelete ? (
                  <>
                    <Text style={styles.intro}>
                      Delete this material permanently?
                    </Text>
                    <View style={styles.navRow}>
                      <Action
                        secondary
                        label="Cancel"
                        onPress={() => setPendingDelete(false)}
                      />
                      <Action
                        secondary
                        label="Yes, delete"
                        disabled={saving}
                        onPress={removeMaterial}
                      />
                    </View>
                  </>
                ) : (
                  <Action
                    secondary
                    iconLeft="trash-2"
                    label="Delete material"
                    onPress={() => setPendingDelete(true)}
                    disabled={!!storageError}
                  />
                )}
              </View>
            </>
          )}
          {page === "result" && selectedMaterial && (
            <>
              <Text style={styles.eyebrow}>QUIZ COMPLETE</Text>
              <Text style={styles.heading}>Nice work!</Text>
              <View style={styles.score}>
                <Text style={styles.scoreValue}>
                  {answerResults.filter(Boolean).length} /{" "}
                  {answerResults.length}
                </Text>
                <Text style={styles.scoreCaption}>correct answers</Text>
              </View>
              <Action
                iconLeft="rotate-ccw"
                label="Try again"
                onPress={() => openMaterial(selectedMaterial)}
              />
              <View style={{ height: 10 }} />
              <Action
                secondary
                label="Back to collection"
                onPress={() => setPage("list")}
              />
              <Text style={styles.small}>Results are not saved.</Text>
            </>
          )}
        </ScrollView>
      </Entrance>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.surface },
  header: {
    backgroundColor: palette.brandHeader,
    paddingHorizontal: 25,
    paddingTop: 24,
    paddingBottom: 28,
    borderBottomRightRadius: 36,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 15,
  },
  back: {
    width: controlSize.minTap,
    height: controlSize.minTap,
    borderRadius: radii.pill,
    backgroundColor: "#7549e7",
    alignItems: "center",
    justifyContent: "center",
  },
  backHovered: { opacity: 0.9 },
  headerCopy: { flex: 1, minWidth: 0 },
  headerTitle: {
    fontSize: 27,
    lineHeight: 33,
    fontWeight: "800",
    color: "#fff",
    marginTop: 6,
  },
  headerSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: "#e2d7ff",
    marginTop: 6,
  },
  body: { padding: 25, paddingBottom: 45, width: "100%", alignSelf: "center" },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 1.3,
    fontWeight: "800",
    color: "#7e6c9a",
    marginBottom: 8,
  },
  heading: { fontSize: 23, fontWeight: "800", color: "#26163e" },
  intro: {
    fontSize: 14,
    lineHeight: 21,
    color: "#756981",
    marginTop: 8,
    marginBottom: 20,
  },
  noticeCard: {
    backgroundColor: "#f4effb",
    borderRadius: 14,
    padding: 15,
    marginBottom: 16,
  },
  noticeCardText: { fontSize: 13, lineHeight: 20, color: "#493765" },
  accountModeRow: { flexDirection: "row", gap: 9, marginBottom: 18 },
  accountMode: {
    flex: 1,
    minHeight: controlSize.minTap,
    borderWidth: 1,
    borderColor: "#d9cde8",
    borderRadius: radii.control,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  controlHovered: { opacity: 0.94 },
  accountModeSelected: { backgroundColor: "#5921db", borderColor: "#5921db" },
  accountModeText: { fontSize: 13, fontWeight: "700", color: "#513b6b" },
  accountModeTextSelected: { color: "#fff" },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginTop: 12,
    marginBottom: 10,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderColor: "#9a84b8",
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    marginTop: 1,
  },
  checkboxSelected: { backgroundColor: "#5921db", borderColor: "#5921db" },
  checkboxText: { flex: 1, fontSize: 13, lineHeight: 19, color: "#4e405d" },
  termsLink: {
    color: "#5523bf",
    fontSize: 13,
    fontWeight: "700",
    textDecorationLine: "underline",
    marginTop: 12,
  },
  forgotPassword: {
    alignSelf: "flex-start",
    minHeight: controlSize.minTap,
    justifyContent: "center",
    paddingHorizontal: 4,
    marginBottom: 2,
  },
  forgotPasswordText: {
    color: "#5523bf",
    fontSize: 13,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
  selectionInput: {
    borderWidth: 1,
    borderColor: "#d8cce7",
    borderRadius: 14,
    backgroundColor: "#fff",
    color: "#291a40",
    fontSize: 15,
    lineHeight: 23,
    minHeight: 230,
    maxHeight: 430,
    paddingHorizontal: 15,
    paddingVertical: 13,
    textAlignVertical: "top",
  },
  selectionCard: {
    marginTop: 14,
    padding: 15,
    borderRadius: 14,
    backgroundColor: "#faf8fd",
    borderWidth: 1,
    borderColor: "#e8e0f2",
  },
  selectionText: { fontSize: 14, lineHeight: 21, color: "#3d2b54" },
  clearSelection: { alignSelf: "flex-start" },
  answerExplanation: {
    fontSize: 13,
    lineHeight: 19,
    color: "#5d4b72",
    marginTop: -6,
    marginBottom: 14,
  },
  createGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  createGridItem: { width: "48%", marginBottom: 8 },
  button: {
    minHeight: controlSize.minButton,
    backgroundColor: palette.brand,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  buttonContent: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  buttonTextWithIcon: { flex: 1, flexShrink: 1 },
  buttonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "800",
    textAlign: "center",
  },
  secondary: { backgroundColor: palette.brandSoft },
  secondaryText: { color: "#5523bf" },
  buttonHovered: interaction.hovered,
  material: {
    minWidth: 0,
    backgroundColor: "#faf9fc",
    borderWidth: 1,
    borderColor: "#eee8f6",
    borderRadius: radii.card,
    marginBottom: 10,
    padding: 14,
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
  },
  materialHovered: { borderColor: palette.borderStrong },
  materialIcon: {
    width: 45,
    height: 45,
    borderRadius: 13,
    backgroundColor: "#eee5fd",
    alignItems: "center",
    justifyContent: "center",
  },
  materialType: {
    fontSize: 10,
    letterSpacing: 1,
    fontWeight: "800",
    color: "#806da0",
  },
  materialTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#291a40",
    marginTop: 4,
  },
  field: { marginBottom: 16 },
  fieldHint: { color: "#766a83", fontSize: 12, lineHeight: 18, marginTop: 6 },
  fieldWarning: { color: palette.error, fontSize: 13, lineHeight: 19, marginTop: 6 },
  label: { fontSize: 13, fontWeight: "700", color: "#3c2a53", marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: palette.borderStrong,
    borderRadius: radii.control,
    backgroundColor: palette.surface,
    color: palette.text,
    fontSize: 15,
    minHeight: controlSize.minInput,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  inputFocused: { borderColor: palette.focus, borderWidth: 2 },
  passwordInputWrap: { position: "relative" },
  passwordInput: { paddingRight: 58 },
  passwordToggle: {
    position: "absolute",
    right: 4,
    top: 2,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 11,
  },
  multiline: { minHeight: 85, textAlignVertical: "top" },
  editorCard: {
    backgroundColor: "#f8f5fd",
    borderRadius: 17,
    padding: 16,
    marginBottom: 15,
  },
  cardHeading: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1,
    color: "#7044bb",
    marginBottom: 16,
  },
  typeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  chip: {
    minHeight: controlSize.minTap,
    borderWidth: 1,
    borderColor: "#d7cae9",
    borderRadius: radii.pill,
    paddingVertical: 9,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  chipSelected: { backgroundColor: "#5b24d8", borderColor: "#5b24d8" },
  chipText: { fontSize: 12, fontWeight: "700", color: "#513b6b" },
  chipTextSelected: { color: "#fff" },
  optionEdit: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  radio: {
    width: controlSize.minTap,
    height: controlSize.minTap,
    borderRadius: radii.pill,
    borderColor: "#9e88bc",
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  radioSelected: { borderColor: "#5921db", backgroundColor: "#5921db" },
  error: { color: "#a32242", fontSize: 13, lineHeight: 19, marginVertical: 12 },
  small: { color: "#766a83", fontSize: 12, lineHeight: 18, marginTop: 16 },
  reading: { backgroundColor: "#f3edfd", borderRadius: 18, padding: 22 },
  readingText: { fontSize: 16, lineHeight: 25, color: "#3b2a52" },
  flashcard: {
    backgroundColor: "#672be0",
    borderRadius: 20,
    padding: 23,
    minHeight: 230,
    justifyContent: "space-between",
  },
  flashLabel: {
    fontSize: 10,
    letterSpacing: 1,
    fontWeight: "800",
    color: "#e1d3ff",
  },
  flashText: {
    fontSize: 22,
    lineHeight: 30,
    fontWeight: "700",
    color: "#fff",
    marginVertical: 20,
  },
  navRow: {
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
    marginTop: 15,
  },
  question: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: "700",
    color: "#30203f",
    marginBottom: 20,
  },
  answer: {
    borderWidth: 1,
    borderColor: "#ded4eb",
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
  },
  answerSelected: { borderColor: "#5b24d8", backgroundColor: "#f2ebff" },
  answerCorrect: { borderColor: "#65a783", backgroundColor: "#eff8f2" },
  answerIncorrect: { borderColor: "#d88888", backgroundColor: "#fff3f3" },
  answerText: { color: "#342247", fontSize: 15 },
  answerTextCorrect: { color: "#216b49", fontWeight: "800" },
  answerTextIncorrect: { color: "#9b4444", fontWeight: "800" },
  feedbackRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  feedback: {
    flex: 1,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "700",
    color: "#5424b7",
    marginVertical: 15,
  },
  deleteArea: { marginTop: 35 },
  score: {
    backgroundColor: "#f1e9fd",
    borderRadius: 20,
    padding: 25,
    alignItems: "center",
    marginVertical: 25,
  },
  scoreValue: { fontSize: 40, fontWeight: "800", color: "#5921db" },
  scoreCaption: { color: "#705b8e", marginTop: 5 },
});
