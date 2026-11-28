import {
  BREAKDOWN_LABELS,
  DEMO_PRESETS,
  HISTORY_STORAGE_KEY,
  MAX_CHARS,
  MAX_HISTORY_ITEMS,
  MIN_CHARS,
  PLACEHOLDER_REGEX,
  SAMPLE_BATTLE,
  SAMPLE_HUMAN_TEXT,
  SAMPLE_ROBOTIC_TEXT,
  STRATEGY_DESCRIPTIONS,
  SUBSCORE_META,
} from "./js/constants.js";
import {
  clearRegionFeedback,
  copyToClipboard,
  countUp,
  countWords,
  displayGrade,
  estimateTokens,
  extractUniquePlaceholders,
  formatFileSize,
  formatTimestamp,
  getRiskTone,
  getScoreTone,
  getVerdictTone,
  pasteIntoTextarea,
  readImageFile,
  renderTextWithParenthesesHighlights,
  replayAnimation,
  scrollToSection,
  showRegionFeedback,
  wireDropzone,
  wireTablistKeyboard,
} from "./js/utils.js";
import { initVisualEffects } from "./js/effects.js";

const state = {
  activeStrategy: "production",
  currentPrompt: "",
  currentAnalysis: null,
  placeholderValues: {
    production: {},
    concise: {},
    chainOfThought: {},
  },
  graderBusy: false,

  battleBusy: false,
  battleResult: null,

  humanizerBusy: false,
  humanizerResult: null,

  visionBusy: false,
  visionMode: "detailed",
  visionImage: null,
  visionResult: null,

  detectorMode: "text",
  detectorBusy: false,
  detectorImage: null,

  history: [],
};

const els = {
  jumpButtons: Array.from(document.querySelectorAll("[data-jump-target]")),

  // Section 01: Grader
  presetButtons: Array.from(document.querySelectorAll(".preset-chip")),
  loadFirstPresetBtn: document.getElementById("load-first-preset-btn"),
  promptInput: document.getElementById("prompt-input"),
  editorBlock: document.getElementById("editor-block"),
  scanStatus: document.getElementById("scan-status"),
  liveCounters: document.getElementById("live-counters"),
  charCount: document.getElementById("char-count"),
  tokenCount: document.getElementById("token-count"),
  analyzeBtn: document.getElementById("analyze-btn"),
  pastePromptBtn: document.getElementById("paste-prompt-btn"),
  clearPromptBtn: document.getElementById("clear-prompt-btn"),
  feedbackRegion: document.getElementById("feedback-region"),

  diagnosticsEmpty: document.getElementById("diagnostics-empty"),
  diagnosticsLoading: document.getElementById("diagnostics-loading"),
  diagnosticsResults: document.getElementById("diagnostics-results"),
  diagnosticsModelMeta: document.getElementById("diagnostics-model-meta"),
  overallScoreValue: document.getElementById("overall-score-value"),
  gradeValue: document.getElementById("grade-value"),
  riskValue: document.getElementById("risk-value"),
  scoreBarsContainer: document.getElementById("score-bars-container"),
  flawsList: document.getElementById("flaws-list"),

  rewriteTabButtons: Array.from(document.querySelectorAll(".rewrite-tab-btn")),
  rewriteStrategyDesc: document.getElementById("rewrite-strategy-desc"),
  rewritesEmpty: document.getElementById("rewrites-empty"),
  rewriteTabpanel: document.getElementById("rewrite-tabpanel"),
  rewriteMetrics: document.getElementById("rewrite-metrics"),
  rewriteOutput: document.getElementById("rewrite-output"),
  placeholdersPanel: document.getElementById("placeholders-panel"),
  placeholdersMeta: document.getElementById("placeholders-meta"),
  placeholdersGrid: document.getElementById("placeholders-grid"),
  resetPlaceholdersBtn: document.getElementById("reset-placeholders-btn"),
  rewriteTipsBlock: document.getElementById("rewrite-tips-block"),
  rewriteTipsList: document.getElementById("rewrite-tips-list"),
  copyRewriteBtn: document.getElementById("copy-rewrite-btn"),
  battleRewriteBtn: document.getElementById("battle-rewrite-btn"),
  sendToHumanizerBtn: document.getElementById("send-to-humanizer-btn"),
  useRewriteBtn: document.getElementById("use-rewrite-btn"),

  // Section 02: Battle
  battleSyncBtn: document.getElementById("battle-sync-btn"),
  battleSampleBtn: document.getElementById("battle-sample-btn"),
  battleOriginalInput: document.getElementById("battle-original-input"),
  battleImprovedInput: document.getElementById("battle-improved-input"),
  battleOriginalMeta: document.getElementById("battle-original-meta"),
  battleImprovedMeta: document.getElementById("battle-improved-meta"),
  runBattleBtn: document.getElementById("run-battle-btn"),
  clearBattleBtn: document.getElementById("clear-battle-btn"),
  battleFeedback: document.getElementById("battle-feedback"),
  battleEmpty: document.getElementById("battle-empty"),
  battleLoading: document.getElementById("battle-loading"),
  battleResults: document.getElementById("battle-results"),
  battleWinnerLabel: document.getElementById("battle-winner-label"),
  battleHeadline: document.getElementById("battle-headline"),
  battleImprovementsList: document.getElementById("battle-improvements-list"),
  battleOriginalStats: document.getElementById("battle-original-stats"),
  battleImprovedStats: document.getElementById("battle-improved-stats"),
  battleOriginalOutput: document.getElementById("battle-original-output"),
  battleImprovedOutput: document.getElementById("battle-improved-output"),
  copyBattleOriginalBtn: document.getElementById("copy-battle-original-btn"),
  copyBattleImprovedBtn: document.getElementById("copy-battle-improved-btn"),

  // Section 03: Humanizer
  humanizerInput: document.getElementById("humanizer-input"),
  humanizerCharCount: document.getElementById("humanizer-char-count"),
  humanizerTokenCount: document.getElementById("humanizer-token-count"),
  humanizeRunBtn: document.getElementById("humanize-run-btn"),
  humanizerPasteBtn: document.getElementById("humanizer-paste-btn"),
  humanizerSampleBtn: document.getElementById("humanizer-sample-btn"),
  humanizerClearBtn: document.getElementById("humanizer-clear-btn"),
  humanizerFeedback: document.getElementById("humanizer-feedback"),
  humanizerResultMeta: document.getElementById("humanizer-result-meta"),
  humanizerEmpty: document.getElementById("humanizer-empty"),
  humanizerLoading: document.getElementById("humanizer-loading"),
  humanizerResults: document.getElementById("humanizer-results"),
  humanizerBeforeNumbers: document.getElementById("humanizer-before-numbers"),
  humanizerBeforeBar: document.getElementById("humanizer-before-bar"),
  humanizerBeforeAi: document.getElementById("humanizer-before-ai"),
  humanizerBeforeHuman: document.getElementById("humanizer-before-human"),
  humanizerAfterNumbers: document.getElementById("humanizer-after-numbers"),
  humanizerAfterBar: document.getElementById("humanizer-after-bar"),
  humanizerAfterAi: document.getElementById("humanizer-after-ai"),
  humanizerAfterHuman: document.getElementById("humanizer-after-human"),
  humanizerDeltaNote: document.getElementById("humanizer-delta-note"),
  humanizerClichesBlock: document.getElementById("humanizer-cliches-block"),
  humanizerClichesText: document.getElementById("humanizer-cliches-text"),
  humanizedOutput: document.getElementById("humanized-output"),
  copyHumanizedBtn: document.getElementById("copy-humanized-btn"),
  useHumanizedBtn: document.getElementById("use-humanized-btn"),

  // Section 04: Vision
  visionFileInput: document.getElementById("vision-file-input"),
  visionDropzone: document.getElementById("vision-dropzone"),
  visionDropzoneEmpty: document.getElementById("vision-dropzone-empty"),
  visionPreviewWrap: document.getElementById("vision-preview-wrap"),
  visionPreviewImg: document.getElementById("vision-preview-img"),
  visionFileMeta: document.getElementById("vision-file-meta"),
  visionRunBtn: document.getElementById("vision-run-btn"),
  visionChooseBtn: document.getElementById("vision-choose-btn"),
  visionClearBtn: document.getElementById("vision-clear-btn"),
  visionFeedback: document.getElementById("vision-feedback"),
  visionTabButtons: Array.from(document.querySelectorAll(".vision-tab-btn")),
  visionEmpty: document.getElementById("vision-empty"),
  visionLoading: document.getElementById("vision-loading"),
  visionResults: document.getElementById("vision-tabpanel"),
  visionModeNote: document.getElementById("vision-mode-note"),
  visionOutput: document.getElementById("vision-output"),
  copyVisionBtn: document.getElementById("copy-vision-btn"),
  gradeVisionBtn: document.getElementById("grade-vision-btn"),
  detectVisionBtn: document.getElementById("detect-vision-btn"),
  visionBreakdownList: document.getElementById("vision-breakdown-list"),
  visionTipsBlock: document.getElementById("vision-tips-block"),
  visionTipsList: document.getElementById("vision-tips-list"),

  // Section 05: Detector
  detectorTabButtons: Array.from(document.querySelectorAll(".detector-tab-btn")),
  detectorInputHeading: document.getElementById("detector-input-heading"),
  detectorInputMeta: document.getElementById("detector-input-meta"),
  detectorTextPane: document.getElementById("detector-text-pane"),
  detectorImagePane: document.getElementById("detector-image-pane"),
  detectorTextInput: document.getElementById("detector-text-input"),
  detectorCharCount: document.getElementById("detector-char-count"),
  detectorRunTextBtn: document.getElementById("detector-run-text-btn"),
  detectorPasteBtn: document.getElementById("detector-paste-btn"),
  detectorSampleAiBtn: document.getElementById("detector-sample-ai-btn"),
  detectorSampleHumanBtn: document.getElementById("detector-sample-human-btn"),
  detectorClearTextBtn: document.getElementById("detector-clear-text-btn"),
  detectorFileInput: document.getElementById("detector-file-input"),
  detectorDropzone: document.getElementById("detector-dropzone"),
  detectorDropzoneEmpty: document.getElementById("detector-dropzone-empty"),
  detectorPreviewWrap: document.getElementById("detector-preview-wrap"),
  detectorPreviewImg: document.getElementById("detector-preview-img"),
  detectorFileMeta: document.getElementById("detector-file-meta"),
  detectorRunImageBtn: document.getElementById("detector-run-image-btn"),
  detectorChooseImageBtn: document.getElementById("detector-choose-image-btn"),
  detectorReuseVisionBtn: document.getElementById("detector-reuse-vision-btn"),
  detectorClearImageBtn: document.getElementById("detector-clear-image-btn"),
  detectorFeedback: document.getElementById("detector-feedback"),
  detectorResultMode: document.getElementById("detector-result-mode"),
  detectorEmpty: document.getElementById("detector-empty"),
  detectorLoading: document.getElementById("detector-loading"),
  detectorResults: document.getElementById("detector-results"),
  detectorAiPercent: document.getElementById("detector-ai-percent"),
  detectorHumanPercent: document.getElementById("detector-human-percent"),
  detectorVerdict: document.getElementById("detector-verdict"),
  detectorConfidence: document.getElementById("detector-confidence"),
  detectorSplitLabel: document.getElementById("detector-split-label"),
  detectorSplitBar: document.getElementById("detector-split-bar"),
  detectorFillAi: document.getElementById("detector-fill-ai"),
  detectorFillHuman: document.getElementById("detector-fill-human"),
  detectorSummary: document.getElementById("detector-summary"),
  detectorSignalsList: document.getElementById("detector-signals-list"),
  detectorDisclaimer: document.getElementById("detector-disclaimer"),

  // Section 06: History & Notifications
  historyCount: document.getElementById("history-count"),
  historyEmpty: document.getElementById("history-empty"),
  historyList: document.getElementById("history-list"),
  clearHistoryBtn: document.getElementById("clear-history-btn"),
  toastRegion: document.getElementById("toast-region"),
  srAnnouncer: document.getElementById("sr-announcer"),
};

function announce(message) {
  els.srAnnouncer.textContent = "";
  window.requestAnimationFrame(() => {
    els.srAnnouncer.textContent = message;
  });
}

function copyText(text, buttonEl, label, feedbackEl) {
  return copyToClipboard(text, buttonEl, label, feedbackEl, {
    announce,
    toastRegion: els.toastRegion,
  });
}

async function postJson(endpoint, payload, fallbackLabel) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      data.error || `${fallbackLabel} failed (HTTP ${response.status}).`
    );
  }
  return data;
}

/* =========================================================
   SECTION 01: Prompt Grader & Optimizer
   ========================================================= */

function updateGraderCounters() {
  const text = els.promptInput.value;
  const charLen = text.length;
  els.charCount.textContent = `${charLen.toLocaleString()} / ${MAX_CHARS.toLocaleString()} chars`;
  els.tokenCount.textContent = `~${estimateTokens(text).toLocaleString()} tokens`;
  els.liveCounters.classList.toggle("over-limit", charLen > MAX_CHARS);
}

function setGraderBusy(isBusy) {
  state.graderBusy = isBusy;
  els.analyzeBtn.disabled = isBusy;
  els.pastePromptBtn.disabled = isBusy;
  els.clearPromptBtn.disabled = isBusy;

  els.editorBlock.classList.toggle("is-scanning", isBusy);
  els.scanStatus.hidden = !isBusy;

  if (isBusy) {
    els.analyzeBtn.textContent = "Analyzing...";
    els.diagnosticsEmpty.hidden = true;
    els.diagnosticsResults.hidden = true;
    els.diagnosticsLoading.hidden = false;
  } else {
    els.analyzeBtn.textContent = "Analyze & Optimize";
    els.diagnosticsLoading.hidden = true;
  }
}

function renderScoreBars(subScores) {
  els.scoreBarsContainer.replaceChildren();

  for (const [barIndex, item] of SUBSCORE_META.entries()) {
    const score = Number(subScores?.[item.key] ?? 0);
    const tone = getScoreTone(score);

    const row = document.createElement("div");
    row.className = "score-bar-row";

    const meta = document.createElement("div");
    meta.className = "score-bar-meta";

    const nameEl = document.createElement("span");
    nameEl.className = "score-bar-name";
    nameEl.textContent = item.label;

    const statsEl = document.createElement("span");
    statsEl.className = "score-bar-stats";

    const tierEl = document.createElement("span");
    tierEl.className = "score-tier-label";
    tierEl.textContent = tone.tier;

    const valueEl = document.createElement("span");
    valueEl.className = `tabular ${tone.textClass}`;
    valueEl.textContent = `${score} / 100`;

    statsEl.append(tierEl, valueEl);
    meta.append(nameEl, statsEl);

    const track = document.createElement("div");
    track.className = "score-track";
    track.setAttribute("role", "progressbar");
    track.setAttribute("aria-valuemin", "0");
    track.setAttribute("aria-valuemax", "100");
    track.setAttribute("aria-valuenow", String(score));
    track.setAttribute(
      "aria-label",
      `${item.label} score: ${score} out of 100 (${tone.tier})`
    );

    const fill = document.createElement("div");
    fill.className = `score-fill ${tone.fillClass}`;
    fill.style.width = `${score}%`;
    fill.style.setProperty("--i", String(barIndex));

    track.appendChild(fill);
    row.append(meta, track);
    els.scoreBarsContainer.appendChild(row);
  }
}

function renderListItems(listEl, items, emptyFallback) {
  listEl.replaceChildren();
  if (!Array.isArray(items) || items.length === 0) {
    if (emptyFallback) {
      const li = document.createElement("li");
      li.textContent = emptyFallback;
      listEl.appendChild(li);
    }
    return false;
  }

  for (const text of items) {
    const li = document.createElement("li");
    li.textContent = text;
    listEl.appendChild(li);
  }
  return true;
}

function resolveRewriteText(strategy) {
  const template = state.currentAnalysis?.rewrites?.[strategy] || "";
  const values = state.placeholderValues[strategy] || {};
  return template.replace(PLACEHOLDER_REGEX, (fullMatch, rawLabel) => {
    const key = rawLabel.trim();
    const userVal = typeof values[key] === "string" ? values[key].trim() : "";
    return userVal ? userVal : fullMatch;
  });
}

function updateRewritePreviewAndMetrics(strategy) {
  const template = state.currentAnalysis?.rewrites?.[strategy] || "";
  const values = state.placeholderValues[strategy] || {};
  const resolved = resolveRewriteText(strategy);
  const words = countWords(resolved);
  const tokens = estimateTokens(resolved);
  const allPlaceholders = extractUniquePlaceholders(template);
  const remaining = allPlaceholders.filter(
    (key) => !(values[key] || "").trim()
  ).length;

  const blankNote =
    allPlaceholders.length > 0
      ? remaining > 0
        ? ` · ${remaining} blank${remaining === 1 ? "" : "s"} to fill`
        : " · all details filled"
      : "";

  els.rewriteMetrics.textContent = `${words.toLocaleString()} words · ~${tokens.toLocaleString()} tokens${blankNote}`;
  renderTextWithParenthesesHighlights(els.rewriteOutput, template, values);
}

function renderPlaceholderInputs(strategy, template) {
  const placeholders = extractUniquePlaceholders(template);
  els.placeholdersGrid.replaceChildren();

  if (placeholders.length === 0) {
    els.placeholdersPanel.hidden = true;
    return;
  }

  els.placeholdersPanel.hidden = false;
  const values = state.placeholderValues[strategy] || {};
  els.placeholdersMeta.textContent = `Fill in ${placeholders.length} highlighted ( ) space${placeholders.length === 1 ? "" : "s"} below to personalize this prompt before copying or battle-testing.`;

  placeholders.forEach((placeholderLabel, idx) => {
    const field = document.createElement("div");
    field.className = "placeholder-field";

    const inputId = `placeholder-${strategy}-${idx}`;
    const label = document.createElement("label");
    label.className = "placeholder-label";
    label.setAttribute("for", inputId);
    label.textContent = placeholderLabel;

    const input = document.createElement("input");
    input.type = "text";
    input.id = inputId;
    input.className = "text-input";
    input.placeholder = `Enter ${placeholderLabel}`;
    input.value = values[placeholderLabel] || "";
    input.addEventListener("input", () => {
      state.placeholderValues[strategy][placeholderLabel] = input.value;
      updateRewritePreviewAndMetrics(strategy);
    });

    field.append(label, input);
    els.placeholdersGrid.appendChild(field);
  });
}

function renderActiveRewrite() {
  if (!state.currentAnalysis) {
    els.rewritesEmpty.hidden = false;
    els.rewriteTabpanel.hidden = true;
    return;
  }

  const strategy = state.activeStrategy;
  const template = state.currentAnalysis.rewrites?.[strategy] || "";

  els.rewritesEmpty.hidden = true;
  els.rewriteTabpanel.hidden = false;
  els.rewriteTabpanel.setAttribute("aria-labelledby", `tab-${strategy}`);
  els.rewriteStrategyDesc.textContent =
    STRATEGY_DESCRIPTIONS[strategy] || STRATEGY_DESCRIPTIONS.production;

  updateRewritePreviewAndMetrics(strategy);
  renderPlaceholderInputs(strategy, template);
  els.rewriteTipsBlock.hidden = !renderListItems(
    els.rewriteTipsList,
    state.currentAnalysis.tips,
    null
  );
}

function selectRewriteTab(strategy, focusTab = false) {
  state.activeStrategy = strategy;
  for (const btn of els.rewriteTabButtons) {
    const isSelected = btn.dataset.strategy === strategy;
    btn.setAttribute("aria-selected", String(isSelected));
    btn.setAttribute("tabindex", isSelected ? "0" : "-1");
    if (isSelected && focusTab) btn.focus();
  }
  renderActiveRewrite();
  replayAnimation(els.rewriteTabpanel, "panel-enter");
}

function renderAnalysis(analysis) {
  state.currentAnalysis = analysis;
  state.placeholderValues = { production: {}, concise: {}, chainOfThought: {} };

  els.diagnosticsEmpty.hidden = true;
  els.diagnosticsLoading.hidden = true;
  els.diagnosticsResults.hidden = false;

  const overallTone = getScoreTone(analysis.overallScore);
  els.overallScoreValue.className = `metric-number tabular ${overallTone.textClass}`;
  countUp(els.overallScoreValue, analysis.overallScore);

  els.gradeValue.textContent = displayGrade(analysis);
  els.gradeValue.className = "metric-grade hanko tabular";
  replayAnimation(els.gradeValue, "stamp-slam");
  replayAnimation(els.diagnosticsResults, "reveal-stagger");

  els.riskValue.textContent = `${analysis.ambiguityRisk} Risk`;
  els.riskValue.className = `metric-risk ${getRiskTone(analysis.ambiguityRisk)}`;

  renderScoreBars(analysis.subScores);
  renderListItems(
    els.flawsList,
    analysis.flaws,
    "No major structural flaws detected."
  );
  renderActiveRewrite();
  replayAnimation(els.rewriteTabpanel, "panel-enter");
}

async function handleAnalyze() {
  if (state.graderBusy) return;
  const prompt = els.promptInput.value.trim();

  if (prompt.length < MIN_CHARS) {
    showRegionFeedback(
      els.feedbackRegion,
      `Enter at least ${MIN_CHARS} characters before analyzing.`,
      "error"
    );
    els.promptInput.focus();
    return;
  }
  if (prompt.length > MAX_CHARS) {
    showRegionFeedback(
      els.feedbackRegion,
      `Prompt must not exceed ${MAX_CHARS.toLocaleString()} characters.`,
      "error"
    );
    els.promptInput.focus();
    return;
  }

  clearRegionFeedback(els.feedbackRegion);
  setGraderBusy(true);
  announce("Analyzing prompt with PromptDoctor...");

  try {
    const data = await postJson("/api/analyze", { prompt }, "Analysis");
    state.currentPrompt = prompt;
    renderAnalysis(data);
    saveToHistory(prompt, data);

    if (
      !els.battleOriginalInput.value.trim() &&
      !els.battleImprovedInput.value.trim()
    ) {
      els.battleOriginalInput.value = prompt;
      els.battleImprovedInput.value = resolveRewriteText(state.activeStrategy);
      updateBattleCounters();
    }

    showRegionFeedback(
      els.feedbackRegion,
      `Analysis complete: ${data.overallScore}/100 (${data.grade}) · ${data.ambiguityRisk} ambiguity risk.`,
      "success"
    );
    announce(
      `Analysis complete. Score ${data.overallScore} out of 100, grade ${data.grade}.`
    );
  } catch (err) {
    els.diagnosticsEmpty.hidden = Boolean(state.currentAnalysis);
    els.diagnosticsResults.hidden = !state.currentAnalysis;
    showRegionFeedback(
      els.feedbackRegion,
      err.message || "Unable to analyze prompt.",
      "error"
    );
    announce(`Error: ${err.message || "Unable to analyze prompt."}`);
  } finally {
    setGraderBusy(false);
  }
}

function loadPreset(presetKey) {
  const preset = DEMO_PRESETS[presetKey];
  if (!preset) return;

  els.promptInput.value = preset.text;
  updateGraderCounters();
  clearRegionFeedback(els.feedbackRegion);

  for (const btn of els.presetButtons) {
    btn.setAttribute("aria-pressed", String(btn.dataset.preset === presetKey));
  }

  els.promptInput.focus();
  announce(`Loaded demo preset: ${preset.label}.`);
}

/* =========================================================
   SECTION 02: Before vs. After Prompt Battle
   ========================================================= */

function updateBattleCounters() {
  els.battleOriginalMeta.textContent = `${els.battleOriginalInput.value.length.toLocaleString()} chars`;
  els.battleImprovedMeta.textContent = `${els.battleImprovedInput.value.length.toLocaleString()} chars`;
}

function setBattleBusy(isBusy) {
  state.battleBusy = isBusy;
  els.runBattleBtn.disabled = isBusy;
  els.battleSyncBtn.disabled = isBusy;
  els.battleSampleBtn.disabled = isBusy;
  els.clearBattleBtn.disabled = isBusy;

  if (isBusy) {
    els.runBattleBtn.textContent = "Running Both in Gemini...";
    els.battleEmpty.hidden = true;
    els.battleResults.hidden = true;
    els.battleLoading.hidden = false;
  } else {
    els.runBattleBtn.textContent = "Run Live Battle";
    els.battleLoading.hidden = true;
  }
}

function syncBattleFromGrader(scroll = false) {
  const orig = state.currentPrompt || els.promptInput.value.trim();
  const imp = state.currentAnalysis
    ? resolveRewriteText(state.activeStrategy)
    : "";

  if (!orig || !imp) {
    showRegionFeedback(
      els.battleFeedback,
      "Run the Prompt Grader in Section 01 first, or click Load Sample Battle.",
      "error"
    );
    return;
  }

  els.battleOriginalInput.value = orig;
  els.battleImprovedInput.value = imp;
  updateBattleCounters();
  showRegionFeedback(
    els.battleFeedback,
    "Loaded original prompt and active optimized rewrite from Section 01.",
    "success"
  );
  if (scroll) {
    scrollToSection("battle-section", "run-battle-btn");
  }
}

function renderBattleResult(data) {
  state.battleResult = data;
  els.battleEmpty.hidden = true;
  els.battleLoading.hidden = true;
  els.battleResults.hidden = false;
  replayAnimation(els.battleResults, "panel-enter");

  const summary = data.comparisonSummary || {};
  const winner = summary.winner || "Improved";
  if (winner === "Improved") {
    els.battleWinnerLabel.textContent = "After (Improved Prompt) Wins";
    els.battleWinnerLabel.className = "verdict-title tone-good";
  } else if (winner === "Original") {
    els.battleWinnerLabel.textContent = "Before (Original Prompt) Wins";
    els.battleWinnerLabel.className = "verdict-title tone-warn";
  } else {
    els.battleWinnerLabel.textContent = "Close Match (Tie)";
    els.battleWinnerLabel.className = "verdict-title tone-warn";
  }

  els.battleHeadline.textContent = summary.headline || "";
  renderListItems(els.battleImprovementsList, summary.improvements, null);

  els.battleOriginalStats.textContent = `${countWords(data.originalOutput)} words · ~${estimateTokens(data.originalOutput)} tokens`;
  els.battleOriginalOutput.textContent = data.originalOutput;

  els.battleImprovedStats.textContent = `${countWords(data.improvedOutput)} words · ~${estimateTokens(data.improvedOutput)} tokens`;
  els.battleImprovedOutput.textContent = data.improvedOutput;
}

async function handleRunBattle() {
  if (state.battleBusy) return;
  const originalPrompt = els.battleOriginalInput.value.trim();
  const improvedPrompt = els.battleImprovedInput.value.trim();

  if (originalPrompt.length < MIN_CHARS || improvedPrompt.length < MIN_CHARS) {
    showRegionFeedback(
      els.battleFeedback,
      `Both Before and After prompts need at least ${MIN_CHARS} characters.`,
      "error"
    );
    return;
  }

  clearRegionFeedback(els.battleFeedback);
  setBattleBusy(true);
  announce("Running Before vs After prompt battle in Gemini...");

  try {
    const data = await postJson(
      "/api/compare",
      { originalPrompt, improvedPrompt },
      "Battle"
    );
    renderBattleResult(data);
    showRegionFeedback(
      els.battleFeedback,
      "Live side-by-side Gemini comparison complete.",
      "success"
    );
    announce("Before versus After prompt battle complete.");
  } catch (err) {
    els.battleEmpty.hidden = Boolean(state.battleResult);
    els.battleResults.hidden = !state.battleResult;
    showRegionFeedback(
      els.battleFeedback,
      err.message || "Unable to run prompt battle.",
      "error"
    );
  } finally {
    setBattleBusy(false);
  }
}

/* =========================================================
   SECTION 03: Humanizer & AI % Meter
   ========================================================= */

function updateHumanizerCounters() {
  const text = els.humanizerInput.value;
  els.humanizerCharCount.textContent = `${text.length.toLocaleString()} / ${MAX_CHARS.toLocaleString()} chars`;
  els.humanizerTokenCount.textContent = `~${estimateTokens(text).toLocaleString()} tokens`;
}

function setHumanizerBusy(isBusy) {
  state.humanizerBusy = isBusy;
  els.humanizeRunBtn.disabled = isBusy;
  els.humanizerPasteBtn.disabled = isBusy;
  els.humanizerSampleBtn.disabled = isBusy;
  els.humanizerClearBtn.disabled = isBusy;

  if (isBusy) {
    els.humanizeRunBtn.textContent = "Humanizing...";
    els.humanizerEmpty.hidden = true;
    els.humanizerResults.hidden = true;
    els.humanizerLoading.hidden = false;
  } else {
    els.humanizeRunBtn.textContent = "Humanize & Measure %";
    els.humanizerLoading.hidden = true;
  }
}

function renderHumanizerResult(data) {
  state.humanizerResult = data;
  els.humanizerEmpty.hidden = true;
  els.humanizerLoading.hidden = true;
  els.humanizerResults.hidden = false;
  replayAnimation(els.humanizerResults, "panel-enter");

  const beforeAi = Number(data.beforeAiPercent ?? 0);
  const beforeHuman = Number(data.beforeHumanPercent ?? 100 - beforeAi);
  const afterAi = Number(data.afterAiPercent ?? 0);
  const afterHuman = Number(data.afterHumanPercent ?? 100 - afterAi);

  els.humanizerBeforeNumbers.textContent = `${beforeAi}% AI · ${beforeHuman}% Human`;
  els.humanizerBeforeBar.setAttribute("aria-valuenow", String(beforeAi));
  els.humanizerBeforeAi.style.width = `${beforeAi}%`;
  els.humanizerBeforeHuman.style.width = `${beforeHuman}%`;

  els.humanizerAfterNumbers.textContent = `${afterAi}% AI · ${afterHuman}% Human`;
  els.humanizerAfterBar.setAttribute("aria-valuenow", String(afterAi));
  els.humanizerAfterAi.style.width = `${afterAi}%`;
  els.humanizerAfterHuman.style.width = `${afterHuman}%`;

  const delta = beforeAi - afterAi;
  if (delta > 0) {
    els.humanizerDeltaNote.textContent = `AI stylistic signals reduced by ${delta} percentage points (${beforeHuman}% → ${afterHuman}% Human).`;
    els.humanizerDeltaNote.className = "meter-delta-note tabular tone-good";
  } else if (delta === 0) {
    els.humanizerDeltaNote.textContent = `Original draft already sounded natural (${afterHuman}% Human).`;
    els.humanizerDeltaNote.className = "meter-delta-note tabular";
  } else {
    els.humanizerDeltaNote.textContent = `Human score: ${afterHuman}% (${afterAi}% AI).`;
    els.humanizerDeltaNote.className = "meter-delta-note tabular";
  }

  const cliches = Array.isArray(data.removedCliches) ? data.removedCliches : [];
  els.humanizerClichesBlock.hidden = cliches.length === 0;
  els.humanizerClichesText.textContent = cliches.join(" · ");

  els.humanizerResultMeta.textContent = `${countWords(data.humanizedText)} words · ~${estimateTokens(data.humanizedText)} tokens`;
  els.humanizedOutput.textContent = data.humanizedText;
}

async function handleHumanizeRun() {
  if (state.humanizerBusy) return;
  const text = els.humanizerInput.value.trim();

  if (text.length < MIN_CHARS) {
    showRegionFeedback(
      els.humanizerFeedback,
      `Provide at least ${MIN_CHARS} characters to humanize.`,
      "error"
    );
    els.humanizerInput.focus();
    return;
  }
  if (text.length > MAX_CHARS) {
    showRegionFeedback(
      els.humanizerFeedback,
      `Text must not exceed ${MAX_CHARS.toLocaleString()} characters.`,
      "error"
    );
    return;
  }

  clearRegionFeedback(els.humanizerFeedback);
  setHumanizerBusy(true);
  announce("Humanizing text and calculating AI versus Human percentages...");

  try {
    const data = await postJson("/api/humanize", { text }, "Humanize request");
    renderHumanizerResult(data);
    showRegionFeedback(
      els.humanizerFeedback,
      `Humanized complete: ${data.beforeAiPercent}% AI → ${data.afterAiPercent}% AI (${data.afterHumanPercent}% Human).`,
      "success"
    );
    announce(
      `Humanization complete. After rewriting: ${data.afterHumanPercent} percent human.`
    );
  } catch (err) {
    els.humanizerEmpty.hidden = Boolean(state.humanizerResult);
    els.humanizerResults.hidden = !state.humanizerResult;
    showRegionFeedback(
      els.humanizerFeedback,
      err.message || "Unable to humanize text.",
      "error"
    );
  } finally {
    setHumanizerBusy(false);
  }
}

/* =========================================================
   SECTION 04: Image -> Prompt Studio
   ========================================================= */

function setVisionImage(imageObj) {
  if (state.visionImage?.objectUrl) {
    URL.revokeObjectURL(state.visionImage.objectUrl);
  }
  state.visionImage = imageObj;

  if (!imageObj) {
    els.visionDropzoneEmpty.hidden = false;
    els.visionPreviewWrap.hidden = true;
    els.visionPreviewImg.removeAttribute("src");
    els.visionFileMeta.textContent = "";
    els.visionRunBtn.disabled = true;
    els.visionClearBtn.disabled = true;
    els.visionFileInput.value = "";
    els.detectorReuseVisionBtn.hidden = true;
    return;
  }

  els.visionDropzoneEmpty.hidden = true;
  els.visionPreviewWrap.hidden = false;
  els.visionPreviewImg.src = imageObj.objectUrl;
  els.visionFileMeta.textContent = `${imageObj.fileName} · ${formatFileSize(imageObj.fileSize)}`;
  els.visionRunBtn.disabled = false;
  els.visionClearBtn.disabled = false;
  els.detectorReuseVisionBtn.hidden = false;
}

function setVisionBusy(isBusy) {
  state.visionBusy = isBusy;
  els.visionRunBtn.disabled = isBusy || !state.visionImage;
  els.visionChooseBtn.disabled = isBusy;
  els.visionClearBtn.disabled = isBusy || !state.visionImage;

  if (isBusy) {
    els.visionRunBtn.textContent = "Reverse-Engineering...";
    els.visionEmpty.hidden = true;
    els.visionResults.hidden = true;
    els.visionLoading.hidden = false;
  } else {
    els.visionRunBtn.textContent = "Reverse-Engineer Prompt";
    els.visionLoading.hidden = true;
  }
}

function renderActiveVisionPrompt() {
  if (!state.visionResult) return;
  const activeTabId =
    state.visionMode === "template"
      ? "vision-tab-template"
      : "vision-tab-detailed";
  els.visionResults.setAttribute("aria-labelledby", activeTabId);

  if (state.visionMode === "template") {
    els.visionModeNote.textContent =
      "Reusable template — customize the highlighted ( ) spaces";
    renderTextWithParenthesesHighlights(
      els.visionOutput,
      state.visionResult.templatePrompt,
      {}
    );
  } else {
    els.visionModeNote.textContent = "Detailed image generation prompt";
    els.visionOutput.textContent = state.visionResult.detailedPrompt;
  }
}

function selectVisionTab(mode, focusTab = false) {
  state.visionMode = mode;
  for (const btn of els.visionTabButtons) {
    const selected = btn.dataset.visionMode === mode;
    btn.setAttribute("aria-selected", String(selected));
    btn.setAttribute("tabindex", selected ? "0" : "-1");
    if (selected && focusTab) btn.focus();
  }
  renderActiveVisionPrompt();
}

function renderVisionResult(data) {
  state.visionResult = data;
  els.visionEmpty.hidden = true;
  els.visionLoading.hidden = true;
  els.visionResults.hidden = false;
  replayAnimation(els.visionResults, "panel-enter");

  renderActiveVisionPrompt();

  els.visionBreakdownList.replaceChildren();
  const breakdown = data.breakdown || {};
  for (const item of BREAKDOWN_LABELS) {
    const row = document.createElement("div");
    row.className = "breakdown-row";

    const dt = document.createElement("dt");
    dt.className = "breakdown-term";
    dt.textContent = item.label;

    const dd = document.createElement("dd");
    dd.className = "breakdown-desc";
    dd.textContent = breakdown[item.key] || "—";

    row.append(dt, dd);
    els.visionBreakdownList.appendChild(row);
  }

  els.visionTipsBlock.hidden = !renderListItems(
    els.visionTipsList,
    data.tips,
    null
  );
}

async function handleVisionFileSelect(file) {
  clearRegionFeedback(els.visionFeedback);
  try {
    const imgObj = await readImageFile(file);
    setVisionImage(imgObj);
    showRegionFeedback(
      els.visionFeedback,
      `Loaded ${imgObj.fileName}. Click Reverse-Engineer Prompt to extract a generation prompt.`,
      "success"
    );
  } catch (err) {
    showRegionFeedback(
      els.visionFeedback,
      err.message || "Could not load image.",
      "error"
    );
  }
}

async function handleVisionRun() {
  if (state.visionBusy || !state.visionImage) return;

  clearRegionFeedback(els.visionFeedback);
  setVisionBusy(true);
  announce("Reverse-engineering prompt from uploaded image...");

  try {
    const data = await postJson(
      "/api/image-to-prompt",
      {
        imageData: state.visionImage.base64,
        mimeType: state.visionImage.mimeType,
      },
      "Image-to-prompt"
    );
    renderVisionResult(data);
    showRegionFeedback(
      els.visionFeedback,
      "Image reverse-engineered into a detailed prompt and customizable template.",
      "success"
    );
    announce("Image prompt extraction complete.");
  } catch (err) {
    els.visionEmpty.hidden = Boolean(state.visionResult);
    els.visionResults.hidden = !state.visionResult;
    showRegionFeedback(
      els.visionFeedback,
      err.message || "Unable to analyze image.",
      "error"
    );
  } finally {
    setVisionBusy(false);
  }
}

/* =========================================================
   SECTION 05: AI Signal Detector (Text & Image)
   ========================================================= */

function updateDetectorCharCount() {
  els.detectorCharCount.textContent = `${els.detectorTextInput.value.length.toLocaleString()} / ${MAX_CHARS.toLocaleString()} chars`;
}

function selectDetectorMode(mode, focusTab = false) {
  state.detectorMode = mode;
  for (const btn of els.detectorTabButtons) {
    const selected = btn.dataset.detectMode === mode;
    btn.setAttribute("aria-selected", String(selected));
    btn.setAttribute("tabindex", selected ? "0" : "-1");
    if (selected && focusTab) btn.focus();
  }

  const isText = mode === "text";
  els.detectorTextPane.hidden = !isText;
  els.detectorImagePane.hidden = isText;
  els.detectorInputHeading.textContent = isText
    ? "Text to Inspect"
    : "Image to Inspect";
  els.detectorInputMeta.textContent = isText
    ? "5–3,000 characters"
    : "PNG, JPEG, or WebP · Max 4 MB";
  clearRegionFeedback(els.detectorFeedback);
}

function setDetectorImage(imageObj, sharedFromVision = false) {
  if (state.detectorImage?.objectUrl && !state.detectorImage.sharedFromVision) {
    URL.revokeObjectURL(state.detectorImage.objectUrl);
  }

  if (!imageObj) {
    state.detectorImage = null;
    els.detectorDropzoneEmpty.hidden = false;
    els.detectorPreviewWrap.hidden = true;
    els.detectorPreviewImg.removeAttribute("src");
    els.detectorFileMeta.textContent = "";
    els.detectorRunImageBtn.disabled = true;
    els.detectorClearImageBtn.disabled = true;
    els.detectorFileInput.value = "";
    return;
  }

  state.detectorImage = { ...imageObj, sharedFromVision };
  els.detectorDropzoneEmpty.hidden = true;
  els.detectorPreviewWrap.hidden = false;
  els.detectorPreviewImg.src = imageObj.objectUrl;
  els.detectorFileMeta.textContent = `${imageObj.fileName} · ${formatFileSize(imageObj.fileSize)}`;
  els.detectorRunImageBtn.disabled = false;
  els.detectorClearImageBtn.disabled = false;
}

function setDetectorBusy(isBusy) {
  state.detectorBusy = isBusy;
  els.detectorRunTextBtn.disabled = isBusy;
  els.detectorRunImageBtn.disabled = isBusy || !state.detectorImage;
  els.detectorChooseImageBtn.disabled = isBusy;
  els.detectorClearImageBtn.disabled = isBusy || !state.detectorImage;

  if (isBusy) {
    els.detectorRunTextBtn.textContent = "Inspecting Text...";
    els.detectorRunImageBtn.textContent = "Inspecting Image...";
    els.detectorEmpty.hidden = true;
    els.detectorResults.hidden = true;
    els.detectorLoading.hidden = false;
  } else {
    els.detectorRunTextBtn.textContent = "Run Text Detection";
    els.detectorRunImageBtn.textContent = "Run Image Detection";
    els.detectorLoading.hidden = true;
  }
}

function renderDetectorResult(data) {
  els.detectorEmpty.hidden = true;
  els.detectorLoading.hidden = true;
  els.detectorResults.hidden = false;
  replayAnimation(els.detectorResults, "panel-enter");

  const aiPct = Number(data.aiPercent ?? 50);
  const humanPct = Number(data.humanPercent ?? 100 - aiPct);
  const verdict = data.verdict || "Mixed Signals";

  els.detectorResultMode.textContent =
    data.mode === "image" ? "Image signal inspection" : "Text signal inspection";

  els.detectorAiPercent.textContent = `${aiPct}%`;
  els.detectorAiPercent.className = `metric-number tabular ${aiPct >= 65 ? "tone-bad" : aiPct <= 35 ? "tone-good" : "tone-warn"}`;

  els.detectorHumanPercent.textContent = `${humanPct}%`;
  els.detectorHumanPercent.className = `metric-number tabular ${humanPct >= 65 ? "tone-good" : humanPct <= 35 ? "tone-bad" : "tone-warn"}`;

  els.detectorVerdict.textContent = verdict;
  els.detectorVerdict.className = `metric-risk ${getVerdictTone(verdict)}`;
  els.detectorConfidence.textContent = `${data.confidence || "Medium"} confidence`;

  els.detectorSplitLabel.textContent = `${aiPct}% AI · ${humanPct}% Human`;
  els.detectorSplitBar.setAttribute("aria-valuenow", String(aiPct));
  els.detectorFillAi.style.width = `${aiPct}%`;
  els.detectorFillHuman.style.width = `${humanPct}%`;

  els.detectorSummary.textContent = data.summary || "";
  renderListItems(
    els.detectorSignalsList,
    data.signals,
    "No strong distinguishing signals identified."
  );

  els.detectorDisclaimer.textContent =
    data.disclaimer ||
    "Signal-based estimate from stylistic or visual cues—not forensic proof.";
}

async function handleDetectorFileSelect(file) {
  clearRegionFeedback(els.detectorFeedback);
  try {
    const imgObj = await readImageFile(file);
    setDetectorImage(imgObj, false);
    showRegionFeedback(
      els.detectorFeedback,
      `Loaded ${imgObj.fileName}. Click Run Image Detection to inspect visual cues.`,
      "success"
    );
  } catch (err) {
    showRegionFeedback(
      els.detectorFeedback,
      err.message || "Could not load image.",
      "error"
    );
  }
}

async function handleRunDetector(mode) {
  if (state.detectorBusy) return;

  let bodyPayload;
  if (mode === "text") {
    const text = els.detectorTextInput.value.trim();
    if (text.length < MIN_CHARS) {
      showRegionFeedback(
        els.detectorFeedback,
        `Enter at least ${MIN_CHARS} characters to inspect.`,
        "error"
      );
      els.detectorTextInput.focus();
      return;
    }
    if (text.length > MAX_CHARS) {
      showRegionFeedback(
        els.detectorFeedback,
        `Text must not exceed ${MAX_CHARS.toLocaleString()} characters.`,
        "error"
      );
      return;
    }
    bodyPayload = { mode: "text", text };
  } else {
    if (!state.detectorImage) {
      showRegionFeedback(
        els.detectorFeedback,
        "Upload a PNG, JPEG, or WebP image first.",
        "error"
      );
      return;
    }
    bodyPayload = {
      mode: "image",
      imageData: state.detectorImage.base64,
      mimeType: state.detectorImage.mimeType,
    };
  }

  clearRegionFeedback(els.detectorFeedback);
  setDetectorBusy(true);
  announce(`Running AI signal detection on ${mode}...`);

  try {
    const data = await postJson("/api/detect", bodyPayload, "Detection");
    renderDetectorResult(data);
    showRegionFeedback(
      els.detectorFeedback,
      `Detection complete: ${data.aiPercent}% AI / ${data.humanPercent}% Human (${data.verdict}).`,
      "success"
    );
    announce(
      `Detection complete. Verdict ${data.verdict}: ${data.aiPercent} percent AI, ${data.humanPercent} percent human.`
    );
  } catch (err) {
    els.detectorEmpty.hidden = false;
    showRegionFeedback(
      els.detectorFeedback,
      err.message || "Unable to complete AI signal detection.",
      "error"
    );
  } finally {
    setDetectorBusy(false);
  }
}

/* =========================================================
   SECTION 06: Local History
   ========================================================= */

function loadHistoryFromStorage() {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry) =>
        entry &&
        typeof entry.id === "string" &&
        typeof entry.prompt === "string" &&
        entry.analysis &&
        typeof entry.analysis.overallScore === "number"
    );
  } catch {
    return [];
  }
}

function persistHistory() {
  try {
    window.localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(state.history.slice(0, MAX_HISTORY_ITEMS))
    );
  } catch {
    // Ignore localStorage quota restrictions
  }
}

function renderHistory() {
  const count = state.history.length;
  els.historyCount.textContent = `${count} saved`;
  els.clearHistoryBtn.disabled = count === 0;

  if (count === 0) {
    els.historyEmpty.hidden = false;
    els.historyList.hidden = true;
    els.historyList.replaceChildren();
    return;
  }

  els.historyEmpty.hidden = true;
  els.historyList.hidden = false;
  els.historyList.replaceChildren();

  for (const entry of state.history) {
    const li = document.createElement("li");
    li.className = "history-item";

    const selectBtn = document.createElement("button");
    selectBtn.type = "button";
    selectBtn.className = "history-select-btn";
    selectBtn.addEventListener("click", () => {
      els.promptInput.value = entry.prompt;
      state.currentPrompt = entry.prompt;
      updateGraderCounters();
      renderAnalysis(entry.analysis);
      clearRegionFeedback(els.feedbackRegion);
      announce(
        `Loaded saved analysis with score ${entry.analysis.overallScore} and grade ${entry.analysis.grade}.`
      );
      scrollToSection("grader-section");
    });

    const preview = document.createElement("span");
    preview.className = "history-prompt-preview";
    preview.textContent = entry.prompt;

    const meta = document.createElement("span");
    meta.className = "history-meta-line";

    const scoreSpan = document.createElement("span");
    const tone = getScoreTone(entry.analysis.overallScore);
    scoreSpan.className = `tabular ${tone.textClass}`;
    scoreSpan.textContent = `${entry.analysis.overallScore}/100 (${displayGrade(entry.analysis)})`;

    const sep1 = document.createElement("span");
    sep1.setAttribute("aria-hidden", "true");
    sep1.textContent = "·";

    const riskSpan = document.createElement("span");
    riskSpan.textContent = `${entry.analysis.ambiguityRisk} Risk`;

    const sep2 = document.createElement("span");
    sep2.setAttribute("aria-hidden", "true");
    sep2.textContent = "·";

    const dateSpan = document.createElement("span");
    dateSpan.className = "tabular";
    dateSpan.textContent = formatTimestamp(entry.createdAt);

    meta.append(scoreSpan, sep1, riskSpan, sep2, dateSpan);
    selectBtn.append(preview, meta);

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "history-delete-btn";
    deleteBtn.textContent = "Remove";
    deleteBtn.setAttribute("aria-label", "Remove this history entry");
    deleteBtn.addEventListener("click", () => {
      state.history = state.history.filter((item) => item.id !== entry.id);
      persistHistory();
      renderHistory();
      announce("History entry removed.");
    });

    li.append(selectBtn, deleteBtn);
    els.historyList.appendChild(li);
  }
}

function saveToHistory(prompt, analysis) {
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    prompt,
    analysis,
    createdAt: new Date().toISOString(),
  };
  state.history = [entry, ...state.history].slice(0, MAX_HISTORY_ITEMS);
  persistHistory();
  renderHistory();
}

async function checkServerHealth() {
  try {
    const res = await fetch("/api/health");
    if (!res.ok) return;
    const data = await res.json();
    if (typeof data.model === "string" && data.model) {
      els.diagnosticsModelMeta.textContent = `5-axis rubric · ${data.model}`;
    }
  } catch {
    // Keep default label
  }
}

/* =========================================================
   Event Wiring
   ========================================================= */

function wireEvents() {
  for (const btn of els.jumpButtons) {
    btn.addEventListener("click", () => {
      scrollToSection(btn.dataset.jumpTarget, btn.dataset.focusTarget);
    });
  }

  // Section 01: Grader
  for (const btn of els.presetButtons) {
    btn.setAttribute("aria-pressed", "false");
    btn.addEventListener("click", () => loadPreset(btn.dataset.preset));
  }

  els.loadFirstPresetBtn.addEventListener("click", () =>
    loadPreset("pythonTutor")
  );

  els.promptInput.addEventListener("input", () => {
    updateGraderCounters();
    for (const btn of els.presetButtons) {
      btn.setAttribute("aria-pressed", "false");
    }
  });

  els.promptInput.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      handleAnalyze();
    }
  });

  els.analyzeBtn.addEventListener("click", handleAnalyze);

  els.pastePromptBtn.addEventListener("click", () => {
    pasteIntoTextarea(
      els.promptInput,
      els.feedbackRegion,
      () => {
        updateGraderCounters();
        for (const btn of els.presetButtons) {
          btn.setAttribute("aria-pressed", "false");
        }
      },
      announce
    );
  });

  els.clearPromptBtn.addEventListener("click", () => {
    els.promptInput.value = "";
    updateGraderCounters();
    clearRegionFeedback(els.feedbackRegion);
    for (const btn of els.presetButtons) {
      btn.setAttribute("aria-pressed", "false");
    }
    els.promptInput.focus();
    announce("Prompt editor cleared.");
  });

  els.rewriteTabButtons.forEach((btn) => {
    btn.addEventListener("click", () =>
      selectRewriteTab(btn.dataset.strategy, false)
    );
  });
  wireTablistKeyboard(els.rewriteTabButtons, (btn, focus) =>
    selectRewriteTab(btn.dataset.strategy, focus)
  );

  els.resetPlaceholdersBtn.addEventListener("click", () => {
    state.placeholderValues[state.activeStrategy] = {};
    renderActiveRewrite();
    announce("Blank placeholders reset.");
  });

  els.copyRewriteBtn.addEventListener("click", () => {
    copyText(
      resolveRewriteText(state.activeStrategy),
      els.copyRewriteBtn,
      "Optimized rewrite",
      els.feedbackRegion
    );
  });

  els.battleRewriteBtn.addEventListener("click", () =>
    syncBattleFromGrader(true)
  );

  els.sendToHumanizerBtn.addEventListener("click", () => {
    const text = resolveRewriteText(state.activeStrategy);
    if (!text) return;
    els.humanizerInput.value = text.slice(0, MAX_CHARS);
    updateHumanizerCounters();
    showRegionFeedback(
      els.humanizerFeedback,
      "Loaded active rewrite from Prompt Grader. Click Humanize & Measure % to rewrite.",
      "success"
    );
    scrollToSection("humanizer-section", "humanize-run-btn");
  });

  els.useRewriteBtn.addEventListener("click", () => {
    const text = resolveRewriteText(state.activeStrategy);
    if (!text) return;
    els.promptInput.value = text;
    updateGraderCounters();
    els.promptInput.focus();
    announce("Optimized rewrite loaded into editor.");
  });

  // Section 02: Battle
  els.battleOriginalInput.addEventListener("input", updateBattleCounters);
  els.battleImprovedInput.addEventListener("input", updateBattleCounters);
  els.battleSyncBtn.addEventListener("click", () => syncBattleFromGrader(false));
  els.battleSampleBtn.addEventListener("click", () => {
    els.battleOriginalInput.value = SAMPLE_BATTLE.original;
    els.battleImprovedInput.value = SAMPLE_BATTLE.improved;
    updateBattleCounters();
    clearRegionFeedback(els.battleFeedback);
    announce("Loaded sample Before vs After battle.");
  });
  els.runBattleBtn.addEventListener("click", handleRunBattle);
  els.clearBattleBtn.addEventListener("click", () => {
    els.battleOriginalInput.value = "";
    els.battleImprovedInput.value = "";
    updateBattleCounters();
    clearRegionFeedback(els.battleFeedback);
    state.battleResult = null;
    els.battleResults.hidden = true;
    els.battleEmpty.hidden = false;
  });
  els.copyBattleOriginalBtn.addEventListener("click", () => {
    copyText(
      state.battleResult?.originalOutput || "",
      els.copyBattleOriginalBtn,
      "Before output",
      els.battleFeedback
    );
  });
  els.copyBattleImprovedBtn.addEventListener("click", () => {
    copyText(
      state.battleResult?.improvedOutput || "",
      els.copyBattleImprovedBtn,
      "After output",
      els.battleFeedback
    );
  });

  // Section 03: Humanizer
  els.humanizerInput.addEventListener("input", updateHumanizerCounters);
  els.humanizeRunBtn.addEventListener("click", handleHumanizeRun);
  els.humanizerPasteBtn.addEventListener("click", () => {
    pasteIntoTextarea(
      els.humanizerInput,
      els.humanizerFeedback,
      updateHumanizerCounters,
      announce
    );
  });
  els.humanizerSampleBtn.addEventListener("click", () => {
    els.humanizerInput.value = SAMPLE_ROBOTIC_TEXT;
    updateHumanizerCounters();
    clearRegionFeedback(els.humanizerFeedback);
    els.humanizerInput.focus();
    announce("Loaded robotic text sample.");
  });
  els.humanizerClearBtn.addEventListener("click", () => {
    els.humanizerInput.value = "";
    updateHumanizerCounters();
    clearRegionFeedback(els.humanizerFeedback);
    els.humanizerInput.focus();
  });
  els.copyHumanizedBtn.addEventListener("click", () => {
    copyText(
      state.humanizerResult?.humanizedText || "",
      els.copyHumanizedBtn,
      "Humanized text",
      els.humanizerFeedback
    );
  });
  els.useHumanizedBtn.addEventListener("click", () => {
    const text = state.humanizerResult?.humanizedText || "";
    if (!text) return;
    els.promptInput.value = text.slice(0, MAX_CHARS);
    updateGraderCounters();
    scrollToSection("grader-section", "prompt-input");
    announce("Humanized text loaded into Prompt Grader.");
  });

  // Section 04: Vision
  wireDropzone(els.visionDropzone, els.visionFileInput, handleVisionFileSelect);
  els.visionChooseBtn.addEventListener("click", () =>
    els.visionFileInput.click()
  );
  els.visionRunBtn.addEventListener("click", handleVisionRun);
  els.visionClearBtn.addEventListener("click", () => {
    setVisionImage(null);
    state.visionResult = null;
    els.visionResults.hidden = true;
    els.visionEmpty.hidden = false;
    clearRegionFeedback(els.visionFeedback);
    announce("Reference image cleared.");
  });

  els.visionTabButtons.forEach((btn) => {
    btn.addEventListener("click", () =>
      selectVisionTab(btn.dataset.visionMode, false)
    );
  });
  wireTablistKeyboard(els.visionTabButtons, (btn, focus) =>
    selectVisionTab(btn.dataset.visionMode, focus)
  );

  els.copyVisionBtn.addEventListener("click", () => {
    const text =
      state.visionMode === "template"
        ? state.visionResult?.templatePrompt || ""
        : state.visionResult?.detailedPrompt || "";
    copyText(
      text,
      els.copyVisionBtn,
      "Extracted image prompt",
      els.visionFeedback
    );
  });

  els.gradeVisionBtn.addEventListener("click", () => {
    const text =
      state.visionMode === "template"
        ? state.visionResult?.templatePrompt || ""
        : state.visionResult?.detailedPrompt || "";
    if (!text) return;
    els.promptInput.value = text.slice(0, MAX_CHARS);
    updateGraderCounters();
    showRegionFeedback(
      els.feedbackRegion,
      "Loaded extracted image prompt from Section 04. Click Analyze & Optimize to grade it.",
      "success"
    );
    scrollToSection("grader-section", "analyze-btn");
  });

  els.detectVisionBtn.addEventListener("click", () => {
    if (!state.visionImage) return;
    selectDetectorMode("image", false);
    setDetectorImage(state.visionImage, true);
    showRegionFeedback(
      els.detectorFeedback,
      "Loaded image from Image → Prompt Studio. Click Run Image Detection.",
      "success"
    );
    scrollToSection("detector-section", "detector-run-image-btn");
  });

  // Section 05: Detector
  els.detectorTabButtons.forEach((btn) => {
    btn.addEventListener("click", () =>
      selectDetectorMode(btn.dataset.detectMode, false)
    );
  });
  wireTablistKeyboard(els.detectorTabButtons, (btn, focus) =>
    selectDetectorMode(btn.dataset.detectMode, focus)
  );

  els.detectorTextInput.addEventListener("input", updateDetectorCharCount);
  els.detectorRunTextBtn.addEventListener("click", () =>
    handleRunDetector("text")
  );
  els.detectorPasteBtn.addEventListener("click", () => {
    pasteIntoTextarea(
      els.detectorTextInput,
      els.detectorFeedback,
      updateDetectorCharCount,
      announce
    );
  });
  els.detectorSampleAiBtn.addEventListener("click", () => {
    els.detectorTextInput.value = SAMPLE_ROBOTIC_TEXT;
    updateDetectorCharCount();
    clearRegionFeedback(els.detectorFeedback);
    els.detectorTextInput.focus();
  });
  els.detectorSampleHumanBtn.addEventListener("click", () => {
    els.detectorTextInput.value = SAMPLE_HUMAN_TEXT;
    updateDetectorCharCount();
    clearRegionFeedback(els.detectorFeedback);
    els.detectorTextInput.focus();
  });
  els.detectorClearTextBtn.addEventListener("click", () => {
    els.detectorTextInput.value = "";
    updateDetectorCharCount();
    clearRegionFeedback(els.detectorFeedback);
    els.detectorTextInput.focus();
  });

  wireDropzone(
    els.detectorDropzone,
    els.detectorFileInput,
    handleDetectorFileSelect
  );
  els.detectorChooseImageBtn.addEventListener("click", () =>
    els.detectorFileInput.click()
  );
  els.detectorReuseVisionBtn.addEventListener("click", () => {
    if (!state.visionImage) return;
    setDetectorImage(state.visionImage, true);
    showRegionFeedback(
      els.detectorFeedback,
      "Loaded image from Image → Prompt Studio.",
      "success"
    );
  });
  els.detectorRunImageBtn.addEventListener("click", () =>
    handleRunDetector("image")
  );
  els.detectorClearImageBtn.addEventListener("click", () => {
    setDetectorImage(null);
    clearRegionFeedback(els.detectorFeedback);
    announce("Detector image cleared.");
  });

  // Section 06: History
  els.clearHistoryBtn.addEventListener("click", () => {
    state.history = [];
    persistHistory();
    renderHistory();
    announce("All saved history cleared.");
  });
}

function init() {
  state.history = loadHistoryFromStorage();
  updateGraderCounters();
  updateBattleCounters();
  updateHumanizerCounters();
  updateDetectorCharCount();
  renderHistory();
  wireEvents();
  initVisualEffects();
  checkServerHealth();
}

init();
