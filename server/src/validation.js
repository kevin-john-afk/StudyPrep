import { z } from "zod";

const safeId = z
  .string()
  .min(8)
  .max(100)
  .regex(
    /^[a-zA-Z0-9_-]+$/,
    "Use letters, numbers, underscores, or hyphens for the material ID.",
  );
const nonBlank = (max) => z.string().trim().min(1).max(max);
const explanation = z.string().trim().max(1200).optional().default("");

const questionSchema = z
  .object({
    type: z.enum(["multiple", "identification", "true_false"]),
    prompt: nonBlank(1000),
    options: z.array(z.string().max(500)).min(2).max(4),
    correctIndex: z.number().int().min(0).max(3),
    answer: z.string().trim().max(500),
    explanation,
  })
  .strict()
  .superRefine((question, context) => {
    if (question.type === "identification") {
      if (question.options.length !== 4) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["options"],
          message: "Identification questions must keep four empty option slots.",
        });
      }
      if (!question.answer) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["answer"],
          message: "Add the expected answer.",
        });
      }
      return;
    }

    if (question.type === "true_false") {
      const choices = question.options.map((option) => option.trim().toLowerCase());
      if (
        choices.length !== 2 ||
        choices[0] !== "true" ||
        choices[1] !== "false" ||
        question.correctIndex > 1 ||
        question.answer.trim().toLowerCase() !== choices[question.correctIndex]
      ) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["options"],
          message:
            'True/false questions must use the choices ["True", "False"] and a matching correct answer.',
        });
      }
      return;
    }

    if (question.options.length !== 4) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["options"],
        message: "Multiple-choice questions require four options.",
      });
    }
    if (question.options.some((option) => !option.trim())) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["options"],
        message: "Fill all four options.",
      });
    }
    const normalized = question.options.map((option) =>
      option.trim().replace(/\s+/g, " ").toLowerCase(),
    );
    if (new Set(normalized).size !== normalized.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["options"],
        message: "Multiple-choice options must be distinct.",
      });
    }
    if (
      question.correctIndex >= 4 ||
      question.answer !== question.options[question.correctIndex]
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["answer"],
        message: "The saved answer must match the selected correct option.",
      });
    }
  });

const cardSchema = z
  .object({ front: nonBlank(2000), back: nonBlank(4000) })
  .strict();

export const materialSchema = z
  .object({
    id: safeId,
    kind: z.enum(["notes", "flashcards", "quiz"]),
    noteType: z.enum(["notes", "summary", "reviewer"]).optional(),
    title: nonBlank(120),
    notes: z.string().trim().max(100_000).optional(),
    cards: z.array(cardSchema).max(100).optional(),
    questions: z.array(questionSchema).max(100).optional(),
  })
  .strict()
  .superRefine((material, context) => {
    if (material.kind !== "notes" && material.noteType !== undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["noteType"],
        message: "Only notes records can have a note type.",
      });
    }

    if (material.kind === "notes") {
      if (!material.notes?.trim()) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["notes"],
          message: "Notes cannot be empty.",
        });
      }
      if (material.cards || material.questions) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Notes records cannot also contain cards or quiz questions.",
        });
      }
    } else if (material.kind === "flashcards") {
      if (!material.cards?.length) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["cards"],
          message: "Add at least one flashcard.",
        });
      }
      if (material.notes !== undefined || material.questions) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Flashcard records cannot also contain notes or quiz questions.",
        });
      }
    } else {
      if (!material.questions?.length) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["questions"],
          message: "Add at least one quiz question.",
        });
      }
      if (material.notes !== undefined || material.cards) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Quiz records cannot also contain notes or flashcards.",
        });
      }
    }
  });

const accountEmailSchema = z.string().trim().email().max(254);

export const registerSchema = z
  .object({
    email: accountEmailSchema,
    password: z.string().min(12).max(128),
    adultProfessionalAttested: z.literal(true),
  })
  .strict();

export const loginSchema = z
  .object({
    email: accountEmailSchema,
    password: z.string().min(1).max(128),
  })
  .strict();

export const profileSchema = z
  .object({
    displayName: nonBlank(32),
  })
  .strict();

export const friendInviteCodeSchema = z
  .object({
    inviteCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-HJ-NP-Z2-9]{10}$/),
  })
  .strict();

export const friendRequestActionSchema = z
  .object({
    action: z.enum(["accept", "decline", "cancel"]),
  })
  .strict();

export const accountIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/);

export const passwordResetRequestSchema = z
  .object({ email: accountEmailSchema })
  .strict();

export const passwordResetSchema = z
  .object({
    email: accountEmailSchema,
    code: z.string().regex(/^\d{12}$/),
    newPassword: z.string().min(12).max(128),
  })
  .strict();

export const renameSchema = z.object({ title: nonBlank(120) }).strict();

export const aiRequestSchema = z
  .object({
    selectedText: z.string().trim().min(80).max(8000),
    onlySelectedText: z.literal(true),
    consentToGeminiFreeTier: z.literal(true),
  })
  .strict();

export function formatZodIssues(error) {
  return error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}
