import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "url";

import {
  MODEL_NAME,
  MIN_INPUT_LENGTH,
  MAX_INPUT_LENGTH,
  MAX_IMAGE_BASE64_LENGTH,
  validateInputText,
  matchesImageMagicBytes,
  validateImagePayload,
  resolveApiKey,
  clampScore,
  scoreToGrade,
  parseModelJson,
  normalizeAnalysisResult,
  normalizeHumanizeResult,
  normalizeCompareSummary,
  normalizeImagePromptResult,
  normalizeDetectResult,
  classifyGeminiError,
  withRetry,
  withTimeout,
  createApp,
} from "../server.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

// Valid 1x1 transparent PNG base64 string (starts with 89 50 4E 47 0D 0A 1A 0A)
const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

// Valid minimal JPEG header bytes (starts with FF D8 FF E0 .. JFIF)
const TINY_JPEG_BASE64 = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01,
  0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
]).toString("base64");

// Valid minimal WebP header bytes (RIFF....WEBP)
const TINY_WEBP_BASE64 = Buffer.from(
  "RIFF\x24\x00\x00\x00WEBPVP8 \x18\x00\x00\x00\x30\x01\x00\x9d\x01\x2a",
  "binary"
).toString("base64");

// SVG XML base64 (used to verify MIME spoofing is blocked)
const SVG_BASE64 = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
  "utf8"
).toString("base64");

function createStubGeminiService(overrides = {}) {
  const calls = [];
  return {
    calls,
    async analyzePrompt(prompt, apiKey) {
      calls.push({ type: "analyze", prompt, apiKey });
      if (overrides.analyzePrompt) {
        return overrides.analyzePrompt(prompt, apiKey);
      }
      return {
        overallScore: 84,
        grade: "B",
        ambiguityRisk: "Low",
        subScores: {
          clarity: 86,
          role: 80,
          context: 82,
          formatting: 85,
          safety: 87,
        },
        flaws: [
          "Missing explicit output length cap.",
          "Could clarify fallback behavior when context is incomplete.",
        ],
        tips: [
          "Fill in (your background/experience level) so explanations match your skill level.",
          "Specify (your target goal) inside the blank before pasting.",
        ],
        rewrites: {
          production:
            "Act as a senior engineer helping a learner with (your background/experience level) achieve (your target goal).",
          concise:
            "Help someone with (your background/experience level) reach (your target goal) with concise examples.",
          chainOfThought:
            "Step 1: Adapt to (your background/experience level). Step 2: Work toward (your target goal).",
        },
      };
    },
    async humanizeText(text, apiKey) {
      calls.push({ type: "humanize", text, apiKey });
      if (overrides.humanizeText) {
        return overrides.humanizeText(text, apiKey);
      }
      return {
        humanizedText:
          "Let's look closely at your billing question so we can fix it quickly and clearly.",
        beforeAiPercent: 86,
        beforeHumanPercent: 14,
        afterAiPercent: 12,
        afterHumanPercent: 88,
        removedCliches: ["crucial", "delve", "tapestry", "furthermore"],
      };
    },
    async comparePrompts(originalPrompt, improvedPrompt, apiKey) {
      calls.push({ type: "compare", originalPrompt, improvedPrompt, apiKey });
      if (overrides.comparePrompts) {
        return overrides.comparePrompts(originalPrompt, improvedPrompt, apiKey);
      }
      return {
        originalOutput: "Python is a popular language. Start with variables.",
        improvedOutput:
          "Step 1: Variables — store values like rows in a spreadsheet. Step 2: Loops — repeat actions cleanly.",
        comparisonSummary: {
          winner: "Improved",
          headline:
            "The improved prompt produced structured steps and runnable examples instead of a generic overview.",
          improvements: [
            "Clear step-by-step lesson structure.",
            "Directly tailored to spreadsheet automation.",
          ],
        },
      };
    },
    async reverseEngineerImage(imageData, mimeType, apiKey) {
      calls.push({
        type: "image-to-prompt",
        mimeType,
        size: imageData.length,
        apiKey,
      });
      if (overrides.reverseEngineerImage) {
        return overrides.reverseEngineerImage(imageData, mimeType, apiKey);
      }
      return {
        detailedPrompt:
          "Minimalist dark studio product shot of a matte obsidian espresso machine with crisp rim lighting on slate stone.",
        templatePrompt:
          "Minimalist dark studio product shot of (main subject) with (lighting mood) on (surface or backdrop).",
        breakdown: {
          subject: "Matte obsidian espresso machine",
          lighting: "Crisp cool rim lighting with soft fill",
          composition: "Centered three-quarter eye-level shot",
          style: "Editorial industrial product photography",
          palette: "Deep charcoal, slate blue, warm brushed steel",
        },
        tips: [
          "Swap (lighting mood) to golden hour sunlight for a warmer lifestyle feel.",
          "Specify lens focal length like 85mm f/2.8 for tighter background blur.",
        ],
      };
    },
    async detectAiSignals(payload, apiKey) {
      calls.push({ type: "detect", mode: payload.mode, apiKey });
      if (overrides.detectAiSignals) {
        return overrides.detectAiSignals(payload, apiKey);
      }
      return {
        mode: payload.mode,
        aiPercent: payload.mode === "image" ? 74 : 82,
        humanPercent: payload.mode === "image" ? 26 : 18,
        verdict: "Likely AI",
        confidence: "Medium",
        summary:
          payload.mode === "image"
            ? "Smooth surface gradients and overly symmetrical highlights lean toward synthetic generation."
            : "Multiple cliché transitions and uniform sentence cadence lean strongly toward AI prose.",
        signals: [
          payload.mode === "image"
            ? "Hyper-uniform specular highlights across background surfaces."
            : 'Contains common LLM clichés ("delve", "tapestry", "furthermore").',
        ],
      };
    },
  };
}

async function startTestServer(options = {}) {
  const app = createApp(options);
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

test("MODEL_NAME and input bounds expose expected defaults", () => {
  assert.equal(MODEL_NAME, "gemini-3.5-flash-lite");
  assert.equal(MIN_INPUT_LENGTH, 5);
  assert.equal(MAX_INPUT_LENGTH, 3000);
  assert.equal(MAX_IMAGE_BASE64_LENGTH, 6_000_000);
});

test("validateInputText enforces 5-3000 character bounds and string type", () => {
  assert.equal(validateInputText(null, "prompt").ok, false);
  assert.equal(validateInputText(12345, "prompt").ok, false);
  assert.equal(validateInputText("   ", "prompt").ok, false);
  assert.equal(validateInputText("1234", "prompt").ok, false);

  const minValid = validateInputText("  hello  ", "prompt");
  assert.equal(minValid.ok, true);
  assert.equal(minValid.value, "hello");

  const maxValid = validateInputText("a".repeat(3000), "prompt");
  assert.equal(maxValid.ok, true);

  const tooLong = validateInputText("a".repeat(3001), "prompt");
  assert.equal(tooLong.ok, false);
});

test("matchesImageMagicBytes and validateImagePayload enforce MIME allowlist, magic bytes, and size limits", () => {
  const validPng = validateImagePayload(TINY_PNG_BASE64, "image/png");
  assert.equal(validPng.ok, true);
  assert.equal(validPng.mimeType, "image/png");

  const validJpegDataUrl = validateImagePayload(
    `data:image/jpeg;base64,${TINY_JPEG_BASE64}`,
    "image/jpeg"
  );
  assert.equal(validJpegDataUrl.ok, true);
  assert.equal(validJpegDataUrl.data, TINY_JPEG_BASE64);

  const validWebp = validateImagePayload(TINY_WEBP_BASE64, "image/webp");
  assert.equal(validWebp.ok, true);
  assert.equal(validWebp.mimeType, "image/webp");

  // Reject explicit SVG MIME type
  assert.equal(validateImagePayload(SVG_BASE64, "image/svg+xml").ok, false);

  // Reject MIME spoofing: SVG bytes disguised as image/png
  const spoofedSvgAsPng = validateImagePayload(SVG_BASE64, "image/png");
  assert.equal(spoofedSvgAsPng.ok, false);
  assert.match(spoofedSvgAsPng.error, /signature/i);

  // Reject MIME spoofing: PNG bytes declared as image/jpeg
  const spoofedPngAsJpeg = validateImagePayload(TINY_PNG_BASE64, "image/jpeg");
  assert.equal(spoofedPngAsJpeg.ok, false);

  // Reject embedded disallowed data URL MIME
  const badDataUrlMime = validateImagePayload(
    `data:image/svg+xml;base64,${SVG_BASE64}`,
    "image/png"
  );
  assert.equal(badDataUrlMime.ok, false);

  // Reject invalid base64, too-small, and oversized payloads
  assert.equal(validateImagePayload("not-valid-base64!!!$$$", "image/png").ok, false);
  assert.equal(validateImagePayload("abcd", "image/webp").ok, false);
  assert.equal(validateImagePayload("", "image/png").ok, false);
  assert.equal(validateImagePayload(TINY_PNG_BASE64, "").ok, false);
  assert.equal(
    validateImagePayload(TINY_PNG_BASE64 + "A".repeat(MAX_IMAGE_BASE64_LENGTH), "image/png").ok,
    false
  );

  // Direct magic byte checks
  assert.equal(matchesImageMagicBytes(Buffer.from([1, 2, 3]), "image/png"), false);
  assert.equal(matchesImageMagicBytes("not-a-buffer", "image/png"), false);
  assert.equal(matchesImageMagicBytes(Buffer.alloc(16), "image/gif"), false);
});

test("resolveApiKey supports optional x-gemini-api-key header, .env fallback, and rejects placeholders", () => {
  const fromHeader = resolveApiKey(
    { headers: { "x-gemini-api-key": "custom-session-key" } },
    { GEMINI_API_KEY: "server-env-key" }
  );
  assert.equal(fromHeader.ok, true);
  assert.equal(fromHeader.apiKey, "custom-session-key");
  assert.equal(fromHeader.source, "header");

  const fromEnv = resolveApiKey(
    { headers: {} },
    { GEMINI_API_KEY: "server-env-key" }
  );
  assert.equal(fromEnv.ok, true);
  assert.equal(fromEnv.apiKey, "server-env-key");
  assert.equal(fromEnv.source, "env");

  const placeholderRejected = resolveApiKey(
    { headers: {} },
    { GEMINI_API_KEY: "your_key_here" }
  );
  assert.equal(placeholderRejected.ok, false);

  const invalidHeader = resolveApiKey(
    { headers: { "x-gemini-api-key": "bad key with spaces" } },
    { GEMINI_API_KEY: "server-env-key" }
  );
  assert.equal(invalidHeader.ok, false);

  const crlfHeader = resolveApiKey(
    { headers: { "x-gemini-api-key": "key\r\ninjection" } },
    { GEMINI_API_KEY: "server-env-key" }
  );
  assert.equal(crlfHeader.ok, false);
});

test("normalizers clamp scores, verify required fields, sum percentages to 100, and attach disclaimers", () => {
  assert.equal(clampScore(NaN), 0);
  assert.equal(clampScore(-20), 0);
  assert.equal(clampScore(140), 100);
  assert.equal(scoreToGrade(99), "A+");
  assert.equal(scoreToGrade(93), "A");
  assert.equal(scoreToGrade(90), "A-");
  assert.equal(scoreToGrade(87), "B+");
  assert.equal(scoreToGrade(85), "B");
  assert.equal(scoreToGrade(80), "B-");
  assert.equal(scoreToGrade(77), "C+");
  assert.equal(scoreToGrade(74), "C");
  assert.equal(scoreToGrade(72), "C-");
  assert.equal(scoreToGrade(61), "D");
  assert.equal(scoreToGrade(42), "F");

  const parsed = parseModelJson('```json\n{"overallScore": 88}\n```');
  assert.equal(parsed.overallScore, 88);
  assert.throws(() => parseModelJson(""), /empty response/i);

  const normalizedAnalysis = normalizeAnalysisResult({
    overallScore: 108,
    grade: "invalid",
    ambiguityRisk: "low",
    subScores: {
      clarity: 105,
      role: -5,
      context: 75.6,
      formatting: 80,
      safety: 90,
    },
    flaws: ["  Missing examples  ", ""],
    tips: ["  Add your background in (your background)  ", ""],
    rewrites: {
      production: "Prod prompt for (your background)",
      concise: "Concise prompt for (your background)",
      chainOfThought: "CoT prompt for (your background)",
    },
  });
  assert.equal(normalizedAnalysis.overallScore, 100);
  assert.equal(normalizedAnalysis.grade, "A+");
  assert.equal(normalizedAnalysis.ambiguityRisk, "Low");

  // Missing overallScore falls back to average of subScores
  const computedAvg = normalizeAnalysisResult({
    subScores: { clarity: 50, role: 50, context: 50, formatting: 50, safety: 50 },
    rewrites: { production: "P", concise: "C", chainOfThought: "CoT" },
  });
  assert.equal(computedAvg.overallScore, 50);
  assert.equal(computedAvg.ambiguityRisk, "High");

  // Missing required rewrites throws
  assert.throws(() => normalizeAnalysisResult({ rewrites: { production: "P" } }), /missing/i);
  assert.throws(() => normalizeAnalysisResult(null), /JSON object/i);

  const normalizedHumanize = normalizeHumanizeResult({
    humanizedText: "Here is a plain, direct reply.",
    beforeAiPercent: 92,
    afterAiPercent: 11,
    removedCliches: ["delve", "Delve", "tapestry", ""],
  });
  assert.equal(
    normalizedHumanize.beforeAiPercent + normalizedHumanize.beforeHumanPercent,
    100
  );
  assert.equal(
    normalizedHumanize.afterAiPercent + normalizedHumanize.afterHumanPercent,
    100
  );
  assert.deepEqual(normalizedHumanize.removedCliches, ["delve", "tapestry"]);
  assert.throws(() => normalizeHumanizeResult({ humanizedText: "   " }), /empty/i);

  const normalizedCompare = normalizeCompareSummary({
    winner: "improved",
    headline: "Clearer formatting and stronger specificity.",
    improvements: ["Structured list", ""],
  });
  assert.equal(normalizedCompare.winner, "Improved");
  assert.deepEqual(normalizedCompare.improvements, ["Structured list"]);
  assert.equal(normalizeCompareSummary(null).winner, "Improved");

  const normalizedImg = normalizeImagePromptResult({
    detailedPrompt: "A moody neon alley in rain.",
    templatePrompt: "A (mood) alley in (weather).",
    breakdown: {
      subject: "Alleyway",
      lighting: "Neon reflections",
      composition: "Low angle",
      style: "Cinematic photo",
      palette: "Cyan and magenta",
    },
    tips: ["Specify camera lens"],
  });
  assert.equal(normalizedImg.breakdown.subject, "Alleyway");
  assert.throws(() => normalizeImagePromptResult({ detailedPrompt: "" }), /empty/i);

  const detectHigh = normalizeDetectResult({ aiPercent: 77 }, "text");
  assert.equal(detectHigh.aiPercent + detectHigh.humanPercent, 100);
  assert.equal(detectHigh.verdict, "Likely AI");
  assert.ok(detectHigh.disclaimer.includes("not forensic proof"));

  const detectLow = normalizeDetectResult({ aiPercent: 20 }, "image");
  assert.equal(detectLow.mode, "image");
  assert.equal(detectLow.verdict, "Likely Human");

  const detectMid = normalizeDetectResult({ aiPercent: 50 }, "text");
  assert.equal(detectMid.verdict, "Mixed Signals");
});

test("classifyGeminiError maps timeout, auth, quota, not-found, bad-request, and 500 errors safely", () => {
  assert.equal(
    classifyGeminiError({ code: "ETIMEDOUT", message: "Upstream request timed out" }).status,
    504
  );
  assert.equal(
    classifyGeminiError({ status: 403, message: "PERMISSION_DENIED" }).status,
    401
  );
  assert.equal(
    classifyGeminiError({ status: 429, message: "RESOURCE_EXHAUSTED" }).status,
    429
  );
  assert.equal(
    classifyGeminiError({ status: 404, message: "NOT_FOUND" }).status,
    502
  );
  assert.equal(
    classifyGeminiError({ status: 400, message: "INVALID_ARGUMENT" }).status,
    400
  );
  const internal = classifyGeminiError({
    status: 500,
    message: "internal secret stack trace",
  });
  assert.equal(internal.status, 502);
  assert.equal(internal.error.includes("secret"), false);
});

test("withRetry retries transient 503 failures and does not retry 400 client errors", async () => {
  let attempts = 0;
  const recovered = await withRetry(
    async () => {
      attempts += 1;
      if (attempts === 1) {
        const err = new Error("Service Unavailable");
        err.status = 503;
        throw err;
      }
      return "ok";
    },
    2,
    5
  );
  assert.equal(recovered, "ok");
  assert.equal(attempts, 2);

  let nonRetryAttempts = 0;
  await assert.rejects(
    () =>
      withRetry(
        async () => {
          nonRetryAttempts += 1;
          const err = new Error("Bad Request");
          err.status = 400;
          throw err;
        },
        3,
        5
      ),
    /Bad Request/
  );
  assert.equal(nonRetryAttempts, 1);
});

test("withTimeout rejects with ETIMEDOUT when a promise exceeds the deadline", async () => {
  const fast = await withTimeout(Promise.resolve("done"), 100);
  assert.equal(fast, "done");

  let slowTimer;
  const slowPromise = new Promise((resolve) => {
    slowTimer = setTimeout(resolve, 500);
  });

  try {
    await assert.rejects(
      () => withTimeout(slowPromise, 20),
      (err) => err?.code === "ETIMEDOUT"
    );
  } finally {
    clearTimeout(slowTimer);
  }
});

test("GET /api/health returns model status without ever leaking API key material", async () => {
  const secretKey = "AIzaSySuperSecretUnitTestKey999";
  const secretGcKey = "Prompt-Doctor:eyJhbGciOiJSUzI1NiJ9.unit-test-secret-payload";
  const instance = await startTestServer({
    geminiService: createStubGeminiService(),
    env: { GEMINI_API_KEY: secretKey, GC_PROJECT_KEY: secretGcKey },
  });

  try {
    const res = await fetch(`${instance.baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const bodyText = await res.text();
    assert.equal(bodyText.includes(secretKey), false);
    assert.equal(bodyText.includes(secretGcKey), false);
    const data = JSON.parse(bodyText);
    assert.equal(data.status, "ok");
    assert.equal(data.model, MODEL_NAME);
    assert.equal(data.serverKeyConfigured, true);
    assert.equal(data.graftcodeConfigured, true);
  } finally {
    await instance.close();
  }
});

test("API middleware enforces JSON Content-Type (415), valid JSON object body (400), API key (401), and 404 for unknown endpoints", async () => {
  const instance = await startTestServer({
    geminiService: createStubGeminiService(),
    env: {},
  });

  try {
    const wrongContentType = await fetch(`${instance.baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ prompt: "Write a clean bug report." }),
    });
    assert.equal(wrongContentType.status, 415);

    const malformedJson = await fetch(`${instance.baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not-json",
    });
    assert.equal(malformedJson.status, 400);

    const arrayBody = await fetch(`${instance.baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(["not", "an", "object"]),
    });
    assert.equal(arrayBody.status, 400);

    const missingKey = await fetch(`${instance.baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Write a clean bug report." }),
    });
    assert.equal(missingKey.status, 401);

    const notFound = await fetch(`${instance.baseUrl}/api/does-not-exist`);
    assert.equal(notFound.status, 404);
  } finally {
    await instance.close();
  }
});

test("Rate limiter enforces request quotas and emits standard RateLimit and Retry-After headers", async () => {
  const instance = await startTestServer({
    geminiService: createStubGeminiService(),
    env: { GEMINI_API_KEY: "env-secret-key" },
    rateLimitOptions: { windowMs: 10_000, max: 2 },
  });

  try {
    const payload = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Write a concise incident summary." }),
    };

    const res1 = await fetch(`${instance.baseUrl}/api/analyze`, payload);
    assert.equal(res1.status, 200);
    assert.equal(res1.headers.get("ratelimit-limit"), "2");
    assert.equal(res1.headers.get("ratelimit-remaining"), "1");

    const res2 = await fetch(`${instance.baseUrl}/api/analyze`, payload);
    assert.equal(res2.status, 200);
    assert.equal(res2.headers.get("ratelimit-remaining"), "0");

    const res3 = await fetch(`${instance.baseUrl}/api/analyze`, payload);
    assert.equal(res3.status, 429);
    assert.ok(Number(res3.headers.get("retry-after")) >= 1);
  } finally {
    await instance.close();
  }
});

test("POST /api/analyze validates input, resolves API key, returns JSON, and sanitizes upstream errors", async () => {
  const stub = createStubGeminiService();
  const instance = await startTestServer({
    geminiService: stub,
    env: { GEMINI_API_KEY: "env-secret-key" },
  });

  try {
    const shortRes = await fetch(`${instance.baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "hi" }),
    });
    assert.equal(shortRes.status, 400);

    const okRes = await fetch(`${instance.baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "Write a concise incident report for a database outage.",
      }),
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers.get("x-content-type-options"), "nosniff");
    assert.equal(okRes.headers.get("referrer-policy"), "no-referrer");
    assert.equal(okRes.headers.get("cross-origin-resource-policy"), "same-origin");
    assert.equal(okRes.headers.get("x-powered-by"), null);

    const data = await okRes.json();
    assert.equal(typeof data.overallScore, "number");
    assert.equal(data.grade, "B");
    assert.ok(Array.isArray(data.tips));
    assert.equal(stub.calls[0].apiKey, "env-secret-key");
  } finally {
    await instance.close();
  }

  // Verify upstream error sanitization (never leaks internal details)
  const failingInstance = await startTestServer({
    geminiService: createStubGeminiService({
      async analyzePrompt() {
        const err = new Error("Sensitive upstream token details");
        err.status = 500;
        throw err;
      },
    }),
    env: { GEMINI_API_KEY: "env-secret-key" },
  });

  try {
    const failRes = await fetch(`${failingInstance.baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "Write a concise incident report for a database outage.",
      }),
    });
    assert.equal(failRes.status, 502);
    const errBody = await failRes.json();
    assert.equal(errBody.error.includes("Sensitive"), false);
  } finally {
    await failingInstance.close();
  }
});

test("POST /api/humanize returns humanizedText plus before/after AI vs Human percentages", async () => {
  const stub = createStubGeminiService();
  const instance = await startTestServer({
    geminiService: stub,
    env: { GEMINI_API_KEY: "env-secret-key" },
  });

  try {
    const badRes = await fetch(`${instance.baseUrl}/api/humanize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "bad" }),
    });
    assert.equal(badRes.status, 400);

    const okRes = await fetch(`${instance.baseUrl}/api/humanize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: "It is crucial to delve into this rich tapestry. Furthermore, we utilize synergy.",
      }),
    });
    assert.equal(okRes.status, 200);
    const data = await okRes.json();
    assert.equal(typeof data.humanizedText, "string");
    assert.equal(data.beforeAiPercent + data.beforeHumanPercent, 100);
    assert.equal(data.afterAiPercent + data.afterHumanPercent, 100);
    assert.ok(Array.isArray(data.removedCliches));
  } finally {
    await instance.close();
  }
});

test("POST /api/compare runs Before vs After prompt battle and validates both inputs", async () => {
  const stub = createStubGeminiService();
  const instance = await startTestServer({
    geminiService: stub,
    env: { GEMINI_API_KEY: "env-secret-key" },
  });

  try {
    const badRes = await fetch(`${instance.baseUrl}/api/compare`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        originalPrompt: "hi",
        improvedPrompt: "Valid improved prompt.",
      }),
    });
    assert.equal(badRes.status, 400);

    const okRes = await fetch(`${instance.baseUrl}/api/compare`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        originalPrompt: "Teach me Python quickly.",
        improvedPrompt: "Act as a Python mentor and give a 3-step beginner lesson.",
      }),
    });
    assert.equal(okRes.status, 200);
    const data = await okRes.json();
    assert.ok(data.originalOutput.length > 5);
    assert.ok(data.improvedOutput.length > 5);
    assert.equal(data.comparisonSummary.winner, "Improved");
  } finally {
    await instance.close();
  }
});

test("POST /api/image-to-prompt rejects SVG/spoofed images and returns structured prompt for valid PNG", async () => {
  const stub = createStubGeminiService();
  const instance = await startTestServer({
    geminiService: stub,
    env: { GEMINI_API_KEY: "env-secret-key" },
  });

  try {
    const svgRes = await fetch(`${instance.baseUrl}/api/image-to-prompt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        imageData: SVG_BASE64,
        mimeType: "image/svg+xml",
      }),
    });
    assert.equal(svgRes.status, 400);

    const spoofedRes = await fetch(`${instance.baseUrl}/api/image-to-prompt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        imageData: SVG_BASE64,
        mimeType: "image/png",
      }),
    });
    assert.equal(spoofedRes.status, 400);

    const okRes = await fetch(`${instance.baseUrl}/api/image-to-prompt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        imageData: TINY_PNG_BASE64,
        mimeType: "image/png",
      }),
    });
    assert.equal(okRes.status, 200);
    const data = await okRes.json();
    assert.ok(data.detailedPrompt.length > 10);
    assert.ok(data.templatePrompt.includes("("));
    assert.equal(typeof data.breakdown.lighting, "string");
    assert.ok(Array.isArray(data.tips));
  } finally {
    await instance.close();
  }
});

test("POST /api/detect supports both text and image detection modes with validation", async () => {
  const stub = createStubGeminiService();
  const instance = await startTestServer({
    geminiService: stub,
    env: { GEMINI_API_KEY: "env-secret-key" },
  });

  try {
    const badMode = await fetch(`${instance.baseUrl}/api/detect`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "audio", text: "hello world" }),
    });
    assert.equal(badMode.status, 400);

    const textRes = await fetch(`${instance.baseUrl}/api/detect`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "text",
        text: "Furthermore, it is crucial to delve into the rich tapestry of this problem.",
      }),
    });
    assert.equal(textRes.status, 200);
    const textData = await textRes.json();
    assert.equal(textData.mode, "text");
    assert.equal(textData.aiPercent + textData.humanPercent, 100);
    assert.ok(textData.disclaimer.includes("not forensic proof"));

    const imgRes = await fetch(`${instance.baseUrl}/api/detect`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "image",
        imageData: TINY_PNG_BASE64,
        mimeType: "image/png",
      }),
    });
    assert.equal(imgRes.status, 200);
    const imgData = await imgRes.json();
    assert.equal(imgData.mode, "image");
    assert.equal(imgData.aiPercent + imgData.humanPercent, 100);
  } finally {
    await instance.close();
  }
});

test("Frontend enforces strict CSP (no unsafe-inline), full WCAG AA ARIA/label wiring, deduplicated CSS, and zero unsafe HTML sinks", async () => {
  const instance = await startTestServer({
    geminiService: createStubGeminiService(),
    env: {},
  });

  let html = "";
  try {
    const htmlRes = await fetch(`${instance.baseUrl}/`);
    assert.equal(htmlRes.status, 200);

    const csp = htmlRes.headers.get("content-security-policy") || "";
    assert.ok(csp.includes("default-src 'self'"));
    assert.ok(csp.includes("script-src 'self'"));
    assert.ok(csp.includes("object-src 'none'"));
    assert.equal(csp.includes("unsafe-inline"), false);
    assert.equal(csp.includes("unsafe-eval"), false);
    assert.equal(htmlRes.headers.get("x-content-type-options"), "nosniff");
    assert.equal(htmlRes.headers.get("referrer-policy"), "no-referrer");
    assert.equal(
      htmlRes.headers.get("cross-origin-resource-policy"),
      "same-origin"
    );

    html = await htmlRes.text();
  } finally {
    await instance.close();
  }

  // Zero inline style attributes in HTML so strict CSP works cleanly
  assert.equal(/\sstyle\s*=/i.test(html), false);

  // Core semantic landmarks and team/feature invariants
  assert.ok(html.includes("<header"));
  assert.ok(html.includes("<main"));
  assert.ok(html.includes("<section"));
  assert.ok(html.includes("<footer"));
  assert.ok(html.includes('aria-live="polite"'));
  assert.ok(html.includes("The Architects"));
  assert.ok(html.includes('id="paste-prompt-btn"'));
  assert.equal(html.includes("API Key (Optional)"), false);
  assert.equal(html.includes('id="api-key-input"'), false);
  assert.equal(html.includes('id="export-md-btn"'), false);

  // Verify all 5 landing feature jump buttons & target sections exist
  for (const id of [
    "jump-grader-btn",
    "jump-battle-btn",
    "jump-humanizer-btn",
    "jump-vision-btn",
    "jump-detector-btn",
    "grader-section",
    "battle-section",
    "humanizer-section",
    "vision-section",
    "detector-section",
  ]) {
    assert.ok(html.includes(`id="${id}"`), `Missing expected id="${id}"`);
  }

  // Every <input> and <textarea> with an id must have an explicit matching <label for="...">
  const formControlIds = [
    ...html.matchAll(/<(?:input|textarea)\b[^>]*\bid="([^"]+)"/gi),
  ].map((m) => m[1]);
  assert.ok(formControlIds.length >= 6);
  for (const controlId of formControlIds) {
    assert.ok(
      html.includes(`for="${controlId}"`),
      `Form control #${controlId} is missing an explicit <label for="${controlId}">`
    );
  }

  // Every role="tab" element must declare aria-controls pointing to a real element id
  const tabMatches = [...html.matchAll(/<button\b[^>]*role="tab"[^>]*>/gi)];
  assert.ok(tabMatches.length >= 7);
  for (const match of tabMatches) {
    const tag = match[0];
    const controlsMatch = tag.match(/\baria-controls="([^"]+)"/);
    assert.ok(controlsMatch, `Tab button missing aria-controls: ${tag}`);
    const targetId = controlsMatch[1];
    assert.ok(
      html.includes(`id="${targetId}"`),
      `Tab aria-controls="${targetId}" does not match any element id`
    );
  }

  // CSS deduplication & [hidden] invariant
  const stylesCss = fs.readFileSync(
    path.join(ROOT_DIR, "public", "styles.css"),
    "utf8"
  );
  assert.match(stylesCss, /\[hidden\]\s*\{[^}]*display:\s*none\s*!important/i);
  const rootBlocks = stylesCss.match(/^:root\s*\{/gm) || [];
  assert.equal(rootBlocks.length, 1, "styles.css should define a single :root token block");

  // Scan ALL client-side JS modules for zero unsafe HTML/eval sinks
  const jsFiles = [
    path.join(ROOT_DIR, "public", "app.js"),
    path.join(ROOT_DIR, "public", "js", "constants.js"),
    path.join(ROOT_DIR, "public", "js", "utils.js"),
    path.join(ROOT_DIR, "public", "js", "effects.js"),
  ];
  let combinedClientJs = "";
  for (const filePath of jsFiles) {
    const content = fs.readFileSync(filePath, "utf8");
    combinedClientJs += content;
    assert.equal(/\binnerHTML\b/.test(content), false, `innerHTML found in ${filePath}`);
    assert.equal(/\bouterHTML\b/.test(content), false, `outerHTML found in ${filePath}`);
    assert.equal(
      /\binsertAdjacentHTML\b/.test(content),
      false,
      `insertAdjacentHTML found in ${filePath}`
    );
    assert.equal(/\bdocument\.write\b/.test(content), false, `document.write found in ${filePath}`);
    assert.equal(/\beval\s*\(/.test(content), false, `eval() found in ${filePath}`);
  }
  assert.ok(combinedClientJs.includes("textContent"));
});
