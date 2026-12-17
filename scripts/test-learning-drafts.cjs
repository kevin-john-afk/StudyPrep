const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const babel = require("@babel/core");

const sourcePath = path.join(__dirname, "..", "src", "lib", "learningDrafts.js");
const transformed = babel.transformSync(fs.readFileSync(sourcePath, "utf8"), {
  babelrc: false,
  configFile: false,
  plugins: [require.resolve("@babel/plugin-transform-modules-commonjs")],
}).code;
const moduleObject = { exports: {} };
vm.runInNewContext(transformed, {
  module: moduleObject,
  exports: moduleObject.exports,
  require,
  console,
});
const {
  createImportedMaterialDrafts,
  createLearningDrafts,
  createReviewerText,
  createSummaryText,
} = moduleObject.exports;

const sample = [
  "Before equipment returns to service, the supervisor reviews every unresolved safety issue.",
  "The outgoing operator records the equipment condition and each active warning.",
  "The incoming operator compares the record with the equipment and confirms current status.",
  "Both operators sign the handover log after discrepancies are resolved.",
  "A handover log is a record of equipment status and unresolved issues.",
  "Control layout refers to the physical arrangement, grouping, and spacing of interface controls.",
  "Feedback tells users what happened after they interact with the equipment.",
  "A maintenance checklist is a document used to verify each required inspection step before startup.",
  "A calibrated instrument with an expired label is removed from service and reported to the custodian.",
  "Only an authorized technician may return the instrument after calibration is confirmed.",
].join(" ");

test("summary and reviewer generators return local source-based notes", () => {
  assert.match(createSummaryText(sample), /^Summary · local extractive draft/);
  const reviewer = createReviewerText(sample);
  assert.match(reviewer, /^Reviewer · local source-based draft/);
  assert.match(
    reviewer,
    /Before equipment returns to service, the supervisor reviews every unresolved safety issue\./,
  );
  assert.doesNotMatch(reviewer, /Quick recall cues|Flashcard ideas|quiz question/i);
});

test("identification drafts ask for terms from definitions instead of using cloze blanks", () => {
  const source = [
    "Control layout refers to the physical arrangement, grouping, and spacing of interface elements.",
    "Feedback tells users what happened after they interact with the device.",
    "UI components are the elements through which a user interacts with an electronic system.",
    "System prevents operation unless conditions are safe.",
    "This provides direct insights into user behavior, preferences, and pain points.",
  ].join(" ");
  const drafts = createLearningDrafts(source);
  const controlLayout = drafts.questions.find(
    (question) => question.answer === "Control layout",
  );
  const feedback = drafts.questions.find(
    (question) => question.answer === "Feedback",
  );
  const uiComponents = drafts.questions.find(
    (question) => question.answer === "UI components",
  );

  assert.equal(drafts.questions.length, 3);
  assert.ok(controlLayout);
  assert.match(controlLayout.prompt, /Identify the term described/);
  assert.match(controlLayout.prompt, /physical arrangement/);
  assert.doesNotMatch(controlLayout.prompt, /Control layout|_{3,}|missing word/i);
  assert.ok(feedback);
  assert.match(feedback.prompt, /Identify the term described/);
  assert.match(feedback.prompt, /tells users what happened/);
  assert.equal(feedback.type, "identification");
  assert.ok(uiComponents);
  assert.match(uiComponents.prompt, /elements through which a user interacts/);
  assert.ok(drafts.cards.some((card) => card.front === "What is Feedback?"));
  assert.ok(drafts.cards.every((card) => !/_{3,}|complete the sentence/i.test(card.front)));
  assert.ok(drafts.questions.length <= 4);
});

test("identification import skips prose without a definition-style clue", () => {
  const result = createImportedMaterialDrafts(
    "Plain prose",
    "The team records the room temperature before each test. They repeat the measurement after lunch.",
    ["identification"],
  );

  assert.equal(result.materials.length, 0);
  assert.deepEqual(Array.from(result.skippedTypes), ["identification"]);
});

test("structured PDF drafts skip cover and contents text and keep later topics", () => {
  const source = [
    "DEPARTMENT OF INDUSTRIAL ENGINEERING AND TECHNOLOGY (DIET)",
    "About this edition",
    "Compiled from the course slide decks (Topics 6–10).",
    "Contents",
    "3 Topic 6 · Design Principles for Electronic Interfaces",
    ".   .   .   .   .",
    "TOPIC 6",
    "Design Principles for Electronic Interfaces",
    "Control layout refers to the physical arrangement and grouping of controls.",
    "Feedback tells users what happened after an interaction.",
    "HCI in Electronics · Final Exam Reviewer (Text Edition) Topic 6 · Design Principles",
    "Department of Industrial Engineering and Technology (DIET) Page 3",
    "TOPIC 7",
    "Prototyping Electronic Interfaces",
    "Low-fidelity prototypes allow ideas to be tested quickly and cheaply.",
    "TOPIC 8",
    "Usability testing observes real users as they interact with a device.",
    "TOPIC 9",
    "Accessibility in electronic devices ensures technology can be used by people of all abilities.",
    "TOPIC 10",
    "AI-driven systems learn from user behavior and adapt automatically.",
  ].join("\n");
  const result = createImportedMaterialDrafts("HCI Final Reviewer", source, [
    "summary",
    "reviewer",
  ]);
  const summary = result.materials.find(
    (material) => material.noteType === "summary",
  );
  const reviewer = result.materials.find(
    (material) => material.noteType === "reviewer",
  );

  assert.ok(reviewer?.notes.includes("TOPIC 6"));
  assert.ok(reviewer?.notes.includes("TOPIC 10"));
  assert.ok(reviewer?.notes.includes("AI-driven systems learn from user behavior"));
  assert.doesNotMatch(
    reviewer.notes,
    /About this edition|Compiled from the course|Contents|3 Topic 6|Page 3|Final Exam Reviewer/i,
  );
  assert.match(summary.notes, /AI-driven systems learn from user behavior/);
  assert.doesNotMatch(reviewer.notes, /DIET|Department of Industrial Engineering/i);
});

test("imported materials omit DIET page furniture and assessment text, and MCQs test source definitions", () => {
  const source = [
    "DEPARTMENT OF INDUSTRIAL ENGINEERING AND TECHNOLOGY (DIET)",
    "Contents",
    "3 Topic 6 · Design Principles for Electronic Interfaces",
    "TOPIC 6",
    "Design Principles for Electronic Interfaces",
    "Control layout refers to the physical arrangement, grouping, and spacing of interface controls.",
    "Feedback tells users what happened after they interact with a device.",
    "UI (User Interface) components are the elements through which a user interacts with an electronic system.",
    "UI components are the elements through which a user interacts with an electronic system.",
    "Safety interlock is a mechanism that prevents operation unless conditions are safe.",
    "Summary",
    "Good interface design combines clear controls, immediate feedback, and safe operation.",
    "Assessment",
    "Accessibility is a concept that only benefits users with visual impairments.",
    "Answers",
    "Universal design means a system should adapt to user abilities rather than force users to adapt.",
    "References",
    "Department of Industrial Engineering and Technology (DIET) Page 6",
    "TOPIC 7",
    "Prototyping Electronic Interfaces",
    "Prototype refers to an early model used to explore interface ideas and test the basic design.",
    "TOPIC 8",
    "Usability testing is a process for observing real users as they complete tasks and report problems.",
    "TOPIC 9",
    "Voice control allows users to operate a device through spoken commands.",
    "TOPIC 10",
    "A brain-computer interface is a system that reads brain signals to control a connected electronic device.",
    "Definition   Gesture-based systems allow users to control devices using hand or body movements instead of physical contact.",
    "HCI in Electronics · Final Exam Reviewer (Text Edition) Topic 10",
    "Department of Industrial Engineering and Technology (DIET) Page 10",
  ].join("\n");
  const result = createImportedMaterialDrafts("HCI Reviewer", source, [
    "summary",
    "reviewer",
    "flashcards",
    "multiple",
    "identification",
    "true_false",
  ]);
  const summary = result.materials.find((material) => material.noteType === "summary");
  const reviewer = result.materials.find((material) => material.noteType === "reviewer");
  const flashcards = result.materials.find((material) => material.kind === "flashcards");
  const quiz = result.materials.find((material) => material.kind === "quiz");
  const multipleChoice = quiz.questions.filter((question) => question.type === "multiple");
  const identification = quiz.questions.filter((question) => question.type === "identification");
  const generatedText = JSON.stringify(result.materials);

  assert.match(summary.notes, /Good interface design combines clear controls/);
  assert.doesNotMatch(summary.notes, /Accessibility is a concept|Universal design|References/);
  assert.match(reviewer.notes, /Control layout refers to the physical arrangement/);
  assert.match(reviewer.notes, /Prototype refers to an early model/);
  assert.doesNotMatch(reviewer.notes, /Assessment|Answers|References|only benefits users with visual impairments/);
  assert.doesNotMatch(generatedText, /DIET|Department of Industrial Engineering|only benefits users with visual impairments/);
  assert.ok(flashcards.cards.length > 0);
  assert.ok(flashcards.cards.every((card) => card.front.startsWith("What is ")));
  assert.ok(flashcards.cards.every((card) => !/_{3,}|complete the sentence/i.test(card.front)));
  assert.ok(multipleChoice.length >= 4);
  assert.ok(identification.length <= 4);
  const normalizeConcept = (term) => term.replace(/\([^)]*\)/g, " ").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const sourceTerms = new Set([
    "Control layout",
    "Feedback",
    "UI (User Interface) components",
    "Safety interlock",
    "Prototype",
    "Usability testing",
    "Voice control",
    "brain-computer interface",
    "Gesture-based systems",
  ].map(normalizeConcept));
  const normalizedAnswers = multipleChoice.map((question) => normalizeConcept(question.answer));
  assert.equal(new Set(normalizedAnswers).size, normalizedAnswers.length);
  const gestureQuestion = multipleChoice.find((question) => /Gesture-based systems/.test(question.explanation));
  assert.equal(gestureQuestion?.answer, "Gesture-based systems");
  assert.match(gestureQuestion.prompt, /A concept that allows users/);
  for (const question of multipleChoice) {
    assert.match(question.prompt, /^Which term matches this description\?/);
    assert.doesNotMatch(question.prompt, /_{3,}|fill[ -]?in|complete the sentence|missing word/i);
    assert.match(question.explanation, /Source definition:/);
    assert.equal(question.answer, question.options[question.correctIndex]);
    assert.ok(question.options.every((option) => sourceTerms.has(normalizeConcept(option))));
    assert.doesNotMatch(question.explanation, /only benefits users with visual impairments/);
  }
  assert.ok(identification.every((question) => !/_{3,}|complete the sentence/i.test(question.prompt)));
});

test("summary uses source summary sections and skips assessments and references", () => {
  const summary = createSummaryText(
    [
      "TOPIC 1",
      "Interaction Design",
      "Summary",
      "Good design makes system state clear and helps users recover from errors.",
      "Assessment",
      "Which button should a user select?",
      "References",
      "A sample citation that should not enter the summary.",
    ].join("\n"),
  );

  assert.match(summary, /Good design makes system state clear/);
  assert.doesNotMatch(summary, /Which button|sample citation/);
});

test("selection creates only the chosen summary and reviewer outputs", () => {
  const result = createImportedMaterialDrafts("Handover", sample, [
    "summary",
    "reviewer",
  ]);
  assert.deepEqual(
    Array.from(result.materials, (material) => material.title),
    ["Handover — Summary", "Handover — Reviewer"],
  );
  assert.deepEqual(Array.from(result.skippedTypes), []);
  assert.ok(result.materials.every((material) => material.kind === "notes"));
  assert.deepEqual(
    Array.from(result.materials, (material) => material.noteType),
    ["summary", "reviewer"],
  );
});

test("the source supports a lecture-style reviewer plus separate flashcard and quiz materials", () => {
  const result = createImportedMaterialDrafts("Handover", sample, [
    "reviewer",
    "flashcards",
    "multiple",
    "identification",
    "true_false",
  ]);
  const reviewer = result.materials.find(
    (material) => material.noteType === "reviewer",
  );
  const flashcards = result.materials.find(
    (material) => material.kind === "flashcards",
  );
  const quiz = result.materials.find((material) => material.kind === "quiz");
  const sourceSentence =
    "Control layout refers to the physical arrangement, grouping, and spacing of interface controls.";

  assert.ok(reviewer?.notes.includes(sourceSentence));
  assert.doesNotMatch(reviewer.notes, /Quick recall cues|Flashcard ideas/i);
  assert.ok(flashcards?.cards.some((card) => card.back.includes(sourceSentence)));
  assert.ok(flashcards.cards.every((card) => !/_{3,}|complete the sentence/i.test(card.front)));
  assert.ok(
    quiz?.questions.some(
      (question) =>
        question.type === "multiple" &&
        question.explanation?.includes(sourceSentence),
    ),
  );
});

test("selected options create flashcards and a mixed quiz including true/false", () => {
  const result = createImportedMaterialDrafts("Handover", sample, [
    "flashcards",
    "multiple",
    "identification",
    "true_false",
  ]);
  const flashcards = result.materials.find(
    (material) => material.kind === "flashcards",
  );
  const quiz = result.materials.find((material) => material.kind === "quiz");
  assert.ok(flashcards?.cards.length > 0);
  assert.ok(quiz?.questions.some((question) => question.type === "multiple"));
  assert.ok(
    quiz?.questions.some((question) => question.type === "identification"),
  );
  assert.ok(quiz?.questions.some((question) => question.type === "true_false"));
  const sourceTerms = new Set([
    "handover log",
    "control layout",
    "feedback",
    "maintenance checklist",
  ]);
  for (const question of quiz.questions) {
    if (question.type === "multiple") {
      assert.equal(question.options.length, 4);
      assert.equal(question.answer, question.options[question.correctIndex]);
      assert.equal(new Set(question.options.map((value) => value.toLowerCase())).size, 4);
      assert.ok(question.options.every((option) => sourceTerms.has(option.toLowerCase())));
      assert.match(question.prompt, /^Which term matches this description\?/);
      assert.doesNotMatch(question.prompt, /_{3,}|fill[ -]?in|complete the sentence|missing word/i);
      assert.match(question.explanation, /Source definition:/);
    }
    if (question.type === "identification") {
      assert.doesNotMatch(question.prompt, /_{3,}|complete the sentence|missing word/i);
    }
    if (question.type === "true_false") {
      assert.deepEqual(Array.from(question.options), ["True", "False"]);
      assert.equal(question.answer, question.options[question.correctIndex]);
    }
  }
  assert.ok(quiz.questions.filter((question) => question.type === "identification").length <= 4);
  assert.ok(flashcards.cards.every((card) => !/_{3,}|complete the sentence/i.test(card.front)));
});

test("insufficient text reports unsupported selected drafts without inventing quiz items", () => {
  const result = createImportedMaterialDrafts("Short note", "One tiny line.", [
    "flashcards",
    "multiple",
    "identification",
    "true_false",
  ]);
  assert.equal(result.materials.length, 0);
  assert.equal(result.skippedTypes.length, 4);
  assert.equal(createLearningDrafts("One tiny line.").questions.length, 0);
});
