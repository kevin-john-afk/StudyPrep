import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { createAudioPlayer, useAudioPlayer } from 'expo-audio';

const NATIVE_AUDIO_PREFERENCES_KEY = '@studyprep/audio-preferences-v1';
const WEB_AUDIO_PREFERENCES_KEY = 'studyprep.audioPreferences.v1';
const DEFAULT_PREFERENCES = Object.freeze({
  tapSoundsEnabled: true,
  ambientEnabled: false,
});
const TAP_CUE = require('../../assets/audio/tap.wav');
const AMBIENT_STUDY = require('../../assets/audio/ambient-study.wav');

const AudioContext = createContext({
  tapSoundsEnabled: DEFAULT_PREFERENCES.tapSoundsEnabled,
  ambientEnabled: DEFAULT_PREFERENCES.ambientEnabled,
  audioSaveMessage: '',
  setTapSoundsEnabled: () => {},
  setAmbientEnabled: () => {},
  handleThemedPress: () => {},
});

function parsePreferences(serialized) {
  if (typeof serialized !== 'string') return { ...DEFAULT_PREFERENCES };
  try {
    const stored = JSON.parse(serialized);
    return {
      tapSoundsEnabled: typeof stored?.tapSoundsEnabled === 'boolean'
        ? stored.tapSoundsEnabled
        : DEFAULT_PREFERENCES.tapSoundsEnabled,
      ambientEnabled: typeof stored?.ambientEnabled === 'boolean'
        ? stored.ambientEnabled
        : DEFAULT_PREFERENCES.ambientEnabled,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

async function loadAudioPreferences() {
  try {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') return { ...DEFAULT_PREFERENCES };
      return parsePreferences(window.localStorage.getItem(WEB_AUDIO_PREFERENCES_KEY));
    }
    return parsePreferences(await AsyncStorage.getItem(NATIVE_AUDIO_PREFERENCES_KEY));
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

async function saveAudioPreferences(preferences) {
  const serialized = JSON.stringify(preferences);
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(WEB_AUDIO_PREFERENCES_KEY, serialized);
    return;
  }
  await AsyncStorage.setItem(NATIVE_AUDIO_PREFERENCES_KEY, serialized);
}

export function AudioProvider({ children }) {
  const tapPlayer = useAudioPlayer(TAP_CUE);
  const ambientPlayerRef = useRef(null);
  const [preferences, setPreferences] = useState(() => ({ ...DEFAULT_PREFERENCES }));
  const [preferencesReady, setPreferencesReady] = useState(false);
  const [audioSaveMessage, setAudioSaveMessage] = useState('');
  const preferencesRef = useRef(preferences);
  const preferencesChangedRef = useRef(false);
  const ambientWasStartedRef = useRef(false);
  preferencesRef.current = preferences;

  const getAmbientPlayer = useCallback(() => {
    if (!ambientPlayerRef.current) {
      const player = createAudioPlayer(AMBIENT_STUDY);
      player.loop = true;
      player.volume = 0.38;
      ambientPlayerRef.current = player;
    }
    return ambientPlayerRef.current;
  }, []);

  const startAmbient = useCallback(() => {
    if (!preferencesRef.current.ambientEnabled) return;
    try {
      const player = getAmbientPlayer();
      player.loop = true;
      player.volume = 0.38;
      ambientWasStartedRef.current = true;
      player.play();
    } catch {
      ambientWasStartedRef.current = false;
    }
  }, [getAmbientPlayer]);

  const pauseAmbient = useCallback(() => {
    try {
      ambientPlayerRef.current?.pause();
    } catch {
      // Audio may not be ready yet; the next explicit start can try again.
    }
  }, []);

  useEffect(() => {
    tapPlayer.volume = 0.55;
  }, [tapPlayer]);

  useEffect(() => () => {
    const player = ambientPlayerRef.current;
    if (!player) return;
    try {
      player.pause();
    } catch {
      // The player may already be stopped.
    }
    try {
      player.remove();
    } catch {
      // Releasing the optional player should not prevent the app from unmounting.
    }
    ambientPlayerRef.current = null;
  }, []);

  useEffect(() => {
    let active = true;
    loadAudioPreferences().then((loadedPreferences) => {
      if (!active) return;
      if (!preferencesChangedRef.current) {
        preferencesRef.current = loadedPreferences;
        setPreferences(loadedPreferences);
        // Web browsers require a user gesture before starting media. The first tap
        // below will start a previously enabled ambient track after that gesture.
        if (Platform.OS !== 'web' && loadedPreferences.ambientEnabled) {
          startAmbient();
        }
      }
      setPreferencesReady(true);
    });
    return () => {
      active = false;
    };
  }, [startAmbient]);

  useEffect(() => {
    if (!preferencesReady) return undefined;
    let active = true;
    saveAudioPreferences(preferences)
      .then(() => {
        if (active) setAudioSaveMessage('');
      })
      .catch(() => {
        if (active) {
          setAudioSaveMessage('Audio preferences changed for now, but could not be saved on this device.');
        }
      });
    return () => {
      active = false;
    };
  }, [preferences, preferencesReady]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof document === 'undefined') return undefined;
      const handleVisibilityChange = () => {
        if (document.visibilityState === 'hidden') {
          pauseAmbient();
        } else if (ambientWasStartedRef.current && preferencesRef.current.ambientEnabled) {
          startAmbient();
        }
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);
      return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
    }

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (ambientWasStartedRef.current && preferencesRef.current.ambientEnabled) startAmbient();
      } else {
        pauseAmbient();
      }
    });
    return () => subscription.remove();
  }, [pauseAmbient, startAmbient]);

  const updatePreference = useCallback((key, enabled) => {
    if (typeof enabled !== 'boolean') return;
    preferencesChangedRef.current = true;
    const nextPreferences = { ...preferencesRef.current, [key]: enabled };
    preferencesRef.current = nextPreferences;
    setPreferences(nextPreferences);
  }, []);

  const setTapSoundsEnabled = useCallback(
    (enabled) => updatePreference('tapSoundsEnabled', enabled),
    [updatePreference],
  );

  const setAmbientEnabled = useCallback((enabled) => {
    updatePreference('ambientEnabled', enabled);
    if (enabled) {
      // This runs from the settings switch's press handler, which unlocks web audio.
      startAmbient();
    } else {
      ambientWasStartedRef.current = false;
      pauseAmbient();
    }
  }, [pauseAmbient, startAmbient, updatePreference]);

  const handleThemedPress = useCallback(() => {
    if (preferencesRef.current.tapSoundsEnabled) {
      try {
        tapPlayer.volume = 0.55;
        if (tapPlayer.isLoaded && tapPlayer.currentTime > 0.02) {
          tapPlayer.seekTo(0).catch(() => {});
        }
        const playback = tapPlayer.play();
        // play() resolves a promise on web; a rejected one (interrupted audio,
        // blocked autoplay) is not a failed interaction.
        if (playback && typeof playback.catch === 'function') playback.catch(() => {});
      } catch {
        // A blocked or unavailable audio device must never block the interaction.
      }
    }
    if (preferencesRef.current.ambientEnabled && !ambientWasStartedRef.current) {
      startAmbient();
    }
  }, [startAmbient, tapPlayer]);

  const value = useMemo(() => ({
    tapSoundsEnabled: preferences.tapSoundsEnabled,
    ambientEnabled: preferences.ambientEnabled,
    audioSaveMessage,
    setTapSoundsEnabled,
    setAmbientEnabled,
    handleThemedPress,
  }), [
    audioSaveMessage,
    handleThemedPress,
    preferences.ambientEnabled,
    preferences.tapSoundsEnabled,
    setAmbientEnabled,
    setTapSoundsEnabled,
  ]);

  return <AudioContext.Provider value={value}>{children}</AudioContext.Provider>;
}

export function useAudio() {
  return useContext(AudioContext);
}
