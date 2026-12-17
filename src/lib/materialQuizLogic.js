export function normalizeAnswer(value) {
  return typeof value === "string"
    ? value.trim().replace(/\s+/g, " ").toLowerCase()
    : "";
}

/**
 * Pressable callbacks receive a native event. Only an explicit text or option
 * index is a submitted answer; otherwise use the controlled response in state.
 */
export function resolveAnswerSubmission(response, currentResponse) {
  return typeof response === "string" || Number.isInteger(response)
    ? response
    : currentResponse;
}

export function isAnswerCorrect(question, response) {
  if (!question || typeof question !== "object") return false;
  if (question.type === "identification") {
    const submitted = normalizeAnswer(response);
    return Boolean(submitted) && submitted === normalizeAnswer(question.answer);
  }
  return Number.isInteger(response) && response === question.correctIndex;
}

export function getCorrectAnswer(question) {
  if (!question || typeof question !== "object") return "";
  return question.type === "identification"
    ? question.answer
    : question.options?.[question.correctIndex] ?? "";
}
