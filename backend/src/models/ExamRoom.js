import mongoose from "mongoose";

export const EXAM_SUBJECTS = ["HTML/CSS/JS", "C Programming", "Python", "Java"];

const examQuestionSchema = new mongoose.Schema(
  {
    questionNumber: { type: Number, required: true, min: 1 },
    prompt: { type: String, required: true, trim: true },
    maxMarks: { type: Number, default: 10, min: 0 },
    // Optional per-question time budget. null = disabled for this question;
    // a positive number (minutes) enables the student-side countdown for it.
    timeLimitMinutes: { type: Number, default: null, min: 0 },
  },
  { _id: false }
);

const examRoomSchema = new mongoose.Schema(
  {
    roomCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    title: { type: String, required: true, trim: true },
    subject: {
      type: String,
      required: true,
      enum: EXAM_SUBJECTS,
    },
    durationMinutes: { type: Number, required: true, min: 1 },
    questions: {
      type: [examQuestionSchema],
      required: true,
      validate: {
        validator: (items) => Array.isArray(items) && items.length > 0,
        message: "An exam room needs at least one question.",
      },
      default: [],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    isActive: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

examRoomSchema.index({ createdBy: 1, createdAt: -1 });

export const ExamRoom = mongoose.model("ExamRoom", examRoomSchema);
