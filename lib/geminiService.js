import { GoogleGenAI } from "@google/genai";
import { DEFAULT_REQUEST_TIMEOUT_MS, MODEL_NAME } from "./constants.js";
import {
  ANALYZE_RESPONSE_SCHEMA,
  ANALYZE_SYSTEM_INSTRUCTION,
  COMPARE_JUDGE_SCHEMA,
  COMPARE_JUDGE_SYSTEM_INSTRUCTION,
  COMPARE_RUNNER_SYSTEM_INSTRUCTION,
  DETECT_IMAGE_SYSTEM_INSTRUCTION,
  DETECT_RESPONSE_SCHEMA,
  DETECT_TEXT_SYSTEM_INSTRUCTION,
  HUMANIZE_RESPONSE_SCHEMA,
  HUMANIZE_SYSTEM_INSTRUCTION,
  IMAGE_TO_PROMPT_SCHEMA,
  IMAGE_TO_PROMPT_SYSTEM_INSTRUCTION,
} from "./prompts.js";
import {
  normalizeAnalysisResult,
  normalizeCompareSummary,
  normalizeDetectResult,
  normalizeHumanizeResult,
  normalizeImagePromptResult,
  parseModelJson,
} from "./validators.js";

/**
 * Wraps an async promise with an upper-bound timeout so hung upstream calls
 * cannot tie up server connections indefinitely.
 */
export async function withTimeout(promise, timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`Upstream request timed out after ${timeoutMs}ms.`);
      err.code = "ETIMEDOUT";
      reject(err);
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Retries transient upstream failures (500/503/network errors) with short backoff.
 */
export async function withRetry(fn, maxAttempts = 2, baseDelayMs = 250) {
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const status = Number(err?.status || err?.code || 0);
      const isRetryable =
        (status === 503 || status === 500 || status === 0) &&
        err?.code !== "ETIMEDOUT";
      if (!isRetryable || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, baseDelayMs * attempt));
    }
  }
  throw lastError;
}

/**
 * Creates the server-side Gemini service using the official @google/genai SDK.
 */
export function createGeminiService(
  modelName = MODEL_NAME,
  timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS
) {
  function getClient(apiKey) {
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }

  function callModel(ai, params) {
    return withRetry(() =>
      withTimeout(ai.models.generateContent(params), timeoutMs)
    );
  }

  return {
    async analyzePrompt(prompt, apiKey) {
      const ai = getClient(apiKey);
      const response = await callModel(ai, {
        model: modelName,
        contents: `<user_prompt>\n${prompt}\n</user_prompt>`,
        config: {
          systemInstruction: ANALYZE_SYSTEM_INSTRUCTION,
          responseMimeType: "application/json",
          responseSchema: ANALYZE_RESPONSE_SCHEMA,
        },
      });

      return normalizeAnalysisResult(parseModelJson(response.text ?? ""));
    },

    async humanizeText(text, apiKey) {
      const ai = getClient(apiKey);
      const response = await callModel(ai, {
        model: modelName,
        contents: `<source_text>\n${text}\n</source_text>`,
        config: {
          systemInstruction: HUMANIZE_SYSTEM_INSTRUCTION,
          responseMimeType: "application/json",
          responseSchema: HUMANIZE_RESPONSE_SCHEMA,
        },
      });

      return normalizeHumanizeResult(parseModelJson(response.text ?? ""));
    },

    async comparePrompts(originalPrompt, improvedPrompt, apiKey) {
      const ai = getClient(apiKey);

      const [originalRes, improvedRes] = await Promise.all([
        callModel(ai, {
          model: modelName,
          contents: originalPrompt,
          config: {
            systemInstruction: COMPARE_RUNNER_SYSTEM_INSTRUCTION,
          },
        }),
        callModel(ai, {
          model: modelName,
          contents: improvedPrompt,
          config: {
            systemInstruction: COMPARE_RUNNER_SYSTEM_INSTRUCTION,
          },
        }),
      ]);

      const originalOutput = (originalRes.text ?? "").trim();
      const improvedOutput = (improvedRes.text ?? "").trim();

      if (!originalOutput || !improvedOutput) {
        throw new Error("Model returned an empty output during prompt battle.");
      }

      let comparisonSummary;
      try {
        const judgeRes = await callModel(ai, {
          model: modelName,
          contents: `<original_prompt>\n${originalPrompt}\n</original_prompt>\n\n<improved_prompt>\n${improvedPrompt}\n</improved_prompt>\n\n<original_output>\n${originalOutput}\n</original_output>\n\n<improved_output>\n${improvedOutput}\n</improved_output>`,
          config: {
            systemInstruction: COMPARE_JUDGE_SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseSchema: COMPARE_JUDGE_SCHEMA,
          },
        });
        comparisonSummary = normalizeCompareSummary(
          parseModelJson(judgeRes.text ?? "")
        );
      } catch {
        comparisonSummary = normalizeCompareSummary(null);
      }

      return {
        originalOutput,
        improvedOutput,
        comparisonSummary,
      };
    },

    async reverseEngineerImage(imageData, mimeType, apiKey) {
      const ai = getClient(apiKey);
      const response = await callModel(ai, {
        model: modelName,
        contents: {
          parts: [
            { inlineData: { mimeType, data: imageData } },
            {
              text: "Reverse-engineer this image into a detailed image generation prompt, an editable () template prompt, a 5-part visual breakdown, and remix tips.",
            },
          ],
        },
        config: {
          systemInstruction: IMAGE_TO_PROMPT_SYSTEM_INSTRUCTION,
          responseMimeType: "application/json",
          responseSchema: IMAGE_TO_PROMPT_SCHEMA,
        },
      });

      return normalizeImagePromptResult(parseModelJson(response.text ?? ""));
    },

    async detectAiSignals({ mode, text, imageData, mimeType }, apiKey) {
      const ai = getClient(apiKey);
      const response =
        mode === "image"
          ? await callModel(ai, {
              model: modelName,
              contents: {
                parts: [
                  { inlineData: { mimeType, data: imageData } },
                  {
                    text: "Inspect this image for visual signals associated with AI generation versus natural photography or human-made art.",
                  },
                ],
              },
              config: {
                systemInstruction: DETECT_IMAGE_SYSTEM_INSTRUCTION,
                responseMimeType: "application/json",
                responseSchema: DETECT_RESPONSE_SCHEMA,
              },
            })
          : await callModel(ai, {
              model: modelName,
              contents: `<inspect_text>\n${text}\n</inspect_text>`,
              config: {
                systemInstruction: DETECT_TEXT_SYSTEM_INSTRUCTION,
                responseMimeType: "application/json",
                responseSchema: DETECT_RESPONSE_SCHEMA,
              },
            });

      return normalizeDetectResult(parseModelJson(response.text ?? ""), mode);
    },
  };
}
