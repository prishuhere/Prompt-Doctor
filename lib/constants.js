export const MODEL_NAME = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
export const MIN_INPUT_LENGTH = 5;
export const MAX_INPUT_LENGTH = 3000;
export const MAX_IMAGE_BASE64_LENGTH = 6_000_000;
export const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;
export const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;
export const DEFAULT_RATE_LIMIT_MAX_REQUESTS = 40;

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const DETECT_DISCLAIMER =
  "Signal-based estimate from stylistic or visual cues—not forensic proof. Always use human judgment for high-stakes decisions.";

export const VALID_GRADES = new Set([
  "A+",
  "A",
  "A-",
  "B+",
  "B",
  "B-",
  "C+",
  "C",
  "C-",
  "D",
  "F",
]);

export const VALID_AMBIGUITY_RISKS = new Set(["Low", "Medium", "High"]);
export const VALID_DETECT_VERDICTS = new Set([
  "Likely Human",
  "Mixed Signals",
  "Likely AI",
]);
export const VALID_CONFIDENCE_LEVELS = new Set(["Low", "Medium", "High"]);
export const VALID_BATTLE_WINNERS = new Set(["Improved", "Original", "Tie"]);

export const PLACEHOLDER_API_KEYS = new Set([
  "your_key_here",
  "MY_GEMINI_API_KEY",
]);
