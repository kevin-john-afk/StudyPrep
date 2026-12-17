import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
import {
  ThemedPressable as Pressable,
  ThemedScrollView as ScrollView,
  ThemedText as Text,
  ThemedView as View,
} from '../theme/ThemeRuntime';
import useResponsiveLayout, { widthForColumns } from '../hooks/responsive';
import { controlSize, interaction, palette, radii } from '../theme/designTokens';
import Entrance from './Entrance';
import { mathTiers } from '../data/mathLessons';
import { additionalMathPractice } from '../data/mathPractice';
import AppIcon from '../components/AppIcon';

export default function ElementaryMath({ onExit }) {
  const layout = useResponsiveLayout();
  const [tierIndex, setTierIndex] = useState(null);
  const [lessonIndex, setLessonIndex] = useState(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answersByQuestion, setAnswersByQuestion] = useState({});
  const tier = tierIndex === null ? null : mathTiers[tierIndex];
  const lesson = tier && lessonIndex !== null ? tier.lessons[lessonIndex] : null;
  const practiceQuestions = lesson
    ? [
        lesson,
        ...additionalMathPractice[tier.id][lesson.id].map(
          ([question, options, answer, explanation]) => ({
            question,
            options,
            answer,
            explanation,
          }),
        ),
      ]
    : [];
  const currentQuestion = practiceQuestions[questionIndex];
  const selectedAnswerIndex = answersByQuestion[questionIndex];
  function resetPractice() {
    setQuestionIndex(0);
    setAnswersByQuestion({});
  }
  function goBack() {
    if (lesson) {
      setLessonIndex(null);
      resetPractice();
    } else if (tier) setTierIndex(null);
    else onExit();
  }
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
        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>
            {lesson ? lesson.title : tier ? tier.title : 'Elementary Mathematics'}
          </Text>
          <Text style={styles.headerSubtitle}>{tier ? tier.grades : 'Grades 1–6'}</Text>
        </View>
      </View>
      <Entrance key={`${tierIndex}-${lessonIndex}`} fill>
        <ScrollView
          contentContainerStyle={[
            styles.body,
            { paddingHorizontal: layout.pagePadding, maxWidth: layout.contentMaxWidth },
          ]}
        >
          {!tier && (
            <>
              <Text style={styles.heading}>Choose a learning tier</Text>
              <Text style={styles.intro}>Explore four focus areas at the level that fits you.</Text>
              <View style={styles.choiceGrid}>
                {mathTiers.map((tierOption, tierPosition) => (
                  <Pressable
                    key={tierOption.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${tierOption.title}, ${tierOption.grades}`}
                    onPress={() => setTierIndex(tierPosition)}
                    style={({ pressed, hovered, focused }) => [
                      styles.tierCard,
                      { width: layout.twoColumn ? widthForColumns(2) : '100%' },
                      tierPosition === 1 && styles.tierCardSecond,
                      hovered && styles.controlHovered,
                      focused && interaction.focus,
                      pressed && interaction.pressed,
                    ]}
                  >
                    <Text style={styles.tierGrades}>
                      {tierOption.grades.toUpperCase()}
                    </Text>
                    <Text style={styles.tierTitle}>{tierOption.title}</Text>
                    <Text style={styles.tierDescription}>
                      {tierOption.description}
                    </Text>
                    <View style={styles.tierActionRow}>
                      <Text style={styles.tierAction}>Explore lessons</Text>
                      <AppIcon name="arrow-right" size={15} color="#fff" />
                    </View>
                  </Pressable>
                ))}
              </View>
            </>
          )}
          {tier && !lesson && (
            <>
              <Text style={styles.heading}>Focus areas</Text>
              <Text style={styles.intro}>{tier.description}</Text>
              <View style={styles.choiceGrid}>
                {tier.lessons.map((lessonOption, lessonPosition) => (
                  <Pressable
                    key={lessonOption.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${lessonOption.title}`}
                    onPress={() => {
                      resetPractice();
                      setLessonIndex(lessonPosition);
                    }}
                    style={({ pressed, hovered, focused }) => [
                      styles.lessonCard,
                      { width: layout.twoColumn ? widthForColumns(2) : '100%' },
                      hovered && styles.controlHovered,
                      focused && interaction.focus,
                      pressed && interaction.pressed,
                    ]}
                  >
                    <View style={styles.iconBox}>
                      <Text style={styles.iconText}>{lessonOption.icon}</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.lessonTitle}>{lessonOption.title}</Text>
                      <Text style={styles.lessonMeta}>
                        {lessonOption.topics.length} topics · 10 practice questions
                      </Text>
                    </View>
                    <AppIcon name="arrow-up-right" size={16} color="#846ba8" />
                  </Pressable>
                ))}
              </View>
            </>
          )}
          {lesson && (
            <>
              <Text style={styles.heading}>Learn the basics</Text>
              <Text style={styles.intro}>
                Explore each idea, then try the practice questions below.
              </Text>
              <View style={styles.choiceGrid}>
                {lesson.topics.map(([title, text]) => (
                  <View
                    key={title}
                    style={[
                      styles.topicCard,
                      { width: layout.twoColumn ? widthForColumns(2) : '100%' },
                    ]}
                  >
                    <Text style={styles.topicTitle}>{title}</Text>
                    <Text style={styles.topicText}>{text}</Text>
                  </View>
                ))}
              </View>
              <Text style={[styles.heading, styles.practiceHeading]}>Try it yourself</Text>
              <View style={styles.practiceCard}>
                <Text style={styles.progress}>
                  QUESTION {questionIndex + 1} OF {practiceQuestions.length}
                </Text>
                {questionIndex === 0 && (
                  <View accessible accessibilityLabel={lesson.visual.label} style={styles.visual}>
                    {lesson.visual.tiles.map((tile, tileIndex) => (
                      <View key={tileIndex} style={styles.visualTile}>
                        <Text style={styles.visualText}>{tile}</Text>
                      </View>
                    ))}
                  </View>
                )}
                <Text style={styles.question}>{currentQuestion.question}</Text>
                {currentQuestion.options.map((option, optionIndex) => (
                  <Pressable
                    key={option}
                    accessibilityRole="button"
                    accessibilityState={{ selected: selectedAnswerIndex === optionIndex }}
                    onPress={() =>
                      setAnswersByQuestion((previousAnswers) => ({
                        ...previousAnswers,
                        [questionIndex]: optionIndex,
                      }))
                    }
                    style={({ pressed, hovered, focused }) => [
                      styles.option,
                      selectedAnswerIndex === optionIndex && styles.optionSelected,
                      hovered && styles.controlHovered,
                      focused && interaction.focus,
                      pressed && interaction.pressed,
                    ]}
                  >
                    <Text style={styles.optionText}>{option}</Text>
                  </Pressable>
                ))}
                {selectedAnswerIndex !== undefined && (
                  <Entrance key={questionIndex}>
                    <Text accessibilityLiveRegion="polite" style={styles.feedback}>
                      {selectedAnswerIndex === currentQuestion.answer ? 'Correct! ' : 'Not quite. '}
                      {currentQuestion.explanation}
                    </Text>
                  </Entrance>
                )}
                <View style={styles.navigation}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: questionIndex === 0 }}
                    disabled={questionIndex === 0}
                    onPress={() => setQuestionIndex((previousIndex) => previousIndex - 1)}
                    style={({ pressed, hovered, focused }) => [
                      styles.navButton,
                      questionIndex === 0 && styles.navDisabled,
                      hovered && questionIndex !== 0 && styles.controlHovered,
                      focused && questionIndex !== 0 && interaction.focus,
                      pressed && questionIndex !== 0 && interaction.pressed,
                    ]}
                  >
                    <View style={styles.navContent}>
                      <AppIcon name="arrow-left" size={15} color="#5a24d4" />
                      <Text style={styles.navText}>Previous</Text>
                    </View>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{
                      disabled: questionIndex === practiceQuestions.length - 1,
                    }}
                    disabled={questionIndex === practiceQuestions.length - 1}
                    onPress={() => setQuestionIndex((previousIndex) => previousIndex + 1)}
                    style={({ pressed, hovered, focused }) => [
                      styles.navButton,
                      questionIndex === practiceQuestions.length - 1 && styles.navDisabled,
                      hovered && questionIndex !== practiceQuestions.length - 1 && styles.controlHovered,
                      focused && questionIndex !== practiceQuestions.length - 1 && interaction.focus,
                      pressed && questionIndex !== practiceQuestions.length - 1 && interaction.pressed,
                    ]}
                  >
                    <View style={styles.navContent}>
                      <Text style={styles.navText}>Next</Text>
                      <AppIcon name="arrow-right" size={15} color="#5a24d4" />
                    </View>
                  </Pressable>
                </View>
              </View>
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
  headerText: { flex: 1, minWidth: 0 },
  headerTitle: { fontSize: 26, lineHeight: 32, fontWeight: '800', color: '#fff', flexShrink: 1 },
  headerSubtitle: { fontSize: 13, lineHeight: 19, color: '#e2d7ff', marginTop: 6 },
  body: { padding: 25, paddingBottom: 45, width: '100%', alignSelf: 'center' },
  choiceGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  heading: { fontSize: 22, fontWeight: '800', color: '#26163e' },
  intro: { fontSize: 14, lineHeight: 21, color: '#695d78', marginTop: 8, marginBottom: 22 },
  tierCard: {
    backgroundColor: palette.brandHeader,
    borderRadius: radii.panel,
    padding: 21,
    marginBottom: 12,
  },
  tierCardSecond: { backgroundColor: '#1f7180' },
  tierGrades: { fontSize: 10, letterSpacing: 1, fontWeight: '800', color: '#f1eaff' },
  tierTitle: { fontSize: 22, fontWeight: '800', color: '#fff', marginTop: 6 },
  tierDescription: { fontSize: 14, lineHeight: 20, color: '#fff', marginTop: 7 },
  tierActionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 17 },
  tierAction: { fontSize: 13, fontWeight: '800', color: '#fff' },
  controlHovered: { opacity: 0.94 },
  lessonCard: {
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    padding: 14,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: '#eae4f1',
    backgroundColor: '#faf9fc',
    marginBottom: 10,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 13,
    backgroundColor: '#eee6fb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: { fontSize: 17, fontWeight: '800', color: '#5935c7' },
  lessonTitle: { fontSize: 16, fontWeight: '800', color: '#302442' },
  lessonMeta: { fontSize: 12, color: '#6e617b', marginTop: 5 },
  topicCard: {
    padding: 17,
    borderRadius: radii.control,
    backgroundColor: '#f7f3fc',
    marginBottom: 10,
  },
  topicTitle: { fontSize: 15, fontWeight: '800', color: '#432772' },
  topicText: { fontSize: 14, lineHeight: 21, color: '#40334f', marginTop: 7 },
  practiceHeading: { marginTop: 24, marginBottom: 14 },
  practiceCard: { padding: 18, borderRadius: radii.panel, borderWidth: 1, borderColor: '#e7dff1' },
  progress: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    color: '#6b5790',
    marginBottom: 16,
  },
  navigation: { flexDirection: 'row', gap: 10, marginTop: 18 },
  navButton: {
    flex: 1,
    minHeight: controlSize.minTap,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: '#eee6fb',
  },
  navContent: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },

  navDisabled: { opacity: 0.4 },
  navText: { flex: 1, fontSize: 13, fontWeight: '800', color: '#5424b7', textAlign: 'center' },
  visual: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 18,
  },
  visualTile: {
    minWidth: 50,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: '#eae1fa',
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  visualText: { fontSize: 16, fontWeight: '800', color: '#4e259e' },
  question: { fontSize: 16, fontWeight: '700', lineHeight: 23, color: '#30203f', marginBottom: 16 },
  option: {
    borderWidth: 1,
    borderColor: '#ded4eb',
    borderRadius: 12,
    padding: 13,
    marginBottom: 8,
  },
  optionSelected: { borderColor: '#5b24d8', backgroundColor: '#f2ebff' },
  optionText: { fontSize: 15, color: '#342247' },
  feedback: { fontSize: 14, lineHeight: 21, fontWeight: '700', color: '#5424b7', marginTop: 10 },
});
