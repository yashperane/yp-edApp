import mongoose from "mongoose";

const hintCacheSchema = new mongoose.Schema(
  {
    cacheKey: { type: String, required: true, unique: true, index: true },
    subject: { type: String, required: true },
    problemTitle: { type: String, required: true },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

export const HintCache = mongoose.model("HintCache", hintCacheSchema);
