import mongoose from "mongoose";

const submissionSchema = new mongoose.Schema(
  {
    studentName: { type: String, required: true, trim: true },
    rollNo: { type: Number, required: true, min: 1, max: 60, index: true },
    problemTitle: { type: String, required: true, trim: true, index: true },
    submittedCode: { type: String, required: true },
    score: { type: Number, required: true, min: 0, max: 3 },
    verifiedAt: { type: Date, default: Date.now },
    uniqueVerificationId: { type: String, required: true, unique: true, index: true },
  },
  { timestamps: true }
);

submissionSchema.index({ rollNo: 1, problemTitle: 1, verifiedAt: -1 });

export const Submission = mongoose.model("Submission", submissionSchema);
