const windows = new Map();

function prune(now, windowMs) {
  for (const [key, stamp] of windows.entries()) {
    if (now - stamp > windowMs * 4) windows.delete(key);
  }
}

export function createRateLimiter({ windowMs = 30_000, message } = {}) {
  return (req, res, next) => {
    const now = Date.now();
    prune(now, windowMs);

    const ip = req.headers["x-forwarded-for"]?.toString().split(",")[0].trim() || req.ip || "unknown";
    const roll = req.body?.rollNo ? `roll:${req.body.rollNo}` : "roll:na";
    const key = `${ip}|${roll}|${req.path}`;
    const last = windows.get(key);

    if (last && now - last < windowMs) {
      const retryAfter = Math.ceil((windowMs - (now - last)) / 1000);
      res.setHeader("Retry-After", String(retryAfter));
      return res.status(429).json({
        error: message || "Please wait a few seconds before requesting again. This protects the free Gemini quota for the whole class.",
        retryAfter,
        queued: true,
      });
    }

    windows.set(key, now);
    next();
  };
}
