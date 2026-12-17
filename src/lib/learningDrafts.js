const MAX_FLASHCARD_DRAFTS = 20;
const MAX_IDENTIFICATION_DRAFTS = 4;
const MAX_QUIZ_DRAFTS_PER_TYPE = 8;
export const DEFAULT_IMPORT_SELECTION = ["summary", "reviewer"];
export const IMPORT_MATERIAL_OPTIONS = [
  { value: "summary", label: "Summary", detail: "A short version using key sentences" },
  { value: "reviewer", label: "Reviewer", detail: "A lecture-style reading of the key content" },
  { value: "flashcards", label: "Flashcards", detail: "Question-and-answer cards" },
  { value: "multiple", label: "Multiple choice", detail: "Questions with four choices" },
  { value: "identification", label: "Identification", detail: "Type the term described by the source" },
  { value: "true_false", label: "True or false", detail: "Statements based on your text" },
];
// Filler words carry no meaning in a definition clue, so they are dropped
// before a term is chosen. Wrapped over several lines so the list is readable.
const STOP_WORDS = new Set(
  [
    'about above after again against all also am an and any are as at be',
    'because been before being below between both but by can could did do does doing down',
    'during each few for from further had has have having he her here hers herself him',
    'himself his how i if in into is it its itself just me more most my myself no nor not',
    'of off on once only or other our ours ourselves out over own same she should so some',
    'such than that the their theirs them themselves then there these they this those',
    'through to too under until up very was we were what when where which while who whom',
    'why will with would you your yours',
  ]
    .join(' ')
    .split(' '),
);
const GENERIC_IDENTIFICATION_TERMS = new Set([
  "device",
  "people",
  "system",
  "technology",
  "thing",
  "user",
  "users",
]);
const NON_LESSON_SECTION_HEADING =
  /^(?:assessments?|answers?|references?|bibliography|works cited)\s*:?$/i;

/**
 * Create local, definition-based flashcards and short-answer identification
 * questions. No generated study material uses sentence-completion blanks.
 */
export function createLearningDrafts(text) {
  const definitions = getDefinitionSentences(text);
  const cards = definitions.map(createDefinitionFlashcard);
  const questions = definitions.map(createIdentificationQuestion);

  return {
    cards: sampleEvenly(cards, MAX_FLASHCARD_DRAFTS),
    questions: sampleEvenly(questions, MAX_IDENTIFICATION_DRAFTS),
  };
}

/** Create local source-based study materials for the user's selected output types. */
export function createImportedMaterialDrafts(title, text, selectedTypes) {
  const cleanText = typeof text === "string" ? text.trim() : "";
  const selected = new Set(Array.isArray(selectedTypes) ? selectedTypes : []);
  const baseTitle = (typeof title === "string" ? title.trim() : "").slice(0, 100) || "Imported document";
  const materials = [];
  const skippedTypes = [];

  if (!cleanText) {
    return { materials, skippedTypes: [...selected] };
  }

  const studyText = prepareStudyText(cleanText);
  if (selected.has("summary")) {
    const summary = createSummaryText(studyText);
    if (summary) {
      materials.push({
        kind: "notes",
        noteType: "summary",
        title: `${baseTitle} — Summary`,
        notes: summary,
      });
    } else skippedTypes.push("summary");
  }

  if (selected.has("reviewer")) {
    const reviewer = createReviewerText(studyText);
    if (reviewer) {
      materials.push({
        kind: "notes",
        noteType: "reviewer",
        title: `${baseTitle} — Reviewer`,
        notes: reviewer,
      });
    } else skippedTypes.push("reviewer");
  }

  const localDrafts = createLearningDrafts(studyText);
  if (selected.has("flashcards")) {
    if (localDrafts.cards.length) {
      materials.push({
        kind: "flashcards",
        title: `${baseTitle} — Flashcards`,
        cards: localDrafts.cards,
      });
    } else skippedTypes.push("flashcards");
  }

  const quizQuestions = [];
  if (selected.has("multiple")) {
    const generated = createMultipleChoiceQuestions(studyText);
    if (generated.length) quizQuestions.push(...generated);
    else skippedTypes.push("multiple");
  }
  if (selected.has("identification")) {
    if (localDrafts.questions.length) quizQuestions.push(...localDrafts.questions);
    else skippedTypes.push("identification");
  }
  if (selected.has("true_false")) {
    const generated = createTrueFalseQuestions(studyText);
    if (generated.length) quizQuestions.push(...generated);
    else skippedTypes.push("true_false");
  }
  if (quizQuestions.length) {
    materials.push({
      kind: "quiz",
      title: `${baseTitle} — Quiz`,
      questions: quizQuestions.slice(0, 100),
    });
  }

  return { materials, skippedTypes };
}

export function createSummaryText(text) {
  const explicitSections = getExplicitSummarySections(text);
  if (explicitSections.length) {
    return `Summary · local extractive draft\n\n${explicitSections.join("\n\n")}`;
  }

  const sentences = getReadableSentences(getSummarySource(text), 5, 700);
  if (!sentences.length) return "";
  return `Summary · local extractive draft\n\n${sentences.join(" ")}`;
}

export function createReviewerText(text) {
  const studyText = getMainContentText(text);
  if (!studyText) return "";
  return `Reviewer · local source-based draft\n\n${studyText}`;
}

function createMultipleChoiceQuestions(text) {
  const definitions = getDefinitionSentences(text);
  const terms = [...new Map(
    definitions.map((definition) => [
      normalizeConcept(definition.term),
      definition.term,
    ]),
  ).values()];
  if (terms.length < 4) return [];

  const questions = [];
  for (const definition of definitions) {
    const answerKey = normalizeConcept(definition.term);
    const distractors = terms.filter(
      (term) => normalizeConcept(term) !== answerKey,
    );
    if (distractors.length < 3) continue;

    const offset = (questions.length * 3) % distractors.length;
    const selectedDistractors = Array.from({ length: 3 }, (_, index) =>
      distractors[(offset + index) % distractors.length],
    );
    const options = [definition.term, ...selectedDistractors];
    const shift = questions.length % options.length;
    const rotated = options.slice(shift).concat(options.slice(0, shift));
    const correctIndex = (options.length - shift) % options.length;
    questions.push({
      type: "multiple",
      prompt: `Which term matches this description?\n${getDefinitionClue(definition)}`,
      options: rotated,
      correctIndex,
      answer: definition.term,
      explanation: `Source definition: ${definition.sourceSentence}`,
    });
  }

  return sampleEvenly(questions, MAX_QUIZ_DRAFTS_PER_TYPE);
}

function createTrueFalseQuestions(text) {
  const sentences = [...new Set(
    splitSentences(getMainContentText(text))
      .filter((sentence) => sentence.length >= 24 && sentence.length <= 360)
      .map((sentence) => sentence.trim()),
  )];
  const selectedSentences = sampleEvenly(
    sentences,
    MAX_QUIZ_DRAFTS_PER_TYPE / 2,
  );
  const questions = [];
  for (const sentence of selectedSentences) {
    questions.push({
      type: "true_false",
      prompt: `True or False: The source states, “${sentence}”`,
      options: ["True", "False"],
      correctIndex: 0,
      answer: "True",
      explanation: "This statement is copied from the selected source text.",
    });
    questions.push({
      type: "true_false",
      prompt: `True or False: The source does not state, “${sentence}”`,
      options: ["True", "False"],
      correctIndex: 1,
      answer: "False",
      explanation: "The source includes this statement, so the negative claim is false.",
    });
  }
  return questions;
}

function getDefinitionSentences(text) {
  const definitions = [];
  const seenTerms = new Set();
  for (const sentence of splitSentences(getMainContentText(text))) {
    if (sentence.length < 24 || sentence.length > 360) continue;
    const definition = parseDefinition(sentence);
    if (!definition) continue;
    const key = normalizeConcept(definition.term);
    if (seenTerms.has(key)) continue;
    seenTerms.add(key);
    definitions.push(definition);
  }
  return definitions;
}

function parseDefinition(sentence) {
  const sourceSentence = sentence
    .trim()
    .replace(/^[•▪◦‣*-]\s+/, "")
    .replace(/^\d+[.)]\s+/, "")
    .replace(/^(?:definition|what\s+it\s+is|description)\s*[:–—-]?\s+/i, "")
    .trim();
  const definitionSentence = sourceSentence
    .replace(/[.!?]+[”’\"')\]]?$/, "")
    .trim();
  const match = definitionSentence.match(
    /^(.{2,100}?)\s+(refers to|means|is defined as|are defined as|is\s+(?:a|an|the)|are\s+(?:a|an|the)|tells|allows?|enables?|prevents?|provides?|converts?|describes?|represents?|uses?)\s+(.{12,})$/i,
  );
  if (!match) return null;

  const term = match[1]
    .trim()
    .replace(/^(?:a|an|the)\s+/i, "")
    .replace(/[,:;–—-]+$/, "")
    .trim();
  const clue = match[3].trim();
  const termWords = term.match(/[A-Za-z0-9]+(?:[-'’][A-Za-z0-9]+)*/g) || [];
  const firstTermWord = termWords[0]?.toLowerCase() || "";
  if (
    term.length < 2 ||
    term.length > 80 ||
    termWords.length === 0 ||
    termWords.length > 6 ||
    STOP_WORDS.has(firstTermWord) ||
    (termWords.length === 1 && GENERIC_IDENTIFICATION_TERMS.has(firstTermWord)) ||
    clue.length < 12
  ) {
    return null;
  }

  return {
    term,
    clue,
    sourceSentence,
    connector: match[2].toLowerCase(),
  };
}

function getDefinitionClue(definition) {
  const conceptVerb = {
    tell: "tells",
    tells: "tells",
    allow: "allows",
    allows: "allows",
    enable: "enables",
    enables: "enables",
    prevent: "prevents",
    prevents: "prevents",
    provide: "provides",
    provides: "provides",
    convert: "converts",
    converts: "converts",
    describe: "describes",
    describes: "describes",
    represent: "represents",
    represents: "represents",
    use: "uses",
    uses: "uses",
  }[definition.connector];
  if (conceptVerb) {
    return `A concept that ${conceptVerb} ${definition.clue}.`;
  }
  return definition.clue.endsWith(".")
    ? definition.clue
    : `${definition.clue}.`;
}

function createDefinitionFlashcard(definition) {
  return {
    front: `What is ${definition.term}?`,
    back: `${definition.clue}\n\nSource sentence: ${definition.sourceSentence}`,
  };
}

function createIdentificationQuestion(definition) {
  const prompt = `Identify the term described: ${getDefinitionClue(definition)}`;
  return {
    type: "identification",
    prompt,
    options: ["", "", "", ""],
    correctIndex: 0,
    answer: definition.term,
    explanation: `Source clue: ${definition.sourceSentence}`,
  };
}

function normalizeConcept(term) {
  return String(term)
    .replace(/\([^)]*\)/g, " ")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function getReadableSentences(text, limit, maxLength) {
  const sentences = [];
  const seen = new Set();
  const studyText = prepareStudyText(text);
  for (const sentence of splitSentences(studyText)) {
    const value = sentence.trim();
    const normalized = value.toLowerCase().replace(/\s+/g, " ");
    if (
      value.length < 24 ||
      value.length > maxLength ||
      !/[.!?][”’\"')\]]?$/.test(value) ||
      seen.has(normalized)
    ) continue;
    seen.add(normalized);
    sentences.push(value);
  }
  return sampleEvenly(sentences, limit);
}

function getExplicitSummarySections(text) {
  const lines = getMainContentText(text).split(/\r?\n/);
  const summaries = [];
  let currentTopic = "";
  let currentSummaryLines = null;

  const flushSummary = () => {
    if (!currentSummaryLines) return;
    const content = joinSoftWrappedLines(currentSummaryLines.join("\n")).trim();
    if (content) {
      summaries.push(`${currentTopic ? `${currentTopic}\n` : ""}${content}`);
    }
    currentSummaryLines = null;
  };

  for (const line of lines) {
    const value = line.trim();
    if (isPrimarySectionHeading(value)) {
      flushSummary();
      currentTopic = value;
      continue;
    }
    if (/^summary\s*$/i.test(value)) {
      flushSummary();
      currentSummaryLines = [];
      continue;
    }
    if (currentSummaryLines && NON_LESSON_SECTION_HEADING.test(value)) {
      flushSummary();
      continue;
    }
    if (currentSummaryLines) currentSummaryLines.push(line);
  }

  flushSummary();
  return summaries;
}

function getSummarySource(text) {
  const lines = prepareStudyText(text).split(/\r?\n/);
  const result = [];
  let skippingNonLessonMaterial = false;

  for (const line of lines) {
    const value = line.trim();
    if (isPrimarySectionHeading(value)) {
      skippingNonLessonMaterial = false;
      result.push(line);
      continue;
    }
    if (NON_LESSON_SECTION_HEADING.test(value)) {
      skippingNonLessonMaterial = true;
      continue;
    }
    if (!skippingNonLessonMaterial) result.push(line);
  }

  return result.join("\n");
}

function getMainContentText(text) {
  const lines = prepareStudyText(text).split(/\r?\n/);
  const result = [];
  let skippingNonLessonMaterial = false;

  for (const line of lines) {
    const value = line.trim();
    if (isPrimarySectionHeading(value)) {
      skippingNonLessonMaterial = false;
      result.push(line);
      continue;
    }
    if (NON_LESSON_SECTION_HEADING.test(value)) {
      skippingNonLessonMaterial = true;
      continue;
    }
    if (!skippingNonLessonMaterial) result.push(line);
  }

  return result.join("\n").trim();
}

/**
 * Skip a clear cover/contents section when a document has a contents page followed
 * by explicit topic, unit, chapter, or module headings. Otherwise, preserve all text.
 */
function prepareStudyText(text) {
  if (typeof text !== "string") return "";
  const normalized = text.replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  const contentsIndex = lines.findIndex((line) =>
    /^(?:table of )?contents\s*$/i.test(line.trim()),
  );
  let firstContentLine = 0;

  if (contentsIndex >= 0 && contentsIndex < lines.length * 0.25) {
    const firstSectionIndex = lines.findIndex(
      (line, index) => index > contentsIndex && isPrimarySectionHeading(line),
    );
    if (firstSectionIndex >= 0) firstContentLine = firstSectionIndex;
  }

  const studyText = lines
    .slice(firstContentLine)
    .filter((line) => !isRepeatedPageFurniture(line))
    .join("\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return studyText || normalized.trim();
}

function isPrimarySectionHeading(line) {
  return /^(?:TOPIC|UNIT|CHAPTER|MODULE)\s+(?:\d+|[IVXLCDM]+)\s*$/i.test(
    line.trim(),
  );
}

function isRepeatedPageFurniture(line) {
  const trimmed = line.trim();
  if (!trimmed) return false;
  return (
    /^page\s+\d+(?:\s+of\s+\d+)?$/i.test(trimmed) ||
    /\bpage\s+\d+(?:\s+of\s+\d+)?\s*$/i.test(trimmed) ||
    /^HCI in Electronics\b.*\bFinal Exam Reviewer\b.*\bTopic\s+\d+\b/i.test(
      trimmed,
    )
  );
}

function sampleEvenly(items, limit) {
  if (!Array.isArray(items) || limit <= 0) return [];
  if (items.length <= limit) return items;
  return Array.from({ length: limit }, (_, index) =>
    items[Math.floor(((index + 0.5) * items.length) / limit)],
  );
}

function splitSentences(text) {
  const sentences = [];
  const reflowedText = joinSoftWrappedLines(text);
  for (const paragraph of reflowedText.split(/\r?\n+/)) {
    let start = 0;
    for (let index = 0; index < paragraph.length; index += 1) {
      const character = paragraph[index];
      const nextCharacter = paragraph[index + 1];
      const isSentenceEnd =
        (character === "." || character === "!" || character === "?") &&
        (nextCharacter === undefined || /\s/.test(nextCharacter));
      if (!isSentenceEnd) continue;

      const sentence = paragraph.slice(start, index + 1).trim();
      if (sentence) sentences.push(sentence);
      start = index + 1;
    }

    const remainder = paragraph.slice(start).trim();
    if (remainder) sentences.push(remainder);
  }
  return sentences;
}

function joinSoftWrappedLines(text) {
  const lines = typeof text === "string" ? text.split(/\r?\n/) : [];
  const output = [];
  let current = "";

  const flush = () => {
    if (current) output.push(current);
    current = "";
  };

  for (const rawLine of lines) {
    const line = rawLine.replace(/[ \t]+/g, " ").trim();
    if (!line) {
      flush();
      continue;
    }

    if (!current) {
      current = line;
      continue;
    }

    if (
      isShortHeadingLine(current) ||
      /[.!?]\s*$/.test(current) ||
      /^[•▪◦‣*-]\s+/.test(line) ||
      /^\d+[.)]\s+/.test(line)
    ) {
      flush();
      current = line;
      continue;
    }

    if (isShortHeadingLine(line) && current.length <= 100) {
      flush();
      current = line;
      continue;
    }

    const startsLikeContinuation = /^[a-z([{“‘]/.test(line);
    const endsWithConnector =
      /\b(?:a|an|and|as|at|by|for|from|in|of|on|or|such|the|to|with|which|who|that|e\.g\.)$/i.test(
        current,
      );
    if (startsLikeContinuation || current.length >= 60 || endsWithConnector) {
      current = `${current} ${line}`;
    } else {
      flush();
      current = line;
    }
  }

  flush();
  return output.join("\n");
}

function isShortHeadingLine(line) {
  const value = line.trim();
  return (
    value.length > 0 &&
    value.length <= 70 &&
    !/[.!?]$/.test(value) &&
    !/,/.test(value)
  );
}
