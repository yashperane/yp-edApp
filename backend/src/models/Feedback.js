import mongoose from "mongoose";

const feedbackSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  role: { type: String, default: "Student", trim: true },
  contact: { type: String, required: true, trim: true },
  type: {
    type: String,
    enum: ["Feedback", "Bug Report", "Feature Request"],
    default: "Feedback",
  },
  message: { type: String, required: true, trim: true },
  createdAt: { type: Date, default: Date.now },
});

export const Feedback = mongoose.model("Feedback", feedbackSchema);
