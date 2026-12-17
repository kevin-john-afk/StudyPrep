const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");
const babel = require("@babel/core");

const sourcePath = path.join(__dirname, "..", "src", "lib", "materialQuizLogic.js");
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
  getCorrectAnswer,
  isAnswerCorrect,
  resolveAnswerSubmission,
} = moduleObject.exports;

test("saved fill-in identification accepts a typed answer and marks a wrong answer incorrect", () => {
  const question = {
    type: "identification",
    prompt: "Complete the sentence: A cue that begins an action is a _____.",
    options: ["", "", "", ""],
    correctIndex: 0,
    answer: "retrieval cue",
  };

  assert.equal(isAnswerCorrect(question, "  RETRIEVAL   CUE "), true);
  assert.equal(isAnswerCorrect(question, "wrong answer"), false);
  assert.equal(isAnswerCorrect(question, ""), false);
  assert.equal(getCorrectAnswer(question), "retrieval cue");
});

test("a Pressable event falls back to the typed identification response", () => {
  const typedAnswer = "wrong answer";
  const nativePressEvent = { nativeEvent: { pageX: 0, pageY: 0 } };
  const submitted = resolveAnswerSubmission(nativePressEvent, typedAnswer);

  assert.equal(submitted, typedAnswer);
  assert.equal(
    isAnswerCorrect({ type: "identification", answer: "correct answer" }, submitted),
    false,
  );
  assert.equal(resolveAnswerSubmission(undefined, typedAnswer), typedAnswer);
});

test("multiple-choice and true/false answers are checked by selected option index", () => {
  const multipleChoice = {
    type: "multiple",
    options: ["A", "B", "C", "D"],
    correctIndex: 1,
  };
  const trueFalse = {
    type: "true_false",
    options: ["True", "False"],
    correctIndex: 0,
  };

  assert.equal(isAnswerCorrect(multipleChoice, 1), true);
  assert.equal(isAnswerCorrect(multipleChoice, 0), false);
  assert.equal(getCorrectAnswer(multipleChoice), "B");
  assert.equal(isAnswerCorrect(trueFalse, 0), true);
  assert.equal(isAnswerCorrect(trueFalse, 1), false);
  assert.equal(getCorrectAnswer(trueFalse), "True");
});
