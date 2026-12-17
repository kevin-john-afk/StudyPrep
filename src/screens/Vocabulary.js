import React, { useEffect, useState } from 'react';
import { Linking, StyleSheet } from 'react-native';
import {
  ThemedPressable as Pressable,
  ThemedScrollView as ScrollView,
  ThemedText as Text,
  ThemedView as View,
} from '../theme/ThemeRuntime';
import useResponsiveLayout from '../hooks/responsive';
import { controlSize, interaction, palette, radii } from '../theme/designTokens';
import Entrance from './Entrance';
import AppIcon from '../components/AppIcon';

// A small curated list keeps the daily word and the quiz topics predictable and appropriate for learners.
const CURATED_WORDS = [
  'curious',
  'resilient',
  'diligent',
  'vivid',
  'adapt',
  'observe',
  'generous',
  'abundant',
  'meticulous',
  'serene',
  'innovate',
  'eloquent',
  'fragile',
  'cautious',
  'versatile',
  'radiant',
];
const DICTIONARY_ENTRIES_API = 'https://freedictionaryapi.com/api/v1/entries/en/';
const DICTIONARY_API_HOME = 'https://freedictionaryapi.com/';
const DEFINITION_LICENSE_URL = 'https://creativecommons.org/licenses/by-sa/4.0/';

function shuffle(items) {
  const shuffledItems = [...items];
  // Fisher-Yates gives each ordering an equal chance without mutating the original list.
  for (let index = shuffledItems.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffledItems[index], shuffledItems[swapIndex]] = [
      shuffledItems[swapIndex],
      shuffledItems[index],
    ];
  }
  return shuffledItems;
}
function dailyWord() {
  const now = new Date();
  // Calendar dates are calculated in the user's local timezone, without DST-related hour offsets.
  const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
  return CURATED_WORDS[
    ((day % CURATED_WORDS.length) + CURATED_WORDS.length) % CURATED_WORDS.length
  ];
}
async function fetchDictionaryEntry(word, signal) {
  const response = await fetch(DICTIONARY_ENTRIES_API + encodeURIComponent(word), { signal });
  if (!response.ok) throw new Error('Dictionary request failed');
  const data = await response.json();
  for (const entry of data.entries || []) {
    const sense = (entry.senses || []).find(
      (item) => typeof item.definition === 'string' && item.definition.trim(),
    );
    if (sense)
      return {
        word,
        definition: sense.definition,
        partOfSpeech: entry.partOfSpeech || '',
        sourceUrl: `https://en.wiktionary.org/wiki/${encodeURIComponent(word)}`,
      };
  }
  throw new Error('No definition available');
}
function Action({ label, onPress, secondary = false, style, iconLeft, iconRight }) {
  const iconColor = secondary ? '#5523bf' : '#fff';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed, hovered, focused }) => [
        styles.button,
        secondary && styles.secondary,
        style,
        hovered && styles.controlHovered,
        focused && interaction.focus,
        pressed && interaction.pressed,
      ]}
    >
      {iconLeft || iconRight ? (
        <View style={styles.buttonContent}>
          {iconLeft ? <AppIcon name={iconLeft} size={16} color={iconColor} /> : null}
          <Text
            style={[
              styles.buttonText,
              secondary && styles.secondaryText,
              (iconLeft || iconRight) && styles.buttonTextWithIcon,
            ]}
          >
            {label}
          </Text>
          {iconRight ? <AppIcon name={iconRight} size={16} color={iconColor} /> : null}
        </View>
      ) : (
        <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{label}</Text>
      )}
    </Pressable>
  );
}
function ExternalLink({ label, url }) {
  return (
    <Text
      accessibilityRole="link"
      onPress={() => Linking.openURL(url).catch(() => {})}
      style={styles.link}
    >
      {label}
    </Text>
  );
}
function Credit({ entries = [] }) {
  return (
    <View style={styles.credit}>
      <Text style={styles.creditText}>
        Definitions from Wiktionary contributors via{' '}
        <ExternalLink label="Free Dictionary API" url={DICTIONARY_API_HOME} />. Licensed{' '}
        <ExternalLink label="CC BY-SA 4.0" url={DEFINITION_LICENSE_URL} />. Entries are selected and
        formatted for this activity.
      </Text>
      {entries.length > 0 && (
        <Text style={styles.creditText}>
          Source entries:{' '}
          {entries.map((entry, i) => (
            <Text key={entry.word}>
              {i > 0 ? ', ' : ''}
              <ExternalLink label={entry.word} url={entry.sourceUrl} />
            </Text>
          ))}
        </Text>
      )}
    </View>
  );
}

export default function Vocabulary({ onExit }) {
  const layout = useResponsiveLayout();
  const [page, setPage] = useState('menu');
  const [mode, setMode] = useState('quiz');
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedWord, setSelectedWord] = useState(null);
  const [answerChecked, setAnswerChecked] = useState(false);
  const [score, setScore] = useState(0);
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [wordOfTheDay, setWordOfTheDay] = useState(dailyWord);

  useEffect(() => {
    if (page !== 'daily' && page !== 'activity') return undefined;
    const controller = new AbortController();
    let active = true;
    const timeout = setTimeout(() => controller.abort(), 12000);
    async function loadDictionaryContent() {
      setLoading(true);
      setError('');
      setEntries([]);
      try {
        const requestedWords =
          page === 'daily' ? [wordOfTheDay] : shuffle(CURATED_WORDS).slice(0, 8);
        // Individual failures do not prevent a quiz when enough dictionary entries are available.
        const fetchedEntries = await Promise.all(
          requestedWords.map((word) =>
            fetchDictionaryEntry(word, controller.signal).catch(() => null),
          ),
        );
        const availableEntries = fetchedEntries.filter(Boolean);
        if (availableEntries.length < (page === 'daily' ? 1 : 4))
          throw new Error('Not enough definitions available');
        if (!active) return;
        setEntries(availableEntries);
        if (page === 'activity') {
          const generatedQuestions = shuffle(availableEntries)
            .slice(0, Math.min(5, availableEntries.length))
            .map((answer) => ({
              answer,
              options: shuffle([
                answer,
                ...shuffle(availableEntries.filter((entry) => entry.word !== answer.word)).slice(
                  0,
                  3,
                ),
              ]),
            }));
          setQuizQuestions(generatedQuestions);
        }
      } catch {
        if (active)
          setError('Could not load dictionary content. Check your connection and try again.');
      } finally {
        clearTimeout(timeout);
        if (active) setLoading(false);
      }
    }
    loadDictionaryContent();
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [page, retryAttempt, wordOfTheDay]);

  function startActivity(activityMode) {
    setMode(activityMode);
    setQuestionIndex(0);
    setScore(0);
    setSelectedWord(null);
    setAnswerChecked(false);
    setQuizQuestions([]);
    setPage('activity');
  }
  function startDaily() {
    setWordOfTheDay(dailyWord());
    setPage('daily');
  }
  function checkAnswer(word) {
    if (answerChecked || !quizQuestions[questionIndex]) return;
    setSelectedWord(word);
    if (word === quizQuestions[questionIndex].answer.word) setScore((value) => value + 1);
    setAnswerChecked(true);
  }
  function advanceQuestion() {
    if (questionIndex + 1 === quizQuestions.length) setPage('result');
    else {
      setQuestionIndex(questionIndex + 1);
      setSelectedWord(null);
      setAnswerChecked(false);
    }
  }
  function goBack() {
    if (page === 'menu') onExit();
    else {
      setError('');
      setPage('menu');
    }
  }
  const currentQuestion = quizQuestions[questionIndex];
  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingHorizontal: layout.pagePadding }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={goBack}
          hitSlop={4}
          style={({ pressed, hovered, focused }) => [
            styles.back,
            hovered && styles.controlHovered,
            focused && interaction.focus,
            pressed && interaction.pressed,
          ]}
        >
          <AppIcon name="chevron-left" size={22} color="#fff" />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.headerTitle}>
            {page === 'menu'
              ? 'Vocabulary'
              : page === 'daily'
                ? 'Word of the day'
                : mode === 'quiz'
                  ? 'Word quiz'
                  : 'Vocabulary test'}
          </Text>
          <Text style={styles.headerSubtitle}>English dictionary activities</Text>
        </View>
      </View>
      <Entrance key={page} fill>
        <ScrollView
          contentContainerStyle={[
            styles.body,
            { paddingHorizontal: layout.pagePadding, maxWidth: layout.contentMaxWidth },
          ]}
        >
          {page === 'menu' && (
            <>
              <Text style={styles.heading}>Explore words</Text>
              <Text style={styles.intro}>
                Learn a new word or test your knowledge with dictionary definitions.
              </Text>
              <View style={[styles.menu, layout.twoColumn && styles.menuWide]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Word of the day"
                  onPress={startDaily}
                  style={({ pressed, hovered, focused }) => [
                    styles.dailyFeature,
                    layout.twoColumn && styles.dailyFeatureWide,
                    hovered && styles.controlHovered,
                    focused && interaction.focus,
                    pressed && interaction.pressed,
                  ]}
                >
                  <View style={styles.dailyOrbit} pointerEvents="none" />
                  <View style={styles.dailyOrbitInner} pointerEvents="none" />
                  <View style={styles.dailyIcon}>
                    <AppIcon name="book-open-text" size={22} color="#155f69" />
                  </View>
                  <View style={styles.dailyCopy}>
                    <Text style={styles.dailyLabel}>WORD OF THE DAY</Text>
                    <Text style={styles.dailyTitle}>Discover today’s word</Text>
                  </View>
                  <View style={styles.dailyLinkRow}>
                    <Text style={styles.dailyLink}>View definition</Text>
                    <AppIcon name="arrow-up-right" size={15} color="#eefbfb" />
                  </View>
                </Pressable>
                <Action
                  secondary
                  iconLeft="circle-help"
                  label="Word quiz · choose the meaning"
                  onPress={() => startActivity('quiz')}
                  style={layout.twoColumn ? styles.menuActionWide : undefined}
                />
                <Action
                  secondary
                  iconLeft="book-open"
                  label="Vocabulary test · choose the word"
                  onPress={() => startActivity('test')}
                  style={layout.twoColumn ? styles.menuActionWide : undefined}
                />
              </View>
              <Text style={styles.note}>
                An internet connection is required. Words are selected from a small curated list,
                not from Merriam-Webster.
              </Text>
              <Credit />
            </>
          )}
          {(page === 'daily' || page === 'activity') && (
            <>
              {loading && (
                <Text accessibilityLiveRegion="polite" style={styles.intro}>
                  Loading dictionary content…
                </Text>
              )}
              {error ? (
                <>
                  <Text accessibilityRole="alert" style={styles.error}>
                    {error}
                  </Text>
                  <Action iconLeft="rotate-ccw" label="Try again" onPress={() => setRetryAttempt((value) => value + 1)} />
                </>
              ) : null}
              {!loading && !error && page === 'daily' && entries[0] && (
                <>
                  <Text style={styles.word}>{entries[0].word}</Text>
                  <Text style={styles.part}>{entries[0].partOfSpeech}</Text>
                  <View style={styles.card}>
                    <Text style={styles.cardLabel}>DEFINITION</Text>
                    <Text style={styles.definition}>{entries[0].definition}</Text>
                  </View>
                  <Text style={styles.note}>
                    Changes each local calendar day; repeats after {CURATED_WORDS.length} days.
                  </Text>
                  <Credit entries={entries} />
                </>
              )}
              {!loading && !error && page === 'activity' && currentQuestion && (
                <>
                  <Text style={styles.eyebrow}>
                    QUESTION {questionIndex + 1} OF {quizQuestions.length}
                  </Text>
                  <Text style={styles.question}>
                    {mode === 'quiz'
                      ? `What does “${currentQuestion.answer.word}” mean?`
                      : `Which word matches this definition?`}
                  </Text>
                  {mode === 'test' && (
                    <View style={styles.card}>
                      <Text style={styles.definition}>{currentQuestion.answer.definition}</Text>
                    </View>
                  )}
                  {currentQuestion.options.map((option) => (
                    <Pressable
                      key={option.word}
                      accessibilityRole="button"
                      accessibilityState={{
                        selected: selectedWord === option.word,
                        disabled: answerChecked,
                      }}
                      disabled={answerChecked}
                      onPress={() => checkAnswer(option.word)}
                      style={({ pressed, hovered, focused }) => [
                        styles.option,
                        selectedWord === option.word && !answerChecked && styles.optionSelected,
                        answerChecked && option.word === currentQuestion.answer.word && styles.optionCorrect,
                        answerChecked && selectedWord === option.word && selectedWord !== currentQuestion.answer.word && styles.optionIncorrect,
                        hovered && !answerChecked && styles.controlHovered,
                        focused && !answerChecked && interaction.focus,
                        pressed && !answerChecked && interaction.pressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.optionText,
                          answerChecked && option.word === currentQuestion.answer.word && styles.optionTextCorrect,
                          answerChecked && selectedWord === option.word && selectedWord !== currentQuestion.answer.word && styles.optionTextIncorrect,
                        ]}
                      >
                        {mode === 'quiz' ? option.definition : option.word}
                      </Text>
                    </Pressable>
                  ))}
                  {answerChecked ? (
                    <>
                      <Entrance>
                        <Text accessibilityLiveRegion="polite" style={styles.feedback}>
                          {selectedWord === currentQuestion.answer.word
                            ? 'Correct.'
                            : `Incorrect. The answer is ${mode === 'quiz' ? currentQuestion.answer.definition : currentQuestion.answer.word}.`}
                        </Text>
                      </Entrance>
                      <Action
                        iconRight="arrow-right"
                        label={
                          questionIndex + 1 === quizQuestions.length
                            ? 'See results'
                            : 'Next question'
                        }
                        onPress={advanceQuestion}
                      />
                    </>
                  ) : null}
                  <Credit
                    entries={mode === 'quiz' ? currentQuestion.options : [currentQuestion.answer]}
                  />
                </>
              )}
            </>
          )}
          {page === 'result' && (
            <>
              <Text style={styles.heading}>Test complete</Text>
              <View style={styles.score}>
                <Text style={styles.scoreNumber}>
                  {score} / {quizQuestions.length}
                </Text>
                <Text style={styles.note}>correct answers</Text>
              </View>
              <Action iconLeft="rotate-ccw" label="Try another" onPress={() => startActivity(mode)} />
              <View style={{ height: 10 }} />
              <Action secondary label="Back to vocabulary" onPress={() => setPage('menu')} />
              <Text style={styles.note}>
                Scores are not saved. Questions use a small curated word list.
              </Text>
              <Credit entries={entries} />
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
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 15,
  },
  back: {
    width: controlSize.minTap,
    height: controlSize.minTap,
    borderRadius: radii.pill,
    backgroundColor: '#7549e7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 27, lineHeight: 33, fontWeight: '800', color: '#fff', flexShrink: 1 },
  headerSubtitle: { fontSize: 13, lineHeight: 19, color: '#e2d7ff', marginTop: 6 },
  body: { padding: 25, paddingBottom: 45, width: '100%', alignSelf: 'center' },
  heading: { fontSize: 23, fontWeight: '800', color: '#26163e' },
  intro: { fontSize: 14, lineHeight: 21, color: '#685a79', marginTop: 8, marginBottom: 20 },
  menu: { gap: 10 },
  menuWide: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  menuActionWide: { width: '48.8%' },
  dailyFeature: {
    position: 'relative',
    minHeight: 185,
    overflow: 'hidden',
    borderRadius: 20,
    backgroundColor: '#1c6d78',
    padding: 20,
    shadowColor: '#1c636e',
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 4,
  },
  dailyFeatureWide: { width: '100%' },
  dailyOrbit: {
    position: 'absolute',
    width: 180,
    height: 180,
    top: -78,
    right: -48,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    borderRadius: 90,
  },
  dailyOrbitInner: {
    position: 'absolute',
    width: 120,
    height: 120,
    top: -48,
    right: -18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    borderRadius: 60,
  },
  dailyIcon: {
    width: 43,
    height: 43,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: '#b9dfe0',
  },
  dailyCopy: { marginTop: 19 },
  dailyLabel: { fontSize: 9, letterSpacing: 1.1, fontWeight: '800', color: '#b7dfe0' },
  dailyTitle: { fontSize: 23, fontWeight: '800', color: '#fff', marginTop: 7 },
  dailyLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 'auto',
    paddingTop: 15,
  },
  dailyLink: { fontSize: 11, fontWeight: '800', color: '#eefbfb' },
  button: {
    minHeight: controlSize.minButton,
    backgroundColor: palette.brand,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  buttonContent: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  buttonTextWithIcon: { flex: 1, flexShrink: 1 },
  buttonText: { color: '#fff', fontSize: 14, fontWeight: '800', textAlign: 'center' },
  secondary: { backgroundColor: palette.brandSoft },
  secondaryText: { color: '#5523bf' },
  controlHovered: { opacity: 0.94 },
  note: { fontSize: 12, lineHeight: 19, color: '#6d5f7b', marginTop: 18 },
  credit: { borderTopWidth: 1, borderTopColor: '#eee8f6', marginTop: 24, paddingTop: 14 },
  creditText: { fontSize: 12, lineHeight: 19, color: '#625572', marginBottom: 8 },
  link: { color: '#5420bd', textDecorationLine: 'underline' },
  eyebrow: {
    fontSize: 10,
    letterSpacing: 1,
    fontWeight: '800',
    color: '#715e8b',
    marginBottom: 12,
  },
  word: { fontSize: 34, fontWeight: '800', color: '#27163e' },
  part: { fontSize: 14, color: '#675775', marginTop: 5 },
  card: { backgroundColor: '#f3edfd', borderRadius: 17, padding: 20, marginVertical: 16 },
  cardLabel: {
    fontSize: 10,
    letterSpacing: 1,
    fontWeight: '800',
    color: '#7044bb',
    marginBottom: 10,
  },
  definition: { fontSize: 16, lineHeight: 24, color: '#342447' },
  question: { fontSize: 20, lineHeight: 28, fontWeight: '700', color: '#30203f', marginBottom: 20 },
  option: {
    borderWidth: 1,
    borderColor: '#ded4eb',
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
  },
  optionSelected: { borderColor: '#5b24d8', backgroundColor: '#f2ebff' },
  optionCorrect: { borderColor: '#65a783', backgroundColor: '#eff8f2' },
  optionIncorrect: { borderColor: '#d88888', backgroundColor: '#fff3f3' },
  optionText: { fontSize: 15, lineHeight: 22, color: '#342247' },
  optionTextCorrect: { color: '#216b49', fontWeight: '800' },
  optionTextIncorrect: { color: '#9b4444', fontWeight: '800' },
  feedback: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '700',
    color: '#5424b7',
    marginVertical: 15,
  },
  error: { color: '#a32242', fontSize: 14, lineHeight: 20, marginBottom: 15 },
  score: {
    backgroundColor: '#f1e9fd',
    borderRadius: 20,
    padding: 25,
    alignItems: 'center',
    marginVertical: 25,
  },
  scoreNumber: { fontSize: 40, fontWeight: '800', color: '#5921db' },
});
