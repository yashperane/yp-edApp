import mongoose from "mongoose";

const questionSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    question: { type: String, required: true },
    options: { type: [String], required: true },
    correctIndex: { type: Number, required: true, min: 0, max: 3 },
  },
  { _id: false }
);

const vivaSessionSchema = new mongoose.Schema(
  {
    sessionId: { type: String, required: true, unique: true, index: true },
    studentName: { type: String, required: true },
    rollNo: { type: Number, required: true, min: 1, max: 60 },
    problemTitle: { type: String, required: true },
    submittedCode: { type: String, required: true },
    questions: { type: [questionSchema], required: true },
    consumed: { type: Boolean, default: false },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true }
);

export const VivaSession = mongoose.model("VivaSession", vivaSessionSchema);
