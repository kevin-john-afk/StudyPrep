import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Analytics } from '@vercel/analytics/react';
import { AudioProvider } from './src/lib/AudioRuntime';
import { builtInPracticeAdditions } from './src/data/builtInPracticeAdditions';
import {
  elementaryMathUnit,
  sampleUnits,
  unitActivities,
  unitFilters,
} from './src/data/units';
import MyMaterials from './src/screens/MyMaterials';
import ProfileSettings from './src/screens/ProfileSettings';
import SettingsScreen from './src/screens/SettingsScreen';
import FriendsScreen from './src/screens/FriendsScreen';
import AppIcon from './src/components/AppIcon';
import PwaInstallControl from './src/components/PwaInstallControl';
import AppErrorBoundary from './src/components/AppErrorBoundary';
import useResponsiveLayout, { widthForColumns } from './src/hooks/responsive';
import {
  BottomNavigation,
  DailyChallenge,
  HomeDashboard,
} from './src/screens/StudyDashboard';
import { interaction, palette, radii, themes, isThemeMode } from './src/theme/designTokens';
import {
  applyThemeToDocument,
  readWebThemeMode,
  ThemeProvider,
  ThemeTransition,
  ThemedModal as Modal,
  THEME_STORAGE_KEY,
  WEB_THEME_STORAGE_KEY,
  ThemedAnimated as Animated,
  ThemedImage as Image,
  ThemedPressable as Pressable,
  ThemedSafeAreaView as SafeAreaView,
  ThemedScrollView as ScrollView,
  ThemedStatusBar as StatusBar,
  ThemedText as Text,
  ThemedTextInput as TextInput,
  ThemedView as View,
} from './src/theme/ThemeRuntime';
import Vocabulary from './src/screens/Vocabulary';
import FlipCard from './src/components/FlipCard';
import Entrance from './src/screens/Entrance';
import useReducedMotion from './src/hooks/useReducedMotion';
import ElementaryMath from './src/screens/ElementaryMath';
import WebHoverMotion from './src/components/WebHoverMotion';
import {
  getProfile,
  isApiConfigured,
  loadStoredSession,
  setLectureCompletion,
} from './src/lib/studyPrepApi';
import {
  completedLecturesCacheKey,
  completedLecturesQueueKey,
  profileAvatarCacheKey,
} from './src/lib/profileStorage';
import {
  BackHandler,
  Linking,
  StyleSheet,
  Easing,
  Platform,
  useColorScheme,
} from 'react-native';

const ACCOUNT_PROMPT_DISMISSED_KEY = '@studyprep/account-prompt-dismissed-v1';
const INSTALLED_ACCOUNT_PROMPT_DISMISSED_KEY = '@studyprep/account-prompt-installed-dismissed-v1';
const RECENT_UNIT_STORAGE_KEY = '@studyprep/recent-unit-v1';

function isInstalledPwa() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  if (window.navigator?.standalone === true) return true;
  try {
    return window.matchMedia?.('(display-mode: standalone)').matches === true;
  } catch {
    return false;
  }
}

function getAccountPromptDismissedKey() {
  return isInstalledPwa()
    ? INSTALLED_ACCOUNT_PROMPT_DISMISSED_KEY
    : ACCOUNT_PROMPT_DISMISSED_KEY;
}

function getUnitFlashcards(unit) {
  const base = Array.isArray(unit?.flashcards) && unit.flashcards.length > 0
    ? unit.flashcards
    : [{ front: `What’s one key idea from ${unit?.title || 'this unit'}?`, back: unit?.fact || '' }];
  const additional = builtInPracticeAdditions[unit?.id]?.flashcards || [];
  return [...base, ...additional];
}

function getUnitQuizQuestions(unit) {
  let base = Array.isArray(unit?.quizQuestions) ? unit.quizQuestions : [];
  if (base.length === 0 && unit?.question && Array.isArray(unit.options)) {
    base = [{
      type: 'multiple',
      question: unit.question,
      options: unit.options,
      answer: unit.answer ?? 0,
      explanation: 'Review the key idea in this unit and try again.',
    }];
  }
  const additional = builtInPracticeAdditions[unit?.id]?.quizQuestions || [];
  return [...base, ...additional];
}

function normalizeQuizAnswer(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:]/g, '')
    .replace(/\s+/g, ' ');
}

function getStudyGuideAnswer(question) {
  if (question?.type === 'identification') {
    const answers = [question.answer, ...(Array.isArray(question.acceptedAnswers) ? question.acceptedAnswers : [])]
      .filter((answer) => typeof answer === 'string' && answer.trim())
      .map((answer) => answer.trim())
      .filter((answer, index, allAnswers) =>
        allAnswers.findIndex((candidate) => normalizeQuizAnswer(candidate) === normalizeQuizAnswer(answer)) === index,
      );
    return answers.join(' · ') || 'Review the unit notes and explanation.';
  }

  const answerIndex = Number.isInteger(question?.answer)
    ? question.answer
    : question?.correctIndex;
  if (Array.isArray(question?.options) && Number.isInteger(answerIndex)) {
    return question.options[answerIndex] || 'Review the unit notes and explanation.';
  }
  return typeof question?.answer === 'string' && question.answer.trim()
    ? question.answer.trim()
    : 'Review the unit notes and explanation.';
}

const MATERIALS_STORAGE_KEY = '@prepcrux/materials-v1';

function parseHomeMaterials(raw) {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter(
          (material) =>
            material &&
            typeof material.id === 'string' &&
            typeof material.title === 'string' &&
            ['notes', 'quiz', 'flashcards'].includes(material.kind),
        )
      : [];
  } catch {
    return [];
  }
}

function normalizeCompletedLectures(value) {
  let entries = value;
  if (typeof entries === 'string') {
    try {
      entries = JSON.parse(entries);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(entries)) return [];
  const knownLectures = new Map(sampleUnits.map((unit) => [unit.id, unit]));
  const normalized = new Map();
  for (const entry of entries) {
    const lessonId = typeof entry === 'string' ? entry : entry?.lessonId;
    const unit = knownLectures.get(lessonId);
    if (!unit || normalized.has(lessonId)) continue;
    const completedAt = entry && typeof entry === 'object' && entry.completedAt
      ? new Date(entry.completedAt)
      : null;
    if (!completedAt || !Number.isFinite(completedAt.getTime())) continue;
    normalized.set(lessonId, {
      lessonId,
      title: unit.title,
      completedAt: completedAt.toISOString(),
    });
  }
  return Array.from(normalized.values()).sort((left, right) =>
    right.completedAt.localeCompare(left.completedAt),
  );
}

function normalizeLectureCompletionQueue(value) {
  let entries = value;
  if (typeof entries === 'string') {
    try {
      entries = JSON.parse(entries);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(entries)) return [];
  const knownLectures = new Map(sampleUnits.map((unit) => [unit.id, unit]));
  const operations = new Map();
  for (const operation of entries) {
    if (
      !knownLectures.has(operation?.lessonId) ||
      typeof operation?.isCompleted !== 'boolean'
    ) continue;
    const completedAt = operation.completedAt ? new Date(operation.completedAt) : null;
    operations.set(operation.lessonId, {
      lessonId: operation.lessonId,
      isCompleted: operation.isCompleted,
      completedAt: completedAt && Number.isFinite(completedAt.getTime())
        ? completedAt.toISOString()
        : null,
    });
  }
  return Array.from(operations.values());
}

function applyPendingCompletionChanges(serverRecords, pendingOperations, cachedRecords) {
  const knownLectures = new Map(sampleUnits.map((unit) => [unit.id, unit]));
  const cachedById = new Map(cachedRecords.map((record) => [record.lessonId, record]));
  const mergedById = new Map(serverRecords.map((record) => [record.lessonId, record]));
  for (const operation of pendingOperations) {
    const unit = knownLectures.get(operation.lessonId);
    if (!unit) continue;
    if (!operation.isCompleted) {
      mergedById.delete(operation.lessonId);
      continue;
    }
    const existing = mergedById.get(operation.lessonId);
    const cached = cachedById.get(operation.lessonId);
    const completedAt = operation.completedAt || cached?.completedAt || existing?.completedAt;
    if (completedAt) {
      mergedById.set(operation.lessonId, {
        lessonId: operation.lessonId,
        title: unit.title,
        completedAt,
      });
    }
  }
  return Array.from(mergedById.values()).sort((left, right) =>
    right.completedAt.localeCompare(left.completedAt),
  );
}

function getHomeMaterialType(material) {
  if (material.kind === 'quiz') return 'QUIZ';
  if (material.kind === 'flashcards') return 'FLASHCARDS';
  return (material.noteType || 'notes').toUpperCase();
}

function getHomeMaterialIcon(material) {
  if (material.kind === 'quiz') return 'list-checks';
  if (material.kind === 'flashcards') return 'layers';
  return 'file-text';
}

function Button({ label, onPress, secondary = false, style, iconRight, disabled = false }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed, hovered, focused }) => [
        styles.button,
        secondary && styles.buttonSecondary,
        style,
        hovered && styles.buttonHovered,
        focused && styles.buttonFocused,
        pressed && styles.pressed,
        disabled && styles.buttonDisabled,
      ]}
    >
      <View style={styles.buttonContent}>
        <Text style={[
          styles.buttonText,
          secondary && styles.secondaryText,
          iconRight && styles.buttonTextWithIcon,
        ]}>
          {label}
        </Text>
        {iconRight ? <AppIcon name={iconRight} size={16} color="#5420d0" /> : null}
      </View>
    </Pressable>
  );
}
function Back({ onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Go back"
      onPress={onPress}
      hitSlop={4}
      style={({ pressed, hovered, focused }) => [
        styles.back,
        hovered && styles.backHovered,
        focused && styles.buttonFocused,
        pressed && styles.pressed,
      ]}
    >
      <AppIcon name="chevron-left" size={22} color="#fff" />
    </Pressable>
  );
}
function Brand({ light = false }) {
  return (
    <View style={styles.brand}>
      <Image
        source={require('./assets/icon.png')}
        style={styles.brandLogo}
        resizeMode="contain"
        accessibilityLabel="StudyPrep app logo"
      />
      <Text style={[styles.brandName, light && { color: '#fff' }]}>
        StudyPrep<Text style={{ color: light ? '#d7b7ff' : '#a670e7' }}>.</Text>
      </Text>
    </View>
  );
}

function WelcomeHero({ wide = false }) {
  const reduceMotion = useReducedMotion();
  const float = useRef(new Animated.Value(0)).current;
  const orbit = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    float.stopAnimation();
    orbit.stopAnimation();
    if (reduceMotion) {
      float.setValue(0);
      orbit.setValue(0);
      return undefined;
    }
    const floating = Animated.loop(
      Animated.sequence([
        Animated.timing(float, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(float, {
          toValue: 0,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    const rotating = Animated.loop(
      Animated.timing(orbit, {
        toValue: 1,
        duration: 18000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    floating.start();
    rotating.start();
    return () => {
      floating.stop();
      rotating.stop();
    };
  }, [float, orbit, reduceMotion]);

  const floatingTransform = {
    transform: [
      { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) },
      { rotate: float.interpolate({ inputRange: [0, 1], outputRange: ['9deg', '6deg'] }) },
    ],
  };
  return (
    <View
      style={[styles.heroArt, wide && styles.heroArtWide]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View
        style={[
          styles.orbitOne,
          {
            transform: [
              {
                rotate: orbit.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0deg', '360deg'],
                }),
              },
            ],
          },
        ]}
      />
      <View style={styles.orbitTwo} />
      <View style={styles.paperBack} />
      <Animated.View style={[styles.paper, floatingTransform]}>
        <View style={styles.paperHeader}>
          <View style={styles.paperCheck}>
            <AppIcon name="check" size={14} color="#6039c7" />
          </View>
          <View style={styles.paperHeaderLines}>
            <View style={styles.paperHeaderLine} />
            <View style={[styles.paperHeaderLine, styles.paperHeaderLineShort]} />
          </View>
        </View>
        <View style={styles.paperLine} />
        <View style={[styles.paperLine, { width: 48 }]} />
        <View style={[styles.paperLine, { width: 56 }]} />
      </Animated.View>
      <Animated.View
        style={[
          styles.heroMiniCard,
          styles.heroMiniCardLeft,
          {
            transform: [
              { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, 5] }) },
              { rotate: '-9deg' },
            ],
          },
        ]}
      >
        <AppIcon name="list-checks" size={17} color="#5a35bd" />
      </Animated.View>
      <Animated.View
        style={[
          styles.heroMiniCard,
          styles.heroMiniCardRight,
          {
            transform: [
              { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) },
              { rotate: '10deg' },
            ],
          },
        ]}
      >
        <AppIcon name="check" size={17} color="#5a35bd" />
      </Animated.View>
    </View>
  );
}

function StudyPrepApp() {
  const layout = useResponsiveLayout();
  const systemColorScheme = useColorScheme();
  const systemThemeName = systemColorScheme === 'dark' ? 'dark' : 'light';
  const [themeMode, setThemeMode] = useState(readWebThemeMode);
  const [themeReady, setThemeReady] = useState(Platform.OS === 'web');
  const [themeSaveMessage, setThemeSaveMessage] = useState('');
  const themeName = themeMode === 'system' ? systemThemeName : themeMode;
  const theme = themes[themeName] || themes.light;
  const reduceMotion = useReducedMotion();
  const [screen, setScreen] = useState('welcome');
  const [activeTab, setActiveTab] = useState('home');
  const [accountPromptVisible, setAccountPromptVisible] = useState(false);
  const accountPromptVisibleRef = useRef(accountPromptVisible);
  const [materialsPage, setMaterialsPage] = useState('list');
  const [materialsInitialPage, setMaterialsInitialPage] = useState('list');
  const [materialsInitialAccountMode, setMaterialsInitialAccountMode] = useState('login');
  const [materialsReturnTo, setMaterialsReturnTo] = useState('home');
  const [learningReturnTo, setLearningReturnTo] = useState('home');
  const [libraryQuery, setLibraryQuery] = useState('');
  const [unitFilter, setUnitFilter] = useState('All');
  const [homeMaterials, setHomeMaterials] = useState([]);
  const [materialsLoading, setMaterialsLoading] = useState(true);
  const [profilePicture, setProfilePicture] = useState(null);
  const [completedLectures, setCompletedLectures] = useState([]);
  const [savingLectureId, setSavingLectureId] = useState('');
  const [lectureCompletionMessage, setLectureCompletionMessage] = useState('');
  const [recentlyOpenedUnitId, setRecentlyOpenedUnitId] = useState('');
  const completionLoadSequence = useRef(0);
  const completionMutationSequence = useRef(0);
  const recentUnitMutationSequence = useRef(0);
  const [unitIndex, setUnitIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [flashcardIndex, setFlashcardIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [identificationAnswer, setIdentificationAnswer] = useState('');
  const [quizQuestionIndex, setQuizQuestionIndex] = useState(0);
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizResults, setQuizResults] = useState({});

  useEffect(() => {
    accountPromptVisibleRef.current = accountPromptVisible;
  }, [accountPromptVisible]);

  useEffect(() => {
    if (!isInstalledPwa()) return undefined;
    let active = true;

    async function maybePromptOnInstalledLaunch() {
      const [storedSession, promptChoice] = await Promise.all([
        loadStoredSession().catch(() => null),
        AsyncStorage.getItem(INSTALLED_ACCOUNT_PROMPT_DISMISSED_KEY).catch(() => null),
      ]);
      if (active && !storedSession?.token && promptChoice !== 'dismissed') {
        setAccountPromptVisible(true);
      }
    }

    maybePromptOnInstalledLaunch().catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    let active = true;
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((savedMode) => {
        if (active && isThemeMode(savedMode)) setThemeMode(savedMode);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setThemeReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const requestSequence = recentUnitMutationSequence.current;
    AsyncStorage.getItem(RECENT_UNIT_STORAGE_KEY)
      .then((storedId) => {
        if (!active || requestSequence !== recentUnitMutationSequence.current) return;
        if (
          sampleUnits.some((unit) => unit.id === storedId) ||
          storedId === elementaryMathUnit.id
        ) {
          setRecentlyOpenedUnitId(storedId);
        } else if (storedId) {
          AsyncStorage.removeItem(RECENT_UNIT_STORAGE_KEY).catch(() => {});
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!themeReady || Platform.OS !== 'android') return;

    const isWelcomeScreen = screen === 'welcome';
    const navigationBarColor =
      isWelcomeScreen && themeName !== 'dark' ? '#5934c8' : theme.background;
    const navigationButtonStyle =
      isWelcomeScreen || themeName === 'dark' ? 'light' : 'dark';

    // setBackgroundColorAsync applies to native builds with edge-to-edge disabled.
    // The Chrome-installed PWA cannot recolor Android's OS navigation bar at runtime.
    NavigationBar.setBackgroundColorAsync(navigationBarColor).catch(() => {});
    NavigationBar.setButtonStyleAsync(navigationButtonStyle).catch(() => {});
  }, [themeReady, themeName, theme.background, screen]);

  useLayoutEffect(() => {
    applyThemeToDocument(themeName, themeMode);
  }, [themeName, themeMode]);

  useEffect(() => {
    function returnHomeFromBack() {
      if (accountPromptVisibleRef.current && isInstalledPwa()) {
        AsyncStorage.setItem(INSTALLED_ACCOUNT_PROMPT_DISMISSED_KEY, 'dismissed').catch(() => {});
      }
      accountPromptVisibleRef.current = false;
      setAccountPromptVisible(false);
      setActiveTab('home');
      setScreen('home');
    }

    if (Platform.OS === 'web' && isInstalledPwa() && typeof window !== 'undefined') {
      function ensurePwaBackGuard() {
        try {
          const currentState = window.history.state;
          window.history.pushState(
            {
              ...(currentState && typeof currentState === 'object' ? currentState : {}),
              __studyprepPwaBackGuard: true,
            },
            '',
            window.location.href,
          );
        } catch {
          // Keep navigation available if the browser disallows history updates.
        }
      }

      function handlePwaBack() {
        returnHomeFromBack();
        ensurePwaBackGuard();
      }

      ensurePwaBackGuard();
      window.addEventListener('popstate', handlePwaBack);
      return () => window.removeEventListener('popstate', handlePwaBack);
    }

    if (Platform.OS !== 'android') return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      returnHomeFromBack();
      return true;
    });
    return () => subscription.remove();
  }, []);

  function changeThemeMode(nextMode) {
    if (!isThemeMode(nextMode)) return;
    setThemeMode(nextMode);
    setThemeSaveMessage('');
    try {
      if (Platform.OS === 'web') {
        window.localStorage.setItem(WEB_THEME_STORAGE_KEY, nextMode);
      } else {
        AsyncStorage.setItem(THEME_STORAGE_KEY, nextMode).catch(() => {
          setThemeSaveMessage('Appearance changed for now, but could not be saved on this device.');
        });
      }
    } catch {
      setThemeSaveMessage('Appearance changed for now, but could not be saved on this device.');
    }
  }

  const selectedUnit = sampleUnits[unitIndex];
  const recentUnitIndex = sampleUnits.findIndex(
    (unit) => unit.id === recentlyOpenedUnitId,
  );
  const recentUnit =
    recentlyOpenedUnitId === elementaryMathUnit.id
      ? elementaryMathUnit
      : recentUnitIndex >= 0
        ? sampleUnits[recentUnitIndex]
        : null;
  const selectedUnitFlashcards = getUnitFlashcards(selectedUnit);
  const activeFlashcard = selectedUnitFlashcards[flashcardIndex] || selectedUnitFlashcards[0];
  const selectedUnitQuizQuestions = getUnitQuizQuestions(selectedUnit);
  const activeQuizQuestion = selectedUnitQuizQuestions[quizQuestionIndex];
  const quizScore = Object.values(quizResults).filter(Boolean).length;
  const canSubmitQuizAnswer = activeQuizQuestion
    ? activeQuizQuestion.type === 'identification'
      ? identificationAnswer.trim().length > 0
      : selectedAnswer !== null
    : false;
  const allLibraryUnits = [
    ...sampleUnits.map((sampleUnit, position) => ({
      ...sampleUnit,
      unitPosition: position,
    })),
    elementaryMathUnit,
  ];
  const filteredLibraryUnits = allLibraryUnits.filter((unit) => {
    const matchesGroup = unitFilter === 'All' || unit.group === unitFilter;
    const searchText = `${unit.title} ${unit.tag} ${unit.group}`.toLowerCase();
    const matchesQuery = searchText.includes(libraryQuery.trim().toLowerCase());
    return matchesGroup && matchesQuery;
  });
  const selectedLectureCompleted = completedLectures.some(
    (entry) => entry.lessonId === selectedUnit.id,
  );

  function resetPracticeProgress() {
    setFlipped(false);
    setFlashcardIndex(0);
    setSelectedAnswer(null);
    setIdentificationAnswer('');
    setQuizQuestionIndex(0);
    setQuizSubmitted(false);
    setQuizResults({});
  }

  function checkCurrentQuizAnswer(selectedOptionIndex = selectedAnswer) {
    if (!activeQuizQuestion || quizSubmitted) return;
    let isCorrect = false;
    if (activeQuizQuestion.type === 'identification') {
      const response = normalizeQuizAnswer(identificationAnswer);
      if (!response) return;
      const acceptedAnswers = [
        activeQuizQuestion.answer,
        ...(activeQuizQuestion.acceptedAnswers || []),
      ].map(normalizeQuizAnswer);
      isCorrect = acceptedAnswers.includes(response);
    } else {
      if (selectedOptionIndex === null) return;
      setSelectedAnswer(selectedOptionIndex);
      isCorrect = selectedOptionIndex === activeQuizQuestion.answer;
    }
    setQuizResults((current) => ({ ...current, [quizQuestionIndex]: isCorrect }));
    setQuizSubmitted(true);
  }

  function advanceQuickQuiz() {
    if (!quizSubmitted) return;
    setQuizQuestionIndex((current) => Math.min(selectedUnitQuizQuestions.length, current + 1));
    setSelectedAnswer(null);
    setIdentificationAnswer('');
    setQuizSubmitted(false);
  }

  function restartQuickQuiz() {
    setQuizQuestionIndex(0);
    setSelectedAnswer(null);
    setIdentificationAnswer('');
    setQuizSubmitted(false);
    setQuizResults({});
  }

  function moveFlashcard(direction) {
    const nextIndex = Math.max(
      0,
      Math.min(selectedUnitFlashcards.length - 1, flashcardIndex + direction),
    );
    if (nextIndex === flashcardIndex) return;
    setFlashcardIndex(nextIndex);
    setFlipped(false);
  }

  useEffect(() => {
    if (!['home', 'library', 'profile'].includes(screen)) return undefined;
    let active = true;
    setMaterialsLoading(true);
    AsyncStorage.getItem(MATERIALS_STORAGE_KEY)
      .then((raw) => {
        if (active) {
          setHomeMaterials(parseHomeMaterials(raw));
          setMaterialsLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setHomeMaterials([]);
          setMaterialsLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [screen]);

  useEffect(() => {
    if (!['welcome', 'home', 'library', 'profile', 'settings', 'social'].includes(screen)) return undefined;
    const requestSequence = ++completionLoadSequence.current;
    const mutationSequence = completionMutationSequence.current;
    async function loadCompletedLectures() {
      const session = await loadStoredSession();
      const userId = session?.user?.id || '';
      const storageKey = completedLecturesCacheKey(userId || 'device');
      const queueKey = userId ? completedLecturesQueueKey(userId) : '';
      const [cachedRaw, queueRaw] = await Promise.all([
        AsyncStorage.getItem(storageKey).catch(() => null),
        queueKey ? AsyncStorage.getItem(queueKey).catch(() => null) : Promise.resolve(null),
      ]);
      const cachedRecords = normalizeCompletedLectures(cachedRaw);
      let pending = normalizeLectureCompletionQueue(queueRaw);
      if (
        requestSequence !== completionLoadSequence.current ||
        mutationSequence !== completionMutationSequence.current
      ) return;
      setCompletedLectures(applyPendingCompletionChanges(cachedRecords, pending, cachedRecords));
      if (!session?.token || !isApiConfigured()) return;
      try {
        const response = await getProfile(session.token);
        if (
          requestSequence !== completionLoadSequence.current ||
          mutationSequence !== completionMutationSequence.current
        ) return;
        let serverRecords = normalizeCompletedLectures(response?.profile?.completedLectures);
        const replayedOperations = [];
        for (const operation of pending) {
          if (
            requestSequence !== completionLoadSequence.current ||
            mutationSequence !== completionMutationSequence.current
          ) return;
          try {
            const updateResponse = await setLectureCompletion(
              session.token,
              operation.lessonId,
              operation.isCompleted,
            );
            serverRecords = normalizeCompletedLectures(updateResponse?.profile?.completedLectures);
            replayedOperations.push(operation);
          } catch {
            break;
          }
        }
        if (
          requestSequence !== completionLoadSequence.current ||
          mutationSequence !== completionMutationSequence.current
        ) return;
        if (replayedOperations.length) {
          const latestQueueRaw = await AsyncStorage.getItem(queueKey).catch(() => null);
          const latestQueue = normalizeLectureCompletionQueue(latestQueueRaw);
          pending = latestQueue.filter((operation) =>
            !replayedOperations.some((replayed) =>
              replayed.lessonId === operation.lessonId &&
              replayed.isCompleted === operation.isCompleted &&
              replayed.completedAt === operation.completedAt,
            ),
          );
          await AsyncStorage.setItem(queueKey, JSON.stringify(pending)).catch(() => {});
        }
        const records = applyPendingCompletionChanges(serverRecords, pending, cachedRecords);
        setCompletedLectures(records);
        await AsyncStorage.setItem(storageKey, JSON.stringify(records)).catch(() => {});
      } catch {
        // Keep the account-scoped cache and pending changes if cloud sync is temporarily unavailable.
      }
    }
    loadCompletedLectures().catch(() => {});
    return () => {
      if (completionLoadSequence.current === requestSequence) {
        completionLoadSequence.current += 1;
      }
    };
  }, [screen]);

  useEffect(() => {
    if (screen !== 'home') return undefined;
    let active = true;
    async function refreshProfilePicture() {
      try {
        const session = await loadStoredSession();
        if (!active) return;
        if (!session?.token || !session?.user?.id) {
          setProfilePicture(null);
          return;
        }
        const cacheKey = profileAvatarCacheKey(session.user.id);
        const cachedPicture = await AsyncStorage.getItem(cacheKey);
        if (active && cachedPicture) setProfilePicture(cachedPicture);
        if (!isApiConfigured()) return;

        const response = await getProfile(session.token);
        if (!active) return;
        const picture = response?.profile?.avatarDataUrl || null;
        setProfilePicture(picture);
        if (picture) await AsyncStorage.setItem(cacheKey, picture);
        else await AsyncStorage.removeItem(cacheKey);
      } catch {
        // Use the account-scoped cached picture when the API is offline.
      }
    }
    refreshProfilePicture();
    return () => {
      active = false;
    };
  }, [screen]);

  async function toggleLectureCompletion(lessonId) {
    const unit = sampleUnits.find((item) => item.id === lessonId);
    if (!unit || savingLectureId) return;
    completionMutationSequence.current += 1;
    const wasCompleted = completedLectures.some((item) => item.lessonId === lessonId);
    const completedAt = wasCompleted ? null : new Date().toISOString();
    const optimisticRecords = wasCompleted
      ? completedLectures.filter((item) => item.lessonId !== lessonId)
      : normalizeCompletedLectures([
          ...completedLectures,
          { lessonId, completedAt },
        ]);
    setCompletedLectures(optimisticRecords);
    setSavingLectureId(lessonId);
    setLectureCompletionMessage('');

    const session = await loadStoredSession();
    const userId = session?.user?.id || '';
    const storageKey = completedLecturesCacheKey(userId || 'device');
    await AsyncStorage.setItem(storageKey, JSON.stringify(optimisticRecords)).catch(() => {});

    if (!session?.token || !userId) {
      setLectureCompletionMessage(
        wasCompleted
          ? 'Removed from this device. Connect an account to sync changes across devices.'
          : 'Saved on this device only. Connect an account so accepted friends can see it.',
      );
      setSavingLectureId('');
      return;
    }

    const queueKey = completedLecturesQueueKey(userId);
    const queuedOperation = { lessonId, isCompleted: !wasCompleted, completedAt };
    const existingQueue = normalizeLectureCompletionQueue(
      await AsyncStorage.getItem(queueKey).catch(() => null),
    );
    const nextQueue = [
      ...existingQueue.filter((operation) => operation.lessonId !== lessonId),
      queuedOperation,
    ];
    await AsyncStorage.setItem(queueKey, JSON.stringify(nextQueue)).catch(() => {});

    if (!isApiConfigured()) {
      setLectureCompletionMessage(
        wasCompleted
          ? 'Removed on this device. The account change will sync when the cloud API is configured.'
          : 'Saved on this device. It will sync when the cloud API is available; friends cannot see it until then.',
      );
      setSavingLectureId('');
      return;
    }

    try {
      const response = await setLectureCompletion(session.token, lessonId, !wasCompleted);
      const serverRecords = normalizeCompletedLectures(response?.profile?.completedLectures);
      setCompletedLectures(serverRecords);
      await AsyncStorage.setItem(storageKey, JSON.stringify(serverRecords)).catch(() => {});
      const latestQueue = normalizeLectureCompletionQueue(
        await AsyncStorage.getItem(queueKey).catch(() => null),
      );
      const remainingQueue = latestQueue.filter((operation) => operation.lessonId !== lessonId);
      await AsyncStorage.setItem(queueKey, JSON.stringify(remainingQueue)).catch(() => {});
      setLectureCompletionMessage(
        wasCompleted
          ? 'Removed from your finished lessons and account.'
          : 'Finished lesson synced. Accepted friends can see it.',
      );
    } catch (error) {
      setLectureCompletionMessage(
        wasCompleted
          ? `Removed on this device; the change is queued for sync: ${error.message}`
          : `Saved on this device; the change is queued for sync: ${error.message}`,
      );
    } finally {
      setSavingLectureId('');
    }
  }

  function openMaterials(
    returnScreen = screen,
    initialPage = 'list',
    initialAccountMode = 'login',
  ) {
    const returnTab =
      returnScreen === 'library'
        ? 'learn'
        : ['home', 'profile', 'settings', 'social'].includes(returnScreen)
          ? returnScreen
          : 'home';
    setMaterialsReturnTo(returnTab);
    setMaterialsPage(initialPage);
    setMaterialsInitialPage(initialPage);
    setMaterialsInitialAccountMode(
      initialAccountMode === 'register' ? 'register' : 'login',
    );
    setActiveTab('create');
    setScreen('materials');
  }
  async function handleStartLearning() {
    const [storedSession, promptChoice] = await Promise.all([
      loadStoredSession().catch(() => null),
      AsyncStorage.getItem(getAccountPromptDismissedKey()).catch(() => null),
    ]);
    setActiveTab('home');
    if (storedSession?.token || promptChoice === 'dismissed') {
      setScreen('home');
      return;
    }
    setAccountPromptVisible(true);
  }
  function continueWithoutAccount() {
    AsyncStorage.setItem(getAccountPromptDismissedKey(), 'dismissed').catch(() => {});
    setAccountPromptVisible(false);
    setActiveTab('home');
    setScreen('home');
  }
  function openWelcomeAccount(accountMode) {
    setAccountPromptVisible(false);
    openMaterials('home', 'account', accountMode);
  }
  function navigateTab(tab) {
    if (tab === 'create') {
      const returnTab =
        screen === 'library'
          ? 'learn'
          : ['home', 'settings', 'social'].includes(screen)
            ? screen
            : screen === 'materials'
              ? materialsReturnTo
              : 'home';
      setMaterialsReturnTo(returnTab);
      setMaterialsPage('list');
      setMaterialsInitialPage('list');
      setActiveTab('create');
      setScreen('materials');
      return;
    }
    setActiveTab(tab);
    setScreen(tab === 'learn' ? 'library' : tab);
  }
  function leaveMaterials() {
    setActiveTab(materialsReturnTo);
    setScreen(materialsReturnTo === 'learn' ? 'library' : materialsReturnTo);
  }
  const showBottomNavigation =
    ['home', 'library', 'settings', 'social'].includes(screen) ||
    (screen === 'materials' && materialsPage === 'list');

  function rememberRecentlyOpenedUnit(unitId) {
    recentUnitMutationSequence.current += 1;
    setRecentlyOpenedUnitId(unitId);
    AsyncStorage.setItem(RECENT_UNIT_STORAGE_KEY, unitId).catch(() => {});
  }

  function openLearningScreen(screenName) {
    if (screenName === 'math') {
      rememberRecentlyOpenedUnit(elementaryMathUnit.id);
    }
    const returnScreen = screen === 'library' ? 'library' : 'home';
    setLearningReturnTo(returnScreen);
    setActiveTab(returnScreen === 'library' ? 'learn' : 'home');
    setScreen(screenName);
  }
  function leaveLearningScreen() {
    setActiveTab(learningReturnTo === 'library' ? 'learn' : 'home');
    setScreen(learningReturnTo);
  }
  function openUnit(unitPosition) {
    const openedUnit = sampleUnits[unitPosition];
    if (openedUnit) {
      rememberRecentlyOpenedUnit(openedUnit.id);
    }
    setLearningReturnTo(screen === 'library' ? 'library' : 'home');
    setActiveTab(screen === 'library' ? 'learn' : 'home');
    setUnitIndex(unitPosition);
    resetPracticeProgress();
    setLectureCompletionMessage('');
    setScreen('unit');
  }
  function openRecentUnit() {
    if (!recentUnit) return;
    if (recentUnit.isMath) {
      openLearningScreen('math');
      return;
    }
    if (recentUnitIndex >= 0) openUnit(recentUnitIndex);
  }

  function openActivity(screenName) {
    resetPracticeProgress();
    setLectureCompletionMessage('');
    setScreen(screenName);
  }
  function openDailyChallenge() {
    setScreen('daily');
  }

  if (!themeReady) {
    return <View style={{ flex: 1, backgroundColor: themes[systemThemeName].background }} />;
  }

  const appContent = (
    <SafeAreaView style={[styles.safe, screen === 'welcome' && styles.safeWelcome]}>
      <WebHoverMotion />
      <StatusBar
        barStyle={themeName === 'dark' || screen === 'welcome' || screen === 'unit' || screen === 'daily'
          ? 'light-content'
          : 'dark-content'}
        backgroundColor={screen === 'welcome' ? '#5934c8' : theme.background}
      />
      <View
        style={[
          styles.app,
          layout.width >= 600 && styles.appWide,
          { maxWidth: layout.appMaxWidth },
        ]}
      >
        <Entrance key={screen} fill>
          {screen === 'math' ? (
            <ElementaryMath onExit={leaveLearningScreen} />
          ) : screen === 'vocabulary' ? (
            <Vocabulary onExit={leaveLearningScreen} />
          ) : screen === 'materials' ? (
            <MyMaterials
              initialPage={materialsInitialPage}
              initialAccountMode={materialsInitialAccountMode}
              onExit={leaveMaterials}
              onPageChange={setMaterialsPage}
              bottomNavVisible={materialsPage === 'list'}
            />
          ) : screen === 'profile' ? (
            <ProfileSettings
              profilePicture={profilePicture}
              onProfilePictureChange={setProfilePicture}
              onBack={() => {
                setActiveTab('home');
                setScreen('home');
              }}
              onOpenCloudSettings={() => openMaterials('profile', 'account')}
              savedCount={materialsLoading ? null : homeMaterials.length}
              completedLectureCount={completedLectures.length}
            />
          ) : screen === 'settings' ? (
            <SettingsScreen
              themeMode={themeMode}
              systemThemeName={systemThemeName}
              onThemeModeChange={changeThemeMode}
              themeSaveMessage={themeSaveMessage}
              onOpenMaterials={() => openMaterials('settings')}
              onOpenCloudSettings={() => openMaterials('settings', 'account')}
            />
          ) : screen === 'social' ? (
            <FriendsScreen
              onBack={() => navigateTab('home')}
              onOpenCloudSettings={() => openMaterials('social', 'account')}
            />
          ) : screen === 'home' ? (
            <HomeDashboard
              profilePicture={profilePicture}
              recentUnit={recentUnit}
              onOpenRecentUnit={openRecentUnit}
              onDaily={openDailyChallenge}
              onVocabulary={() => openLearningScreen('vocabulary')}
              onMath={() => openLearningScreen('math')}
              onLearn={() => navigateTab('learn')}
              onProfile={() => setScreen('profile')}
            />
          ) : screen === 'daily' ? (
            <DailyChallenge
              onBack={() => {
                setActiveTab('home');
                setScreen('home');
              }}
            />
          ) : screen === 'welcome' ? (
            <ScrollView style={styles.welcomeScroll} contentContainerStyle={styles.welcomeFrame}>
              <View style={[styles.welcome, { paddingHorizontal: layout.pagePadding }]}>
                <View
                  style={styles.welcomeAccent}
                  pointerEvents="none"
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                />
                <View style={styles.welcomeTop}>
                  <Brand light />
                </View>
                <View style={[styles.welcomeMain, layout.splitLayout && styles.welcomeMainWide]}>
                  <WelcomeHero wide={layout.splitLayout} />
                  <View
                    style={[styles.welcomeCopy, layout.splitLayout && styles.welcomeCopyWide]}
                  >
                    <Text
                      style={[
                        styles.heroTitle,
                        layout.compact && styles.heroTitleCompact,
                        layout.splitLayout && styles.heroTitleWide,
                      ]}
                    >
                      Study smarter.{'\n'}Remember <Text style={styles.lavender}>more.</Text>
                    </Text>
                    <Text style={styles.heroDescription}>
                      Turn anything you&apos;re learning into focused practice that actually sticks.
                    </Text>
                  </View>
                </View>
                <View style={styles.welcomeBottom}>
                  <Button
                    label="Start learning"
                    iconRight="arrow-right"
                    onPress={handleStartLearning}
                    style={styles.whiteButton}
                  />
                </View>
              </View>
            </ScrollView>
          ) : screen === 'library' ? (
            <ScrollView
              contentContainerStyle={[
                styles.page,
                {
                  paddingHorizontal: layout.pagePadding,
                  paddingTop: 24,
                  paddingBottom: 124,
                  maxWidth: layout.contentMaxWidth,
                },
              ]}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.libraryHeader}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.eyebrow}>YOUR LEARNING LIBRARY</Text>
                  <Text style={[styles.pageTitle, styles.learnTitle]}>Learn</Text>
                </View>
              </View>
              <View style={styles.libraryTitleRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.libraryIntroTitle}>Find your next topic</Text>
                  <Text style={styles.subtitle}>
                    Search lessons, skills, and practice units.
                  </Text>
                </View>
                <View style={styles.progressRing}>
                  <Text style={styles.progressRingNumber}>{allLibraryUnits.length}</Text>
                  <Text style={styles.progressRingLabel}>UNITS</Text>
                </View>
              </View>
              <View style={styles.searchBox}>
                <View style={styles.searchIconWrap}>
                  <AppIcon name="search" size={18} color="#8a7d97" />
                </View>
                <TextInput
                  accessibilityLabel="Search your learning library"
                  value={libraryQuery}
                  onChangeText={setLibraryQuery}
                  placeholder="Search your library"
                  placeholderTextColor="#9a8ea5"
                  returnKeyType="search"
                  style={styles.searchInput}
                />
                {libraryQuery ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear search"
                    onPress={() => setLibraryQuery('')}
                    style={styles.clearSearch}
                  >
                    <AppIcon name="x" size={16} color="#8e8298" />
                  </Pressable>
                ) : null}
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterRow}
              >
                {unitFilters.map((filter) => (
                  <Pressable
                    key={filter}
                    accessibilityRole="button"
                    accessibilityState={{ selected: unitFilter === filter }}
                    onPress={() => setUnitFilter(filter)}
                    style={({ pressed, hovered, focused }) => [
                      styles.filterChip,
                      unitFilter === filter && styles.filterChipActive,
                      hovered && styles.filterChipHovered,
                      focused && interaction.focus,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        unitFilter === filter && styles.filterChipTextActive,
                      ]}
                    >
                      {filter}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              <View
                style={[
                  styles.libraryColumns,
                  layout.splitLayout && styles.libraryColumnsWide,
                ]}
              >
                <View
                  style={[
                    styles.libraryQuick,
                    layout.splitLayout && styles.libraryQuickWide,
                  ]}
                >
                  <View
                    style={[
                      styles.featureGrid,
                      layout.compact && styles.featureGridCompact,
                    ]}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Create and study your materials"
                      onPress={() => openMaterials('library')}
                      style={({ pressed, hovered, focused }) => [
                        styles.featureCard,
                        layout.compact && styles.featureCardCompact,
                        hovered && interaction.hovered,
                        focused && interaction.focus,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={[styles.featureIcon, { backgroundColor: '#ece5fb' }]}>
                        <AppIcon name="plus" size={23} color="#5f39c9" />
                      </View>
                      <Text style={styles.featureTitle}>Your materials</Text>
                      <Text style={styles.featureDescription}>
                        {homeMaterials.length
                          ? `${homeMaterials.length} saved on this device`
                          : 'Create your first set'}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Vocabulary, daily word and quiz"
                      onPress={() => openLearningScreen('vocabulary')}
                      style={({ pressed, hovered, focused }) => [
                        styles.featureCard,
                        layout.compact && styles.featureCardCompact,
                        hovered && interaction.hovered,
                        focused && interaction.focus,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={[styles.featureIcon, { backgroundColor: '#f8e7ef' }]}>
                        <AppIcon name="book-open-text" size={22} color="#98466e" />
                      </View>
                      <Text style={styles.featureTitle}>Vocabulary</Text>
                      <Text style={styles.featureDescription}>Daily word &amp; quiz</Text>
                    </Pressable>
                  </View>
                </View>
                <View
                  style={[
                    styles.libraryUnits,
                    layout.splitLayout && styles.libraryUnitsWide,
                  ]}
                >
                  <View style={styles.sectionHeading}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.sectionTitle}>Explore your units</Text>
                      <Text style={styles.libraryLead}>Sample lessons and your saved materials.</Text>
                    </View>
                    <Text style={styles.count}>
                      {unitFilter === 'All'
                        ? `${filteredLibraryUnits.length} UNITS`
                        : `${filteredLibraryUnits.length} RESULTS`}
                    </Text>
                  </View>
                  {homeMaterials.length > 0 ? (
                    <View style={styles.homeMaterials}>
                      <View style={styles.homeMaterialsHeading}>
                        <Text style={styles.homeMaterialsTitle}>Your saved materials</Text>
                        <Text style={styles.count}>{homeMaterials.length} SAVED</Text>
                      </View>
                      {homeMaterials.slice(0, 3).map((material) => (
                        <Pressable
                          key={material.id}
                          accessibilityRole="button"
                          accessibilityLabel={`View ${material.title} in Your materials`}
                          onPress={() => openMaterials('library')}
                          style={({ pressed, hovered, focused }) => [
                            styles.homeMaterialCard,
                            hovered && interaction.hovered,
                            focused && styles.unitCardFocused,
                            pressed && styles.pressed,
                          ]}
                        >
                          <View style={styles.homeMaterialIcon}>
                            <AppIcon name={getHomeMaterialIcon(material)} size={18} color="#5f39c9" />
                          </View>
                          <View style={styles.homeMaterialCopy}>
                            <Text numberOfLines={2} style={styles.homeMaterialTitle}>
                              {material.title}
                            </Text>
                            <Text style={styles.homeMaterialType}>
                              {getHomeMaterialType(material)}
                            </Text>
                          </View>
                          <AppIcon name="arrow-up-right" size={16} color="#846ba8" />
                        </Pressable>
                      ))}
                      {homeMaterials.length > 3 ? (
                        <Button
                          secondary
                          label={`View all ${homeMaterials.length} materials`}
                          onPress={() => openMaterials('library')}
                          style={styles.homeMaterialsMore}
                        />
                      ) : null}
                    </View>
                  ) : null}
                  <View style={styles.unitGrid}>
                    {filteredLibraryUnits.map((unit) => (
                      <Pressable
                        key={unit.title}
                        accessibilityRole="button"
                        accessibilityLabel={`Open unit ${unit.unitPosition + 1}: ${unit.title}`}
                        onPress={() =>
                          unit.isMath ? openLearningScreen('math') : openUnit(unit.unitPosition)
                        }
                        style={({ pressed, hovered, focused }) => [
                          styles.unitCard,
                          {
                            backgroundColor: unit.color,
                            width: layout.twoColumn ? widthForColumns(2) : '100%',
                          },
                          hovered && interaction.hovered,
                          focused && styles.unitCardFocused,
                          pressed && styles.pressed,
                        ]}
                      >
                        <View
                          pointerEvents="none"
                          style={[styles.unitCardOrbit, { borderColor: unit.accent || '#afbedf' }]}
                        />
                        <Text style={[styles.unitNumber, { color: unit.accent || '#bdc9e3' }]}>
                          {String(unit.unitPosition + 1).padStart(2, '0')}
                        </Text>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[styles.unitTag, { color: unit.accent || '#bdc9e3' }]}>
                            {unit.tag}
                          </Text>
                          <Text style={styles.unitTitle}>{unit.title}</Text>
                        </View>
                        <View style={[styles.arrowCircle, { borderColor: unit.accent || '#afbedf' }]}>
                          <AppIcon name="arrow-up-right" size={16} color="#fff" />
                        </View>
                      </Pressable>
                    ))}
                    {filteredLibraryUnits.length === 0 ? (
                      <View style={styles.noResults}>
                        <AppIcon name="search" size={24} color="#907fa1" />
                        <Text style={styles.noResultsTitle}>No lessons found</Text>
                        <Text style={styles.noResultsText}>Try another search or category.</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>
            </ScrollView>
          ) : (
            <>
              <View
                style={[
                  styles.unitHeader,
                  {
                    backgroundColor: selectedUnit.color,
                    maxWidth: layout.appMaxWidth,
                    paddingHorizontal: layout.pagePadding,
                  },
                ]}
              >
                <View style={styles.unitNav}>
                  <Back
                    onPress={() => {
                      if (screen === 'unit') {
                        setActiveTab(learningReturnTo === 'library' ? 'learn' : 'home');
                        setScreen(learningReturnTo);
                      } else {
                        setScreen('unit');
                      }
                    }}
                  />
                  <Text style={styles.navLabel}>
                    {screen === 'unit' ? 'YOUR STUDY UNIT' : 'BACK TO UNIT'}
                  </Text>
                </View>
                <Text style={styles.headerEyebrow}>
                  UNIT {String(unitIndex + 1).padStart(2, '0')} / {selectedUnit.tag}
                </Text>
                <Text style={styles.headerTitle}>{selectedUnit.title}</Text>
                <View style={styles.headerDecor} />
              </View>
              <ScrollView
                contentContainerStyle={[
                  styles.detailBody,
                  {
                    maxWidth: layout.splitLayout ? 880 : layout.contentMaxWidth,
                    paddingHorizontal: layout.pagePadding,
                  },
                ]}
              >
                {screen === 'unit' ? (
                  <>
                    <Text style={styles.sectionTitle}>Choose how to study</Text>
                    <View
                      style={[
                        styles.activityList,
                        layout.twoColumn && styles.activityListWide,
                        { marginTop: 20 },
                      ]}
                    >
                      {unitActivities.map((activity) => (
                        <Pressable
                          key={activity.screen}
                          accessibilityRole="button"
                          accessibilityLabel={activity.title}
                          onPress={() => openActivity(activity.screen)}
                          style={({ pressed, hovered, focused }) => [
                            styles.activity,
                            layout.twoColumn && { width: widthForColumns(2) },
                            hovered && interaction.hovered,
                            focused && interaction.focus,
                            pressed && styles.pressed,
                          ]}
                        >
                          <View
                            style={[
                              styles.activityIcon,
                              { backgroundColor: activity.backgroundColor },
                            ]}
                          >
                            <AppIcon name={activity.icon} size={21} color={activity.iconColor} />
                          </View>
                          <View style={styles.activityText}>
                            <Text style={styles.activityTitle}>{activity.title}</Text>
                            <Text style={styles.activityDescription}>
                              {activity.screen === 'flashcard'
                                ? `${selectedUnitFlashcards.length} cards · flip to review`
                                : activity.screen === 'quiz'
                                  ? `${selectedUnitQuizQuestions.length} questions · mixed practice`
                                  : activity.description}
                            </Text>
                          </View>
                          <AppIcon name="arrow-right" size={16} color="#846ba8" />
                        </Pressable>
                      ))}
                    </View>
                  </>
                ) : screen === 'flashcard' ? (
                  <>
                    <Text style={styles.eyebrow}>
                      FLASHCARDS / {String(flashcardIndex + 1).padStart(2, '0')} OF {String(selectedUnitFlashcards.length).padStart(2, '0')}
                    </Text>
                    <Text style={styles.sectionTitle}>Recall the idea.</Text>
                    <View style={{ height: 20 }} />
                    <FlipCard
                      flipped={flipped}
                      onFlip={() => setFlipped((value) => !value)}
                      front={activeFlashcard.front}
                      back={activeFlashcard.back}
                      frontLabel="PROMPT"
                      backLabel="ANSWER"
                      cardStyle={styles.flashcard}
                      labelStyle={styles.flashLabel}
                      textStyle={styles.flashText}
                      hintStyle={styles.flashHint}
                    />
                    <View style={styles.flashcardNavigation}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Previous flashcard"
                        accessibilityState={{ disabled: flashcardIndex === 0 }}
                        disabled={flashcardIndex === 0}
                        onPress={() => moveFlashcard(-1)}
                        style={({ pressed, hovered, focused }) => [
                          styles.flashcardNavButton,
                          flashcardIndex === 0 && styles.flashcardNavButtonDisabled,
                          hovered && interaction.hovered,
                          focused && interaction.focus,
                          pressed && interaction.pressed,
                        ]}
                      >
                        <AppIcon name="chevron-left" size={16} color="#5d38bd" />
                        <Text style={styles.flashcardNavLabel}>Previous</Text>
                      </Pressable>
                      <Text style={styles.flashcardNavCount}>
                        {flashcardIndex + 1} / {selectedUnitFlashcards.length}
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Next flashcard"
                        accessibilityState={{ disabled: flashcardIndex === selectedUnitFlashcards.length - 1 }}
                        disabled={flashcardIndex === selectedUnitFlashcards.length - 1}
                        onPress={() => moveFlashcard(1)}
                        style={({ pressed, hovered, focused }) => [
                          styles.flashcardNavButton,
                          flashcardIndex === selectedUnitFlashcards.length - 1 && styles.flashcardNavButtonDisabled,
                          hovered && interaction.hovered,
                          focused && interaction.focus,
                          pressed && interaction.pressed,
                        ]}
                      >
                        <Text style={styles.flashcardNavLabel}>Next</Text>
                        <AppIcon name="arrow-right" size={15} color="#5d38bd" />
                      </Pressable>
                    </View>
                  </>
                ) : screen === 'quiz' ? (
                  <>
                    {activeQuizQuestion ? (
                      <>
                        <Text style={styles.eyebrow}>
                          QUICK QUIZ / {String(quizQuestionIndex + 1).padStart(2, '0')} OF {String(selectedUnitQuizQuestions.length).padStart(2, '0')}
                        </Text>
                        <Text style={styles.sectionTitle}>Give it a try.</Text>
                        <View style={styles.quizTypeBadge}>
                          <Text style={styles.quizTypeBadgeText}>
                            {activeQuizQuestion.type === 'identification' ? 'IDENTIFICATION' : 'MULTIPLE CHOICE'}
                          </Text>
                        </View>
                        <Text style={styles.question}>{activeQuizQuestion.question}</Text>
                        {activeQuizQuestion.type === 'identification' ? (
                          <TextInput
                            accessibilityLabel="Type your answer"
                            value={identificationAnswer}
                            onChangeText={setIdentificationAnswer}
                            editable={!quizSubmitted}
                            autoCapitalize="none"
                            autoCorrect={false}
                            returnKeyType="done"
                            onSubmitEditing={checkCurrentQuizAnswer}
                            placeholder="Type your answer"
                            placeholderTextColor="#958a9e"
                            style={styles.identificationInput}
                          />
                        ) : (
                          activeQuizQuestion.options.map((option, optionIndex) => (
                            <Pressable
                              key={`${quizQuestionIndex}-${optionIndex}`}
                              accessibilityRole="button"
                              accessibilityState={{
                                selected: selectedAnswer === optionIndex,
                                disabled: quizSubmitted,
                              }}
                              disabled={quizSubmitted}
                              onPress={() => checkCurrentQuizAnswer(optionIndex)}
                              style={({ pressed, hovered, focused }) => [
                                styles.option,
                                selectedAnswer === optionIndex && styles.optionSelected,
                                quizSubmitted && optionIndex === activeQuizQuestion.answer && styles.optionCorrect,
                                quizSubmitted && selectedAnswer === optionIndex && selectedAnswer !== activeQuizQuestion.answer && styles.optionIncorrect,
                                hovered && styles.controlHovered,
                                focused && interaction.focus,
                                pressed && interaction.pressed,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.optionText,
                                  selectedAnswer === optionIndex && styles.optionSelectedText,
                                  quizSubmitted && optionIndex === activeQuizQuestion.answer && styles.optionCorrectText,
                                  quizSubmitted && selectedAnswer === optionIndex && selectedAnswer !== activeQuizQuestion.answer && styles.optionIncorrectText,
                                ]}
                              >
                                {String.fromCharCode(65 + optionIndex)}. {option}
                              </Text>
                            </Pressable>
                          ))
                        )}
                        {quizSubmitted ? (
                          <Entrance>
                            <Text
                              accessibilityLiveRegion="polite"
                              style={[
                                styles.feedback,
                                !quizResults[quizQuestionIndex] && styles.feedbackIncorrect,
                              ]}
                            >
                              {quizResults[quizQuestionIndex]
                                ? 'That’s right! Nice work.'
                                : `Answer: ${activeQuizQuestion.type === 'identification' ? activeQuizQuestion.answer : activeQuizQuestion.options[activeQuizQuestion.answer]}`}
                            </Text>
                            {activeQuizQuestion.explanation ? (
                              <Text style={styles.quizExplanation}>{activeQuizQuestion.explanation}</Text>
                            ) : null}
                          </Entrance>
                        ) : null}
                        <View style={styles.quizControls}>
                          {!quizSubmitted ? (
                            activeQuizQuestion.type === 'identification' ? (
                              <Button
                                label="Submit answer"
                                onPress={checkCurrentQuizAnswer}
                                disabled={!canSubmitQuizAnswer}
                                style={styles.quizActionButton}
                              />
                            ) : null
                          ) : (
                            <Button
                              label={quizQuestionIndex + 1 === selectedUnitQuizQuestions.length ? 'See your score' : 'Next question'}
                              onPress={advanceQuickQuiz}
                              style={styles.quizActionButton}
                            />
                          )}
                        </View>
                      </>
                    ) : (
                      <View style={styles.quizCompleteCard}>
                        <Text style={styles.eyebrow}>QUICK QUIZ COMPLETE</Text>
                        <Text style={styles.sectionTitle}>Nice work!</Text>
                        <Text style={styles.quizScore}>
                          {quizScore} / {selectedUnitQuizQuestions.length} correct
                        </Text>
                        <Text style={styles.quizExplanation}>
                          {quizScore === selectedUnitQuizQuestions.length
                            ? 'You got every question right. Try the flashcards again later to keep practising recall.'
                            : 'Review any missed ideas with the flashcards or reviewer, then try the quiz again.'}
                        </Text>
                        <Button label="Try again" onPress={restartQuickQuiz} style={styles.quizActionButton} />
                      </View>
                    )}
                  </>
                ) : (
                  <>
                    <Text style={styles.eyebrow}>
                      {screen === 'reviewer' ? 'REVIEWER' : 'THE SHORT VERSION'}
                    </Text>
                    <Text style={styles.sectionTitle}>
                      {screen === 'reviewer' ? 'The essentials.' : 'In a nutshell.'}
                    </Text>
                    <View style={styles.readingCard}>
                      <Text style={styles.readingLabel}>{selectedUnit.tag}</Text>
                      <Text style={styles.readingText}>
                        {screen === 'reviewer' ? selectedUnit.fact : selectedUnit.summary}
                      </Text>
                    </View>
                    {selectedUnit.sections?.map((section) => (
                      <View key={section.heading} style={styles.lessonSection}>
                        <Text style={styles.lessonSectionHeading}>{section.heading}</Text>
                        <Text style={styles.lessonSectionBody}>{section.body}</Text>
                      </View>
                    ))}
                    {screen === 'summary' ? (
                      <>
                        <View style={styles.studyGuideIntro}>
                          <View style={styles.studyGuideIntroIcon}>
                            <AppIcon name="lightbulb" size={17} color="#286b55" />
                          </View>
                          <View style={styles.studyGuideIntroCopy}>
                            <Text style={styles.studyGuideIntroTitle}>Learn before you test</Text>
                            <Text style={styles.studyGuideIntroBody}>
                              This guide includes all {selectedUnitFlashcards.length} built-in flashcards and {selectedUnitQuizQuestions.length} quiz questions, with answers and explanations. Study these ideas first, then try recalling them without looking.
                            </Text>
                          </View>
                        </View>
                        {selectedUnit.question && Array.isArray(selectedUnit.options) ? (
                          <View style={styles.studyGuideGroup}>
                            <Text style={styles.studyGuideGroupTitle}>Unit check-in</Text>
                            <View style={styles.studyGuideItem}>
                              <Text style={styles.studyGuideItemLabel}>START WITH THIS PROMPT</Text>
                              <Text style={styles.studyGuidePrompt}>{selectedUnit.question}</Text>
                              <Text style={styles.studyGuideAnswer}>
                                Answer: {selectedUnit.options[selectedUnit.answer] || 'Review the key idea above.'}
                              </Text>
                              <Text style={styles.studyGuideExplanation}>{selectedUnit.fact}</Text>
                            </View>
                          </View>
                        ) : null}
                        <View style={styles.studyGuideGroup}>
                          <Text style={styles.studyGuideGroupTitle}>
                            Flashcard ideas · {selectedUnitFlashcards.length}
                          </Text>
                          <Text style={styles.studyGuideGroupHint}>
                            Every card prompt is paired with its teaching answer so students can learn the concept before practising recall.
                          </Text>
                          {selectedUnitFlashcards.map((flashcard, index) => (
                            <View key={`study-flashcard-${index}`} style={styles.studyGuideItem}>
                              <Text style={styles.studyGuideItemLabel}>
                                FLASHCARD {String(index + 1).padStart(2, '0')}
                              </Text>
                              <Text style={styles.studyGuidePrompt}>{flashcard.front}</Text>
                              <Text style={styles.studyGuideAnswer}>{flashcard.back}</Text>
                            </View>
                          ))}
                        </View>
                        <View style={styles.studyGuideGroup}>
                          <Text style={styles.studyGuideGroupTitle}>
                            Quiz questions explained · {selectedUnitQuizQuestions.length}
                          </Text>
                          <Text style={styles.studyGuideGroupHint}>
                            Review the correct answer and why it works before taking the quiz.
                          </Text>
                          {selectedUnitQuizQuestions.map((question, index) => (
                            <View key={`study-quiz-${index}`} style={styles.studyGuideItem}>
                              <Text style={styles.studyGuideItemLabel}>
                                QUESTION {String(index + 1).padStart(2, '0')} · {question.type === 'identification' ? 'IDENTIFICATION' : 'MULTIPLE CHOICE'}
                              </Text>
                              <Text style={styles.studyGuidePrompt}>{question.question}</Text>
                              <Text style={styles.studyGuideAnswer}>
                                Answer: {getStudyGuideAnswer(question)}
                              </Text>
                              <Text style={styles.studyGuideExplanation}>
                                {question.explanation || 'Use the unit summary and flashcard answers to explain this idea.'}
                              </Text>
                            </View>
                          ))}
                        </View>
                      </>
                    ) : null}
                    {selectedUnit.sourceNote ? (
                      <View style={styles.sourceAttribution}>
                        <Text style={styles.sourceLabel}>OPEN LEARNING SOURCE</Text>
                        <Text style={styles.sourceText}>{selectedUnit.sourceNote}</Text>
                        {selectedUnit.sourceLinks?.map((source) => (
                          <Pressable
                            key={source.url}
                            accessibilityRole="link"
                            onPress={() => Linking.openURL(source.url).catch(() => {})}
                            style={({ pressed, hovered, focused }) => [
                              styles.sourceLinkButton,
                              hovered && interaction.hovered,
                              focused && interaction.focus,
                              pressed && interaction.pressed,
                            ]}
                          >
                            <Text style={styles.sourceLinkText}>{source.label}</Text>
                            <AppIcon name="arrow-up-right" size={14} color="#286b55" />
                          </Pressable>
                        ))}
                        <Pressable
                          accessibilityRole="link"
                          onPress={() => Linking.openURL(selectedUnit.sourceLicenseUrl).catch(() => {})}
                        >
                          <Text style={styles.licenseLinkText}>Creative Commons Attribution 4.0 license</Text>
                        </Pressable>
                      </View>
                    ) : null}
                    {screen === 'summary' ? (
                      <View style={styles.lectureCompletionCard}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={selectedLectureCompleted ? 'Mark lecture as unfinished' : 'Mark lecture as finished'}
                          accessibilityState={{ selected: selectedLectureCompleted, disabled: savingLectureId === selectedUnit.id }}
                          disabled={savingLectureId === selectedUnit.id}
                          onPress={() => toggleLectureCompletion(selectedUnit.id)}
                          style={({ pressed, hovered, focused }) => [
                            styles.lectureCompletionButton,
                            selectedLectureCompleted && styles.lectureCompletionButtonDone,
                            hovered && interaction.hovered,
                            focused && interaction.focus,
                            pressed && interaction.pressed,
                            savingLectureId === selectedUnit.id && styles.lectureCompletionButtonDisabled,
                          ]}
                        >
                          <AppIcon
                            name={selectedLectureCompleted ? 'circle-check' : 'check'}
                            size={17}
                            color={selectedLectureCompleted ? '#22765d' : '#fff'}
                          />
                          <Text
                            style={[
                              styles.lectureCompletionButtonText,
                              selectedLectureCompleted && styles.lectureCompletionButtonDoneText,
                            ]}
                          >
                            {savingLectureId === selectedUnit.id
                              ? 'Saving…'
                              : selectedLectureCompleted
                                ? 'Finished · mark unfinished'
                                : 'Mark as finished'}
                          </Text>
                        </Pressable>
                        <Text style={styles.lectureCompletionHint}>
                          {selectedLectureCompleted
                            ? 'Only accepted friends can see this built-in lesson in your profile.'
                            : 'Mark it when you’re done reading. Accepted friends can then see it; your notes and quiz answers stay private.'}
                        </Text>
                        {lectureCompletionMessage ? (
                          <Text accessibilityLiveRegion="polite" style={styles.lectureCompletionMessage}>
                            {lectureCompletionMessage}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                  </>
                )}
              </ScrollView>
            </>
          )}
        </Entrance>
        {showBottomNavigation ? (
          <BottomNavigation
            active={activeTab}
            onNavigate={navigateTab}
            desktop={layout.desktop}
          />
        ) : null}
        <Modal
          visible={accountPromptVisible}
          transparent
          animationType="fade"
          onRequestClose={continueWithoutAccount}
        >
          <View style={styles.accountPromptBackdrop}>
            <View
              accessibilityViewIsModal
              style={styles.accountPromptCard}
            >
              <View style={styles.accountPromptIcon}>
                <AppIcon name="user-round-plus" size={21} color="#5d38c7" />
              </View>
              <Text style={styles.accountPromptEyebrow}>WELCOME TO STUDYPREP</Text>
              <Text accessibilityRole="header" style={styles.accountPromptTitle}>
                Save your study space
              </Text>
              <Text style={styles.accountPromptCopy}>
                Sign in or create an account to sync your study materials. You can also keep going without an account and save materials on this device.
              </Text>
              <Button
                label="Log in"
                secondary
                onPress={() => openWelcomeAccount('login')}
                style={styles.accountPromptAction}
              />
              <Pressable
                accessibilityRole="button"
                onPress={() => openWelcomeAccount('register')}
                style={({ pressed, hovered, focused }) => [
                  styles.accountPromptSignup,
                  hovered && styles.buttonHovered,
                  focused && styles.buttonFocused,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.accountPromptSignupText}>Sign up</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Maybe later. Continue without an account."
                onPress={continueWithoutAccount}
                style={({ pressed, hovered, focused }) => [
                  styles.accountPromptMaybeLater,
                  hovered && styles.controlHovered,
                  focused && styles.buttonFocused,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.accountPromptMaybeLaterText}>Maybe later</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      </View>
    </SafeAreaView>
  );

  return (
    <AudioProvider>
      <ThemeTransition themeName={themeName} reduceMotion={reduceMotion}>
        <ThemeProvider theme={theme}>
          <>
            {appContent}
            <PwaInstallControl showButton={false} promptOnMobileOpen />
          </>
        </ThemeProvider>
      </ThemeTransition>
      {Platform.OS === 'web' && <Analytics />}
    </AudioProvider>
  );
}
// Any unexpected render error now shows a readable recovery screen instead of
// leaving an empty (black) app root with no way forward.
export default function App() {
  return (
    <AppErrorBoundary>
      <StudyPrepApp />
    </AppErrorBoundary>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#eeeaf5' },
  safeWelcome: { backgroundColor: '#5934c8' },
  app: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
    backgroundColor: '#fff',
    overflow: 'hidden',
  },
  appWide: {
    marginVertical: 16,
    borderWidth: 1,
    borderColor: 'rgba(62,43,88,0.1)',
    borderRadius: 30,
    shadowColor: '#372254',
    shadowOpacity: 0.14,
    shadowRadius: 28,
    elevation: 5,
  },
  welcomeScroll: { flex: 1, backgroundColor: '#5934c8' },
  welcomeFrame: { flexGrow: 1, width: '100%' },
  welcome: {
    flexGrow: 1,
    width: '100%',
    minHeight: 525,
    alignSelf: 'center',
    backgroundColor: '#5934c8',
    paddingHorizontal: 24,
    paddingTop: 22,
    paddingBottom: 30,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  welcomeMain: { flex: 1, justifyContent: 'space-evenly', gap: 22 },
  welcomeMainWide: { flexDirection: 'row', alignItems: 'center', gap: 52, paddingVertical: 48 },
  welcomeCopyWide: { flex: 1, maxWidth: 540 },
  heroArtWide: { width: '42%', height: 330 },
  heroTitleCompact: { fontSize: 30, lineHeight: 35, letterSpacing: -1.1 },
  heroTitleWide: { fontSize: 48, lineHeight: 54, letterSpacing: -2 },
  welcomeAccent: {
    position: 'absolute',
    width: 290,
    height: 290,
    borderRadius: 145,
    backgroundColor: '#6545d1',
    right: -98,
    bottom: -142,
  },
  welcomeTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandLogo: { width: 36, height: 36, borderRadius: 10 },
  brandName: { fontSize: 20, fontWeight: '800', letterSpacing: -1, color: '#23133f' },
  heroArt: { height: 210, alignItems: 'center', justifyContent: 'center' },
  orbitOne: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 1,
    borderColor: '#8163dc',
    borderTopColor: 'rgba(255,255,255,0.72)',
  },
  orbitTwo: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: '#6745d3',
  },
  paperBack: {
    position: 'absolute',
    width: 100,
    height: 130,
    borderRadius: 16,
    backgroundColor: '#b69bed',
    transform: [{ rotate: '-17deg' }, { translateX: -14 }],
  },
  paper: {
    width: 104,
    height: 135,
    borderRadius: 16,
    backgroundColor: '#fff',
    padding: 19,
    transform: [{ rotate: '9deg' }],
    justifyContent: 'center',
    gap: 8,
  },
  paperHeader: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 7 },
  paperCheck: {
    width: 25,
    height: 25,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#ece5fb',
  },
  paperHeaderLines: { gap: 4 },
  paperHeaderLine: { width: 32, height: 4, borderRadius: 3, backgroundColor: '#d8cde9' },
  paperHeaderLineShort: { width: 21 },
  paperLine: { height: 4, width: 66, borderRadius: 4, backgroundColor: '#e7def4' },
  heroMiniCard: {
    position: 'absolute',
    width: 43,
    height: 43,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.96)',
    shadowColor: '#24104f',
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 5,
  },
  heroMiniCardLeft: { left: 26, bottom: 22 },
  heroMiniCardRight: { right: 22, top: 24 },
  welcomeCopy: { gap: 15 },
  heroTitle: {
    fontSize: 35,
    lineHeight: 39,
    fontWeight: '800',
    letterSpacing: -1.5,
    color: '#fff',
  },
  lavender: { color: '#d9b9ff' },
  heroDescription: { fontSize: 13, lineHeight: 20, color: '#e5dcff', maxWidth: 300 },
  welcomeBottom: { gap: 17 },
  accountPromptBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(30, 18, 48, 0.56)',
  },
  accountPromptCard: {
    width: '100%',
    maxWidth: 420,
    padding: 24,
    borderRadius: 23,
    backgroundColor: '#fff',
    gap: 12,
    shadowColor: '#24104f',
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 8,
  },
  accountPromptIcon: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: '#f0eafd',
  },
  accountPromptEyebrow: {
    color: '#806d9b',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  accountPromptTitle: {
    color: '#24143d',
    fontSize: 24,
    lineHeight: 29,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  accountPromptCopy: {
    color: '#665a75',
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 3,
  },
  accountPromptAction: { minHeight: 48, borderRadius: 14 },
  accountPromptSignup: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: palette.brand,
  },
  accountPromptSignupText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  accountPromptMaybeLater: {
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  accountPromptMaybeLaterText: {
    color: '#766a83',
    fontSize: 12,
    fontWeight: '700',
  },
  button: {
    backgroundColor: palette.brand,
    minHeight: 56,
    borderRadius: radii.panel,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  whiteButton: { backgroundColor: '#fff', minHeight: 48, borderRadius: radii.control },
  buttonContent: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonTextWithIcon: { flex: 1, flexShrink: 1 },
  buttonText: { fontWeight: '800', fontSize: 14, color: '#5420d0', textAlign: 'center' },
  buttonSecondary: { backgroundColor: palette.brandSoft },
  secondaryText: { color: '#5420d0' },
  buttonFocused: { borderColor: palette.focus, shadowColor: palette.focus, shadowOpacity: 0.22, shadowRadius: 4, elevation: 2 },
  buttonHovered: { transform: [{ translateY: -1 }], shadowColor: palette.brand, shadowOpacity: 0.18, shadowRadius: 4, elevation: 2 },
  buttonDisabled: { opacity: 0.55 },
  controlHovered: interaction.hovered,
  pressed: interaction.pressed,
  page: { paddingHorizontal: 26, paddingTop: 26, paddingBottom: 30, width: '100%', alignSelf: 'center' },
  libraryColumns: { width: '100%', gap: 26 },
  libraryColumnsWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 34 },
  libraryQuick: { minWidth: 0 },
  libraryQuickWide: { flex: 0.9 },
  homeMaterials: { marginTop: 0, marginBottom: 12 },
  homeMaterialsHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  homeMaterialsTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 18,
    lineHeight: 23,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: '#24143d',
  },
  homeMaterialCard: {
    minHeight: 66,
    minWidth: 0,
    borderWidth: 1,
    borderColor: '#eee9f3',
    borderRadius: 14,
    backgroundColor: '#faf9fc',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  homeMaterialIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#eee5fd',
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeMaterialCopy: { flex: 1, minWidth: 0 },
  homeMaterialTitle: {
    color: '#302442',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
  },
  homeMaterialType: {
    color: '#806da0',
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginTop: 3,
  },
  homeMaterialsMore: { minHeight: 44, marginTop: 2 },
  libraryUnits: { minWidth: 0 },
  libraryUnitsWide: { flex: 1.4 },
  unitGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  libraryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 18,
  },
  learnTitle: { fontSize: 30, lineHeight: 36, letterSpacing: -1.1 },
  libraryTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 17,
  },
  libraryIntroTitle: { color: '#251a36', fontSize: 18, lineHeight: 23, fontWeight: '800', letterSpacing: -0.5 },
  progressRing: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 5,
    borderColor: '#eee8f7',
    borderTopColor: '#6b45d4',
    borderRadius: 29,
    transform: [{ rotate: '12deg' }],
  },
  progressRingNumber: { color: '#5d38c7', fontSize: 14, lineHeight: 17, fontWeight: '800', transform: [{ rotate: '-12deg' }] },
  progressRingLabel: { color: '#8f829f', fontSize: 6, fontWeight: '800', transform: [{ rotate: '-12deg' }] },
  searchBox: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 9,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: '#e6dfea',
    borderRadius: 14,
    backgroundColor: '#faf9fb',
  },
  searchIconWrap: { marginRight: 7 },
  searchInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 3,
    paddingVertical: 0,
    borderWidth: 0,
    backgroundColor: 'transparent',
    color: '#32263e',
    fontSize: 13,
  },
  clearSearch: { width: 30, height: 34, alignItems: 'center', justifyContent: 'center' },
  filterRow: { flexDirection: 'row', gap: 7, paddingVertical: 2, paddingBottom: 13 },
  filterChip: {
    minHeight: 33,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#e7e0ec',
    borderRadius: 18,
    backgroundColor: '#fff',
  },
  filterChipActive: { borderColor: '#5f3bc5', backgroundColor: '#5f3bc5' },
  filterChipHovered: { backgroundColor: '#f7f3fb' },
  filterChipText: { color: '#776b82', fontSize: 9, fontWeight: '700' },
  filterChipTextActive: { color: '#fff' },
  libraryLead: { color: '#8b8094', fontSize: 9, lineHeight: 14, marginTop: 4 },
  noResults: { width: '100%', alignItems: 'center', justifyContent: 'center', padding: 25, borderWidth: 1, borderStyle: 'dashed', borderColor: '#ded5e7', borderRadius: 17 },
  noResultsTitle: { color: '#41334d', fontSize: 12, fontWeight: '800', marginTop: 8 },
  noResultsText: { color: '#8d8198', fontSize: 9, marginTop: 4 },
  eyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
    color: '#8f7cae',
    marginBottom: 9,
  },
  pageTitle: {
    fontSize: 35,
    lineHeight: 41,
    letterSpacing: -1.5,
    fontWeight: '800',
    color: '#24143d',
  },
  subtitle: { fontSize: 14, color: palette.textMuted, marginTop: 11 },
  featureGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 0 },
  featureGridCompact: { flexDirection: 'column' },
  featureCardCompact: { flex: 0, width: '100%' },
  featureCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 122,
    borderWidth: 1,
    borderColor: '#eee9f3',
    borderRadius: 17,
    backgroundColor: '#faf9fc',
    padding: 14,
    alignItems: 'flex-start',
  },
  featureIcon: {
    height: 42,
    width: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  featureTitle: { fontSize: 14, fontWeight: '800', color: '#302442' },
  featureDescription: { fontSize: 12, lineHeight: 17, marginTop: 4, color: '#6f627b' },
  sectionHeading: {
    marginTop: 29,
    marginBottom: 17,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  sectionTitle: { fontSize: 23, fontWeight: '800', letterSpacing: -0.6, color: '#24143d' },
  count: { fontSize: 11, fontWeight: '800', color: palette.textMuted, letterSpacing: 1 },
  unitNumber: { fontSize: 10, fontWeight: '700', color: '#bdc9e3', width: 39 },
  unitCard: {
    position: 'relative',
    minWidth: 0,
    overflow: 'hidden',
    borderRadius: radii.card,
    paddingHorizontal: 15,
    paddingVertical: 14,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 76,
  },
  unitCardOrbit: {
    position: 'absolute',
    right: -28,
    top: -45,
    width: 115,
    height: 115,
    borderWidth: 1,
    borderRadius: 58,
    opacity: 0.42,
  },
  unitTag: { fontSize: 8, fontWeight: '800', color: '#bdc9e3', letterSpacing: 1.1 },
  unitTitle: { fontSize: 14, lineHeight: 19, fontWeight: '800', color: '#fff', marginTop: 5, flexShrink: 1, flexWrap: 'wrap' },
  unitCardFocused: { borderWidth: 2, borderColor: palette.focus },
  arrowCircle: {
    borderWidth: 1,
    borderColor: '#b998f0',
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitHeader: {
    backgroundColor: '#5921db',
    paddingHorizontal: 26,
    paddingTop: 22,
    paddingBottom: 35,
    borderBottomRightRadius: 38,
    overflow: 'hidden',
  },
  unitNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 34,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: '#7445e5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backHovered: { opacity: 0.92 },
  navLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 1.4, color: '#ede4ff' },
  headerEyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.3,
    color: '#fff',
    marginBottom: 9,
  },
  headerTitle: {
    fontSize: 30,
    lineHeight: 35,
    fontWeight: '800',
    letterSpacing: -1,
    color: '#fff',
    maxWidth: '85%',
    flexShrink: 1,
  },
  headerDecor: {
    position: 'absolute',
    width: 125,
    height: 125,
    borderRadius: 65,
    borderWidth: 1,
    borderColor: '#865ff0',
    right: -33,
    bottom: -55,
  },
  detailBody: { paddingHorizontal: 26, paddingTop: 30, paddingBottom: 35, width: '100%', alignSelf: 'center' },
  activityList: { gap: 10 },
  activityListWide: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  activity: {
    minWidth: 0,
    borderWidth: 1,
    borderColor: '#f0ebf6',
    borderRadius: 17,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    backgroundColor: '#fff',
  },
  activityIcon: {
    width: 48,
    height: 48,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityText: { flex: 1, minWidth: 0 },
  activityTitle: { fontSize: 15, fontWeight: '800', color: '#291a40' },
  activityDescription: { fontSize: 12, color: palette.textMuted, marginTop: 4 },
  flashcard: {
    minHeight: 250,
    backgroundColor: '#672be0',
    borderRadius: 22,
    padding: 25,
    justifyContent: 'space-between',
  },
  flashLabel: { fontSize: 10, letterSpacing: 1.2, fontWeight: '800', color: '#d9c7fa' },
  flashText: { fontSize: 23, lineHeight: 31, fontWeight: '800', color: '#fff' },
  flashHint: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: '#decdfd' },
  flashcardNavigation: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 16 },
  flashcardNavButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 11, borderWidth: 1, borderColor: '#ece5f2', borderRadius: 12, backgroundColor: '#fff' },
  flashcardNavButtonDisabled: { opacity: 0.42 },
  flashcardNavLabel: { color: '#4e405d', fontSize: 11, fontWeight: '700' },
  flashcardNavCount: { color: '#81758d', fontSize: 11, fontWeight: '800' },
  quizTypeBadge: { alignSelf: 'flex-start', marginTop: 11, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 9, backgroundColor: '#f1eafb' },
  quizTypeBadgeText: { color: '#653eb6', fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  identificationInput: { minHeight: 52, marginBottom: 12, paddingHorizontal: 15, borderWidth: 1, borderColor: '#e6deee', borderRadius: 13, backgroundColor: '#fff', color: '#342346', fontSize: 15 },
  quizControls: { marginTop: 8 },
  quizActionButton: { marginTop: 4 },
  quizCompleteCard: { marginTop: 8, padding: 22, gap: 12, borderWidth: 1, borderColor: '#e9e1f1', borderRadius: 18, backgroundColor: '#fbfafc' },
  quizScore: { fontSize: 24, fontWeight: '800', color: '#5c38c5' },
  quizExplanation: { marginTop: 6, color: '#6f627b', fontSize: 13, lineHeight: 20 },
  question: {
    fontSize: 18,
    lineHeight: 25,
    fontWeight: '700',
    color: '#342346',
    marginVertical: 24,
  },
  option: {
    borderWidth: 1,
    borderColor: '#eae3f2',
    padding: 17,
    borderRadius: 14,
    marginBottom: 10,
  },
  optionSelected: { borderColor: '#6329df', backgroundColor: '#f2ebff' },
  optionCorrect: { borderColor: '#65a783', backgroundColor: '#eff8f2' },
  optionIncorrect: { borderColor: '#d88888', backgroundColor: '#fff3f3' },
  optionText: { color: '#4e405d', fontSize: 14 },
  optionSelectedText: { color: '#5921db', fontWeight: '700' },
  optionCorrectText: { color: '#216b49', fontWeight: '800' },
  optionIncorrectText: { color: '#9b4444', fontWeight: '700' },
  feedback: { marginTop: 14, color: '#22765d', fontWeight: '800', fontSize: 14 },
  feedbackIncorrect: { color: '#9b4444' },
  readingCard: { marginTop: 23, padding: 24, borderRadius: 20, backgroundColor: '#f3edfd' },
  lessonSection: { marginTop: 24, paddingHorizontal: 2 },
  lessonSectionHeading: { fontSize: 17, lineHeight: 23, fontWeight: '800', color: '#302442' },
  lessonSectionBody: { marginTop: 8, fontSize: 14, lineHeight: 22, color: '#5c5168' },
  studyGuideIntro: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, marginTop: 24, padding: 14, borderRadius: 15, backgroundColor: '#eff8f2' },
  studyGuideIntroIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#e2f1e8' },
  studyGuideIntroCopy: { flex: 1, minWidth: 0, gap: 3 },
  studyGuideIntroTitle: { color: '#286b55', fontSize: 12, lineHeight: 16, fontWeight: '800' },
  studyGuideIntroBody: { color: '#546a5d', fontSize: 10, lineHeight: 16 },
  studyGuideGroup: { marginTop: 24, gap: 10 },
  studyGuideGroupTitle: { color: '#302442', fontSize: 17, lineHeight: 23, fontWeight: '800' },
  studyGuideGroupHint: { color: '#70647c', fontSize: 10, lineHeight: 16, marginTop: -3 },
  studyGuideItem: { padding: 14, gap: 6, borderWidth: 1, borderColor: '#ebe5f0', borderRadius: 14, backgroundColor: '#fff' },
  studyGuideItemLabel: { color: '#87779d', fontSize: 8, lineHeight: 12, fontWeight: '800', letterSpacing: 0.8 },
  studyGuidePrompt: { color: '#302442', fontSize: 12, lineHeight: 18, fontWeight: '800' },
  studyGuideAnswer: { color: '#4f2db3', fontSize: 11, lineHeight: 17, fontWeight: '700' },
  studyGuideExplanation: { color: '#6a5f74', fontSize: 10, lineHeight: 16 },
  sourceAttribution: { marginTop: 26, padding: 18, gap: 10, borderWidth: 1, borderColor: '#d9e9de', borderRadius: 16, backgroundColor: '#f5faf6' },
  sourceLabel: { fontSize: 9, letterSpacing: 1.1, fontWeight: '800', color: '#286b55' },
  sourceText: { fontSize: 11, lineHeight: 17, color: '#596b60' },
  sourceLinkButton: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingVertical: 4 },
  sourceLinkText: { fontSize: 11, fontWeight: '800', color: '#286b55' },
  licenseLinkText: { fontSize: 10, lineHeight: 15, color: '#436b53', textDecorationLine: 'underline' },
  lectureCompletionCard: { marginTop: 14, padding: 15, gap: 9, borderWidth: 1, borderColor: '#ece5f2', borderRadius: 16, backgroundColor: '#fbfafc' },
  lectureCompletionButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 15, alignSelf: 'flex-start', borderRadius: 12, backgroundColor: '#5c38c5' },
  lectureCompletionButtonDone: { backgroundColor: '#e9f4ef' },
  lectureCompletionButtonDisabled: { opacity: 0.58 },
  lectureCompletionButtonText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  lectureCompletionButtonDoneText: { color: '#22765d' },
  lectureCompletionHint: { color: '#81758d', fontSize: 9, lineHeight: 14 },
  lectureCompletionMessage: { color: '#5c4b73', fontSize: 9, lineHeight: 14, fontWeight: '700' },
  readingLabel: { fontSize: 10, letterSpacing: 1, fontWeight: '800', color: '#8655cf' },
  readingText: { fontSize: 18, lineHeight: 28, fontWeight: '700', color: '#3b2855', marginTop: 18 },
});
