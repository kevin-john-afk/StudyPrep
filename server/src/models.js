import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    passwordHash: { type: String, required: true, select: false },
    sessionVersion: { type: Number, required: true, default: 0, select: false },
    passwordResetCodeHash: { type: String, select: false },
    passwordResetExpiresAt: { type: Date, select: false },
    passwordResetSentAt: { type: Date, select: false },
    adultProfessionalAttested: {
      type: Boolean,
      required: true,
      default: false,
    },
    displayName: { type: String, trim: true, maxlength: 32 },
    friendCode: {
      type: String,
      trim: true,
      uppercase: true,
      minlength: 10,
      maxlength: 10,
      select: false,
    },
    avatarData: { type: Buffer, select: false },
    avatarContentType: { type: String, select: false },
    avatarUpdatedAt: { type: Date },
    completedLectures: {
      type: [
        new mongoose.Schema(
          {
            lessonId: { type: String, required: true },
            completedAt: { type: Date, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
  },
  { timestamps: true, versionKey: false },
);
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ friendCode: 1 }, { unique: true, sparse: true });

const cardSchema = new mongoose.Schema(
  {
    front: { type: String, required: true },
    back: { type: String, required: true },
  },
  { _id: false },
);
const questionSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["multiple", "identification", "true_false"],
      required: true,
    },
    prompt: { type: String, required: true },
    options: { type: [String], required: true },
    correctIndex: { type: Number, required: true },
    answer: { type: String, required: true },
    explanation: { type: String, default: "" },
  },
  { _id: false },
);

const materialSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StudyPrepUser",
      required: true,
      index: true,
    },
    materialId: { type: String, required: true },
    kind: {
      type: String,
      enum: ["notes", "flashcards", "quiz"],
      required: true,
    },
    noteType: { type: String, enum: ["notes", "summary", "reviewer"] },
    title: { type: String, required: true },
    notes: { type: String },
    cards: { type: [cardSchema] },
    questions: { type: [questionSchema] },
  },
  { timestamps: true, versionKey: false, minimize: false },
);
materialSchema.index({ ownerId: 1, materialId: 1 }, { unique: true });
materialSchema.index({ ownerId: 1, updatedAt: -1 });

const friendshipSchema = new mongoose.Schema(
  {
    lowUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StudyPrepUser",
      required: true,
    },
    highUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StudyPrepUser",
      required: true,
    },
    requesterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StudyPrepUser",
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "accepted"],
      required: true,
      default: "pending",
    },
    respondedAt: { type: Date },
  },
  { timestamps: true, versionKey: false },
);
friendshipSchema.index({ lowUserId: 1, highUserId: 1 }, { unique: true });
friendshipSchema.index({ lowUserId: 1, status: 1, updatedAt: -1 });
friendshipSchema.index({ highUserId: 1, status: 1, updatedAt: -1 });

export const User =
  mongoose.models.StudyPrepUser || mongoose.model("StudyPrepUser", userSchema);
export const Material =
  mongoose.models.StudyPrepMaterial ||
  mongoose.model("StudyPrepMaterial", materialSchema);
export const Friendship =
  mongoose.models.StudyPrepFriendship ||
  mongoose.model("StudyPrepFriendship", friendshipSchema);
export { mongoose };
