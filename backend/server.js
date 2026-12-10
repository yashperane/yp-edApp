import "dotenv/config";
import express from "express";
import cors from "cors";
import { connectDb } from "./src/config/db.js";
import { hintsRouter } from "./src/routes/hints.js";
import { vivaRouter, verifyAnswersHandler } from "./src/routes/viva.js";
import { adminRouter } from "./src/routes/admin.js";
import { getQueueStatus } from "./src/services/gemini.js";

const app = express();
const port = Number(process.env.PORT) || 5000;
const allowedOrigin = process.env.FRONTEND_ORIGIN || "http://localhost:5173";

app.set("trust proxy", 1);

app.use(
  cors({
    origin: allowedOrigin.split(",").map((item) => item.trim()),
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-admin-password"],
  })
);
app.use(express.json({ limit: "120kb" }));

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "CodeVerify",
    model: process.env.GEMINI_MODEL || "gemini-2.5-flash-lite",
    queue: getQueueStatus(),
  });
});

app.use("/api/hints", hintsRouter);
app.use("/api/viva", vivaRouter);
app.post("/api/verify-answers", verifyAnswersHandler);
app.use("/api/admin", adminRouter);

app.use((req, res) => {
  res.status(404).json({ error: `No route for ${req.method} ${req.path}` });
});

connectDb()
  .then(() => {
    app.listen(port, () => {
      console.log(`CodeVerify API running on port ${port}`);
    });
  })
  .catch((error) => {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  });
