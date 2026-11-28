import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";

import {
  ALLOWED_IMAGE_MIME_TYPES,
  DETECT_DISCLAIMER,
  MAX_IMAGE_BASE64_LENGTH,
  MAX_INPUT_LENGTH,
  MIN_INPUT_LENGTH,
  MODEL_NAME,
  PLACEHOLDER_API_KEYS,
} from "./constants.js";
import {
  classifyGeminiError,
  clampScore,
  matchesImageMagicBytes,
  normalizeAnalysisResult,
  normalizeCompareSummary,
  normalizeDetectResult,
  normalizeHumanizeResult,
  normalizeImagePromptResult,
  parseModelJson,
  resolveApiKey,
  scoreToGrade,
  validateImagePayload,
  validateInputText,
} from "./validators.js";
import { createGeminiService, withRetry, withTimeout } from "./geminiService.js";
import { createRateLimiter } from "./rateLimit.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, "..", "public");

export {
  ALLOWED_IMAGE_MIME_TYPES,
  DETECT_DISCLAIMER,
  MAX_IMAGE_BASE64_LENGTH,
  MAX_INPUT_LENGTH,
  MIN_INPUT_LENGTH,
  MODEL_NAME,
  classifyGeminiError,
  clampScore,
  createGeminiService,
  createRateLimiter,
  matchesImageMagicBytes,
  normalizeAnalysisResult,
  normalizeCompareSummary,
  normalizeDetectResult,
  normalizeHumanizeResult,
  normalizeImagePromptResult,
  parseModelJson,
  resolveApiKey,
  scoreToGrade,
  validateImagePayload,
  validateInputText,
  withRetry,
  withTimeout,
};

const STRICT_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

function requireJsonContentType(req, res, next) {
  if (!req.is("application/json")) {
    return res
      .status(415)
      .json({ error: 'Content-Type must be "application/json".' });
  }
  return next();
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Express app factory with dependency injection for clean unit and integration testing.
 */
export function createApp({
  geminiService = createGeminiService(),
  env = process.env,
  rateLimitOptions = {},
} = {}) {
  const app = express();

  app.disable("x-powered-by");

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=()"
    );
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("Content-Security-Policy", STRICT_CSP);
    next();
  });

  const apiRateLimiter = createRateLimiter(rateLimitOptions);
  const jsonSmall = express.json({ limit: "32kb" });
  const jsonLarge = express.json({ limit: "8mb" });

  app.get("/api/health", (_req, res) => {
    const envKey =
      typeof env.GEMINI_API_KEY === "string" ? env.GEMINI_API_KEY.trim() : "";
    const serverKeyConfigured =
      envKey.length > 0 && !PLACEHOLDER_API_KEYS.has(envKey);

    const gcKey =
      typeof env.GC_PROJECT_KEY === "string" ? env.GC_PROJECT_KEY.trim() : "";
    const graftcodeConfigured =
      gcKey.length > 20 &&
      gcKey.includes(":") &&
      !gcKey.includes("your_graftcode_project_key_here");

    res.json({
      status: "ok",
      model: MODEL_NAME,
      serverKeyConfigured,
      graftcodeConfigured,
    });
  });

  app.post(
    "/api/analyze",
    apiRateLimiter,
    requireJsonContentType,
    jsonSmall,
    async (req, res) => {
      if (!isPlainObject(req.body)) {
        return res
          .status(400)
          .json({ error: "Request body must be a JSON object." });
      }

      const validation = validateInputText(req.body.prompt, "prompt");
      if (!validation.ok) {
        return res.status(400).json({ error: validation.error });
      }

      const keyResolution = resolveApiKey(req, env);
      if (!keyResolution.ok) {
        return res.status(401).json({ error: keyResolution.error });
      }

      try {
        const result = await geminiService.analyzePrompt(
          validation.value,
          keyResolution.apiKey
        );
        return res.status(200).json(result);
      } catch (err) {
        const classified = classifyGeminiError(err);
        return res.status(classified.status).json({ error: classified.error });
      }
    }
  );

  app.post(
    "/api/humanize",
    apiRateLimiter,
    requireJsonContentType,
    jsonSmall,
    async (req, res) => {
      if (!isPlainObject(req.body)) {
        return res
          .status(400)
          .json({ error: "Request body must be a JSON object." });
      }

      const validation = validateInputText(req.body.text, "text");
      if (!validation.ok) {
        return res.status(400).json({ error: validation.error });
      }

      const keyResolution = resolveApiKey(req, env);
      if (!keyResolution.ok) {
        return res.status(401).json({ error: keyResolution.error });
      }

      try {
        const rawResult = await geminiService.humanizeText(
          validation.value,
          keyResolution.apiKey
        );
        return res.status(200).json(normalizeHumanizeResult(rawResult));
      } catch (err) {
        const classified = classifyGeminiError(err);
        return res.status(classified.status).json({ error: classified.error });
      }
    }
  );

  app.post(
    "/api/compare",
    apiRateLimiter,
    requireJsonContentType,
    jsonSmall,
    async (req, res) => {
      if (!isPlainObject(req.body)) {
        return res
          .status(400)
          .json({ error: "Request body must be a JSON object." });
      }

      const originalCheck = validateInputText(
        req.body.originalPrompt,
        "originalPrompt"
      );
      if (!originalCheck.ok) {
        return res.status(400).json({ error: originalCheck.error });
      }

      const improvedCheck = validateInputText(
        req.body.improvedPrompt,
        "improvedPrompt"
      );
      if (!improvedCheck.ok) {
        return res.status(400).json({ error: improvedCheck.error });
      }

      const keyResolution = resolveApiKey(req, env);
      if (!keyResolution.ok) {
        return res.status(401).json({ error: keyResolution.error });
      }

      try {
        const result = await geminiService.comparePrompts(
          originalCheck.value,
          improvedCheck.value,
          keyResolution.apiKey
        );
        return res.status(200).json(result);
      } catch (err) {
        const classified = classifyGeminiError(err);
        return res.status(classified.status).json({ error: classified.error });
      }
    }
  );

  app.post(
    "/api/image-to-prompt",
    apiRateLimiter,
    requireJsonContentType,
    jsonLarge,
    async (req, res) => {
      if (!isPlainObject(req.body)) {
        return res
          .status(400)
          .json({ error: "Request body must be a JSON object." });
      }

      const imageCheck = validateImagePayload(
        req.body.imageData,
        req.body.mimeType
      );
      if (!imageCheck.ok) {
        return res.status(400).json({ error: imageCheck.error });
      }

      const keyResolution = resolveApiKey(req, env);
      if (!keyResolution.ok) {
        return res.status(401).json({ error: keyResolution.error });
      }

      try {
        const rawResult = await geminiService.reverseEngineerImage(
          imageCheck.data,
          imageCheck.mimeType,
          keyResolution.apiKey
        );
        return res.status(200).json(normalizeImagePromptResult(rawResult));
      } catch (err) {
        const classified = classifyGeminiError(err);
        return res.status(classified.status).json({ error: classified.error });
      }
    }
  );

  app.post(
    "/api/detect",
    apiRateLimiter,
    requireJsonContentType,
    jsonLarge,
    async (req, res) => {
      if (!isPlainObject(req.body)) {
        return res
          .status(400)
          .json({ error: "Request body must be a JSON object." });
      }

      const rawMode =
        typeof req.body.mode === "string"
          ? req.body.mode.trim().toLowerCase()
          : "";
      if (rawMode !== "text" && rawMode !== "image") {
        return res
          .status(400)
          .json({ error: 'Field "mode" must be either "text" or "image".' });
      }

      let payload;
      if (rawMode === "text") {
        const textCheck = validateInputText(req.body.text, "text");
        if (!textCheck.ok) {
          return res.status(400).json({ error: textCheck.error });
        }
        payload = { mode: "text", text: textCheck.value };
      } else {
        const imageCheck = validateImagePayload(
          req.body.imageData,
          req.body.mimeType
        );
        if (!imageCheck.ok) {
          return res.status(400).json({ error: imageCheck.error });
        }
        payload = {
          mode: "image",
          imageData: imageCheck.data,
          mimeType: imageCheck.mimeType,
        };
      }

      const keyResolution = resolveApiKey(req, env);
      if (!keyResolution.ok) {
        return res.status(401).json({ error: keyResolution.error });
      }

      try {
        const rawResult = await geminiService.detectAiSignals(
          payload,
          keyResolution.apiKey
        );
        return res.status(200).json(normalizeDetectResult(rawResult, rawMode));
      } catch (err) {
        const classified = classifyGeminiError(err);
        return res.status(classified.status).json({ error: classified.error });
      }
    }
  );

  app.use(express.static(PUBLIC_DIR));

  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/")) {
      return res.status(404).json({ error: "API endpoint not found." });
    }
    return res.sendFile(path.join(PUBLIC_DIR, "index.html"), (err) => {
      if (err) next(err);
    });
  });

  app.use((err, _req, res, _next) => {
    if (err && err.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Invalid JSON request body." });
    }
    if (err && err.type === "entity.too.large") {
      return res
        .status(413)
        .json({ error: "Request body exceeds maximum allowed size." });
    }
    return res.status(500).json({ error: "Internal server error." });
  });

  return app;
}

export function startServer(port = Number(process.env.PORT) || 3000) {
  const app = createApp();
  return app.listen(port, "0.0.0.0", () => {
    console.log(`PromptDoctor server listening on http://0.0.0.0:${port}`);
  });
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === __filename;

if (isDirectRun) {
  startServer();
}
