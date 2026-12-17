import test from "node:test";
import assert from "node:assert/strict";
import {
  aiRequestSchema,
  friendInviteCodeSchema,
  friendRequestActionSchema,
  materialSchema,
  registerSchema,
} from "../src/validation.js";

const validNote = {
  id: "note_12345678",
  kind: "notes",
  title: "Handover notes",
  notes:
    "Before a handover, the outgoing operator records the equipment condition and current warnings.",
};

const validQuiz = {
  id: "quiz_12345678",
  kind: "quiz",
  title: "Handover quiz",
  questions: [
    {
      type: "multiple",
      prompt: "What is recorded before the handover?",
      options: [
        "Equipment condition",
        "A personal address",
        "A forecast",
        "A new purchase",
      ],
      correctIndex: 0,
      answer: "Equipment condition",
      explanation: "",
    },
  ],
};

test("material schema accepts valid notes, summary, and reviewer resources", () => {
  assert.equal(materialSchema.safeParse(validNote).success, true);
  assert.equal(
    materialSchema.safeParse({ ...validNote, noteType: "summary" }).success,
    true,
  );
  assert.equal(
    materialSchema.safeParse({ ...validNote, noteType: "reviewer" }).success,
    true,
  );
});

test("note subtypes are limited to notes materials", () => {
  assert.equal(
    materialSchema.safeParse({ ...validQuiz, noteType: "reviewer" }).success,
    false,
  );
  assert.equal(
    materialSchema.safeParse({ ...validNote, noteType: "flashcards" }).success,
    false,
  );
});

test("material schema accepts a valid quiz resource with exactly four distinct options", () => {
  assert.equal(materialSchema.safeParse(validQuiz).success, true);
});

test("material schema accepts a valid true/false question with two fixed options", () => {
  const trueFalseQuiz = structuredClone(validQuiz);
  trueFalseQuiz.questions[0] = {
    type: "true_false",
    prompt: "The supervisor signs off after the review. True or false?",
    options: ["True", "False"],
    correctIndex: 1,
    answer: "False",
    explanation: "The source does not include that requirement.",
  };
  assert.equal(materialSchema.safeParse(trueFalseQuiz).success, true);
});

test("material schema rejects inconsistent true/false options and answer", () => {
  const invalid = structuredClone(validQuiz);
  invalid.questions[0] = {
    type: "true_false",
    prompt: "A process is complete. True or false?",
    options: ["True", "False"],
    correctIndex: 0,
    answer: "False",
    explanation: "",
  };
  assert.equal(materialSchema.safeParse(invalid).success, false);
});

test("material schema rejects duplicate multiple-choice options", () => {
  const invalid = structuredClone(validQuiz);
  invalid.questions[0].options[3] = "equipment condition";
  assert.equal(materialSchema.safeParse(invalid).success, false);
});

test("registration requires an adult professional-use attestation and long password", () => {
  assert.equal(
    registerSchema.safeParse({
      email: "adult@example.test",
      password: "LongEnough!2026",
      adultProfessionalAttested: true,
    }).success,
    true,
  );
  assert.equal(
    registerSchema.safeParse({
      email: "adult@example.test",
      password: "LongEnough!2026",
      adultProfessionalAttested: false,
    }).success,
    false,
  );
  assert.equal(
    registerSchema.safeParse({
      email: "adult@example.test",
      password: "short",
      adultProfessionalAttested: true,
    }).success,
    false,
  );
});

test("friend invite codes normalize case and request actions stay strict", () => {
  const parsed = friendInviteCodeSchema.safeParse({ inviteCode: "ab3cdefghj" });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.inviteCode, "AB3CDEFGHJ");
  assert.equal(friendInviteCodeSchema.safeParse({ inviteCode: "AB3CDEFGI0" }).success, false);
  assert.equal(friendInviteCodeSchema.safeParse({ inviteCode: "AB3CDEFGHJ", email: "private@example.test" }).success, false);
  assert.equal(friendRequestActionSchema.safeParse({ action: "accept" }).success, true);
  assert.equal(friendRequestActionSchema.safeParse({ action: "share" }).success, false);
});

test("AI endpoint accepts only selected text and explicit consent fields", () => {
  const selectedText = "A ".repeat(50);
  assert.equal(
    aiRequestSchema.safeParse({
      selectedText,
      onlySelectedText: true,
      consentToGeminiFreeTier: true,
    }).success,
    true,
  );
  assert.equal(
    aiRequestSchema.safeParse({
      selectedText,
      onlySelectedText: true,
      consentToGeminiFreeTier: false,
    }).success,
    false,
  );
  assert.equal(
    aiRequestSchema.safeParse({
      selectedText,
      onlySelectedText: true,
      consentToGeminiFreeTier: true,
      image: "data:image/png;base64,...",
    }).success,
    false,
  );
});
