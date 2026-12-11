import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import { connectDb } from "./src/config/db.js";
import { hintsRouter } from "./src/routes/hints.js";
import {
  publicVerifyHandler,
  vivaRouter,
  verifyAnswersHandler,
} from "./src/routes/viva.js";
import { adminRouter } from "./src/routes/admin.js";
import { authRouter } from "./src/routes/auth.js";
import { examRouter } from "./src/routes/exam.js";
import { feedbackRouter } from "./src/routes/feedback.js";
import { getQueueStatus } from "./src/services/aiService.js";

dotenv.config({ path: new URL(".env", import.meta.url) });

const app = express();
const port = Number(process.env.PORT) || 5000;
const allowedOrigin = process.env.FRONTEND_ORIGIN || "http://localhost:5173";
const allowedOrigins = new Set(
  allowedOrigin.split(",").map((item) => item.trim()).filter(Boolean)
);

app.set("trust proxy", 1);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin) || isLocalDevOrigin(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error("Origin is not allowed by CORS."));
    },
    methods: ["GET", "POST", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-admin-password"],
  })
);
app.use(express.json({ limit: "120kb" }));

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "CodeVerify",
    model: process.env.GEMINI_PRIMARY_MODEL || "gemini-3.5-flash-lite",
    nvidiaConfigured: Boolean(process.env.NVIDIA_API_KEY),
    queue: getQueueStatus(),
  });
});

app.use("/api/auth", authRouter);
app.use("/api/exam", examRouter);
app.use("/api/hints", hintsRouter);
app.use("/api/viva", vivaRouter);
app.post("/api/verify-answers", verifyAnswersHandler);
app.get("/api/verify/:verificationId", publicVerifyHandler);
app.use("/api/admin", adminRouter);
app.use("/api/feedback", feedbackRouter);

app.use((req, res) => {
  res.status(404).json({ error: `No route for ${req.method} ${req.path}` });
});

function isLocalDevOrigin(origin) {
  if (process.env.NODE_ENV === "production") return false;
  try {
    const url = new URL(origin);
    return (
      (url.hostname === "localhost" || url.hostname === "127.0.0.1") &&
      url.port === "5173"
    );
  } catch {
    return false;
  }
}

async function isCodeVerifyAlreadyRunning() {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/health`, {
      signal: AbortSignal.timeout(750),
    });
    if (!response.ok) return false;
    const payload = await response.json();
    return payload?.service === "CodeVerify";
  } catch {
    return false;
  }
}

isCodeVerifyAlreadyRunning()
  .then((alreadyRunning) => {
    if (alreadyRunning) {
      console.log(`CodeVerify is already running on port ${port}.`);
      process.exit(0);
    }
    return connectDb();
  })
  .then(() => {
    const server = app.listen(port, () => {
      console.log(`CodeVerify API running on port ${port}`);
    });

    server.on("error", (error) => {
      if (error.code === "EADDRINUSE") {
        console.warn(`Port ${port} is already in use. Another CodeVerify server is running.`);
        process.exit(0);
      }
      console.error("Failed to start server:", error.message);
      process.exit(1);
    });
  })
  .catch((error) => {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  });
