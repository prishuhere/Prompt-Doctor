import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  MODEL_NAME,
  MIN_INPUT_LENGTH,
  MAX_INPUT_LENGTH,
  validateInputText,
  resolveApiKey,
  scoreToGrade,
  parseModelJson,
  normalizeAnalysisResult,
  classifyGeminiError,
  createApp,
} from "../server.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

function createStubGeminiService() {
  const calls = [];
  return {
    calls,
    async analyzePrompt(prompt, apiKey) {
      calls.push({ type: "analyze", prompt, apiKey });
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
      return {
        humanizedText:
          "Let's look closely at your billing question so we can fix it quickly and clearly.",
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

test("MODEL_NAME defaults to gemini-3.5-flash-lite", () => {
  assert.equal(MODEL_NAME, "gemini-3.5-flash-lite");
  assert.equal(MIN_INPUT_LENGTH, 5);
  assert.equal(MAX_INPUT_LENGTH, 3000);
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

test("resolveApiKey supports optional x-gemini-api-key header and .env fallback", () => {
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
});

test("scoreToGrade and normalizeAnalysisResult clamp scores and validate schema", () => {
  assert.equal(scoreToGrade(99), "A+");
  assert.equal(scoreToGrade(93), "A");
  assert.equal(scoreToGrade(85), "B");
  assert.equal(scoreToGrade(72), "C-");
  assert.equal(scoreToGrade(61), "D");
  assert.equal(scoreToGrade(42), "F");

  const parsed = parseModelJson('```json\n{"overallScore": 88}\n```');
  assert.equal(parsed.overallScore, 88);

  const normalized = normalizeAnalysisResult({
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

  assert.equal(normalized.overallScore, 100);
  assert.equal(normalized.grade, "A+");
  assert.equal(normalized.ambiguityRisk, "Low");
  assert.deepEqual(normalized.subScores, {
    clarity: 100,
    role: 0,
    context: 76,
    formatting: 80,
    safety: 90,
  });
  assert.deepEqual(normalized.flaws, ["Missing examples"]);
  assert.deepEqual(normalized.tips, ["Add your background in (your background)"]);
});

test("classifyGeminiError maps auth and quota errors safely", () => {
  assert.equal(classifyGeminiError({ status: 403, message: "PERMISSION_DENIED" }).status, 401);
  assert.equal(classifyGeminiError({ status: 429, message: "RESOURCE_EXHAUSTED" }).status, 429);
  assert.equal(classifyGeminiError({ status: 500, message: "internal secret details" }).status, 502);
});

test("POST /api/analyze validates input, resolves API key, and returns structured JSON", async () => {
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

    const longRes = await fetch(`${instance.baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "x".repeat(3001) }),
    });
    assert.equal(longRes.status, 400);

    const okRes = await fetch(`${instance.baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Write a concise incident report for a database outage." }),
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers.get("x-content-type-options"), "nosniff");
    assert.equal(okRes.headers.get("referrer-policy"), "no-referrer");

    const data = await okRes.json();
    assert.equal(typeof data.overallScore, "number");
    assert.equal(data.grade, "B");
    assert.equal(data.ambiguityRisk, "Low");
    assert.deepEqual(Object.keys(data.subScores).sort(), [
      "clarity",
      "context",
      "formatting",
      "role",
      "safety",
    ]);
    assert.ok(Array.isArray(data.flaws));
    assert.ok(Array.isArray(data.tips));
    assert.ok(data.tips.length > 0);
    assert.deepEqual(Object.keys(data.rewrites).sort(), [
      "chainOfThought",
      "concise",
      "production",
    ]);
    assert.equal(stub.calls[0].apiKey, "env-secret-key");
  } finally {
    await instance.close();
  }
});

test("POST /api/analyze returns 401 when no key is configured and accepts x-gemini-api-key header", async () => {
  const stub = createStubGeminiService();
  const instance = await startTestServer({
    geminiService: stub,
    env: {},
  });

  try {
    const missingKeyRes = await fetch(`${instance.baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Explain microservices trade-offs for a small team." }),
    });
    assert.equal(missingKeyRes.status, 401);

    const headerKeyRes = await fetch(`${instance.baseUrl}/api/analyze`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-gemini-api-key": "session-header-key-123",
      },
      body: JSON.stringify({ prompt: "Explain microservices trade-offs for a small team." }),
    });
    assert.equal(headerKeyRes.status, 200);
    assert.equal(stub.calls[0].apiKey, "session-header-key-123");
  } finally {
    await instance.close();
  }
});

test("POST /api/humanize validates text and returns { humanizedText }", async () => {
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
    assert.ok(data.humanizedText.length > 10);
  } finally {
    await instance.close();
  }
});

test("GET / serves accessible public/index.html and public/app.js avoids unsafe HTML sinks", async () => {
  const instance = await startTestServer({
    geminiService: createStubGeminiService(),
    env: {},
  });

  try {
    const htmlRes = await fetch(`${instance.baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes("<header"));
    assert.ok(html.includes("<main"));
    assert.ok(html.includes("<section"));
    assert.ok(html.includes("<label"));
    assert.ok(html.includes('aria-live="polite"'));
    assert.equal(html.includes("API Key (Optional)"), false);
    assert.equal(html.includes('id="api-key-input"'), false);
    assert.ok(html.includes("The Architects"));
    assert.ok(html.includes('id="paste-prompt-btn"'));
    assert.equal(html.includes('id="export-md-btn"'), false);
  } finally {
    await instance.close();
  }

  const stylesCss = fs.readFileSync(path.join(ROOT_DIR, "public", "styles.css"), "utf8");
  assert.match(stylesCss, /\[hidden\]\s*\{[^}]*display:\s*none\s*!important/i);

  const clientJs = fs.readFileSync(path.join(ROOT_DIR, "public", "app.js"), "utf8");
  assert.ok(clientJs.includes("textContent"));
  assert.equal(/\binnerHTML\b/.test(clientJs), false);
  assert.equal(/\bouterHTML\b/.test(clientJs), false);
  assert.equal(/\binsertAdjacentHTML\b/.test(clientJs), false);
  assert.equal(/\bdocument\.write\b/.test(clientJs), false);
});
