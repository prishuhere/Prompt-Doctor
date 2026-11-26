const SESSION_KEY_STORAGE = "promptdoctor_gemini_api_key";
const HISTORY_STORAGE_KEY = "promptdoctor_history_v1";
const MAX_HISTORY_ITEMS = 20;
const MIN_CHARS = 5;
const MAX_CHARS = 3000;

const DEMO_PRESETS = {
  vagueBlog: {
    label: "Vague Blog Post",
    text: "Write a blog post about AI in healthcare. Make it really good and engaging.",
  },
  codeReview: {
    label: "Code Review Agent",
    text: "Look at my JavaScript code and tell me if there are any bugs or ways to make it faster and cleaner.",
  },
  roboticSupport: {
    label: "Robotic Support Reply",
    text: "In today's fast-paced digital landscape, it is crucial to delve into the rich tapestry of your billing inquiry. Furthermore, we want to leverage our robust solutions to ensure a seamless resolution for your account.",
  },
  sqlIncident: {
    label: "SQL Incident Analyst",
    text: "You are a senior PostgreSQL SRE. Given a slow query plan and table schema, diagnose the primary bottleneck, propose index changes with trade-offs, and return a Markdown summary with SQL blocks. If data is missing, state assumptions clearly instead of guessing.",
  },
};

const SUBSCORE_META = [
  { key: "clarity", label: "Clarity" },
  { key: "role", label: "Role" },
  { key: "context", label: "Context" },
  { key: "formatting", label: "Formatting" },
  { key: "safety", label: "Safety" },
];

const STRATEGY_DESCRIPTIONS = {
  production: "Production — explicit role, context, constraints, output format, and safety guardrails.",
  concise: "Concise — stripped of fluff for high-signal, low-token execution.",
  chainOfThought: "Chain of Thought — guides the model through structured step-by-step verification.",
};

const state = {
  serverKeyConfigured: false,
  activeStrategy: "production",
  currentPrompt: "",
  currentAnalysis: null,
  placeholderValues: {
    production: {},
    concise: {},
    chainOfThought: {},
  },
  currentHumanized: "",
  currentHumanizedSource: "",
  history: [],
  busy: false,
};

const els = {
  apiKeyDetails: document.getElementById("api-key-details"),
  apiKeyInput: document.getElementById("api-key-input"),
  apiKeyStatus: document.getElementById("api-key-status"),
  toggleKeyVisibilityBtn: document.getElementById("toggle-key-visibility-btn"),
  clearKeyBtn: document.getElementById("clear-key-btn"),
  headerAnalyzeBtn: document.getElementById("header-analyze-btn"),

  presetButtons: Array.from(document.querySelectorAll(".preset-chip")),
  loadFirstPresetBtn: document.getElementById("load-first-preset-btn"),

  promptInput: document.getElementById("prompt-input"),
  liveCounters: document.getElementById("live-counters"),
  charCount: document.getElementById("char-count"),
  tokenCount: document.getElementById("token-count"),

  analyzeBtn: document.getElementById("analyze-btn"),
  humanizeDraftBtn: document.getElementById("humanize-draft-btn"),
  pastePromptBtn: document.getElementById("paste-prompt-btn"),
  clearPromptBtn: document.getElementById("clear-prompt-btn"),
  feedbackRegion: document.getElementById("feedback-region"),

  diagnosticsSection: document.getElementById("diagnostics-section"),
  diagnosticsEmpty: document.getElementById("diagnostics-empty"),
  diagnosticsLoading: document.getElementById("diagnostics-loading"),
  diagnosticsResults: document.getElementById("diagnostics-results"),
  diagnosticsModelMeta: document.getElementById("diagnostics-model-meta"),
  overallScoreValue: document.getElementById("overall-score-value"),
  gradeValue: document.getElementById("grade-value"),
  riskValue: document.getElementById("risk-value"),
  scoreBarsContainer: document.getElementById("score-bars-container"),
  flawsList: document.getElementById("flaws-list"),

  tabButtons: Array.from(document.querySelectorAll('[role="tab"]')),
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
  humanizeRewriteBtn: document.getElementById("humanize-rewrite-btn"),
  useRewriteBtn: document.getElementById("use-rewrite-btn"),

  humanizedPanel: document.getElementById("humanized-panel"),
  humanizedMeta: document.getElementById("humanized-meta"),
  humanizedOutput: document.getElementById("humanized-output"),
  copyHumanizedBtn: document.getElementById("copy-humanized-btn"),
  useHumanizedBtn: document.getElementById("use-humanized-btn"),
  dismissHumanizedBtn: document.getElementById("dismiss-humanized-btn"),

  historyCount: document.getElementById("history-count"),
  historyEmpty: document.getElementById("history-empty"),
  historyList: document.getElementById("history-list"),
  clearHistoryBtn: document.getElementById("clear-history-btn"),

  srAnnouncer: document.getElementById("sr-announcer"),
};

function announce(message) {
  els.srAnnouncer.textContent = "";
  window.requestAnimationFrame(() => {
    els.srAnnouncer.textContent = message;
  });
}

function estimateTokens(text) {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const wordCount = trimmed.split(/\s+/).length;
  const charEstimate = Math.ceil(trimmed.length / 4);
  return Math.max(wordCount, charEstimate);
}

function countWords(text) {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function getScoreTone(score) {
  if (score >= 80) return { textClass: "tone-good", fillClass: "fill-good", tier: "Strong" };
  if (score >= 55) return { textClass: "tone-warn", fillClass: "fill-warn", tier: "Fair" };
  return { textClass: "tone-bad", fillClass: "fill-bad", tier: "Needs work" };
}

function getRiskTone(risk) {
  if (risk === "Low") return "tone-good";
  if (risk === "High") return "tone-bad";
  return "tone-warn";
}

function showFeedback(message, type = "info") {
  els.feedbackRegion.hidden = false;
  els.feedbackRegion.classList.remove("is-error", "is-success");
  if (type === "error") {
    els.feedbackRegion.classList.add("is-error");
  } else if (type === "success") {
    els.feedbackRegion.classList.add("is-success");
  }
  els.feedbackRegion.textContent = message;
}

function clearFeedback() {
  els.feedbackRegion.hidden = true;
  els.feedbackRegion.textContent = "";
  els.feedbackRegion.classList.remove("is-error", "is-success");
}

function getSessionApiKey() {
  try {
    return (window.sessionStorage.getItem(SESSION_KEY_STORAGE) || "").trim();
  } catch {
    return "";
  }
}

function setSessionApiKey(value) {
  const cleaned = value.trim();
  try {
    if (cleaned) {
      window.sessionStorage.setItem(SESSION_KEY_STORAGE, cleaned);
    } else {
      window.sessionStorage.removeItem(SESSION_KEY_STORAGE);
    }
  } catch {
    // Ignore storage quota errors in restricted frames
  }
  updateApiKeyStatus();
}

function updateApiKeyStatus() {
  const sessionKey = getSessionApiKey();
  if (sessionKey) {
    els.apiKeyStatus.textContent = "Using session key";
    return;
  }
  if (state.serverKeyConfigured) {
    els.apiKeyStatus.textContent = "Using server .env key";
    return;
  }
  els.apiKeyStatus.textContent = "Optional override (or configure server .env)";
}

function buildRequestHeaders() {
  const headers = { "Content-Type": "application/json" };
  const sessionKey = getSessionApiKey();
  if (sessionKey) {
    headers["x-gemini-api-key"] = sessionKey;
  }
  return headers;
}

function updateLiveCounters() {
  const text = els.promptInput.value;
  const charLen = text.length;
  const tokens = estimateTokens(text);

  els.charCount.textContent = `${charLen.toLocaleString()} / ${MAX_CHARS.toLocaleString()} chars`;
  els.tokenCount.textContent = `~${tokens.toLocaleString()} tokens`;

  if (charLen > MAX_CHARS) {
    els.liveCounters.classList.add("over-limit");
  } else {
    els.liveCounters.classList.remove("over-limit");
  }
}

function setBusy(isBusy, mode = "analyze") {
  state.busy = isBusy;
  els.analyzeBtn.disabled = isBusy;
  if (els.headerAnalyzeBtn) els.headerAnalyzeBtn.disabled = isBusy;
  els.humanizeDraftBtn.disabled = isBusy;
  els.humanizeRewriteBtn.disabled = isBusy;
  els.pastePromptBtn.disabled = isBusy;
  els.clearPromptBtn.disabled = isBusy;

  if (isBusy && mode === "analyze") {
    els.analyzeBtn.textContent = "Analyzing...";
    els.diagnosticsEmpty.hidden = true;
    els.diagnosticsResults.hidden = true;
    els.diagnosticsLoading.hidden = false;
  } else {
    els.analyzeBtn.textContent = "Analyze & Optimize";
    els.diagnosticsLoading.hidden = true;
  }

  if (isBusy && mode === "humanizeDraft") {
    els.humanizeDraftBtn.textContent = "Humanizing...";
  } else {
    els.humanizeDraftBtn.textContent = "Humanize Text";
  }

  if (isBusy && mode === "humanizeRewrite") {
    els.humanizeRewriteBtn.textContent = "Humanizing...";
  } else {
    els.humanizeRewriteBtn.textContent = "Humanize";
  }
}

function renderScoreBars(subScores) {
  els.scoreBarsContainer.replaceChildren();

  for (const item of SUBSCORE_META) {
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
    track.setAttribute("aria-label", `${item.label} score: ${score} out of 100 (${tone.tier})`);

    const fill = document.createElement("div");
    fill.className = `score-fill ${tone.fillClass}`;
    fill.style.width = `${score}%`;

    track.appendChild(fill);
    row.append(meta, track);
    els.scoreBarsContainer.appendChild(row);
  }
}

function renderFlaws(flaws) {
  els.flawsList.replaceChildren();

  if (!Array.isArray(flaws) || flaws.length === 0) {
    const li = document.createElement("li");
    li.textContent = "No major structural flaws detected.";
    els.flawsList.appendChild(li);
    return;
  }

  for (const flaw of flaws) {
    const li = document.createElement("li");
    li.textContent = flaw;
    els.flawsList.appendChild(li);
  }
}

const PLACEHOLDER_REGEX = /\(([^()\n]{2,140})\)/g;

function extractUniquePlaceholders(template) {
  const seen = new Set();
  const list = [];
  const regex = new RegExp(PLACEHOLDER_REGEX.source, "g");
  let match;
  while ((match = regex.exec(template)) !== null) {
    const label = match[1].trim();
    if (label && !seen.has(label)) {
      seen.add(label);
      list.push(label);
    }
  }
  return list;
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

function renderPromptWithHighlights(template, values) {
  els.rewriteOutput.replaceChildren();
  const regex = new RegExp(PLACEHOLDER_REGEX.source, "g");
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(template)) !== null) {
    if (match.index > lastIndex) {
      els.rewriteOutput.appendChild(
        document.createTextNode(template.slice(lastIndex, match.index))
      );
    }
    const key = match[1].trim();
    const userVal = typeof values[key] === "string" ? values[key].trim() : "";
    if (userVal) {
      els.rewriteOutput.appendChild(document.createTextNode(userVal));
    } else {
      const mark = document.createElement("mark");
      mark.className = "placeholder-token";
      mark.textContent = match[0];
      els.rewriteOutput.appendChild(mark);
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < template.length) {
    els.rewriteOutput.appendChild(document.createTextNode(template.slice(lastIndex)));
  }
}

function updateRewritePreviewAndMetrics(strategy) {
  const template = state.currentAnalysis?.rewrites?.[strategy] || "";
  const values = state.placeholderValues[strategy] || {};
  const resolved = resolveRewriteText(strategy);
  const words = countWords(resolved);
  const tokens = estimateTokens(resolved);
  const allPlaceholders = extractUniquePlaceholders(template);
  const remaining = allPlaceholders.filter((key) => !(values[key] || "").trim()).length;

  const blankNote =
    allPlaceholders.length > 0
      ? remaining > 0
        ? ` · ${remaining} blank${remaining === 1 ? "" : "s"} to fill`
        : " · all details filled"
      : "";

  els.rewriteMetrics.textContent = `${words.toLocaleString()} words · ~${tokens.toLocaleString()} tokens${blankNote}`;
  renderPromptWithHighlights(template, values);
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
  els.placeholdersMeta.textContent = `Fill in ${placeholders.length} highlighted ( ) space${placeholders.length === 1 ? "" : "s"} below to personalize this prompt before copying.`;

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

function renderTips(tips) {
  els.rewriteTipsList.replaceChildren();

  if (!Array.isArray(tips) || tips.length === 0) {
    els.rewriteTipsBlock.hidden = true;
    return;
  }

  els.rewriteTipsBlock.hidden = false;
  for (const tip of tips) {
    const li = document.createElement("li");
    li.textContent = tip;
    els.rewriteTipsList.appendChild(li);
  }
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
  renderTips(state.currentAnalysis.tips);
}

function selectTab(strategy, focusTab = false) {
  state.activeStrategy = strategy;
  for (const btn of els.tabButtons) {
    const isSelected = btn.dataset.strategy === strategy;
    btn.setAttribute("aria-selected", String(isSelected));
    btn.setAttribute("tabindex", isSelected ? "0" : "-1");
    if (isSelected && focusTab) {
      btn.focus();
    }
  }
  renderActiveRewrite();
}

function renderAnalysis(analysis) {
  state.currentAnalysis = analysis;
  state.placeholderValues = {
    production: {},
    concise: {},
    chainOfThought: {},
  };

  els.diagnosticsEmpty.hidden = true;
  els.diagnosticsLoading.hidden = true;
  els.diagnosticsResults.hidden = false;

  const overallTone = getScoreTone(analysis.overallScore);
  els.overallScoreValue.textContent = String(analysis.overallScore);
  els.overallScoreValue.className = `metric-number tabular ${overallTone.textClass}`;

  els.gradeValue.textContent = analysis.grade;
  els.gradeValue.className = `metric-grade tabular ${overallTone.textClass}`;

  els.riskValue.textContent = `${analysis.ambiguityRisk} Risk`;
  els.riskValue.className = `metric-risk ${getRiskTone(analysis.ambiguityRisk)}`;

  renderScoreBars(analysis.subScores);
  renderFlaws(analysis.flaws);
  renderActiveRewrite();
}

function renderHumanized(humanizedText, sourceLabel) {
  state.currentHumanized = humanizedText;
  state.currentHumanizedSource = sourceLabel;

  const words = countWords(humanizedText);
  const tokens = estimateTokens(humanizedText);

  els.humanizedPanel.hidden = false;
  els.humanizedMeta.textContent = `Source: ${sourceLabel} · ${words.toLocaleString()} words · ~${tokens.toLocaleString()} tokens · AI clichés removed`;
  els.humanizedOutput.textContent = humanizedText;
}

function hideHumanized() {
  state.currentHumanized = "";
  state.currentHumanizedSource = "";
  els.humanizedPanel.hidden = true;
  els.humanizedOutput.textContent = "";
}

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

function formatTimestamp(isoString) {
  try {
    const d = new Date(isoString);
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d);
  } catch {
    return "";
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
      updateLiveCounters();
      renderAnalysis(entry.analysis);
      clearFeedback();
      announce(`Loaded saved analysis with score ${entry.analysis.overallScore} and grade ${entry.analysis.grade}.`);
      els.diagnosticsSection?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });

    const preview = document.createElement("span");
    preview.className = "history-prompt-preview";
    preview.textContent = entry.prompt;

    const meta = document.createElement("span");
    meta.className = "history-meta-line";

    const scoreSpan = document.createElement("span");
    const tone = getScoreTone(entry.analysis.overallScore);
    scoreSpan.className = `tabular ${tone.textClass}`;
    scoreSpan.textContent = `${entry.analysis.overallScore}/100 (${entry.analysis.grade})`;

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

async function copyToClipboard(text, buttonEl, label) {
  if (!text) return;
  const originalText = buttonEl.textContent;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const temp = document.createElement("textarea");
      temp.value = text;
      temp.setAttribute("readonly", "");
      temp.style.position = "absolute";
      temp.style.left = "-9999px";
      document.body.appendChild(temp);
      temp.select();
      document.execCommand("copy");
      document.body.removeChild(temp);
    }
    buttonEl.textContent = "Copied";
    announce(`${label} copied to clipboard.`);
    window.setTimeout(() => {
      buttonEl.textContent = originalText;
    }, 1500);
  } catch {
    showFeedback("Clipboard access was blocked by the browser. Select the text manually to copy.", "error");
  }
}

async function handlePasteFromClipboard() {
  if (state.busy) return;
  clearFeedback();

  if (!navigator.clipboard || typeof navigator.clipboard.readText !== "function") {
    els.promptInput.focus();
    showFeedback(
      "Direct clipboard paste is unavailable in this browser. Click inside the editor and press Ctrl+V (or Cmd+V).",
      "error"
    );
    return;
  }

  try {
    const rawText = await navigator.clipboard.readText();
    if (!rawText || !rawText.trim()) {
      showFeedback("Your clipboard is empty.", "error");
      els.promptInput.focus();
      return;
    }

    const clipped = rawText.length > MAX_CHARS ? rawText.slice(0, MAX_CHARS) : rawText;
    els.promptInput.value = clipped;
    updateLiveCounters();
    for (const btn of els.presetButtons) {
      btn.setAttribute("aria-pressed", "false");
    }
    els.promptInput.focus();

    if (rawText.length > MAX_CHARS) {
      showFeedback(
        `Pasted clipboard text (trimmed to the ${MAX_CHARS.toLocaleString()}-character limit).`,
        "success"
      );
    } else {
      showFeedback("Pasted text from clipboard into the editor.", "success");
    }
    announce("Text pasted from clipboard.");
  } catch {
    els.promptInput.focus();
    showFeedback(
      "Clipboard paste permission was blocked in this frame. Press Ctrl+V (or Cmd+V) in the editor to paste.",
      "error"
    );
  }
}

async function handleAnalyze() {
  if (state.busy) return;
  const prompt = els.promptInput.value.trim();

  if (prompt.length < MIN_CHARS) {
    showFeedback(`Enter at least ${MIN_CHARS} characters before analyzing.`, "error");
    els.promptInput.focus();
    return;
  }
  if (prompt.length > MAX_CHARS) {
    showFeedback(`Prompt must not exceed ${MAX_CHARS.toLocaleString()} characters.`, "error");
    els.promptInput.focus();
    return;
  }

  clearFeedback();
  setBusy(true, "analyze");
  announce("Analyzing prompt with PromptDoctor...");

  try {
    const response = await fetch("/api/analyze", {
      method: "POST",
      headers: buildRequestHeaders(),
      body: JSON.stringify({ prompt }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 && els.apiKeyDetails) {
        els.apiKeyDetails.open = true;
      }
      throw new Error(data.error || `Analysis failed (HTTP ${response.status}).`);
    }

    state.currentPrompt = prompt;
    renderAnalysis(data);
    saveToHistory(prompt, data);
    showFeedback(
      `Analysis complete: ${data.overallScore}/100 (${data.grade}) · ${data.ambiguityRisk} ambiguity risk.`,
      "success"
    );
    announce(`Analysis complete. Score ${data.overallScore} out of 100, grade ${data.grade}.`);
  } catch (err) {
    if (!state.currentAnalysis) {
      els.diagnosticsEmpty.hidden = false;
    } else {
      els.diagnosticsResults.hidden = false;
    }
    showFeedback(err.message || "Unable to analyze prompt.", "error");
    announce(`Error: ${err.message || "Unable to analyze prompt."}`);
  } finally {
    setBusy(false);
  }
}

async function handleHumanize(text, sourceLabel, mode) {
  if (state.busy) return;
  const trimmed = text.trim();

  if (trimmed.length < MIN_CHARS) {
    showFeedback(`Provide at least ${MIN_CHARS} characters to humanize.`, "error");
    return;
  }
  if (trimmed.length > MAX_CHARS) {
    showFeedback(`Text to humanize must not exceed ${MAX_CHARS.toLocaleString()} characters.`, "error");
    return;
  }

  clearFeedback();
  setBusy(true, mode);
  announce(`Humanizing ${sourceLabel}...`);

  try {
    const response = await fetch("/api/humanize", {
      method: "POST",
      headers: buildRequestHeaders(),
      body: JSON.stringify({ text: trimmed }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 && els.apiKeyDetails) {
        els.apiKeyDetails.open = true;
      }
      throw new Error(data.error || `Humanize request failed (HTTP ${response.status}).`);
    }

    renderHumanized(data.humanizedText, sourceLabel);
    showFeedback(`Humanized ${sourceLabel} and stripped robotic AI phrasing.`, "success");
    announce("Humanized output is ready.");
    els.humanizedPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  } catch (err) {
    showFeedback(err.message || "Unable to humanize text.", "error");
    announce(`Error: ${err.message || "Unable to humanize text."}`);
  } finally {
    setBusy(false);
  }
}

function loadPreset(presetKey) {
  const preset = DEMO_PRESETS[presetKey];
  if (!preset) return;

  els.promptInput.value = preset.text;
  updateLiveCounters();
  clearFeedback();

  for (const btn of els.presetButtons) {
    btn.setAttribute("aria-pressed", String(btn.dataset.preset === presetKey));
  }

  els.promptInput.focus();
  announce(`Loaded demo preset: ${preset.label}.`);
}

async function checkServerHealth() {
  try {
    const res = await fetch("/api/health");
    if (!res.ok) return;
    const data = await res.json();
    state.serverKeyConfigured = Boolean(data.serverKeyConfigured);
    if (typeof data.model === "string" && data.model) {
      els.diagnosticsModelMeta.textContent = `5-axis rubric · ${data.model}`;
    }
  } catch {
    // Keep default status if health endpoint is unreachable
  } finally {
    updateApiKeyStatus();
  }
}

function wireEvents() {
  els.apiKeyInput.value = getSessionApiKey();
  els.apiKeyInput.addEventListener("input", () => {
    setSessionApiKey(els.apiKeyInput.value);
  });

  els.toggleKeyVisibilityBtn.addEventListener("click", () => {
    const isPassword = els.apiKeyInput.type === "password";
    els.apiKeyInput.type = isPassword ? "text" : "password";
    els.toggleKeyVisibilityBtn.textContent = isPassword ? "Hide" : "Show";
    els.toggleKeyVisibilityBtn.setAttribute("aria-pressed", String(isPassword));
  });

  els.clearKeyBtn.addEventListener("click", () => {
    els.apiKeyInput.value = "";
    setSessionApiKey("");
    announce("Session API key cleared.");
  });

  for (const btn of els.presetButtons) {
    btn.setAttribute("aria-pressed", "false");
    btn.addEventListener("click", () => {
      loadPreset(btn.dataset.preset);
    });
  }

  els.loadFirstPresetBtn.addEventListener("click", () => {
    loadPreset("vagueBlog");
  });

  els.promptInput.addEventListener("input", () => {
    updateLiveCounters();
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

  els.headerAnalyzeBtn.addEventListener("click", () => {
    if (els.promptInput.value.trim().length >= MIN_CHARS) {
      handleAnalyze();
    } else {
      els.promptInput.focus();
      els.promptInput.scrollIntoView({ behavior: "smooth", block: "center" });
      showFeedback(`Paste or type at least ${MIN_CHARS} characters to analyze.`, "error");
    }
  });

  els.pastePromptBtn.addEventListener("click", handlePasteFromClipboard);

  els.humanizeDraftBtn.addEventListener("click", () => {
    handleHumanize(els.promptInput.value, "Editor Draft", "humanizeDraft");
  });

  els.clearPromptBtn.addEventListener("click", () => {
    els.promptInput.value = "";
    updateLiveCounters();
    clearFeedback();
    for (const btn of els.presetButtons) {
      btn.setAttribute("aria-pressed", "false");
    }
    els.promptInput.focus();
    announce("Editor cleared.");
  });

  els.tabButtons.forEach((btn, index) => {
    btn.addEventListener("click", () => {
      selectTab(btn.dataset.strategy, false);
    });

    btn.addEventListener("keydown", (event) => {
      let nextIndex = null;
      if (event.key === "ArrowRight") {
        nextIndex = (index + 1) % els.tabButtons.length;
      } else if (event.key === "ArrowLeft") {
        nextIndex = (index - 1 + els.tabButtons.length) % els.tabButtons.length;
      } else if (event.key === "Home") {
        nextIndex = 0;
      } else if (event.key === "End") {
        nextIndex = els.tabButtons.length - 1;
      }

      if (nextIndex !== null) {
        event.preventDefault();
        selectTab(els.tabButtons[nextIndex].dataset.strategy, true);
      }
    });
  });

  els.resetPlaceholdersBtn.addEventListener("click", () => {
    state.placeholderValues[state.activeStrategy] = {};
    renderActiveRewrite();
    announce("Blank placeholders reset.");
  });

  els.copyRewriteBtn.addEventListener("click", () => {
    const text = resolveRewriteText(state.activeStrategy);
    copyToClipboard(text, els.copyRewriteBtn, "Optimized rewrite");
  });

  els.humanizeRewriteBtn.addEventListener("click", () => {
    const text = resolveRewriteText(state.activeStrategy);
    const labels = {
      production: "Production Rewrite",
      concise: "Concise Rewrite",
      chainOfThought: "Chain-of-Thought Rewrite",
    };
    handleHumanize(text, labels[state.activeStrategy] || "Rewrite", "humanizeRewrite");
  });

  els.useRewriteBtn.addEventListener("click", () => {
    const text = resolveRewriteText(state.activeStrategy);
    if (!text) return;
    els.promptInput.value = text;
    updateLiveCounters();
    els.promptInput.focus();
    announce("Optimized rewrite loaded into editor.");
  });

  els.copyHumanizedBtn.addEventListener("click", () => {
    copyToClipboard(state.currentHumanized, els.copyHumanizedBtn, "Humanized text");
  });

  els.useHumanizedBtn.addEventListener("click", () => {
    if (!state.currentHumanized) return;
    els.promptInput.value = state.currentHumanized;
    updateLiveCounters();
    els.promptInput.focus();
    announce("Humanized text loaded into editor.");
  });

  els.dismissHumanizedBtn.addEventListener("click", () => {
    hideHumanized();
    announce("Humanized panel dismissed.");
  });

  els.clearHistoryBtn.addEventListener("click", () => {
    state.history = [];
    persistHistory();
    renderHistory();
    announce("All saved history cleared.");
  });
}

function init() {
  state.history = loadHistoryFromStorage();
  updateLiveCounters();
  renderHistory();
  wireEvents();
  checkServerHealth();
}

init();
