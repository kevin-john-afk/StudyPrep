import test from "node:test";
import assert from "node:assert/strict";
import { aiRequestSchema } from "../src/validation.js";
import { validateGeneratedQuiz, AiProviderError } from "../src/ai.js";

const validQuestion = (index = 0) => ({
  prompt: `Question ${index + 1}?`,
  options: [
    `Correct ${index + 1}`,
    "Incorrect A",
    "Incorrect B",
    "Incorrect C",
  ],
  correctIndex: 0,
  explanation: "This answer is supported by the selected passage.",
});
const validQuiz = () => ({
  status: "ok",
  title: "Synthetic training quiz",
  questions: Array.from({ length: 5 }, (_, index) => validQuestion(index)),
});
const selected = "Synthetic training passage with clear procedures. ".repeat(3);

const cases = [
  [
    "AI-01",
    "Valid process selection is accepted",
    () =>
      aiRequestSchema.safeParse({
        selectedText: selected,
        onlySelectedText: true,
        consentToGeminiFreeTier: true,
      }).success,
    true,
  ],
  [
    "AI-02",
    "No explicit provider consent is rejected",
    () =>
      aiRequestSchema.safeParse({
        selectedText: selected,
        onlySelectedText: true,
        consentToGeminiFreeTier: false,
      }).success,
    false,
  ],
  [
    "AI-03",
    "Empty selected text is rejected",
    () =>
      aiRequestSchema.safeParse({
        selectedText: "",
        onlySelectedText: true,
        consentToGeminiFreeTier: true,
      }).success,
    false,
  ],
  [
    "AI-04",
    "Selection below minimum length is rejected",
    () =>
      aiRequestSchema.safeParse({
        selectedText: "Too short.",
        onlySelectedText: true,
        consentToGeminiFreeTier: true,
      }).success,
    false,
  ],
  [
    "AI-05",
    "Oversized selected text is rejected",
    () =>
      aiRequestSchema.safeParse({
        selectedText: "x".repeat(8001),
        onlySelectedText: true,
        consentToGeminiFreeTier: true,
      }).success,
    false,
  ],
  [
    "AI-06",
    "Source image/PDF fields are rejected",
    () =>
      aiRequestSchema.safeParse({
        selectedText: selected,
        onlySelectedText: true,
        consentToGeminiFreeTier: true,
        file: { mimeType: "application/pdf" },
      }).success,
    false,
  ],
  [
    "AI-07",
    "Exactly five structured questions pass output validation",
    () => validateGeneratedQuiz(validQuiz()).questions.length,
    5,
  ],
  [
    "AI-08",
    "Four-question model output fails closed",
    () => {
      try {
        validateGeneratedQuiz({
          ...validQuiz(),
          questions: validQuiz().questions.slice(0, 4),
        });
        return "accepted";
      } catch (error) {
        return error.code;
      }
    },
    "AI_OUTPUT_INVALID",
  ],
  [
    "AI-09",
    "Duplicate options fail closed",
    () => {
      const quiz = validQuiz();
      quiz.questions[0].options[3] = quiz.questions[0].options[0];
      try {
        validateGeneratedQuiz(quiz);
        return "accepted";
      } catch (error) {
        return error.code;
      }
    },
    "AI_OUTPUT_INVALID",
  ],
  [
    "AI-10",
    "Insufficient-content output becomes a safe fallback",
    () => {
      try {
        validateGeneratedQuiz({
          status: "insufficient",
          title: "Not enough material",
          questions: [],
        });
        return "accepted";
      } catch (error) {
        return error instanceof AiProviderError ? error.code : "unexpected";
      }
    },
    "AI_INSUFFICIENT_TEXT",
  ],
];

for (const [id, description, actual, expected] of cases) {
  test(`${id} · ${description}`, () => {
    assert.equal(actual(), expected);
  });
}
