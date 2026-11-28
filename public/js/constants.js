export const HISTORY_STORAGE_KEY = "promptdoctor_history_v1";
export const MAX_HISTORY_ITEMS = 20;
export const MIN_CHARS = 5;
export const MAX_CHARS = 3000;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export const PLACEHOLDER_REGEX = /\(([^()\n]{2,140})\)/g;

export const DEMO_PRESETS = {
  vagueBlog: {
    label: "Vague Blog Post",
    text: "Write a blog post about AI in healthcare. Make it really good and engaging.",
  },
  codeReview: {
    label: "Code Review Agent",
    text: "Look at my JavaScript code and tell me if there are any bugs or ways to make it faster and cleaner.",
  },
  pythonTutor: {
    label: "Teach Me Python",
    text: "Teach me Python. I don't know much. Make me good at it. Give examples and explain everything.",
  },
  sqlIncident: {
    label: "SQL Incident Analyst",
    text: "You are a senior PostgreSQL SRE. Given a slow query plan and table schema, diagnose the primary bottleneck, propose index changes with trade-offs, and return a Markdown summary with SQL blocks. If data is missing, state assumptions clearly instead of guessing.",
  },
};

export const SAMPLE_ROBOTIC_TEXT =
  "In today's fast-paced digital landscape, it is crucial to delve into the rich tapestry of your billing inquiry. Furthermore, we want to leverage our robust solutions to navigate the complexities of your subscription and unlock a seamless resolution.";

export const SAMPLE_HUMAN_TEXT =
  "Hey Sam — quick update on the invoice from Tuesday. Looks like the seat count didn't update after you removed two accounts last week, so I credited the $48 difference back to your card. Give it two or three business days to show up, and reply here if anything still looks off.";

export const SAMPLE_BATTLE = {
  original: "Teach me Python. Make me good at it and explain everything.",
  improved:
    "Act as a patient Python mentor teaching a complete beginner who wants to automate spreadsheet tasks. Create a focused 3-step starter lesson covering variables, loops, and reading a CSV file. For each step, include a 5-line runnable code snippet, explain what each line does in plain English, and end with one small practice exercise.",
};

export const SUBSCORE_META = [
  { key: "clarity", label: "Clarity" },
  { key: "role", label: "Role" },
  { key: "context", label: "Context" },
  { key: "formatting", label: "Formatting" },
  { key: "safety", label: "Safety" },
];

export const STRATEGY_DESCRIPTIONS = {
  production:
    "Production — explicit role, context, constraints, output format, and safety guardrails.",
  concise:
    "Concise — stripped of fluff for high-signal, low-token execution.",
  chainOfThought:
    "Chain of Thought — guides the model through structured step-by-step verification.",
};

export const BREAKDOWN_LABELS = [
  { key: "subject", label: "Subject" },
  { key: "lighting", label: "Lighting" },
  { key: "composition", label: "Composition" },
  { key: "style", label: "Style" },
  { key: "palette", label: "Color Palette" },
];

export const STORY_CHAPTERS = [
  [0.2, "01", "鳥居 · TORII // ENTER"],
  [0.45, "02", "富士 · FUJI // ANALYZE"],
  [0.65, "03", "桜 · SAKURA // REFINE"],
  [0.85, "04", "塔 · PAGODA // CRAFT"],
  [1.01, "05", "波 · NAMI // SHIP"],
];

export const STAR_COORDS = [
  [41, 35, 6], [46, 48, 6], [39, 40, 3], [18, 34, 6], [24, 23, 4],
  [65, 28, 3], [88, 6, 7], [76, 22, 5], [91, 24, 7], [66, 39, 6],
  [11, 7, 5], [63, 46, 3], [10, 48, 5], [85, 38, 6], [39, 47, 6],
  [88, 24, 3], [62, 24, 4], [81, 9, 6], [10, 15, 5], [19, 17, 6],
  [53, 33, 3], [24, 30, 6], [73, 19, 4], [58, 37, 5], [93, 28, 5],
  [90, 26, 4], [22, 7, 4], [22, 16, 4], [4, 33, 7], [26, 18, 5],
  [3, 11, 6], [71, 25, 7], [75, 22, 4], [91, 34, 7],
];

export const PETAL_SPECS = [
  [43, 8, 20, -20, -15], [11, 13, 22, -3, 5], [76, 7, 22, -6, -16],
  [13, 10, 20, -2, -3], [13, 11, 20, -1, 18], [17, 8, 24, -20, 19],
  [9, 11, 23, -12, -15], [30, 7, 22, -4, 0], [55, 8, 22, -3, 18],
  [41, 11, 24, -5, -12], [76, 11, 24, -6, 5], [14, 11, 25, -2, 18],
  [9, 11, 17, -15, 16], [56, 13, 19, -14, 19], [60, 9, 18, -7, -7],
  [91, 13, 17, -2, 18],
];
