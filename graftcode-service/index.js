/**
 * PromptDoctor Graftcode Service
 *
 * Plain JavaScript class with public static methods hosted via Graftcode Gateway (gg).
 * Every public static method is automatically discovered by Graftcode and exposed
 * both as a strongly-typed Graft package and as a live MCP (/mcp) tool for AI agents.
 */

const path = require("path");
const { pathToFileURL } = require("url");

let corePromise = null;

function loadCore() {
  if (!corePromise) {
    corePromise = (async () => {
      const rootDir = path.resolve(__dirname, "..");
      const dotenvUrl = pathToFileURL(
        path.join(rootDir, "node_modules", "dotenv", "config.js")
      ).href;
      try {
        await import(dotenvUrl);
      } catch {
        // Environment variables may already be injected by the host runtime.
      }

      const [constants, validators, gemini] = await Promise.all([
        import(pathToFileURL(path.join(rootDir, "lib", "constants.js")).href),
        import(pathToFileURL(path.join(rootDir, "lib", "validators.js")).href),
        import(
          pathToFileURL(path.join(rootDir, "lib", "geminiService.js")).href
        ),
      ]);

      return {
        constants,
        validators,
        service: gemini.createGeminiService(),
      };
    })();
  }
  return corePromise;
}

async function resolveServerKey(validators) {
  const result = validators.resolveApiKey({ headers: {} }, process.env);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.apiKey;
}

class PromptDoctorService {
  /**
   * Returns service health, active Gemini model, and exposed PromptDoctor capabilities.
   * @returns {{ status: string, service: string, team: string, model: string, capabilities: string[] }}
   */
  static getServiceStatus() {
    return {
      status: "ok",
      service: "PromptDoctorService",
      team: "The Architects",
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
      capabilities: [
        "analyzePrompt",
        "comparePrompts",
        "humanizeText",
        "reverseEngineerImage",
        "detectAiSignals",
      ],
    };
  }

  /**
   * Grades a user prompt (0-100 across 5 axes), detects flaws, gives tips,
   * and returns Production, Concise, and Chain-of-Thought rewrites with ( ) blanks.
   * @param {string} prompt
   * @returns {Promise<object>}
   */
  static async analyzePrompt(prompt) {
    const { validators, service } = await loadCore();
    const check = validators.validateInputText(prompt, "prompt");
    if (!check.ok) {
      throw new Error(check.error);
    }
    const apiKey = await resolveServerKey(validators);
    return service.analyzePrompt(check.value, apiKey);
  }

  /**
   * Runs an original prompt and an improved prompt in parallel on Gemini
   * and returns both outputs alongside an automated quality comparison verdict.
   * @param {string} originalPrompt
   * @param {string} improvedPrompt
   * @returns {Promise<object>}
   */
  static async comparePrompts(originalPrompt, improvedPrompt) {
    const { validators, service } = await loadCore();
    const origCheck = validators.validateInputText(
      originalPrompt,
      "originalPrompt"
    );
    if (!origCheck.ok) {
      throw new Error(origCheck.error);
    }
    const impCheck = validators.validateInputText(
      improvedPrompt,
      "improvedPrompt"
    );
    if (!impCheck.ok) {
      throw new Error(impCheck.error);
    }
    const apiKey = await resolveServerKey(validators);
    return service.comparePrompts(origCheck.value, impCheck.value, apiKey);
  }

  /**
   * Rewrites robotic AI prose into natural human language while estimating
   * Before vs. After AI % / Human % and listing removed cliches.
   * @param {string} text
   * @returns {Promise<object>}
   */
  static async humanizeText(text) {
    const { validators, service } = await loadCore();
    const check = validators.validateInputText(text, "text");
    if (!check.ok) {
      throw new Error(check.error);
    }
    const apiKey = await resolveServerKey(validators);
    return service.humanizeText(check.value, apiKey);
  }

  /**
   * Reverse-engineers a base64 PNG, JPEG, or WebP image into a detailed generation
   * prompt, an editable () template prompt, a 5-part visual breakdown, and remix tips.
   * @param {string} imageData
   * @param {string} mimeType
   * @returns {Promise<object>}
   */
  static async reverseEngineerImage(imageData, mimeType) {
    const { validators, service } = await loadCore();
    const imageCheck = validators.validateImagePayload(imageData, mimeType);
    if (!imageCheck.ok) {
      throw new Error(imageCheck.error);
    }
    const apiKey = await resolveServerKey(validators);
    return service.reverseEngineerImage(
      imageCheck.data,
      imageCheck.mimeType,
      apiKey
    );
  }

  /**
   * Inspects text or a base64 image for probabilistic AI vs. Human signals,
   * returning percentages, verdict, confidence, observed cues, and a non-forensic disclaimer.
   * @param {string} mode - "text" or "image"
   * @param {string} content - Text string (for text mode) or base64 image string (for image mode)
   * @param {string} mimeType - Optional image MIME type ("image/png", "image/jpeg", or "image/webp")
   * @returns {Promise<object>}
   */
  static async detectAiSignals(mode, content, mimeType = "") {
    const { validators, service } = await loadCore();
    const normalizedMode =
      typeof mode === "string" ? mode.trim().toLowerCase() : "";

    let payload;
    if (normalizedMode === "text") {
      const textCheck = validators.validateInputText(content, "text");
      if (!textCheck.ok) {
        throw new Error(textCheck.error);
      }
      payload = { mode: "text", text: textCheck.value };
    } else if (normalizedMode === "image") {
      const imageCheck = validators.validateImagePayload(content, mimeType);
      if (!imageCheck.ok) {
        throw new Error(imageCheck.error);
      }
      payload = {
        mode: "image",
        imageData: imageCheck.data,
        mimeType: imageCheck.mimeType,
      };
    } else {
      throw new Error('Field "mode" must be either "text" or "image".');
    }

    const apiKey = await resolveServerKey(validators);
    return service.detectAiSignals(payload, apiKey);
  }
}

module.exports = { PromptDoctorService };
