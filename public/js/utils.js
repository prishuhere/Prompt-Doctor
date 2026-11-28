import {
  ALLOWED_IMAGE_TYPES,
  MAX_CHARS,
  MAX_IMAGE_BYTES,
  PLACEHOLDER_REGEX,
} from "./constants.js";

export function estimateTokens(text) {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const wordCount = trimmed.split(/\s+/).length;
  const charEstimate = Math.ceil(trimmed.length / 4);
  return Math.max(wordCount, charEstimate);
}

export function countWords(text) {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatTimestamp(isoString) {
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

export function getScoreTone(score) {
  if (score >= 80) {
    return { textClass: "tone-good", fillClass: "fill-good", tier: "Strong" };
  }
  if (score >= 55) {
    return { textClass: "tone-warn", fillClass: "fill-warn", tier: "Fair" };
  }
  return { textClass: "tone-bad", fillClass: "fill-bad", tier: "Needs work" };
}

export function getRiskTone(risk) {
  if (risk === "Low") return "tone-good";
  if (risk === "High") return "tone-bad";
  return "tone-warn";
}

export function getVerdictTone(verdict) {
  if (verdict === "Likely Human") return "tone-good";
  if (verdict === "Likely AI") return "tone-bad";
  return "tone-warn";
}

export function displayGrade(analysis) {
  return Number(analysis.overallScore) >= 95 ? "S" : analysis.grade;
}

export function showRegionFeedback(regionEl, message, type = "info") {
  regionEl.hidden = false;
  regionEl.classList.remove("is-error", "is-success");
  if (type === "error") regionEl.classList.add("is-error");
  if (type === "success") regionEl.classList.add("is-success");
  regionEl.textContent = message;
}

export function clearRegionFeedback(regionEl) {
  regionEl.hidden = true;
  regionEl.textContent = "";
  regionEl.classList.remove("is-error", "is-success");
}

export function scrollToSection(sectionId, focusTargetId = null) {
  const section = document.getElementById(sectionId);
  if (!section) return;
  section.scrollIntoView({ behavior: "smooth", block: "start" });
  if (focusTargetId) {
    window.setTimeout(() => {
      const target = document.getElementById(focusTargetId);
      if (target && !target.hidden && !target.disabled) {
        target.focus({ preventScroll: true });
      }
    }, 350);
  }
}

export function countUp(el, target, ms = 900) {
  const end = Number(target) || 0;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    el.textContent = String(end);
    return;
  }
  const t0 = performance.now();
  const tick = (now) => {
    const p = Math.min(1, (now - t0) / ms);
    el.textContent = String(Math.round(end * (1 - Math.pow(1 - p, 4))));
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export function replayAnimation(el, className) {
  if (!el) return;
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
}

export function showToast(toastRegion, message, jpLabel = "コピー完了") {
  if (!toastRegion) return;
  const toast = document.createElement("div");
  toast.className = "toast";

  const text = document.createElement("span");
  text.textContent = message;

  const jpEl = document.createElement("span");
  jpEl.className = "toast-jp";
  jpEl.setAttribute("aria-hidden", "true");
  jpEl.textContent = ` // ${jpLabel}`;

  toast.append(text, jpEl);
  toastRegion.appendChild(toast);
  window.setTimeout(() => toast.remove(), 2600);
}

export async function copyToClipboard(
  text,
  buttonEl,
  label,
  feedbackEl,
  { announce, toastRegion }
) {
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
    showToast(toastRegion, "Copied to clipboard");
    window.setTimeout(() => {
      buttonEl.textContent = originalText;
    }, 1500);
  } catch {
    if (feedbackEl) {
      showRegionFeedback(
        feedbackEl,
        "Clipboard access was blocked by the browser. Select the text manually to copy.",
        "error"
      );
    }
  }
}

export async function pasteIntoTextarea(
  textareaEl,
  feedbackEl,
  onUpdated,
  announce
) {
  clearRegionFeedback(feedbackEl);

  if (
    !navigator.clipboard ||
    typeof navigator.clipboard.readText !== "function"
  ) {
    textareaEl.focus();
    showRegionFeedback(
      feedbackEl,
      "Direct clipboard paste is unavailable in this browser. Click inside the box and press Ctrl+V (or Cmd+V).",
      "error"
    );
    return;
  }

  try {
    const rawText = await navigator.clipboard.readText();
    if (!rawText || !rawText.trim()) {
      showRegionFeedback(feedbackEl, "Your clipboard is empty.", "error");
      textareaEl.focus();
      return;
    }

    const clipped =
      rawText.length > MAX_CHARS ? rawText.slice(0, MAX_CHARS) : rawText;
    textareaEl.value = clipped;
    if (typeof onUpdated === "function") onUpdated();
    textareaEl.focus();

    showRegionFeedback(
      feedbackEl,
      rawText.length > MAX_CHARS
        ? `Pasted clipboard text (trimmed to the ${MAX_CHARS.toLocaleString()}-character limit).`
        : "Pasted text from clipboard.",
      "success"
    );
    announce("Text pasted from clipboard.");
  } catch {
    textareaEl.focus();
    showRegionFeedback(
      feedbackEl,
      "Clipboard paste permission was blocked in this frame. Press Ctrl+V (or Cmd+V) in the input box.",
      "error"
    );
  }
}

export function readImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error("No file selected."));
      return;
    }
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      reject(
        new Error(
          "Unsupported file type. Please choose a PNG, JPEG, or WebP image."
        )
      );
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      reject(
        new Error(
          "Image is larger than 4 MB. Please pick a smaller image file."
        )
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const resultStr = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = resultStr.indexOf(",");
      if (commaIdx === -1) {
        reject(new Error("Could not read image data."));
        return;
      }
      const base64 = resultStr.slice(commaIdx + 1);
      const objectUrl = URL.createObjectURL(file);
      resolve({
        base64,
        mimeType: file.type,
        fileName: file.name || "uploaded-image",
        fileSize: file.size,
        objectUrl,
      });
    };
    reader.onerror = () => reject(new Error("Failed to read the image file."));
    reader.readAsDataURL(file);
  });
}

export function extractUniquePlaceholders(template) {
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

export function renderTextWithParenthesesHighlights(
  targetEl,
  template,
  values = {}
) {
  targetEl.replaceChildren();
  const regex = new RegExp(PLACEHOLDER_REGEX.source, "g");
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(template)) !== null) {
    if (match.index > lastIndex) {
      targetEl.appendChild(
        document.createTextNode(template.slice(lastIndex, match.index))
      );
    }
    const key = match[1].trim();
    const userVal = typeof values[key] === "string" ? values[key].trim() : "";
    if (userVal) {
      targetEl.appendChild(document.createTextNode(userVal));
    } else {
      const mark = document.createElement("mark");
      mark.className = "placeholder-token";
      mark.textContent = match[0];
      targetEl.appendChild(mark);
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < template.length) {
    targetEl.appendChild(document.createTextNode(template.slice(lastIndex)));
  }
}

export function wireDropzone(dropzoneEl, fileInputEl, onFile) {
  const openPicker = () => fileInputEl.click();

  dropzoneEl.addEventListener("click", openPicker);
  dropzoneEl.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openPicker();
    }
  });

  dropzoneEl.addEventListener("dragover", (event) => {
    event.preventDefault();
    dropzoneEl.classList.add("is-dragover");
  });

  dropzoneEl.addEventListener("dragleave", () => {
    dropzoneEl.classList.remove("is-dragover");
  });

  dropzoneEl.addEventListener("drop", (event) => {
    event.preventDefault();
    dropzoneEl.classList.remove("is-dragover");
    const file = event.dataTransfer?.files?.[0];
    if (file) onFile(file);
  });

  fileInputEl.addEventListener("change", () => {
    const file = fileInputEl.files?.[0];
    if (file) onFile(file);
  });
}

export function wireTablistKeyboard(buttons, onSelect) {
  buttons.forEach((btn, index) => {
    btn.addEventListener("keydown", (event) => {
      let nextIndex = null;
      if (event.key === "ArrowRight") {
        nextIndex = (index + 1) % buttons.length;
      } else if (event.key === "ArrowLeft") {
        nextIndex = (index - 1 + buttons.length) % buttons.length;
      } else if (event.key === "Home") {
        nextIndex = 0;
      } else if (event.key === "End") {
        nextIndex = buttons.length - 1;
      }

      if (nextIndex !== null) {
        event.preventDefault();
        onSelect(buttons[nextIndex], true);
      }
    });
  });
}
