import {
  ALLOWED_IMAGE_MIME_TYPES,
  DETECT_DISCLAIMER,
  MAX_IMAGE_BASE64_LENGTH,
  MAX_INPUT_LENGTH,
  MIN_INPUT_LENGTH,
  MODEL_NAME,
  PLACEHOLDER_API_KEYS,
  VALID_AMBIGUITY_RISKS,
  VALID_BATTLE_WINNERS,
  VALID_CONFIDENCE_LEVELS,
  VALID_DETECT_VERDICTS,
  VALID_GRADES,
} from "./constants.js";

/**
 * Validates user text input for text endpoints.
 * Ensures the input is a string whose trimmed length is between 5 and 3000 chars.
 */
export function validateInputText(value, fieldName = "prompt") {
  if (typeof value !== "string") {
    return {
      ok: false,
      error: `Field "${fieldName}" must be a text string.`,
    };
  }

  const trimmed = value.trim();
  if (trimmed.length < MIN_INPUT_LENGTH) {
    return {
      ok: false,
      error: `Field "${fieldName}" must be at least ${MIN_INPUT_LENGTH} characters long.`,
    };
  }

  if (trimmed.length > MAX_INPUT_LENGTH) {
    return {
      ok: false,
      error: `Field "${fieldName}" must not exceed ${MAX_INPUT_LENGTH} characters.`,
    };
  }

  return { ok: true, value: trimmed };
}

/**
 * Verifies decoded binary magic bytes against the declared image MIME type
 * to block MIME-type spoofing (e.g., SVG/HTML disguised as image/png).
 */
export function matchesImageMagicBytes(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return false;
  }

  if (mimeType === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }

  if (mimeType === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (mimeType === "image/webp") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }

  return false;
}

/**
 * Validates an uploaded base64 image payload, enforces MIME allowlist,
 * blocks SVG uploads, checks size bounds, and verifies binary magic bytes.
 */
export function validateImagePayload(imageData, mimeType) {
  if (typeof mimeType !== "string" || mimeType.trim().length === 0) {
    return {
      ok: false,
      error:
        'Field "mimeType" must be provided (image/png, image/jpeg, or image/webp).',
    };
  }

  const normalizedMime = mimeType.trim().toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(normalizedMime)) {
    return {
      ok: false,
      error:
        "Unsupported image type. Upload a PNG, JPEG, or WebP image (SVG is not allowed).",
    };
  }

  if (typeof imageData !== "string" || imageData.trim().length === 0) {
    return {
      ok: false,
      error: 'Field "imageData" must be a non-empty base64 image string.',
    };
  }

  let rawBase64 = imageData.trim();
  const dataUrlMatch = rawBase64.match(/^data:([^;]+);base64,([\s\S]+)$/i);
  if (dataUrlMatch) {
    const embeddedMime = dataUrlMatch[1].trim().toLowerCase();
    if (!ALLOWED_IMAGE_MIME_TYPES.has(embeddedMime)) {
      return {
        ok: false,
        error:
          "Unsupported image data URL type. Upload a PNG, JPEG, or WebP image.",
      };
    }
    rawBase64 = dataUrlMatch[2];
  }

  const cleaned = rawBase64.replace(/\s+/g, "");
  if (cleaned.length < 16) {
    return {
      ok: false,
      error: "Image payload is too small or incomplete.",
    };
  }

  if (cleaned.length > MAX_IMAGE_BASE64_LENGTH) {
    return {
      ok: false,
      error:
        "Image exceeds the 4.5 MB maximum upload size. Choose a smaller image.",
    };
  }

  if (!/^[A-Za-z0-9+/]+=*$/.test(cleaned)) {
    return {
      ok: false,
      error: "Image payload is not valid base64 data.",
    };
  }

  // Decode only the first 24 base64 chars (18 bytes) to verify file header magic bytes efficiently
  const headerBytes = Buffer.from(cleaned.slice(0, 24), "base64");
  if (!matchesImageMagicBytes(headerBytes, normalizedMime)) {
    return {
      ok: false,
      error: `Uploaded file signature does not match declared ${normalizedMime} format.`,
    };
  }

  return {
    ok: true,
    data: cleaned,
    mimeType: normalizedMime,
  };
}

/**
 * Resolves the Gemini API key from either the optional x-gemini-api-key header
 * or the server-side process.env.GEMINI_API_KEY variable.
 */
export function resolveApiKey(req, env = process.env) {
  const headerRaw =
    typeof req.get === "function"
      ? req.get("x-gemini-api-key")
      : req.headers?.["x-gemini-api-key"];

  if (typeof headerRaw === "string" && headerRaw.trim().length > 0) {
    const candidate = headerRaw.trim();
    if (/[\r\n\s]/.test(candidate) || candidate.length > 512) {
      return {
        ok: false,
        error: "Provided x-gemini-api-key header has an invalid format.",
      };
    }
    return { ok: true, apiKey: candidate, source: "header" };
  }

  const envKey =
    typeof env.GEMINI_API_KEY === "string" ? env.GEMINI_API_KEY.trim() : "";
  if (envKey.length > 0 && !PLACEHOLDER_API_KEYS.has(envKey)) {
    return { ok: true, apiKey: envKey, source: "env" };
  }

  return {
    ok: false,
    error:
      "Gemini API key is not configured on the server. Set GEMINI_API_KEY in .env or Settings > Secrets.",
  };
}

/**
 * Clamps any numeric score to an integer in [0, 100].
 */
export function clampScore(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round(num)));
}

/**
 * Maps a numeric score (0-100) to a standard letter grade (A+ to F).
 */
export function scoreToGrade(score) {
  const s = clampScore(score);
  if (s >= 97) return "A+";
  if (s >= 93) return "A";
  if (s >= 90) return "A-";
  if (s >= 87) return "B+";
  if (s >= 83) return "B";
  if (s >= 80) return "B-";
  if (s >= 77) return "C+";
  if (s >= 73) return "C";
  if (s >= 70) return "C-";
  if (s >= 60) return "D";
  return "F";
}

/**
 * Strips markdown code fences if a model accidentally wraps JSON output.
 */
export function parseModelJson(rawText) {
  if (typeof rawText !== "string" || rawText.trim().length === 0) {
    throw new Error("Model returned an empty response.");
  }

  let cleaned = rawText.trim();
  const fenceMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }

  return JSON.parse(cleaned);
}

function cleanStringList(items, maxItems, deduplicate = false) {
  if (!Array.isArray(items)) return [];
  const seen = new Set();
  const cleaned = [];
  for (const item of items) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    if (deduplicate) {
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
    }
    cleaned.push(trimmed);
    if (cleaned.length >= maxItems) break;
  }
  return cleaned;
}

/**
 * Normalizes and validates the structured JSON returned by Gemini for /api/analyze.
 */
export function normalizeAnalysisResult(raw) {
  if (!raw || typeof raw !== "object") {
    throw new Error("Analysis payload must be a JSON object.");
  }

  const rawSub =
    raw.subScores && typeof raw.subScores === "object" ? raw.subScores : {};
  const subScores = {
    clarity: clampScore(rawSub.clarity),
    role: clampScore(rawSub.role),
    context: clampScore(rawSub.context),
    formatting: clampScore(rawSub.formatting),
    safety: clampScore(rawSub.safety),
  };

  const overallScore =
    raw.overallScore !== undefined && raw.overallScore !== null
      ? clampScore(raw.overallScore)
      : Math.round(
          (subScores.clarity +
            subScores.role +
            subScores.context +
            subScores.formatting +
            subScores.safety) /
            5
        );

  const normalizedGrade =
    typeof raw.grade === "string" &&
    VALID_GRADES.has(raw.grade.trim().toUpperCase())
      ? raw.grade.trim().toUpperCase()
      : scoreToGrade(overallScore);

  let ambiguityRisk = "Medium";
  if (typeof raw.ambiguityRisk === "string") {
    const trimmed = raw.ambiguityRisk.trim();
    const candidate =
      trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
    if (VALID_AMBIGUITY_RISKS.has(candidate)) {
      ambiguityRisk = candidate;
    }
  } else if (overallScore >= 80) {
    ambiguityRisk = "Low";
  } else if (overallScore < 55) {
    ambiguityRisk = "High";
  }

  const rawRewrites =
    raw.rewrites && typeof raw.rewrites === "object" ? raw.rewrites : {};
  const rewrites = {
    production:
      typeof rawRewrites.production === "string"
        ? rawRewrites.production.trim()
        : "",
    concise:
      typeof rawRewrites.concise === "string" ? rawRewrites.concise.trim() : "",
    chainOfThought:
      typeof rawRewrites.chainOfThought === "string"
        ? rawRewrites.chainOfThought.trim()
        : "",
  };

  if (!rewrites.production || !rewrites.concise || !rewrites.chainOfThought) {
    throw new Error(
      "Analysis response is missing one or more required rewrites."
    );
  }

  return {
    overallScore,
    grade: normalizedGrade,
    ambiguityRisk,
    subScores,
    flaws: cleanStringList(raw.flaws, 8),
    tips: cleanStringList(raw.tips, 6),
    rewrites,
  };
}

/**
 * Normalizes /api/humanize structured output including before/after AI vs Human %.
 */
export function normalizeHumanizeResult(raw) {
  if (!raw || typeof raw !== "object") {
    throw new Error("Humanize payload must be a JSON object.");
  }

  const humanizedText =
    typeof raw.humanizedText === "string" ? raw.humanizedText.trim() : "";
  if (!humanizedText) {
    throw new Error("Model returned an empty humanizedText payload.");
  }

  const beforeAiPercent =
    raw.beforeAiPercent !== undefined && raw.beforeAiPercent !== null
      ? clampScore(raw.beforeAiPercent)
      : raw.beforeHumanPercent !== undefined && raw.beforeHumanPercent !== null
        ? 100 - clampScore(raw.beforeHumanPercent)
        : 68;
  const beforeHumanPercent = 100 - beforeAiPercent;

  const afterAiPercent =
    raw.afterAiPercent !== undefined && raw.afterAiPercent !== null
      ? clampScore(raw.afterAiPercent)
      : raw.afterHumanPercent !== undefined && raw.afterHumanPercent !== null
        ? 100 - clampScore(raw.afterHumanPercent)
        : Math.min(18, beforeAiPercent);
  const afterHumanPercent = 100 - afterAiPercent;

  return {
    humanizedText,
    beforeAiPercent,
    beforeHumanPercent,
    afterAiPercent,
    afterHumanPercent,
    removedCliches: cleanStringList(raw.removedCliches, 12, true),
  };
}

/**
 * Normalizes /api/compare summary payload.
 */
export function normalizeCompareSummary(raw) {
  const trimmedWinner =
    typeof raw?.winner === "string" ? raw.winner.trim() : "";
  const winnerCandidate = trimmedWinner
    ? trimmedWinner.charAt(0).toUpperCase() +
      trimmedWinner.slice(1).toLowerCase()
    : "Improved";
  const winner = VALID_BATTLE_WINNERS.has(winnerCandidate)
    ? winnerCandidate
    : "Improved";

  const headline =
    typeof raw?.headline === "string" && raw.headline.trim().length > 0
      ? raw.headline.trim()
      : "The improved prompt produced a more structured, focused response.";

  return {
    winner,
    headline,
    improvements: cleanStringList(raw?.improvements, 5),
  };
}

/**
 * Normalizes /api/image-to-prompt structured output.
 */
export function normalizeImagePromptResult(raw) {
  if (!raw || typeof raw !== "object") {
    throw new Error("Image prompt payload must be a JSON object.");
  }

  const detailedPrompt =
    typeof raw.detailedPrompt === "string" ? raw.detailedPrompt.trim() : "";
  const templatePrompt =
    typeof raw.templatePrompt === "string" ? raw.templatePrompt.trim() : "";

  if (!detailedPrompt) {
    throw new Error("Model returned an empty detailedPrompt.");
  }

  const rawBreakdown =
    raw.breakdown && typeof raw.breakdown === "object" ? raw.breakdown : {};
  const fallbackField = (val, fallback) =>
    typeof val === "string" && val.trim() ? val.trim() : fallback;

  return {
    detailedPrompt,
    templatePrompt: templatePrompt || detailedPrompt,
    breakdown: {
      subject: fallbackField(rawBreakdown.subject, "Not clearly specified"),
      lighting: fallbackField(rawBreakdown.lighting, "Natural balanced lighting"),
      composition: fallbackField(
        rawBreakdown.composition,
        "Balanced centered framing"
      ),
      style: fallbackField(rawBreakdown.style, "Clean realistic visual style"),
      palette: fallbackField(rawBreakdown.palette, "Balanced tonal palette"),
    },
    tips: cleanStringList(raw.tips, 6),
  };
}

/**
 * Normalizes /api/detect structured output for both text and image detection modes.
 */
export function normalizeDetectResult(raw, mode = "text") {
  if (!raw || typeof raw !== "object") {
    throw new Error("Detection payload must be a JSON object.");
  }

  const normalizedMode = mode === "image" ? "image" : "text";
  const aiPercent =
    raw.aiPercent !== undefined && raw.aiPercent !== null
      ? clampScore(raw.aiPercent)
      : raw.humanPercent !== undefined && raw.humanPercent !== null
        ? 100 - clampScore(raw.humanPercent)
        : 50;
  const humanPercent = 100 - aiPercent;

  let verdict;
  if (typeof raw.verdict === "string") {
    const trimmed = raw.verdict.trim().toLowerCase();
    verdict = Array.from(VALID_DETECT_VERDICTS).find(
      (v) => v.toLowerCase() === trimmed
    );
  }
  if (!verdict) {
    if (aiPercent >= 65) verdict = "Likely AI";
    else if (aiPercent <= 35) verdict = "Likely Human";
    else verdict = "Mixed Signals";
  }

  let confidence = "Medium";
  if (typeof raw.confidence === "string") {
    const trimmed = raw.confidence.trim();
    const candidate =
      trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
    if (VALID_CONFIDENCE_LEVELS.has(candidate)) {
      confidence = candidate;
    }
  }

  const summary =
    typeof raw.summary === "string" && raw.summary.trim().length > 0
      ? raw.summary.trim()
      : `Estimated ${aiPercent}% AI signals and ${humanPercent}% human signals based on observed cues.`;

  return {
    mode: normalizedMode,
    aiPercent,
    humanPercent,
    verdict,
    confidence,
    summary,
    signals: cleanStringList(raw.signals, 6),
    disclaimer: DETECT_DISCLAIMER,
  };
}

/**
 * Classifies Gemini SDK / HTTP errors into safe client-facing status codes and messages.
 */
export function classifyGeminiError(err) {
  const status = Number(err?.status || err?.code || 0);
  const msg = String(err?.message || "");
  const upper = msg.toUpperCase();

  if (err?.code === "ETIMEDOUT" || upper.includes("TIMED OUT")) {
    return {
      status: 504,
      error: "Gemini request timed out. Please try again shortly.",
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    upper.includes("API_KEY_INVALID") ||
    upper.includes("API KEY NOT VALID") ||
    upper.includes("PERMISSION_DENIED")
  ) {
    return {
      status: 401,
      error:
        "Gemini API key was rejected. Verify GEMINI_API_KEY in .env or Settings > Secrets.",
    };
  }

  if (
    status === 429 ||
    upper.includes("RESOURCE_EXHAUSTED") ||
    upper.includes("QUOTA")
  ) {
    return {
      status: 429,
      error:
        "Gemini API rate limit or quota exceeded. Wait briefly or check your billing tier and try again.",
    };
  }

  if (status === 404 || upper.includes("NOT_FOUND")) {
    return {
      status: 502,
      error: `Model "${MODEL_NAME}" was not found or is unavailable for this API key.`,
    };
  }

  if (status === 400 || upper.includes("INVALID_ARGUMENT")) {
    return {
      status: 400,
      error:
        "The request could not be processed by Gemini. Check your input and try again.",
    };
  }

  return {
    status: 502,
    error: "Upstream Gemini service error. Please try again shortly.",
  };
}
