import mongoose from "mongoose";

const violationsSchema = new mongoose.Schema(
  {
    tabSwitches: { type: Number, default: 0, min: 0 },
    copyPasteAttempts: { type: Number, default: 0, min: 0 },
    screenshotAttempts: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const completedQuestionSchema = new mongoose.Schema(
  {
    questionNumber: { type: Number, required: true, min: 1 },
    questionStatement: { type: String, required: true, trim: true },
    submittedCode: { type: String, required: true },
    score: { type: Number, required: true, min: 0, max: 5 },
    vivaScore: { type: String, trim: true },
    status: { type: String, trim: true, default: "Passed" },
    violations: { type: violationsSchema, default: () => ({}) },
    verifiedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false }
);

const submissionSchema = new mongoose.Schema(
  {
    studentName: { type: String, required: true, trim: true },
    rollNo: { type: String, required: true, trim: true, index: true },
    subject: {
      type: String,
      required: true,
      enum: ["C Programming", "HTML & CSS", "JavaScript"],
      index: true,
    },
    assignmentTitle: { type: String, required: true, trim: true, index: true },
    totalQuestions: { type: Number, required: true, min: 1, max: 100 },
    uniqueVerificationId: { type: String, required: true, unique: true, index: true },
    securityHash: { type: String, required: true },
    completedQuestions: {
      type: [completedQuestionSchema],
      required: true,
      default: [],
    },
  },
  { timestamps: true }
);

submissionSchema.index(
  { studentName: 1, rollNo: 1, subject: 1, assignmentTitle: 1 },
  { unique: true }
);
submissionSchema.index({ subject: 1, assignmentTitle: 1, updatedAt: -1 });

export const Submission = mongoose.model("Submission", submissionSchema);
