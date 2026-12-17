import React, { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Easing, Linking, Platform, StyleSheet } from 'react-native';
import {
  ThemedAnimated as Animated,
  ThemedImage as Image,
  ThemedImageBackground as ImageBackground,
  ThemedPressable as Pressable,
  ThemedScrollView as ScrollView,
  ThemedText as Text,
  ThemedView as View,
} from '../theme/ThemeRuntime';
import useResponsiveLayout from '../hooks/responsive';
import AppIcon from '../components/AppIcon';
import { interaction, palette } from '../theme/designTokens';
import useReducedMotion from '../hooks/useReducedMotion';
import { DAILY_CHALLENGE_QUESTION_COUNT, getDailyChallengeQuestions } from '../data/dailyChallengeQuestions';

const topicIconColors = {
  math: '#40547e',
  words: '#9c4e75',
  general: '#25707a',
};

const NASA_APOD_ENDPOINT =
  'https://science.nasa.gov/wp-json/wp/v2/apod-basic?per_page=10';
const APOD_CACHE_KEY = '@studyprep/featured-apod-v1';
const offlineDiscovery = {
  title: 'Why does the sky appear blue?',
  explanation:
    'Blue light has shorter wavelengths and scatters more strongly through Earth’s atmosphere than red light.',
  date: '',
  credit: '',
  sourceUrl: '',
  imageUrl: '',
  alt: 'Blue sky with soft white clouds',
};

const dailyVocabulary = [
  {
    word: 'Abundant',
    partOfSpeech: 'adjective',
    definition: 'Present in more than enough quantity; plentiful.',
    example: 'After the rain, the garden produced an abundant crop of tomatoes.',
  },
  {
    word: 'Adapt',
    partOfSpeech: 'verb',
    definition: 'To change so you can meet new conditions or needs.',
    example: 'We had to adapt our plan when the bus arrived late.',
  },
  {
    word: 'Acknowledge',
    partOfSpeech: 'verb',
    definition: 'To recognize or accept that something is true or exists.',
    example: 'She acknowledged the mistake and corrected it right away.',
  },
  {
    word: 'Ambiguous',
    partOfSpeech: 'adjective',
    definition: 'Open to more than one possible meaning or interpretation.',
    example: 'The ambiguous directions left us unsure which road to take.',
  },
  {
    word: 'Apt',
    partOfSpeech: 'adjective',
    definition: 'Suitable or especially fitting for a particular situation.',
    example: '“A fresh start” was an apt description of the new school year.',
  },
  {
    word: 'Articulate',
    partOfSpeech: 'adjective',
    definition: 'Able to express ideas clearly and effectively.',
    example: 'He gave an articulate explanation of how the experiment worked.',
  },
  {
    word: 'Astute',
    partOfSpeech: 'adjective',
    definition: 'Quick to notice details and make sensible judgments.',
    example: 'Her astute observation helped the team find the missing clue.',
  },
  {
    word: 'Benevolent',
    partOfSpeech: 'adjective',
    definition: 'Kind and eager to help others or do good.',
    example: 'A benevolent neighbor brought meals to the family.',
  },
  {
    word: 'Candid',
    partOfSpeech: 'adjective',
    definition: 'Honest and direct, even when the truth is difficult.',
    example: 'The coach gave us candid feedback after the game.',
  },
  {
    word: 'Catalyst',
    partOfSpeech: 'noun',
    definition: 'A person or event that causes change or makes it happen faster.',
    example: 'That first science project was a catalyst for her interest in biology.',
  },
  {
    word: 'Coherent',
    partOfSpeech: 'adjective',
    definition: 'Clear, logical, and easy to follow.',
    example: 'He organized his notes into a coherent summary.',
  },
  {
    word: 'Compassion',
    partOfSpeech: 'noun',
    definition: 'Concern for someone who is struggling, along with a wish to help.',
    example: 'The class showed compassion by welcoming the new student.',
  },
  {
    word: 'Concise',
    partOfSpeech: 'adjective',
    definition: 'Brief but clear, with no unnecessary words.',
    example: 'Please write a concise answer in two or three sentences.',
  },
  {
    word: 'Considerate',
    partOfSpeech: 'adjective',
    definition: 'Thoughtful about how your actions affect other people.',
    example: 'It was considerate of Maya to save a seat for her friend.',
  },
  {
    word: 'Conspicuous',
    partOfSpeech: 'adjective',
    definition: 'Easy to notice or attract attention.',
    example: 'The bright yellow sign was conspicuous from across the street.',
  },
  {
    word: 'Credible',
    partOfSpeech: 'adjective',
    definition: 'Believable and supported by trustworthy information.',
    example: 'The report used credible sources for its facts.',
  },
  {
    word: 'Cultivate',
    partOfSpeech: 'verb',
    definition: 'To develop a skill, quality, or relationship through care and effort.',
    example: 'Reading widely can help cultivate curiosity.',
  },
  {
    word: 'Deduce',
    partOfSpeech: 'verb',
    definition: 'To reach a conclusion by using evidence and reasoning.',
    example: 'From the wet pavement, we deduced that it had rained.',
  },
  {
    word: 'Diligent',
    partOfSpeech: 'adjective',
    definition: 'Careful and steady in putting effort into a task.',
    example: 'Her diligent practice helped her learn the piano piece.',
  },
  {
    word: 'Diverse',
    partOfSpeech: 'adjective',
    definition: 'Made up of people or things with many different qualities.',
    example: 'The library has a diverse collection of stories from around the world.',
  },
  {
    word: 'Elusive',
    partOfSpeech: 'adjective',
    definition: 'Difficult to find, catch, or understand.',
    example: 'The answer seemed elusive until we checked the final clue.',
  },
  {
    word: 'Empathy',
    partOfSpeech: 'noun',
    definition: 'The ability to understand or share how another person feels.',
    example: 'Listening without interrupting is one way to show empathy.',
  },
  {
    word: 'Enhance',
    partOfSpeech: 'verb',
    definition: 'To improve or increase the quality of something.',
    example: 'A clear diagram can enhance a science presentation.',
  },
  {
    word: 'Equitable',
    partOfSpeech: 'adjective',
    definition: 'Fair and impartial, with people treated justly.',
    example: 'The teacher made an equitable plan so everyone had a turn.',
  },
  {
    word: 'Flourish',
    partOfSpeech: 'verb',
    definition: 'To grow, develop, or do very well.',
    example: 'With regular practice, the young musicians began to flourish.',
  },
  {
    word: 'Fortitude',
    partOfSpeech: 'noun',
    definition: 'Courage and strength when facing difficulty.',
    example: 'It took fortitude to keep trying after several setbacks.',
  },
  {
    word: 'Foster',
    partOfSpeech: 'verb',
    definition: 'To encourage the growth or development of something.',
    example: 'The club creates projects that foster teamwork.',
  },
  {
    word: 'Genuine',
    partOfSpeech: 'adjective',
    definition: 'Real, sincere, and not pretending to be something else.',
    example: 'Her genuine excitement made the celebration brighter.',
  },
  {
    word: 'Gratitude',
    partOfSpeech: 'noun',
    definition: 'A feeling of thankfulness for something or someone.',
    example: 'He expressed gratitude to the volunteers who cleaned the park.',
  },
  {
    word: 'Hypothesis',
    partOfSpeech: 'noun',
    definition: 'A possible explanation that can be tested through investigation.',
    example: 'Our hypothesis was that the plant would grow faster in sunlight.',
  },
  {
    word: 'Improvise',
    partOfSpeech: 'verb',
    definition: 'To create or perform something without preparation, using what is available.',
    example: 'When the recipe ran out of lemons, we improvised with calamansi.',
  },
  {
    word: 'Inquisitive',
    partOfSpeech: 'adjective',
    definition: 'Eager to learn, explore, and ask questions.',
    example: 'The inquisitive child asked how the moon changes shape.',
  },
  {
    word: 'Insight',
    partOfSpeech: 'noun',
    definition: 'A clear and deeper understanding of a situation or idea.',
    example: 'The class discussion gave me new insight into the poem.',
  },
  {
    word: 'Integrity',
    partOfSpeech: 'noun',
    definition: 'The quality of being honest and guided by strong principles.',
    example: 'Returning the lost wallet showed integrity.',
  },
  {
    word: 'Inevitable',
    partOfSpeech: 'adjective',
    definition: 'Certain to happen and not possible to avoid.',
    example: 'With dark clouds gathering, a rain shower seemed inevitable.',
  },
  {
    word: 'Keen',
    partOfSpeech: 'adjective',
    definition: 'Very interested in or enthusiastic about something.',
    example: 'Lina is keen to learn how to build a simple robot.',
  },
  {
    word: 'Lucid',
    partOfSpeech: 'adjective',
    definition: 'Clearly expressed or easy to understand.',
    example: 'The guide gave a lucid explanation of the tricky math problem.',
  },
  {
    word: 'Meticulous',
    partOfSpeech: 'adjective',
    definition: 'Extremely careful about details and accuracy.',
    example: 'He was meticulous when labeling each part of the model.',
  },
  {
    word: 'Nuance',
    partOfSpeech: 'noun',
    definition: 'A small difference in meaning, feeling, or appearance.',
    example: 'A careful reader can notice the nuance between the two words.',
  },
  {
    word: 'Observe',
    partOfSpeech: 'verb',
    definition: 'To watch carefully or notice something.',
    example: 'We observed how the shadow moved during the afternoon.',
  },
  {
    word: 'Optimistic',
    partOfSpeech: 'adjective',
    definition: 'Hopeful and confident that things can turn out well.',
    example: 'Even after the delay, the team stayed optimistic about finishing.',
  },
  {
    word: 'Perseverance',
    partOfSpeech: 'noun',
    definition: 'Continued effort, especially when something is difficult.',
    example: 'Her perseverance helped her finish the long-distance race.',
  },
  {
    word: 'Pragmatic',
    partOfSpeech: 'adjective',
    definition: 'Focused on practical actions and workable solutions.',
    example: 'A pragmatic solution was to share the equipment in shifts.',
  },
  {
    word: 'Reconcile',
    partOfSpeech: 'verb',
    definition: 'To restore a friendly relationship or bring different views into agreement.',
    example: 'The two friends talked calmly and reconciled after their argument.',
  },
  {
    word: 'Resilient',
    partOfSpeech: 'adjective',
    definition: 'Able to recover and keep going after difficulty.',
    example: 'The resilient seedlings grew again after the strong wind.',
  },
  {
    word: 'Resourceful',
    partOfSpeech: 'adjective',
    definition: 'Good at finding clever ways to solve problems.',
    example: 'The resourceful hikers used a map when their phone lost signal.',
  },
  {
    word: 'Sincere',
    partOfSpeech: 'adjective',
    definition: 'Honest and genuine in what you say or feel.',
    example: 'She offered a sincere apology for arriving late.',
  },
  {
    word: 'Significant',
    partOfSpeech: 'adjective',
    definition: 'Important enough to be noticed or have an effect.',
    example: 'Daily reading made a significant difference to his vocabulary.',
  },
  {
    word: 'Subtle',
    partOfSpeech: 'adjective',
    definition: 'Not obvious; delicate or difficult to notice.',
    example: 'There was a subtle change in the color of the evening sky.',
  },
  {
    word: 'Tenacious',
    partOfSpeech: 'adjective',
    definition: 'Very persistent and not willing to give up easily.',
    example: 'The tenacious learner tried several methods until one worked.',
  },
  {
    word: 'Tolerant',
    partOfSpeech: 'adjective',
    definition: 'Willing to respect people whose views or habits differ from yours.',
    example: 'A tolerant classroom makes room for different opinions.',
  },
  {
    word: 'Tranquil',
    partOfSpeech: 'adjective',
    definition: 'Calm, quiet, and peaceful.',
    example: 'We found a tranquil spot beside the garden pond.',
  },
  {
    word: 'Transform',
    partOfSpeech: 'verb',
    definition: 'To change something greatly in form, appearance, or character.',
    example: 'A coat of paint can transform an old wooden chair.',
  },
  {
    word: 'Unanimous',
    partOfSpeech: 'adjective',
    definition: 'Agreed to by every person in a group.',
    example: 'The class was unanimous in choosing the museum for its trip.',
  },
  {
    word: 'Validate',
    partOfSpeech: 'verb',
    definition: 'To confirm that something is correct, sound, or reasonable.',
    example: 'We repeated the test to validate our results.',
  },
  {
    word: 'Versatile',
    partOfSpeech: 'adjective',
    definition: 'Able to do many things well or adapt to different uses.',
    example: 'A notebook is a versatile tool for lists, sketches, and ideas.',
  },
  {
    word: 'Vital',
    partOfSpeech: 'adjective',
    definition: 'Essential or extremely important.',
    example: 'Clean water is vital for people, plants, and animals.',
  },
  {
    word: 'Wary',
    partOfSpeech: 'adjective',
    definition: 'Careful because something may be risky or unsafe.',
    example: 'The hikers were wary of the slippery path after the rain.',
  },
  {
    word: 'Wholesome',
    partOfSpeech: 'adjective',
    definition: 'Good for health or well-being; positive and nourishing.',
    example: 'The story offered a wholesome message about helping neighbors.',
  },
  {
    word: 'Zenith',
    partOfSpeech: 'noun',
    definition: 'The highest point or greatest level of something.',
    example: 'The climbers reached the zenith of the hill just before sunset.',
  },
];

function getLocalDayOfYear(date = new Date()) {
  const today = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const firstDay = Date.UTC(date.getFullYear(), 0, 1);
  return Math.floor((today - firstDay) / 86_400_000);
}

function getWordOfTheDay(date = new Date()) {
  return dailyVocabulary[getLocalDayOfYear(date) % dailyVocabulary.length];
}

function getLocalDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function decodeHtmlEntities(value) {
  const namedEntities = {
    amp: '&',
    apos: "'",
    gt: '>',
    hellip: '…',
    ldquo: '“',
    lsquo: '‘',
    mdash: '—',
    nbsp: ' ',
    ndash: '–',
    quot: '"',
    rdquo: '”',
    rsquo: '’',
    lt: '<',
  };
  return String(value || '')
    .replace(/&#x([\da-f]+);/gi, (_, code) => {
      try {
        return String.fromCodePoint(Number.parseInt(code, 16));
      } catch {
        return '';
      }
    })
    .replace(/&#(\d+);/g, (_, code) => {
      try {
        return String.fromCodePoint(Number.parseInt(code, 10));
      } catch {
        return '';
      }
    })
    .replace(/&([a-z]+);/gi, (entity, name) => namedEntities[name.toLowerCase()] || entity);
}

function htmlToPlainText(value) {
  return decodeHtmlEntities(
    String(value || '')
      .replace(/<!--([\s\S]*?)-->/g, ' ')
      .replace(/<br\s*\/?\s*>/gi, ' ')
      .replace(/<\/(?:p|div|li|h[1-6])\s*>/gi, ' ')
      .replace(/<[^>]*>/g, ' '),
  )
    .replace(/\bExplanation:\s*/i, '')
    .replace(/\bTomorrow['’]s picture:\s*.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isHttpsUrl(value) {
  return typeof value === 'string' && /^https:\/\/[^\s]+$/i.test(value);
}

function normalizeApodItem(item) {
  if (!item || typeof item !== 'object') return null;
  const title = htmlToPlainText(item.title);
  const explanation = htmlToPlainText(item.explanation);
  const date = typeof item.date === 'string' ? item.date : '';
  const sourceUrl = isHttpsUrl(item.permalink)
    ? item.permalink
    : isHttpsUrl(item.url)
      ? item.url
      : '';
  if (
    !title ||
    !explanation ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !sourceUrl
  ) {
    return null;
  }
  const copyright = htmlToPlainText(item.copyright);
  const credit = htmlToPlainText(item.credit || item.copyright);
  const imageUrl =
    item.media_type === 'image' && isHttpsUrl(item.hdurl)
      ? item.hdurl
      : '';
  return {
    title,
    explanation,
    date,
    credit,
    sourceUrl,
    imageUrl,
    alt: htmlToPlainText(item.alt) || `${title} astronomy image`,
  };
}

function parseApodCache(raw) {
  if (!raw) return null;
  try {
    const cached = JSON.parse(raw);
    const item = cached?.discovery;
    if (
      typeof cached?.requestedFor !== 'string' ||
      !item ||
      typeof item.title !== 'string' ||
      typeof item.explanation !== 'string' ||
      typeof item.date !== 'string' ||
      typeof item.sourceUrl !== 'string'
    ) {
      return null;
    }
    return cached;
  } catch {
    return null;
  }
}

function getExplanationPreview(text, expanded) {
  if (expanded || text.length <= 190) return text;
  const shortText = text.slice(0, 190);
  const lastSpace = shortText.lastIndexOf(' ');
  return `${shortText.slice(0, lastSpace > 130 ? lastSpace : shortText.length).trim()}…`;
}

function PressableStyle({ pressed, hovered, focused }, base, extra = []) {
  return [base, ...extra, hovered && styles.hovered, focused && styles.focused, pressed && styles.pressed];
}

function ProfileGlyph({ picture }) {
  return (
    <View
      style={picture && styles.accountAvatar}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {picture ? (
        <Image source={{ uri: picture }} style={styles.accountAvatarImage} />
      ) : (
        <AppIcon name="user-round" size={20} color="#fff" />
      )}
    </View>
  );
}

function MotionView({ children, delay = 0, style }) {
  const reduceMotion = useReducedMotion();
  const progress = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    progress.stopAnimation();
    if (reduceMotion) {
      progress.setValue(1);
      return undefined;
    }
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      delay,
      duration: 360,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [delay, progress, reduceMotion]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [14, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

function RecentlyOpenedFeature({ unit, onPress, compact = false, short = false }) {
  const isMath = unit?.id === 'elementary-mathematics';
  return (
    <>
      <View
        style={[
          styles.sectionHeading,
          compact && styles.sectionHeadingFit,
          short && styles.sectionHeadingFitShort,
        ]}
      >
        <Text
          style={[
            styles.sectionTitle,
            compact && styles.sectionTitleFit,
            short && styles.sectionTitleFitShort,
          ]}
        >
          Recently opened
        </Text>
        <Text style={[styles.dailyBadge, compact && styles.dailyBadgeFit]}>
          {isMath ? 'MATHEMATICS' : 'CONTINUE'}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Continue studying ${unit.title}, recently opened`}
        onPress={onPress}
        style={({ pressed, hovered, focused }) =>
          PressableStyle(
            { pressed, hovered, focused },
            styles.recentFeatureCard,
            compact
              ? [styles.recentFeatureCardFit, short && styles.recentFeatureCardFitShort]
              : [],
          )
        }
      >
        <View style={styles.recentFeatureOrbit} pointerEvents="none" />
        <View
          style={[
            styles.recentFeatureHeader,
            compact && styles.recentFeatureHeaderFit,
          ]}
        >
          <View
            style={[
              styles.recentFeatureIcon,
              compact && styles.recentFeatureIconFit,
              short && styles.recentFeatureIconFitShort,
            ]}
          >
            <AppIcon
              name={isMath ? 'calculator' : 'book-open-text'}
              size={compact ? 16 : 19}
              color="#fff"
            />
          </View>
          <Text
            style={[
              styles.recentFeatureEyebrow,
              compact && styles.recentFeatureEyebrowFit,
            ]}
          >
            PICK UP WHERE YOU LEFT OFF
          </Text>
        </View>
        <Text
          numberOfLines={short ? 1 : 2}
          style={[
            styles.recentFeatureTitle,
            compact && styles.recentFeatureTitleFit,
            short && styles.recentFeatureTitleFitShort,
          ]}
        >
          {unit.title}
        </Text>
        <Text
          numberOfLines={1}
          style={[
            styles.recentFeatureDetail,
            compact && styles.recentFeatureDetailFit,
          ]}
        >
          {unit.tag} · {unit.group}
        </Text>
        <View
          style={[
            styles.recentFeatureAction,
            compact && styles.recentFeatureActionFit,
            short && styles.recentFeatureActionFitShort,
          ]}
        >
          <Text
            style={[
              styles.recentFeatureActionText,
              compact && styles.recentFeatureActionTextFit,
            ]}
          >
            Continue learning
          </Text>
          <AppIcon name="arrow-right" size={compact ? 13 : 15} color="#fff" />
        </View>
      </Pressable>
    </>
  );
}

function AnimatedProgress({ value }) {
  const reduceMotion = useReducedMotion();
  const progress = useRef(new Animated.Value(value)).current;
  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(value);
      return undefined;
    }
    const animation = Animated.timing(progress, {
      toValue: value,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, reduceMotion, value]);
  return (
    <Animated.View
      style={[
        styles.quizProgressFill,
        {
          width: progress.interpolate({
            inputRange: [0, 1],
            outputRange: ['0%', '100%'],
          }),
        },
      ]}
    />
  );
}

function AnimatedTabIcon({ selected, style, children }) {
  const reduceMotion = useReducedMotion();
  const progress = useRef(new Animated.Value(selected ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) {
      progress.setValue(selected ? 1 : 0);
      return undefined;
    }
    Animated.spring(progress, {
      toValue: selected ? 1 : 0,
      damping: 14,
      stiffness: 220,
      mass: 0.7,
      useNativeDriver: true,
    }).start();
  }, [progress, reduceMotion, selected]);
  return (
    <Animated.View
      style={[
        style,
        {
          transform: [
            { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -2] }) },
            { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

// The feed occasionally stalls on mobile networks, so allow a generous
// timeout and one silent retry with a cache-busting query before giving up.
const APOD_REQUEST_TIMEOUT_MS = 12000;

async function requestApodFeed(attempt = 0) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), APOD_REQUEST_TIMEOUT_MS);
  try {
    const endpoint = apodFeedEndpoint(attempt);
    const response = await fetch(endpoint, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`NASA APOD request failed (${response.status})`);
    return await response.json();
  } catch (error) {
    if (attempt === 0) return requestApodFeed(1);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function apodFeedEndpoint(attempt) {
  if (attempt === 0) return NASA_APOD_ENDPOINT;
  const separator = NASA_APOD_ENDPOINT.includes('?') ? '&' : '?';
  return `${NASA_APOD_ENDPOINT}${separator}orderby=date&order=desc&_=${Date.now()}`;
}

export function HomeDashboard({
  profilePicture,
  recentUnit,
  onOpenRecentUnit,
  onDaily,
  onVocabulary,
  onMath,
  onLearn,
  onProfile,
}) {
  const layout = useResponsiveLayout();
  const homeSplitLayout = layout.width >= 720 && layout.fontScale < 1.3;
  const compactDashboard =
    Platform.OS === 'web' &&
    layout.fontScale < 1.2 &&
    (layout.width < 720 || (layout.height < 780 && !layout.desktop));
  const shortDashboard = compactDashboard && layout.height < 720;
  const [wordDate, setWordDate] = useState(() => new Date());
  const [revealed, setRevealed] = useState(false);
  const [featuredDiscovery, setFeaturedDiscovery] = useState(null);
  const [discoveryLoading, setDiscoveryLoading] = useState(true);
  const [discoveryCheckedAt, setDiscoveryCheckedAt] = useState(null);
  const [discoveryRefreshTick, setDiscoveryRefreshTick] = useState(0);
  const [discoveryImageFailed, setDiscoveryImageFailed] = useState(false);
  const [textActionFocusVisible, setTextActionFocusVisible] = useState(false);
  const textActionRef = useRef(null);

  useEffect(() => {
    let timer;
    let active = true;

    function scheduleNextLocalDay() {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
      );
      const delay = Math.max(1000, nextMidnight.getTime() - now.getTime() + 250);
      timer = setTimeout(() => {
        if (!active) return;
        setWordDate(new Date());
        scheduleNextLocalDay();
      }, delay);
    }

    scheduleNextLocalDay();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, []);

  // NASA publishes on US time, and an installed app can stay open for days.
  // Refresh when the app comes back to the foreground or the network returns so
  // the featured discovery is never frozen on an old date.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    function requestDiscoveryRefresh() {
      setDiscoveryRefreshTick((tick) => tick + 1);
    }
    function handleVisibilityChange() {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        requestDiscoveryRefresh();
      }
    }
    window.addEventListener('online', requestDiscoveryRefresh);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    return () => {
      window.removeEventListener('online', requestDiscoveryRefresh);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, []);

  useEffect(() => {
    if (recentUnit) return undefined;
    let active = true;

    async function loadFeaturedDiscovery() {
      const requestedFor = getLocalDateKey();
      let cached = null;
      try {
        cached = parseApodCache(await AsyncStorage.getItem(APOD_CACHE_KEY));
        // The cache exists to paint instantly, never to end the load: a cached
        // entry can be last week's picture, so it is always re-validated
        // against the feed before the card settles.
        if (cached?.discovery && active) {
          setFeaturedDiscovery(cached.discovery);
          setDiscoveryCheckedAt(
            typeof cached.checkedAt === 'number' ? cached.checkedAt : null,
          );
          setDiscoveryImageFailed(false);
          setRevealed(false);
        }
      } catch {
        cached = null;
      }

      try {
        const payload = await requestApodFeed();
        const availableItems = Array.isArray(payload)
          ? payload.map(normalizeApodItem).filter(Boolean)
          : [normalizeApodItem(payload)].filter(Boolean);
        const item = availableItems
          .filter((candidate) => candidate.date <= requestedFor)
          .sort((first, second) => second.date.localeCompare(first.date))[0];
        if (!item) throw new Error('NASA APOD response had no current discovery');

        try {
          await AsyncStorage.setItem(
            APOD_CACHE_KEY,
            JSON.stringify({ requestedFor, checkedAt: Date.now(), discovery: item }),
          );
        } catch {
          // Continue with the live response even when local storage is unavailable.
        }

        if (!active) return;
        setFeaturedDiscovery(item);
        setDiscoveryCheckedAt(Date.now());
        setDiscoveryImageFailed(false);
        setRevealed(false);
      } catch {
        if (!active) return;
        // Keep the cached picture (or the offline sample) rather than blanking
        // the card; the next foreground or reconnect retries silently.
        if (cached?.discovery) {
          setFeaturedDiscovery(cached.discovery);
        } else {
          setFeaturedDiscovery(null);
        }
      } finally {
        if (active) setDiscoveryLoading(false);
      }
    }

    loadFeaturedDiscovery();
    return () => {
      active = false;
    };
  }, [recentUnit?.id, wordDate, discoveryRefreshTick]);

  const displayDiscovery = featuredDiscovery || offlineDiscovery;
  const isLoadingDiscovery = discoveryLoading && !featuredDiscovery;
  const isOfflineSample = !featuredDiscovery && !isLoadingDiscovery;
  const discoveryImageUrl =
    featuredDiscovery?.imageUrl && !discoveryImageFailed
      ? featuredDiscovery.imageUrl
      : null;
  const discoveryImageSource = discoveryImageUrl
    ? { uri: discoveryImageUrl }
    : require('../../assets/featured-sky.jpg');
  const discoveryImageAlt = discoveryImageUrl
    ? featuredDiscovery.alt
    : offlineDiscovery.alt;
  const localDateKey = getLocalDateKey(wordDate);
  const discoveryIsToday = featuredDiscovery?.date === localDateKey;
  const discoveryMeta = featuredDiscovery
    ? `NASA APOD · ${featuredDiscovery.date}`
    : isLoadingDiscovery
      ? 'NASA APOD · UPDATING'
      : 'OFFLINE SAMPLE · NOT LIVE';
  const discoveryCheckedLabel = discoveryCheckedAt
    ? `Checked ${new Date(discoveryCheckedAt).toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
      })}${getLocalDateKey(new Date(discoveryCheckedAt)) === localDateKey ? ' today' : ''}`
    : '';
  const discoveryTitle = isLoadingDiscovery
    ? 'Finding today’s discovery…'
    : displayDiscovery.title;
  const discoveryExplanation = isLoadingDiscovery
    ? 'Loading the latest Astronomy Picture of the Day.'
    : displayDiscovery.explanation;
  const discoveryBadge = featuredDiscovery ? 'ASTRONOMY' : 'SCIENCE';
  const discoveryPreview = getExplanationPreview(discoveryExplanation, revealed);
  function toggleDiscovery() {
    setRevealed((value) => !value);
    const element = textActionRef.current;
    if (typeof element?.matches !== 'function' || typeof element?.blur !== 'function') return;
    try {
      if (!element.matches(':focus-visible')) {
        element.blur();
        setTextActionFocusVisible(false);
      }
    } catch {
      // Keep keyboard focus visible if the browser does not support :focus-visible.
    }
  }
  const now = new Date();
  const wordOfTheDay = getWordOfTheDay(wordDate);
  const wordDateLabel = new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
  }).format(wordDate).toUpperCase();
  const dateLabel = new Intl.DateTimeFormat('en', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(now);
  const greeting =
    now.getHours() < 12
      ? 'Good morning.'
      : now.getHours() < 18
        ? 'Good afternoon.'
        : 'Good evening.';

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.homePage,
        {
          paddingHorizontal: layout.pagePadding,
          paddingTop: compactDashboard ? (shortDashboard ? 4 : 12) : 24,
          paddingBottom: compactDashboard ? (shortDashboard ? 78 : 84) : 116,
          maxWidth: layout.contentMaxWidth,
        },
      ]}
    >
      <MotionView>
        <View
          style={[
            styles.homeHeader,
            compactDashboard && styles.homeHeaderFit,
            shortDashboard && styles.homeHeaderFitShort,
          ]}
        >
          <View style={[styles.homeGreeting, compactDashboard && styles.homeGreetingFit]}>
            <Text
              numberOfLines={1}
              style={[styles.eyebrow, compactDashboard && styles.eyebrowFit]}
            >
              {dateLabel}
            </Text>
            <Text style={[styles.homeTitle, compactDashboard && styles.homeTitleFit]}>
              {greeting}
            </Text>
          </View>
          <View style={styles.homeHeaderActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open profile"
              onPress={onProfile}
              style={({ pressed, hovered, focused }) =>
                PressableStyle({ pressed, hovered, focused }, styles.accountButton)
              }
            >
              <ProfileGlyph picture={profilePicture} />
            </Pressable>
          </View>
        </View>
      </MotionView>

      <View
        style={[
          styles.homeColumns,
          homeSplitLayout && styles.homeColumnsWide,
          compactDashboard &&
            (homeSplitLayout ? styles.homeColumnsWideFit : styles.homeColumnsFit),
        ]}
      >
        <View style={[styles.homeColumn, homeSplitLayout && styles.homePrimary]}>
          <MotionView delay={55}>
            <View
              accessible
              accessibilityLabel={`Word of the day for ${wordDateLabel}: ${wordOfTheDay.word}, ${wordOfTheDay.partOfSpeech}. Definition: ${wordOfTheDay.definition} Example: ${wordOfTheDay.example}`}
              style={[
                styles.wordCard,
                compactDashboard && styles.wordCardFit,
                shortDashboard && styles.wordCardFitShort,
              ]}
            >
              <Text
                style={[
                  styles.wordEyebrow,
                  compactDashboard && styles.wordEyebrowFit,
                  shortDashboard && styles.wordEyebrowFitShort,
                ]}
              >
                WORD OF THE DAY · {wordDateLabel}
              </Text>
              <View style={styles.wordTitleRow}>
                <Text
                  style={[
                    styles.wordTitle,
                    compactDashboard && styles.wordTitleFit,
                  ]}
                >
                  {wordOfTheDay.word}
                </Text>
                <Text
                  style={[
                    styles.wordPartOfSpeech,
                    compactDashboard && styles.wordPartOfSpeechFit,
                  ]}
                >
                  {wordOfTheDay.partOfSpeech}
                </Text>
              </View>
              <Text
                numberOfLines={shortDashboard ? 1 : compactDashboard ? 2 : undefined}
                style={[
                  styles.wordDefinition,
                  compactDashboard && styles.wordDefinitionFit,
                  shortDashboard && styles.wordDefinitionFitShort,
                ]}
              >
                {wordOfTheDay.definition}
              </Text>
              {!shortDashboard ? (
                <View
                  style={[
                    styles.wordExampleBlock,
                    compactDashboard && styles.wordExampleBlockFit,
                  ]}
                >
                  <Text
                    style={[
                      styles.wordExampleLabel,
                      compactDashboard && styles.wordExampleLabelFit,
                    ]}
                  >
                    IN A SENTENCE
                  </Text>
                  <Text
                    numberOfLines={compactDashboard ? 1 : undefined}
                    style={[
                      styles.wordExample,
                      compactDashboard && styles.wordExampleFit,
                    ]}
                  >
                    “{wordOfTheDay.example}”
                  </Text>
                </View>
              ) : null}
              <View style={styles.wordOrbit} pointerEvents="none" />
            </View>
          </MotionView>

          <MotionView delay={110}>
            {recentUnit ? (
              <RecentlyOpenedFeature
                unit={recentUnit}
                onPress={onOpenRecentUnit}
                compact={compactDashboard}
                short={shortDashboard}
              />
            ) : (
              <>
                <View
                  style={[
                    styles.sectionHeading,
                    compactDashboard && styles.sectionHeadingFit,
                    shortDashboard && styles.sectionHeadingFitShort,
                  ]}
                >
                  <Text
                    style={[
                      styles.sectionTitle,
                      compactDashboard && styles.sectionTitleFit,
                      shortDashboard && styles.sectionTitleFitShort,
                    ]}
                  >
                    Featured discovery
                  </Text>
                  <Text style={[styles.dailyBadge, compactDashboard && styles.dailyBadgeFit]}>
                    {discoveryBadge}
                  </Text>
                </View>
                <View
                  style={[
                    styles.dailyCard,
                    compactDashboard && styles.dailyCardFit,
                    revealed && styles.dailyCardRevealed,
                  ]}
                >
                  <ImageBackground
                    source={discoveryImageSource}
                    resizeMode="cover"
                    style={[
                      styles.dailyArt,
                      layout.desktop && styles.dailyArtDesktop,
                      compactDashboard && styles.dailyArtFit,
                      shortDashboard && styles.dailyArtFitShort,
                    ]}
                    accessibilityRole="image"
                    accessibilityLabel={discoveryImageAlt}
                    onError={discoveryImageUrl ? () => setDiscoveryImageFailed(true) : undefined}
                  />
                  <View
                    style={[
                      styles.dailyCopy,
                      compactDashboard && styles.dailyCopyFit,
                      shortDashboard && styles.dailyCopyFitShort,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dailyMeta,
                        compactDashboard && styles.dailyMetaFit,
                      ]}
                    >
                      {discoveryMeta}
                    </Text>
                    {featuredDiscovery && !discoveryIsToday ? (
                      <View style={styles.dailyRefreshRow}>
                        <Text style={styles.dailyRefreshNote}>
                          NASA adds a new picture in the afternoon, Philippine
                          time.
                          {discoveryCheckedLabel ? ` ${discoveryCheckedLabel}.` : ''}
                        </Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Check again for today's featured discovery"
                          onPress={() => setDiscoveryRefreshTick((tick) => tick + 1)}
                          style={({ pressed, hovered, focused }) =>
                            PressableStyle(
                              { pressed, hovered, focused },
                              styles.dailyRefreshButton,
                            )
                          }
                        >
                          <Text style={styles.dailyRefreshButtonText}>Check again</Text>
                        </Pressable>
                      </View>
                    ) : null}
                    <Text
                      numberOfLines={compactDashboard ? 1 : undefined}
                      style={[
                        styles.dailyTitle,
                        compactDashboard && styles.dailyTitleFit,
                      ]}
                    >
                      {discoveryTitle}
                    </Text>
                    <Text
                      numberOfLines={
                        compactDashboard && !revealed
                          ? shortDashboard
                            ? 1
                            : 2
                          : undefined
                      }
                      style={[
                        styles.dailyBody,
                        compactDashboard && styles.dailyBodyFit,
                        shortDashboard && styles.dailyBodyFitShort,
                      ]}
                    >
                      {discoveryPreview}
                    </Text>
                    {!isLoadingDiscovery ? (
                      <Pressable
                        ref={textActionRef}
                        accessibilityRole="button"
                        accessibilityState={{ expanded: revealed }}
                        onFocus={() => {
                          const element = textActionRef.current;
                          if (typeof element?.matches === 'function') {
                            try {
                              setTextActionFocusVisible(element.matches(':focus-visible'));
                            } catch {
                              setTextActionFocusVisible(true);
                            }
                          } else {
                            setTextActionFocusVisible(true);
                          }
                        }}
                        onBlur={() => setTextActionFocusVisible(false)}
                        onPress={toggleDiscovery}
                        style={({ pressed, hovered, focused }) => [
                          styles.textAction,
                          compactDashboard && styles.textActionFit,
                          shortDashboard && styles.textActionFitShort,
                          hovered && styles.hovered,
                          focused && textActionFocusVisible && styles.focused,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.textActionLabel,
                            compactDashboard && styles.textActionLabelFit,
                          ]}
                        >
                          {featuredDiscovery
                            ? revealed
                              ? 'Show less'
                              : 'Read the explanation'
                            : revealed
                              ? 'Hide sample answer'
                              : 'Reveal sample answer'}
                        </Text>
                        <AppIcon
                          name="arrow-right"
                          size={compactDashboard ? 13 : 15}
                          color="#5d38bd"
                        />
                      </Pressable>
                    ) : null}
                    {featuredDiscovery ? (
                      <View
                        style={[
                          styles.dailySourceRow,
                          compactDashboard && styles.dailySourceRowFit,
                        ]}
                      >
                        <Text
                          numberOfLines={compactDashboard ? 1 : 2}
                          style={[
                            styles.dailyCredit,
                            compactDashboard && styles.dailyCreditFit,
                          ]}
                        >
                          {featuredDiscovery.credit
                            ? `APOD credit: ${featuredDiscovery.credit}`
                            : 'Source: NASA Astronomy Picture of the Day'}
                        </Text>
                        <Pressable
                          accessibilityRole="link"
                          accessibilityLabel="Open the NASA Astronomy Picture of the Day source"
                          onPress={() => Linking.openURL(featuredDiscovery.sourceUrl).catch(() => {})}
                          style={({ pressed, hovered, focused }) => [
                            styles.dailySourceAction,
                            compactDashboard && styles.dailySourceActionFit,
                            hovered && styles.hovered,
                            focused && styles.focused,
                            pressed && styles.pressed,
                          ]}
                        >
                          <View style={styles.dailySourceActionContent}>
                            <Text style={styles.dailySourceLabel}>NASA</Text>
                            <AppIcon name="arrow-up-right" size={12} color="#5d38bd" />
                          </View>
                        </Pressable>
                      </View>
                    ) : isOfflineSample ? (
                      <Text
                        numberOfLines={compactDashboard ? 1 : undefined}
                        style={[
                          styles.dailyCredit,
                          compactDashboard && styles.dailyCreditFit,
                        ]}
                      >
                        NASA feed unavailable · showing offline sample
                      </Text>
                    ) : null}
                  </View>
                </View>
              </>
            )}
          </MotionView>
        </View>

        <View
          style={[
            styles.homeColumn,
            homeSplitLayout && styles.homeSecondary,
            compactDashboard && homeSplitLayout && styles.homeSecondaryFit,
          ]}
        >
          <MotionView delay={homeSplitLayout ? 55 : 165}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Start the five-question Daily Challenge; it changes every day"
              onPress={onDaily}
              style={({ pressed, hovered, focused }) =>
                PressableStyle(
                  { pressed, hovered, focused },
                  styles.challengeCard,
                  compactDashboard
                    ? [styles.challengeCardFit, shortDashboard && styles.challengeCardFitShort]
                    : [],
                )
              }
            >
              <View
                style={[
                  styles.challengeIcon,
                  compactDashboard && styles.challengeIconFit,
                  shortDashboard && styles.challengeIconFitShort,
                ]}
              >
                <AppIcon name="list-checks" size={compactDashboard ? 17 : 20} color="#a14e78" />
              </View>
              <View style={styles.challengeCopy}>
                <Text
                  style={[
                    styles.challengeLabel,
                    compactDashboard && styles.challengeLabelFit,
                  ]}
                >
                  DAILY CHALLENGE
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.challengeTitle,
                    compactDashboard && styles.challengeTitleFit,
                  ]}
                >
                  Five questions. Two minutes.
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.challengeDescription,
                    compactDashboard && styles.challengeDescriptionFit,
                  ]}
                >
                  A fresh set every day
                </Text>
              </View>
              <View style={styles.challengeAction}>
                <Text style={styles.challengeActionText}>Start</Text>
                <AppIcon name="arrow-right" size={14} color="#5d38bd" />
              </View>
            </Pressable>
          </MotionView>

          <MotionView delay={homeSplitLayout ? 110 : 220}>
            <View
              style={[
                styles.sectionHeading,
                styles.topicHeading,
                compactDashboard && styles.sectionHeadingFit,
                shortDashboard && styles.sectionHeadingFitShort,
              ]}
            >
              <Text
                style={[
                  styles.sectionTitle,
                  compactDashboard && styles.sectionTitleFit,
                  shortDashboard && styles.sectionTitleFitShort,
                ]}
              >
                Explore by topic
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={onLearn}
                style={({ pressed, hovered, focused }) =>
                  PressableStyle(
                    { pressed, hovered, focused },
                    styles.seeAllButton,
                    compactDashboard ? [styles.seeAllButtonFit] : [],
                  )
                }
              >
                <Text style={styles.seeAllText}>See all</Text>
              </Pressable>
            </View>
            <View
              style={[
                styles.topicRow,
                compactDashboard && styles.topicRowFit,
              ]}
            >
              <TopicButton icon="calculator" kind="math" title="Math" subtitle="Grades 1–6" onPress={onMath} compact={compactDashboard} short={shortDashboard} />
              <TopicButton icon="book-open-text" kind="words" title="Words" subtitle="Daily quiz" onPress={onVocabulary} compact={compactDashboard} short={shortDashboard} />
              <TopicButton icon="lightbulb" kind="general" title="General" subtitle="5 units" onPress={onLearn} compact={compactDashboard} short={shortDashboard} />
            </View>
          </MotionView>

          {!compactDashboard ? (
            <MotionView delay={homeSplitLayout ? 165 : 275}>
              <View style={styles.homeNote}>
                <AppIcon name="book-open" size={18} color="#7957bc" />
                <View style={styles.homeNoteCopy}>
                  <Text style={styles.homeNoteTitle}>Your pace, your path</Text>
                  <Text style={styles.homeNoteText}>
                    Explore lessons or create study materials whenever you’re ready.
                  </Text>
                </View>
              </View>
            </MotionView>
          ) : null}
        </View>
      </View>
    </ScrollView>
  );
}

function TopicButton({ icon, kind, title, subtitle, onPress, compact = false, short = false }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${subtitle}`}
      onPress={onPress}
      style={({ pressed, hovered, focused }) =>
        PressableStyle(
          { pressed, hovered, focused },
          styles.topicCard,
          compact
            ? [styles.topicCardCompact, short && styles.topicCardCompactShort]
            : [],
        )
      }
    >
      <View
        style={[
          styles.topicSymbol,
          styles[`topic${kind}`],
          compact && styles.topicSymbolCompact,
          short && styles.topicSymbolCompactShort,
        ]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <AppIcon name={icon} size={compact ? 16 : 20} color={topicIconColors[kind]} />
      </View>
      <Text
        numberOfLines={1}
        style={[
          styles.topicTitle,
          compact && styles.topicTitleCompact,
          short && styles.topicTitleCompactShort,
        ]}
      >
        {title}
      </Text>
      <Text
        numberOfLines={1}
        style={[
          styles.topicSubtitle,
          compact && styles.topicSubtitleCompact,
          short && styles.topicSubtitleCompactShort,
        ]}
      >
        {subtitle}
      </Text>
    </Pressable>
  );
}

export function DailyChallenge({ onBack }) {
  const layout = useResponsiveLayout();
  const [challengeDate, setChallengeDate] = useState(() => new Date());
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const dailyChallengeQuestions = getDailyChallengeQuestions(challengeDate);
  const question = dailyChallengeQuestions[questionIndex];

  useEffect(() => {
    let timer;
    let active = true;

    function scheduleNextLocalDay() {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
      );
      const delay = Math.max(1000, nextMidnight.getTime() - now.getTime() + 250);
      timer = setTimeout(() => {
        if (!active) return;
        setChallengeDate(new Date());
        setQuestionIndex(0);
        setSelectedAnswer(null);
        setScore(0);
        setFinished(false);
        scheduleNextLocalDay();
      }, delay);
    }

    scheduleNextLocalDay();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, []);

  function submitAnswer() {
    if (selectedAnswer === null) return;
    const nextScore = score + (selectedAnswer === question.answer ? 1 : 0);
    setScore(nextScore);
    if (questionIndex === dailyChallengeQuestions.length - 1) {
      setFinished(true);
      return;
    }
    setQuestionIndex((current) => current + 1);
    setSelectedAnswer(null);
  }

  function restart() {
    setQuestionIndex(0);
    setSelectedAnswer(null);
    setScore(0);
    setFinished(false);
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.challengePage,
        { paddingHorizontal: layout.pagePadding, maxWidth: layout.contentMaxWidth },
      ]}
    >
      <View style={styles.challengeHeader}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to Home"
          onPress={onBack}
          style={({ pressed, hovered, focused }) =>
            PressableStyle({ pressed, hovered, focused }, styles.backButton)
          }
        >
          <AppIcon name="chevron-left" size={20} color="#fff" />
        </Pressable>
        <View style={styles.challengeHeaderCopy}>
          <Text style={styles.challengeHeaderTitle}>Daily Challenge</Text>
          <Text style={styles.challengeHeaderSubtitle}>A fresh set of five questions every day</Text>
        </View>
        <View style={styles.challengeHeaderBadge}><AppIcon name="circle-check" size={18} color="#3f527c" /></View>
      </View>
      <View style={styles.challengeContent}>
        {!finished ? (
          <>
            <View style={styles.quizProgressRow}>
              <View style={styles.quizProgressTrack}>
                <AnimatedProgress value={(questionIndex + 1) / dailyChallengeQuestions.length} />
              </View>
              <Text style={styles.quizProgressLabel}>{questionIndex + 1} / {dailyChallengeQuestions.length}</Text>
            </View>
            <Text style={styles.eyebrow}>{question.category.toUpperCase()}</Text>
            <Text style={styles.quizQuestion}>{question.question}</Text>
            <View style={styles.answerList}>
              {question.options.map((option, index) => (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityState={{ selected: selectedAnswer === index }}
                  onPress={() => setSelectedAnswer(index)}
                  style={({ pressed, hovered, focused }) => [
                    styles.answerOption,
                    selectedAnswer === index && styles.answerOptionSelected,
                    hovered && styles.hovered,
                    focused && styles.focused,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.answerLetter, selectedAnswer === index && styles.answerLetterSelected]}>
                    {String.fromCharCode(65 + index)}
                  </Text>
                  <Text style={styles.answerOptionText}>{option}</Text>
                </Pressable>
              ))}
            </View>
            {selectedAnswer !== null ? (
              <MotionView key={`${questionIndex}-${selectedAnswer}`}>
                <View style={[styles.answerNote, selectedAnswer === question.answer && styles.answerNoteCorrect]}>
                  <Text style={styles.answerNoteTitle}>
                    {selectedAnswer === question.answer ? 'Correct' : `Answer: ${question.options[question.answer]}`}
                  </Text>
                  <Text style={styles.answerNoteBody}>{question.note}</Text>
                </View>
              </MotionView>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: selectedAnswer === null }}
              disabled={selectedAnswer === null}
              onPress={submitAnswer}
              style={({ pressed, hovered, focused }) => [
                styles.primaryAction,
                selectedAnswer === null && styles.actionDisabled,
                hovered && styles.hovered,
                focused && styles.focused,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.primaryActionText}>
                {questionIndex === dailyChallengeQuestions.length - 1 ? 'See my result' : 'Next question'}
              </Text>
              <AppIcon name="arrow-right" size={17} color="#fff" />
            </Pressable>
          </>
        ) : (
          <View style={styles.resultView}>
            <View style={styles.resultRing}>
              <Text style={styles.resultScore}>{score}</Text>
              <Text style={styles.resultOutOf}>OUT OF {DAILY_CHALLENGE_QUESTION_COUNT}</Text>
            </View>
            <Text style={styles.eyebrow}>DAILY CHALLENGE COMPLETE</Text>
            <Text style={styles.resultTitle}>
              {score >= 4 ? 'Brilliant work.' : score >= 2 ? 'Nice progress.' : 'Keep discovering.'}
            </Text>
            <Text style={styles.resultDescription}>Your score isn’t saved. A new five-question set arrives each day.</Text>
            <Pressable
              accessibilityRole="button"
              onPress={onBack}
              style={({ pressed, hovered, focused }) =>
                PressableStyle({ pressed, hovered, focused }, styles.primaryAction)
              }
            >
              <Text style={styles.primaryActionText}>Back to Home</Text>
              <AppIcon name="arrow-right" size={17} color="#fff" />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={restart}
              style={({ pressed, hovered, focused }) =>
                PressableStyle({ pressed, hovered, focused }, styles.restartAction)
              }
            >
              <Text style={styles.restartActionText}>Try today’s challenge again</Text>
            </Pressable>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

export function ProgressDashboard({ savedCount, completedLectureCount = 0, onLearn, onMaterials }) {
  const layout = useResponsiveLayout();
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.progressPage,
        { paddingHorizontal: layout.pagePadding, paddingBottom: 116, maxWidth: layout.contentMaxWidth },
      ]}
    >
      <View style={styles.progressHeader}>
        <View>
          <Text style={styles.eyebrow}>YOUR LEARNING JOURNEY</Text>
          <Text style={styles.progressTitle}>Progress</Text>
        </View>
        <View style={styles.progressMark}><AppIcon name="chart-no-axes-column-increasing" size={18} color="#5c38c4" /></View>
      </View>
      <View style={styles.progressHero}>
        <Text style={styles.progressHeroEyebrow}>A GOOD PLACE TO BEGIN</Text>
        <Text style={styles.progressHeroTitle}>Build a learning rhythm that works for you.</Text>
        <Text style={styles.progressHeroBody}>
          Mark a built-in lesson as finished to keep a simple progress record. Study-session time and streaks are not tracked.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={onLearn}
          style={({ pressed, hovered, focused }) =>
            PressableStyle({ pressed, hovered, focused }, styles.progressHeroAction)
          }
        >
          <Text style={styles.progressHeroActionText}>Explore lessons</Text>
          <AppIcon name="arrow-right" size={15} color="#663857" />
        </Pressable>
        <View style={styles.progressHeroOrbit} pointerEvents="none" />
      </View>
      <View style={styles.progressSectionHeading}>
        <Text style={styles.sectionTitle}>Your study space</Text>
      </View>
      <View style={styles.progressCards}>
        <Pressable
          accessibilityRole="button"
          onPress={onMaterials}
          style={({ pressed, hovered, focused }) =>
            PressableStyle({ pressed, hovered, focused }, styles.progressStatCard)
          }
        >
          <View style={[styles.progressStatIcon, styles.progressStatIconPurple]}><AppIcon name="file-text" size={18} color="#5c38c4" /></View>
          <Text style={styles.progressStatValue}>{savedCount ?? '—'}</Text>
          <Text style={styles.progressStatLabel}>Saved materials</Text>
          <Text style={styles.progressStatHint}>
            {savedCount === null ? 'Loading local materials' : 'Stored on this device'}
          </Text>
        </Pressable>
        <View style={styles.progressStatCard}>
          <View style={[styles.progressStatIcon, styles.progressStatIconTeal]}><AppIcon name="book-open" size={18} color="#216e7a" /></View>
          <Text style={styles.progressStatValue}>{completedLectureCount}</Text>
          <Text style={styles.progressStatLabel}>Finished lectures</Text>
          <Text style={styles.progressStatHint}>Built-in lessons you marked finished</Text>
        </View>
      </View>
      <View style={styles.progressNotice}>
        <View style={styles.progressNoticeIcon}>
          <AppIcon name="info" size={12} color="#6f54a2" />
        </View>
        <Text style={styles.progressNoticeText}>
          Only built-in lecture completions are tracked. Accepted friends can view your display name, picture, and finished lessons; saved materials, email, quiz answers, study time, and streaks stay private or untracked.
        </Text>
      </View>
    </ScrollView>
  );
}

export function BottomNavigation({ active, onNavigate, desktop = false }) {
  const items = [
    { key: 'home', icon: 'house', label: 'Home' },
    { key: 'learn', icon: 'book-open', label: 'Learn' },
    { key: 'create', icon: 'plus', label: 'Create' },
    { key: 'social', icon: 'users-round', label: 'Social' },
    { key: 'settings', icon: 'settings', label: 'Settings' },
  ];
  return (
    <View
      style={[styles.bottomNav, desktop && styles.bottomNavDesktop]}
      accessibilityRole="tablist"
    >
      {items.map((item) => {
        const selected = active === item.key;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityLabel={item.label}
            accessibilityState={{ selected }}
            onPress={() => onNavigate(item.key)}
            style={({ pressed, hovered, focused }) => [
              styles.bottomNavItem,
              selected && styles.bottomNavItemSelected,
              hovered && styles.bottomNavItemHovered,
              focused && styles.focused,
              pressed && styles.pressed,
            ]}
          >
            <AnimatedTabIcon selected={selected} style={styles.bottomNavIconWrap}>
              <AppIcon
                name={item.icon}
                size={20}
                color={selected ? '#5d38c7' : '#998da2'}
              />
            </AnimatedTabIcon>
            <Text
              style={[
                styles.bottomNavLabel,
                desktop && styles.bottomNavLabelDesktop,
                selected && styles.bottomNavLabelSelected,
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  homePage: { width: '100%', alignSelf: 'center', paddingTop: 24, flexGrow: 1 },
  homeHeader: {
    minHeight: 55,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 21,
  },
  homeHeaderFit: { minHeight: 42, marginBottom: 8 },
  homeHeaderFitShort: { minHeight: 38, marginBottom: 2 },
  homeGreeting: { flex: 1, minWidth: 0 },
  homeGreetingFit: { minWidth: 0 },
  eyebrowFit: { fontSize: 8, lineHeight: 10, letterSpacing: 0.9, marginBottom: 2 },
  homeTitleFit: { fontSize: 20, lineHeight: 24, letterSpacing: -0.6 },
  eyebrow: {
    color: '#7e6c99',
    fontSize: 9,
    lineHeight: 13,
    fontWeight: '800',
    letterSpacing: 1.25,
    marginBottom: 5,
  },
  homeTitle: {
    color: '#241b35',
    fontSize: 27,
    lineHeight: 32,
    fontWeight: '800',
    letterSpacing: -1,
  },
  homeHeaderActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  accountButton: {
    position: 'relative',
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: '#5d38c7',
  },
  accountAvatar: { width: 42, height: 42, borderRadius: 14, overflow: 'hidden' },
  accountAvatarImage: { width: 42, height: 42, borderRadius: 14 },
  homeColumns: { width: '100%', gap: 22 },
  homeColumnsFit: { gap: 8 },
  homeColumnsWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 24 },
  homeColumnsWideFit: { gap: 14 },
  homeColumn: { minWidth: 0 },
  homePrimary: { flex: 1.2 },
  homeSecondary: { flex: 0.9, paddingTop: 2 },
  homeSecondaryFit: { paddingTop: 0 },
  wordCard: {
    position: 'relative',
    minHeight: 176,
    marginBottom: 21,
    padding: 18,
    overflow: 'hidden',
    borderRadius: 20,
    backgroundColor: '#5e39c8',
  },
  wordCardFit: { minHeight: 112, marginBottom: 10, padding: 12, borderRadius: 16 },
  wordCardFitShort: { minHeight: 84, marginBottom: 2, padding: 10, borderRadius: 14 },
  wordEyebrowFit: { fontSize: 8, lineHeight: 10, marginBottom: 3 },
  wordEyebrowFitShort: { marginBottom: 2 },
  wordTitleFit: { fontSize: 18, lineHeight: 22 },
  wordPartOfSpeechFit: { fontSize: 8, lineHeight: 10, paddingHorizontal: 6, paddingVertical: 3 },
  wordDefinitionFit: { fontSize: 9, lineHeight: 12, marginTop: 3 },
  wordDefinitionFitShort: { fontSize: 9, lineHeight: 11, marginTop: 2 },
  wordExampleBlockFit: { gap: 2, marginTop: 4 },
  wordExampleLabelFit: { fontSize: 7.5, lineHeight: 9 },
  wordExampleFit: { fontSize: 8, lineHeight: 11 },
  wordEyebrow: {
    color: '#d8ccf5',
    fontSize: 8,
    lineHeight: 12,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 7,
  },
  wordTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wordTitle: { color: '#fff', fontSize: 21, lineHeight: 26, fontWeight: '800' },
  wordPartOfSpeech: {
    color: '#e7defb',
    fontSize: 8,
    lineHeight: 12,
    fontWeight: '700',
    textTransform: 'capitalize',
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  wordDefinition: { color: '#f1edff', fontSize: 10, lineHeight: 15, marginTop: 4, maxWidth: '95%' },
  wordExampleBlock: { gap: 3, marginTop: 8, maxWidth: '94%' },
  wordExampleLabel: {
    color: '#d8ccf5',
    fontSize: 7,
    lineHeight: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  wordExample: { color: '#e5def9', fontSize: 9, lineHeight: 14, fontStyle: 'italic' },
  wordOrbit: {
    position: 'absolute',
    right: -37,
    top: -55,
    width: 150,
    height: 150,
    borderRadius: 75,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  sectionHeadingFit: { marginBottom: 6 },
  sectionHeadingFitShort: { marginBottom: 2 },
  sectionTitle: {
    color: '#251a36',
    fontSize: 18,
    lineHeight: 23,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  sectionTitleFit: { fontSize: 15, lineHeight: 19 },
  sectionTitleFitShort: { fontSize: 14, lineHeight: 17 },
  dailyBadge: {
    color: '#276d76',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.6,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#e5f2f2',
  },
  dailyBadgeFit: { fontSize: 8, letterSpacing: 0.4, paddingHorizontal: 7, paddingVertical: 4 },
  recentFeatureCard: {
    position: 'relative',
    minHeight: 190,
    justifyContent: 'center',
    gap: 9,
    overflow: 'hidden',
    padding: 18,
    borderRadius: 20,
    backgroundColor: '#4930a8',
  },
  recentFeatureOrbit: {
    position: 'absolute',
    right: -38,
    top: -53,
    width: 164,
    height: 164,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: 82,
  },
  recentFeatureHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  recentFeatureIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  recentFeatureEyebrow: {
    flex: 1,
    color: '#d8ccf5',
    fontSize: 8,
    lineHeight: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  recentFeatureEyebrowFit: { fontSize: 8, lineHeight: 10, letterSpacing: 0.6 },
  recentFeatureTitle: {
    color: '#fff',
    fontSize: 19,
    lineHeight: 25,
    fontWeight: '800',
    marginTop: 2,
  },
  recentFeatureTitleFit: { fontSize: 16, lineHeight: 20, marginTop: 0 },
  recentFeatureTitleFitShort: { fontSize: 14, lineHeight: 18 },
  recentFeatureDetail: { color: '#d9d0f1', fontSize: 9, lineHeight: 13 },
  recentFeatureDetailFit: { fontSize: 8, lineHeight: 11 },
  recentFeatureAction: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    marginTop: 5,
    paddingHorizontal: 11,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  recentFeatureActionFit: {
    minHeight: 28,
    gap: 6,
    marginTop: 2,
    paddingHorizontal: 9,
    borderRadius: 9,
  },
  recentFeatureActionFitShort: { minHeight: 24, marginTop: 0, paddingHorizontal: 8 },
  recentFeatureActionText: { color: '#fff', fontSize: 9, fontWeight: '800' },
  recentFeatureActionTextFit: { fontSize: 9 },
  recentFeatureHeaderFit: { gap: 7 },
  recentFeatureIconFit: { width: 32, height: 32, borderRadius: 10 },
  recentFeatureIconFitShort: { width: 28, height: 28, borderRadius: 9 },
  recentFeatureCardFit: { minHeight: 130, gap: 6, padding: 12, borderRadius: 16 },
  recentFeatureCardFitShort: { minHeight: 104, gap: 3, padding: 9, borderRadius: 14 },
  dailyCard: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e9e3ee',
    borderRadius: 20,
    backgroundColor: '#faf9fc',
  },
  dailyCardRevealed: { backgroundColor: '#f1f6f6' },
  dailyArt: { position: 'relative', height: 92, overflow: 'hidden', backgroundColor: '#90cbed' },
  dailyArtDesktop: { height: 156 },
  dailyCopy: { paddingHorizontal: 18, paddingVertical: 17 },
  dailyMeta: {
    color: '#28717a',
    fontSize: 8,
    lineHeight: 12,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  dailyRefreshRow: { marginTop: 4, gap: 4 },
  dailyRefreshNote: { color: '#5d7d82', fontSize: 8, lineHeight: 12 },
  dailyRefreshButton: {
    alignSelf: 'flex-start',
    minHeight: 28,
    justifyContent: 'center',
    paddingHorizontal: 9,
    borderRadius: 9,
    backgroundColor: '#e4f2f3',
  },
  dailyRefreshButtonText: { color: '#1f6068', fontSize: 9, fontWeight: '800' },
  dailyTitle: { color: '#34283f', fontSize: 17, lineHeight: 22, fontWeight: '800', marginTop: 7 },
  dailyBody: { minHeight: 38, color: '#796e84', fontSize: 11, lineHeight: 17, marginTop: 7 },
  dailySourceRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 3 },
  dailySourceRowFit: { alignItems: 'center', gap: 5, marginTop: 2 },
  dailyCredit: { flex: 1, minWidth: 0, color: '#8a7e92', fontSize: 8, lineHeight: 12 },
  dailyCreditFit: { fontSize: 8, lineHeight: 10 },
  dailySourceAction: { minHeight: 24, justifyContent: 'center', paddingHorizontal: 3 },
  dailySourceActionFit: { minHeight: 22, paddingHorizontal: 2 },
  dailySourceActionContent: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  dailySourceLabel: { color: '#5d38bd', fontSize: 8, fontWeight: '800' },
  dailyCardFit: { borderRadius: 14 },
  dailyArtFit: { height: 72 },
  dailyArtFitShort: { height: 34 },
  dailyCopyFit: { paddingHorizontal: 12, paddingVertical: 10 },
  dailyCopyFitShort: { paddingHorizontal: 9, paddingVertical: 6 },
  dailyMetaFit: { fontSize: 8, lineHeight: 10, letterSpacing: 0.6 },
  dailyTitleFit: { fontSize: 14, lineHeight: 18, marginTop: 3 },
  dailyBodyFit: { minHeight: 0, fontSize: 9, lineHeight: 13, marginTop: 3 },
  dailyBodyFitShort: { fontSize: 9, lineHeight: 11, marginTop: 2 },
  textAction: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 9,
  },
  textActionFit: { minHeight: 32, gap: 5, marginTop: 4 },
  textActionFitShort: { minHeight: 32, marginTop: 2 },
  textActionLabel: { color: '#5d38bd', fontSize: 10, fontWeight: '800' },
  textActionLabelFit: { fontSize: 9 },
  challengeCard: {
    minHeight: 78,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    marginBottom: 20,
    padding: 12,
    borderWidth: 1,
    borderColor: '#ebe5f0',
    borderRadius: 17,
    backgroundColor: '#fff',
  },
  challengeCardFit: { minHeight: 64, gap: 8, marginBottom: 10, padding: 10, borderRadius: 14 },
  challengeCardFitShort: { minHeight: 52, gap: 7, marginBottom: 4, padding: 8, borderRadius: 13 },
  challengeIcon: {
    width: 43,
    height: 43,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: '#f8e7ef',
  },
  challengeIconFit: { width: 36, height: 36, borderRadius: 11 },
  challengeIconFitShort: { width: 30, height: 30, borderRadius: 9 },
  challengeLabelFit: { fontSize: 8, lineHeight: 10, letterSpacing: 0.6 },
  challengeTitleFit: { fontSize: 10, lineHeight: 13, marginTop: 1 },
  challengeDescriptionFit: { fontSize: 8, lineHeight: 10, marginTop: 2 },
  challengeCopy: { flex: 1, minWidth: 0 },
  challengeLabel: {
    color: '#9d4d75',
    fontSize: 7,
    lineHeight: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  challengeTitle: {
    color: '#34283f',
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '800',
    marginTop: 2,
  },
  challengeDescription: { color: '#958a9d', fontSize: 8, lineHeight: 12, marginTop: 3 },
  challengeAction: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  challengeActionText: { color: '#5d38bd', fontSize: 9, fontWeight: '800' },
  topicHeading: { marginTop: 0 },
  seeAllButton: { paddingHorizontal: 5, paddingVertical: 5 },
  seeAllButtonFit: { minHeight: 28, justifyContent: 'center', paddingVertical: 3 },
  seeAllText: { color: '#8f8498', fontSize: 9, fontWeight: '700' },
  topicRow: { flexDirection: 'row', gap: 8 },
  topicRowFit: { gap: 6 },
  topicCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 105,
    alignItems: 'flex-start',
    padding: 10,
    borderWidth: 1,
    borderColor: '#eee8f2',
    borderRadius: 15,
    backgroundColor: '#fbfafc',
  },
  topicCardCompact: { minHeight: 84, padding: 9, borderRadius: 12 },
  topicCardCompactShort: { minHeight: 64, padding: 7, borderRadius: 11 },
  topicSymbol: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    borderRadius: 13,
  },
  topicSymbolCompact: { width: 32, height: 32, marginBottom: 6, borderRadius: 11 },
  topicSymbolCompactShort: { width: 24, height: 24, marginBottom: 4, borderRadius: 8 },
  topicmath: { backgroundColor: '#e6eaf3' },
  topicwords: { backgroundColor: '#f7e7ef' },
  topicgeneral: { backgroundColor: '#e2f0f1' },
  topicTitle: { color: '#382c43', fontSize: 10, lineHeight: 14, fontWeight: '800' },
  topicTitleCompact: { fontSize: 9, lineHeight: 12 },
  topicTitleCompactShort: { fontSize: 9, lineHeight: 11 },
  topicSubtitle: { color: '#7c7186', fontSize: 8, lineHeight: 12, marginTop: 2 },
  topicSubtitleCompact: { fontSize: 8, lineHeight: 11, marginTop: 1 },
  topicSubtitleCompactShort: { fontSize: 8, lineHeight: 10 },
  homeNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 16,
    padding: 13,
    borderRadius: 15,
    backgroundColor: '#f4f0f8',
  },
  homeNoteCopy: { flex: 1 },
  homeNoteTitle: { color: '#453651', fontSize: 11, fontWeight: '800' },
  homeNoteText: { color: '#80748b', fontSize: 9, lineHeight: 14, marginTop: 4 },
  challengePage: { width: '100%', alignSelf: 'center', paddingTop: 0, paddingBottom: 32 },
  challengeHeader: {
    minHeight: 134,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 25,
    paddingTop: 25,
    paddingHorizontal: 20,
    paddingBottom: 24,
    marginHorizontal: -20,
    borderBottomRightRadius: 32,
    backgroundColor: '#3f527c',
  },
  challengeHeaderCopy: { flex: 1, minWidth: 0 },
  challengeHeaderTitle: { color: '#fff', fontSize: 23, fontWeight: '800' },
  challengeHeaderSubtitle: { color: '#d1d9eb', fontSize: 11, lineHeight: 16, marginTop: 5 },
  challengeHeaderBadge: {
    width: 35,
    height: 35,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#d7e1f5',
  },
  backButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  challengeContent: { width: '100%', maxWidth: 620, alignSelf: 'center' },
  quizProgressRow: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 25 },
  quizProgressTrack: {
    flex: 1,
    height: 5,
    overflow: 'hidden',
    borderRadius: 3,
    backgroundColor: '#ece7f1',
  },
  quizProgressFill: { height: 5, borderRadius: 3, backgroundColor: '#6240c7' },
  quizProgressLabel: { color: '#81758b', fontSize: 9, fontWeight: '800' },
  quizQuestion: {
    color: '#30203f',
    fontSize: 21,
    lineHeight: 29,
    fontWeight: '800',
    marginBottom: 20,
  },
  answerList: { gap: 9 },
  answerOption: {
    minHeight: 55,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#e7e0ed',
    borderRadius: 14,
    backgroundColor: '#fff',
  },
  answerOptionSelected: { borderColor: '#6b45d4', backgroundColor: '#f5f1ff' },
  answerLetter: {
    width: 29,
    height: 29,
    textAlign: 'center',
    textAlignVertical: 'center',
    color: '#756687',
    borderRadius: 9,
    backgroundColor: '#f4f0f7',
    fontSize: 11,
    lineHeight: 29,
    fontWeight: '800',
  },
  answerLetterSelected: { color: '#fff', backgroundColor: '#6440ca' },
  answerOptionText: { flex: 1, color: '#53475f', fontSize: 14, lineHeight: 20 },
  answerNote: { marginTop: 14, padding: 14, borderRadius: 13, backgroundColor: '#fbecf0' },
  answerNoteCorrect: { backgroundColor: '#e8f5f0' },
  answerNoteTitle: { color: '#9b4a5f', fontSize: 12, fontWeight: '800' },
  answerNoteBody: { color: '#71617a', fontSize: 10, lineHeight: 15, marginTop: 4 },
  primaryAction: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 18,
    paddingHorizontal: 18,
    borderRadius: 14,
    backgroundColor: '#5f39c9',
  },
  primaryActionText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  actionDisabled: { opacity: 0.45 },
  restartAction: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  restartActionText: { color: '#735f88', fontSize: 11, fontWeight: '700' },
  resultView: { alignItems: 'center', paddingTop: 24 },
  resultRing: { width: 126, height: 126, alignItems: 'center', justifyContent: 'center', marginBottom: 26, borderWidth: 8, borderTopColor: '#5c39c3', borderColor: '#eee9f7', borderRadius: 64, transform: [{ rotate: '18deg' }] },
  resultScore: { color: '#5c39c3', fontSize: 37, lineHeight: 42, fontWeight: '800', transform: [{ rotate: '-18deg' }] },
  resultOutOf: { color: '#8d8198', fontSize: 8, fontWeight: '800', transform: [{ rotate: '-18deg' }] },
  resultTitle: {
    color: '#251a36',
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 7,
  },
  resultDescription: {
    maxWidth: 300,
    color: '#81758b',
    fontSize: 12,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 9,
    marginBottom: 16,
  },
  progressPage: { width: '100%', alignSelf: 'center', paddingTop: 27 },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 22,
  },
  progressTitle: {
    color: '#251a36',
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '800',
    letterSpacing: -1,
  },
  progressMark: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: '#eee8f8',
  },
  progressHero: {
    position: 'relative',
    overflow: 'hidden',
    padding: 22,
    borderRadius: 20,
    backgroundColor: '#9b4e76',
  },
  progressHeroEyebrow: { color: '#f0d5e2', fontSize: 8, fontWeight: '800', letterSpacing: 1.1 },
  progressHeroTitle: {
    maxWidth: 360,
    color: '#fff',
    fontSize: 22,
    lineHeight: 29,
    fontWeight: '800',
    marginTop: 8,
  },
  progressHeroBody: { maxWidth: 400, color: '#f0dbe4', fontSize: 11, lineHeight: 17, marginTop: 8 },
  progressHeroAction: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 16,
    paddingHorizontal: 12,
    borderRadius: 11,
    backgroundColor: '#fff',
  },
  progressHeroActionText: { color: '#663857', fontSize: 10, fontWeight: '800' },
  progressHeroOrbit: {
    position: 'absolute',
    right: -35,
    bottom: -60,
    width: 155,
    height: 155,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    borderRadius: 78,
  },
  progressSectionHeading: { marginTop: 25, marginBottom: 12 },
  progressCards: { flexDirection: 'row', gap: 10 },
  progressStatCard: {
    flex: 1,
    minHeight: 142,
    padding: 14,
    borderWidth: 1,
    borderColor: '#ece6f1',
    borderRadius: 16,
    backgroundColor: '#fff',
  },
  progressStatIcon: {
    width: 37,
    height: 37,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  progressStatIconPurple: { backgroundColor: '#eee8f8' },
  progressStatIconTeal: { backgroundColor: '#e2f0f1' },
  progressStatValue: { color: '#302442', fontSize: 23, fontWeight: '800', marginTop: 10 },
  progressStatLabel: { color: '#473a53', fontSize: 10, fontWeight: '800', marginTop: 3 },
  progressStatHint: { color: '#92869c', fontSize: 8, lineHeight: 12, marginTop: 4 },
  progressNotice: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    marginTop: 12,
    padding: 13,
    borderRadius: 14,
    backgroundColor: '#f4f0f8',
  },
  progressNoticeIcon: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    backgroundColor: '#e8def5',
  },
  progressNoticeText: { flex: 1, color: '#70647c', fontSize: 9, lineHeight: 14 },
  bottomNav: {
    position: 'absolute',
    zIndex: 20,
    right: 12,
    bottom: 10,
    left: 12,
    height: 68,
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(65,45,91,0.09)',
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.97)',
    shadowColor: '#302048',
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  // Desktop keeps the same bar and colours, but stops it stretching the full
  // window: capped at 560 and centred, which puts the five tabs about 110px
  // apart instead of 248px.
  bottomNavDesktop: {
    left: 0,
    right: 0,
    marginHorizontal: 'auto',
    maxWidth: 560,
  },
  bottomNavItem: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    borderRadius: 13,
  },
  bottomNavItemSelected: { backgroundColor: '#f2eef9' },
  bottomNavItemHovered: { backgroundColor: '#f7f4fb' },
  bottomNavIconWrap: { width: 22, height: 24, alignItems: 'center', justifyContent: 'center' },
  bottomNavLabel: { color: '#92889b', fontSize: 8, lineHeight: 11, fontWeight: '700' },
  bottomNavLabelDesktop: { fontSize: 11, lineHeight: 15 },
  bottomNavLabelSelected: { color: '#5d38c7' },
  hovered: { opacity: 0.92 },
  focused: {
    borderWidth: 1,
    borderColor: palette.focus,
    shadowColor: palette.focus,
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 2,
  },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
});
