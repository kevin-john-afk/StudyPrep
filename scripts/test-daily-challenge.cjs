const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const babel = require('@babel/core');

const sourcePath = path.join(__dirname, '..', 'src', 'data', 'dailyChallengeQuestions.js');
const transformed = babel.transformSync(fs.readFileSync(sourcePath, 'utf8'), {
  babelrc: false,
  configFile: false,
  plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')],
}).code;
const moduleObject = { exports: {} };
vm.runInNewContext(transformed, {
  module: moduleObject,
  exports: moduleObject.exports,
  require,
  console,
});
const {
  DAILY_CHALLENGE_QUESTION_COUNT,
  getDailyChallengeQuestions,
} = moduleObject.exports;

function getSignature(date) {
  return Array.from(getDailyChallengeQuestions(date), (question) => question.question)
    .sort()
    .join('\n');
}

test('the same local date always returns the same daily challenge', () => {
  const morning = new Date(2026, 10, 26, 8, 15);
  const evening = new Date(2026, 10, 26, 23, 45);
  assert.equal(
    JSON.stringify(getDailyChallengeQuestions(morning)),
    JSON.stringify(getDailyChallengeQuestions(evening)),
  );
});

test('the challenge refreshes to a different set each day', () => {
  const signatures = new Set();
  let previousSignature = null;

  for (let offset = 0; offset < 60; offset += 1) {
    const date = new Date(2026, 10, 1 + offset, 12);
    const signature = getSignature(date);
    assert.notEqual(signature, previousSignature, `challenge repeated on ${date.toDateString()}`);
    assert.equal(signatures.has(signature), false, `challenge repeated within the 60-day test window`);
    signatures.add(signature);
    previousSignature = signature;
  }
});

test('each daily challenge contains five distinct, answerable questions', () => {
  const questions = getDailyChallengeQuestions(new Date(2026, 10, 26));
  assert.equal(questions.length, DAILY_CHALLENGE_QUESTION_COUNT);
  assert.equal(new Set(Array.from(questions, (question) => question.question)).size, questions.length);

  for (const question of questions) {
    assert.ok(question.category);
    assert.ok(question.question);
    assert.equal(question.options.length, 3);
    assert.ok(Number.isInteger(question.answer));
    assert.ok(question.answer >= 0 && question.answer < question.options.length);
    assert.ok(question.options[question.answer]);
    assert.ok(question.note);
  }
});
