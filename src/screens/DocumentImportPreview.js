import React, { useState } from "react";
import {
  ThemedImage as Image,
  ThemedPressable as Pressable,
  ThemedText as Text,
  ThemedTextInput as TextInput,
  ThemedView as View,
} from '../theme/ThemeRuntime';
import useResponsiveLayout from '../hooks/responsive';
import { controlSize, interaction, palette, radii } from '../theme/designTokens';
import AppIcon from '../components/AppIcon';
import {
  createImportedMaterialDrafts,
  IMPORT_MATERIAL_OPTIONS,
} from '../lib/learningDrafts';

function getMaterialPreview(material) {
  if (material.kind === "notes") {
    return material.notes
      .split("\n")
      .filter(Boolean)
      .slice(1)
      .join(" ")
      .slice(0, 220);
  }
  if (material.kind === "flashcards") {
    const first = material.cards[0];
    return `${material.cards.length} cards · Front: ${first.front} · Back: ${first.back}`.slice(
      0,
      220,
    );
  }
  return `${material.questions.length} questions · ${material.questions[0].prompt}`.slice(
    0,
    220,
  );
}

function ImportAction({
  label,
  onPress,
  disabled = false,
  primary = false,
  iconLeft,
  iconRight,
}) {
  const buttonText = (
    <Text
      style={[
        styles.buttonText,
        primary && styles.primaryButtonText,
        (iconLeft || iconRight) && styles.buttonTextWithIcon,
      ]}
    >
      {label}
    </Text>
  );
  const iconColor = primary ? "#fff" : "#5523bf";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed, hovered, focused }) => [
        styles.button,
        primary && styles.primaryButton,
        hovered && !disabled && styles.hovered,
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

export default function DocumentImportPreview({
  documentFile,
  onTextChange,
  onRefreshDrafts,
  onRunOcr,
  ocrRunning = false,
  ocrProgress = "",
  onCreateNotes,
  onCreateFlashcards,
  onCreateQuiz,
  selectedTypes = [],
  onToggleMaterialType,
  onCreateSelectedMaterials,
  saving,
  error,
}) {
  const layout = useResponsiveLayout();
  const [textFocused, setTextFocused] = useState(false);
  const hasCurrentDrafts = documentFile.draftsText === documentFile.text;
  const cards = hasCurrentDrafts ? documentFile.cards : [];
  const questions = hasCurrentDrafts ? documentFile.questions : [];
  const hasDrafts = cards.length > 0 || questions.length > 0;
  const hasText = documentFile.text.trim().length > 0;
  const selectedPreview = createImportedMaterialDrafts(
    documentFile.title,
    documentFile.text,
    selectedTypes,
  );
  const canCreateSelectedMaterials =
    hasText && selectedTypes.length > 0 && selectedPreview.materials.length > 0;
  // OCR and saving use the current text as an input, so freeze edits/actions while either runs.
  const actionsDisabled = saving || ocrRunning;

  return (
    <>
      <Text style={styles.heading}>Choose what to create</Text>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <View style={styles.suggestionNotice}>
        <View style={styles.noticeHeading}>
          <AppIcon name="lightbulb" size={17} color="#76510d" />
          <Text style={styles.suggestionTitle}>Check before you study</Text>
        </View>
        <Text style={styles.suggestionText}>
          StudyPrep makes simple suggestions from your text, like summaries,
          flashcards, and quiz questions. They can be wrong or miss important
          details, so check them against your file before studying.
        </Text>
      </View>
      {documentFile.needsManualTranscription ? (
        <View style={styles.caution}>
          <Text style={styles.cautionText}>
            {hasText
              ? "Check the text you typed against the picture. Automatic reading can miss or misread words, especially handwriting."
              : onRunOcr
                ? "We haven't added text from this picture yet. Type or paste the words you can read below, or use the button to try automatic reading. It can miss or misread words, especially handwriting."
                : "We couldn't read text from this picture. Type or paste the words you can read below. Automatic reading can miss or misread words, especially handwriting."}
          </Text>
          {onRunOcr && documentFile.imageAsset ? (
            <View style={styles.ocrAction}>
              <ImportAction
                iconLeft="scan-line"
                label={
                  ocrRunning
                    ? ocrProgress || "Reading text from picture…"
                    : hasText
                      ? "Clear the text above to try again"
                      : "Try automatic text reading"
                }
                onPress={onRunOcr}
                disabled={ocrRunning || hasText}
              />
            </View>
          ) : null}
        </View>
      ) : null}
      {documentFile.imageUri ? (
        <View style={styles.imagePanel}>
          <Image
            accessibilityLabel="Imported picture for reading and checking its text"
            accessible
            resizeMode="contain"
            source={{ uri: documentFile.imageUri }}
            style={[
              styles.image,
              { height: layout.phone ? 200 : layout.tablet ? 280 : 320 },
            ]}
          />
          <Text style={styles.small}>
            Keep the picture visible while you type or check the words.
          </Text>
        </View>
      ) : null}
      {documentFile.wasOcr ? (
        <View style={styles.caution}>
          <Text style={styles.cautionText}>
            This is only a first try at reading the picture, not a checked copy.
            Words may be wrong, especially in handwriting. Compare it with the
            picture and fix any mistakes.
          </Text>
        </View>
      ) : null}

      <Text style={styles.sectionLabel}>
        {documentFile.needsManualTranscription
          ? "TYPE OR EDIT THE TEXT"
          : "CHECK AND EDIT THE TEXT"}
      </Text>
      <View style={[styles.textPreview, textFocused && styles.textPreviewFocused]}>
        <TextInput
          accessibilityLabel={
            documentFile.needsManualTranscription
              ? "Text from your picture, editable"
              : "Text from your file, editable"
          }
          editable={!actionsDisabled}
          onFocus={() => setTextFocused(true)}
          onBlur={() => setTextFocused(false)}
          multiline
          maxLength={100_000}
          onChangeText={onTextChange}
          placeholder={
            documentFile.needsManualTranscription
              ? "Type or paste the words you can read in the picture"
              : "Review and edit the text from your file here"
          }
          scrollEnabled
          style={[styles.previewInput, { height: layout.phone ? 220 : 300 }]}
          textAlignVertical="top"
          value={documentFile.text}
        />
      </View>
      <Text style={styles.small}>
        {documentFile.text.length.toLocaleString()} / 100,000 characters ·{" "}
          {documentFile.text
          ? "Changes update the previews and suggestions below."
          : "Add text above to see study-material suggestions."}
      </Text>

      {hasCurrentDrafts && hasDrafts && (
        <View style={styles.draftPreview}>
          <Text style={styles.sectionLabel}>SAMPLE SUGGESTION</Text>
          {cards.length > 0 && (
            <>
              <Text style={styles.draftLabel}>Sample flashcard</Text>
              <Text style={styles.draftText}>Front: {cards[0].front}</Text>
              <Text style={styles.draftText}>Back: {cards[0].back}</Text>
            </>
          )}
          {questions.length > 0 && (
            <>
              <Text style={styles.draftLabel}>Sample quiz question</Text>
              <Text style={styles.draftText}>{questions[0].prompt}</Text>
              <Text style={styles.draftLabel}>Suggested answer</Text>
              <Text style={styles.draftText}>{questions[0].answer}</Text>
            </>
          )}
          <Text style={styles.small}>
            Preview includes {[
              cards.length > 0
                ? `${cards.length} flashcard${cards.length === 1 ? "" : "s"}`
                : null,
              questions.length > 0
                ? `${questions.length} quiz question${questions.length === 1 ? "" : "s"}`
                : null,
            ].filter(Boolean).join(" and ")}.
          </Text>
        </View>
      )}
      {documentFile.draftsText !== documentFile.text ? (
        <>
          <Text style={styles.small}>
            This preview doesn't include your latest text yet. Refresh it to see
            updated suggestions. Creating materials will use your latest text.
          </Text>
          <View style={styles.ocrAction}>
            <ImportAction
              iconLeft="rotate-ccw"
              label="Update this preview"
              onPress={onRefreshDrafts}
              disabled={actionsDisabled}
            />
          </View>
        </>
      ) : null}
      {hasCurrentDrafts && !hasDrafts && hasText ? (
        <Text style={styles.small}>
          There may not be enough clear text to make study suggestions. Try a
          longer passage, choose Summary or Reviewer if useful, or create your
          own notes, quiz, or flashcards.
        </Text>
      ) : null}

      <View style={styles.materialPicker}>
        <Text style={styles.sectionLabel}>CHOOSE WHAT TO CREATE</Text>
        <Text style={styles.small}>
          Choose one or more study materials to make. You can review and edit
          each one before saving.
        </Text>
        <View style={styles.choiceList}>
          {IMPORT_MATERIAL_OPTIONS.map((option) => {
            const checked = selectedTypes.includes(option.value);
            return (
              <Pressable
                key={option.value}
                accessibilityRole="checkbox"
                accessibilityLabel={`${option.label}. ${option.detail}`}
                accessibilityState={{ checked, disabled: actionsDisabled || !hasText }}
                disabled={actionsDisabled || !hasText}
                onPress={() => onToggleMaterialType(option.value)}
                style={({ pressed, hovered, focused }) => [
                  styles.choiceRow,
                  checked && styles.choiceRowSelected,
                  hovered && !actionsDisabled && hasText && styles.hovered,
                  focused && !actionsDisabled && hasText && interaction.focus,
                  pressed && !actionsDisabled && hasText && interaction.pressed,
                  (actionsDisabled || !hasText) && interaction.disabled,
                ]}
              >
                <View style={[styles.check, checked && styles.checkSelected]}>
                  {checked ? <AppIcon name="check" size={14} color="#fff" /> : null}
                </View>
                <View style={styles.choiceCopy}>
                  <Text style={styles.choiceTitle}>{option.label}</Text>
                  <Text style={styles.choiceDetail}>{option.detail}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        {selectedPreview.materials.length > 0 ? (
          <View style={styles.generatedPreview}>
            <Text style={styles.draftLabel}>
              {selectedPreview.materials.length} study suggestion
              {selectedPreview.materials.length === 1 ? "" : "s"} ready to review
            </Text>
            {selectedPreview.materials.map((material) => (
              <View key={material.title} style={styles.generatedItem}>
                <Text style={styles.choiceTitle}>{material.title}</Text>
                <Text style={styles.generatedText} numberOfLines={3}>
                  {getMaterialPreview(material)}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.small}>
            {hasText
              ? "Add more text or choose a different study-material type."
              : "Add or type text above to choose study materials."}
          </Text>
        )}
        {selectedPreview.skippedTypes.length > 0 ? (
          <Text style={styles.small}>
            Couldn't make from this text: {selectedPreview.skippedTypes
              .map(
                (type) =>
                  IMPORT_MATERIAL_OPTIONS.find((option) => option.value === type)
                    ?.label || type,
              )
              .join(", ")}
            . Try adding more text, or make it yourself.
          </Text>
        ) : null}
        <ImportAction
          primary
          iconLeft="plus"
          label={
            saving
              ? "Creating selected materials…"
              : `Create ${selectedPreview.materials.length || "selected"} material${selectedPreview.materials.length === 1 ? "" : "s"}`
          }
          onPress={onCreateSelectedMaterials}
          disabled={actionsDisabled || !canCreateSelectedMaterials}
        />
        <Text style={styles.small}>
          Review and edit these suggestions before saving.
        </Text>
      </View>

      {/* Refresh drafts explicitly; refreshing during blur can cancel the button press that caused it. */}
      <View style={styles.actions}>
        <ImportAction
          iconLeft="file-text"
          label="Import as editable notes"
          onPress={onCreateNotes}
          disabled={actionsDisabled}
        />
        <ImportAction
          iconLeft="layers"
          label="Create flashcards"
          onPress={onCreateFlashcards}
          disabled={actionsDisabled}
        />
        <ImportAction
          iconLeft="list-checks"
          label="Create quiz"
          onPress={onCreateQuiz}
          disabled={actionsDisabled}
        />
      </View>
      <Text style={styles.small}>
        Supported files: PDF, Word, PowerPoint, PNG, or JPG (up to 10 MB).
        Scanned pages may not include readable text. If that happens, save or
        take a picture of the page and import it as an image.
      </Text>
    </>
  );
}

const styles = {
  heading: { fontSize: 23, fontWeight: "800", color: "#26163e" },
  error: { fontSize: 13, lineHeight: 19, color: "#b42318", marginBottom: 14 },
  noticeHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
  },
  suggestionNotice: {
    backgroundColor: "#fff7e8",
    borderRadius: 14,
    padding: 15,
    marginBottom: 12,
  },
  suggestionTitle: { fontSize: 14, lineHeight: 20, fontWeight: "700", color: "#65450f" },
  suggestionText: { fontSize: 14, lineHeight: 21, color: "#65450f" },
  caution: {
    backgroundColor: "#fff7e8",
    borderRadius: 14,
    padding: 14,
    marginBottom: 18,
  },
  cautionText: { fontSize: 13, lineHeight: 19, color: "#6d4a12" },
  ocrAction: { marginTop: 12 },
  imagePanel: {
    backgroundColor: "#faf9fc",
    borderWidth: 1,
    borderColor: "#eee8f6",
    borderRadius: 14,
    padding: 10,
    marginBottom: 18,
  },
  image: { width: "100%", height: 260 },
  sectionLabel: {
    fontSize: 11,
    letterSpacing: 1,
    fontWeight: "800",
    color: "#806da0",
    marginBottom: 8,
  },
  textPreview: {
    backgroundColor: "#faf9fc",
    borderWidth: 1,
    borderColor: "#eee8f6",
    borderRadius: 14,
    padding: 14,
  },
  textPreviewFocused: { borderColor: palette.focus },
  previewInput: {
    height: 240,
    fontSize: 14,
    lineHeight: 21,
    color: "#342447",
    padding: 0,
  },
  draftPreview: {
    marginTop: 20,
    padding: 15,
    borderRadius: 14,
    backgroundColor: "#f8f5fd",
  },
  draftLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: "#7044bb",
    marginTop: 8,
  },
  draftText: { fontSize: 13, lineHeight: 19, color: "#40334f", marginTop: 4 },
  materialPicker: {
    marginTop: 20,
    padding: 15,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e5dcef",
    backgroundColor: "#fff",
    gap: 10,
  },
  choiceList: { gap: 8, marginTop: 4 },
  choiceRow: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: "#e5dcef",
    backgroundColor: "#fff",
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  choiceRowSelected: { borderColor: "#8762d5", backgroundColor: "#f7f2ff" },
  check: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "#a996c3",
    alignItems: "center",
    justifyContent: "center",
  },
  checkSelected: { backgroundColor: "#5921db", borderColor: "#5921db" },
  choiceCopy: { flex: 1 },
  choiceTitle: { color: "#342447", fontSize: 13, fontWeight: "800" },
  choiceDetail: { color: "#756981", fontSize: 12, lineHeight: 17, marginTop: 2 },
  generatedPreview: {
    borderRadius: 12,
    backgroundColor: "#f8f5fd",
    padding: 12,
    gap: 8,
  },
  generatedItem: {
    borderTopWidth: 1,
    borderTopColor: "#e8dff1",
    paddingTop: 8,
  },
  generatedText: { color: "#5e526c", fontSize: 12, lineHeight: 17, marginTop: 4 },
  actions: { gap: 9, marginTop: 20 },
  button: {
    minHeight: controlSize.minButton,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    backgroundColor: palette.brandSoft,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  primaryButton: { backgroundColor: palette.brand, borderColor: palette.brand },
  buttonContent: { width: "100%", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  buttonTextWithIcon: { flex: 1, flexShrink: 1 },
  buttonText: {
    color: "#5523bf",
    fontSize: 13,
    fontWeight: "800",
    textAlign: "center",
  },
  primaryButtonText: { color: "#fff" },
  hovered: { opacity: 0.94 },
  small: { color: "#766a83", fontSize: 12, lineHeight: 18, marginTop: 12 },
};
