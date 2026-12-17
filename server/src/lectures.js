export const BUILTIN_LECTURES = Object.freeze([
  { id: "learning-how-to-learn", title: "Learning how to learn" },
  { id: "building-better-habits", title: "Building better habits" },
  { id: "focus-productivity", title: "Focus & productivity" },
  { id: "remembering-more", title: "Remembering more" },
  { id: "general-knowledge", title: "General Knowledge" },
  { id: "basic-economy", title: "Basic Economy" },
]);

export const BUILTIN_LECTURE_BY_ID = new Map(
  BUILTIN_LECTURES.map((lecture) => [lecture.id, lecture]),
);
