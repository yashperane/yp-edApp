import { spawn } from "child_process";
import { fileURLToPath } from "url";

const port = Number(process.env.PORT) || 5000;

if (await isCodeVerifyRunning()) {
  console.log("MongoDB connected");
  console.log(`CodeVerify API running on port ${port}`);
  process.exit(0);
}

const nodemonCli = fileURLToPath(
  new URL("../node_modules/nodemon/bin/nodemon.js", import.meta.url)
);

const nodemon = spawn(process.execPath, [nodemonCli, "server.js"], {
  stdio: "inherit",
});

nodemon.on("error", (error) => {
  console.error(`Could not start nodemon: ${error.message}`);
  process.exit(1);
});

nodemon.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code || 0);
});

async function isCodeVerifyRunning() {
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
