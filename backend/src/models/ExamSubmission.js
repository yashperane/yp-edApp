import mongoose from "mongoose";

const examAnswerSchema = new mongoose.Schema(
  {
    questionNumber: { type: Number, required: true, min: 1 },
    code: { type: String, default: "" },
    score: { type: Number, default: 0 },
    feedback: { type: String, default: "" },
  },
  { _id: false }
);

const violationsSchema = new mongoose.Schema(
  {
    tabSwitches: { type: Number, default: 0, min: 0 },
    copyPasteAttempts: { type: Number, default: 0, min: 0 },
    screenshotAttempts: { type: Number, default: 0, min: 0 },
    logs: { type: [String], default: [] },
  },
  { _id: false }
);

const examSubmissionSchema = new mongoose.Schema(
  {
    roomId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ExamRoom",
      required: true,
      index: true,
    },
    roomCode: { type: String, required: true, uppercase: true, trim: true, index: true },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    studentName: { type: String, required: true, trim: true },
    rollNo: { type: String, required: true, trim: true },
    answers: { type: [examAnswerSchema], default: [] },
    totalScore: { type: Number, default: 0 },
    maxTotalScore: { type: Number, default: 0 },
    violations: { type: violationsSchema, default: () => ({}) },
    status: {
      type: String,
      enum: ["in-progress", "submitted", "auto-submitted"],
      default: "in-progress",
      index: true,
    },
    startedAt: { type: Date, default: Date.now },
    submittedAt: { type: Date },
  },
  { timestamps: true }
);

// One submission per student per room (join is create-or-resume).
examSubmissionSchema.index({ roomId: 1, studentId: 1 }, { unique: true });
examSubmissionSchema.index({ roomCode: 1, status: 1 });

export const ExamSubmission = mongoose.model("ExamSubmission", examSubmissionSchema);
