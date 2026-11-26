# PromptDoctor — AI Prompt Grader, Optimizer & Humanizer

**Built by The Architects**

PromptDoctor is a full-stack diagnostic workbench built with Node.js, Express, `dotenv`, vanilla HTML/CSS/JS, and the official `@google/genai` SDK (`gemini-3.5-flash-lite`). Paste any prompt or AI draft to score its engineering quality across five dimensions, surface concrete flaws, generate three clean improved prompts with interactive `( ... )` detail blanks and actionable tips, and strip robotic AI clichés.

---

## PromptWars Alignment

PromptDoctor is built directly around the core engineering principles of **PromptWars**—treating prompts as testable, inspectable software artifacts rather than trial-and-error guesswork:

- **Quantitative Rubric Grading:** Every prompt receives an overall `0–100` score, letter grade (`A+` to `F`), ambiguity risk classification (`Low`, `Medium`, `High`), and five independent sub-scores (`Clarity`, `Role`, `Context`, `Formatting`, `Safety`).
- **Actionable Flaw Diagnostics & Tips:** Pinpoints missing constraints, ambiguous verbs, undefined schemas, and hallucination vectors in a single structured Gemini JSON call, paired with tailored Improvement Tips.
- **Three Tailored Optimization Strategies:** Generates side-by-side **Production** (guardrailed), **Concise** (token-efficient), and **Chain of Thought** (step-by-step reasoning) rewrites with highlighted `( ... )` fill-in-the-blank fields for missing user details.
- **Anti-Slop Humanization:** Dedicated `/api/humanize` pipeline eliminates stiff AI clichés (`delve`, `tapestry`, `crucial`, `furthermore`, `leverage`) while preserving intent and precision.
- **Iterative Workflow:** Includes 4 instant demo presets, one-click **Paste** and **Copy** controls, live character and token estimation, and local browser history.

---

## Architecture

```text
.
├── lib/app.js         # Express API, input validation, key resolution, @google/genai service
├── server.js          # Root Node.js entrypoint & re-export module
├── server.ts          # Thin TypeScript entrypoint invoking lib/app.js (tsx / Node 22+)
├── public/
│   ├── index.html     # Semantic WCAG AA dark UI (<header>, <main>, <section>, <label>)
│   ├── styles.css     # High-contrast dark design system with tabular metrics & reduced motion
│   └── app.js         # Zero-dependency vanilla ES module (strict textContent rendering)
├── tests/
│   └── app.test.js    # Unit + HTTP integration tests via built-in node:test
├── .env.example       # Environment variable template (GEMINI_API_KEY=your_key_here)
└── .gitignore         # Excludes node_modules/, .env*, dist/, logs
```

### API Endpoints

| Method & Path | Request Body | Response | Description |
| --- | --- | --- | --- |
| `GET /api/health` | — | `{ status, model, serverKeyConfigured }` | Health check and model/key availability status (never exposes secrets). |
| `POST /api/analyze` | `{ "prompt": string }` (5–3,000 chars) | `{ overallScore, grade, ambiguityRisk, subScores, flaws, rewrites }` | Single structured Gemini JSON call returning full rubric audit and 3 rewrites. |
| `POST /api/humanize` | `{ "text": string }` (5–3,000 chars) | `{ humanizedText }` | Rewrites text into natural, cliché-free human prose. |

---

## Security

- **Server-Side SDK Execution:** `@google/genai` runs strictly on the Node.js backend. Server keys from `.env` are never sent to or bundled in the browser.
- **Session-Scoped Optional Key Override:** Users can optionally supply a Gemini key via the collapsible **API Key (Optional)** panel. It is stored exclusively in `sessionStorage` (cleared when the tab closes), forwarded via the `x-gemini-api-key` header, validated for control characters, and never logged or echoed.
- **XSS Prevention:** All dynamic model output, flaw items, rewrites, humanized text, and history previews are rendered exclusively via `textContent` and `document.createElement`—zero `innerHTML`, `outerHTML`, or `document.write` sinks.
- **Prompt Injection Framing:** User inputs are isolated inside explicit XML delimiters (`<user_prompt>` / `<source_text>`) with system instructions treating delimited text strictly as untrusted data.
- **Input & Payload Guardrails:** Enforces 5–3,000 character validation, `32kb` JSON payload limits, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and Content Security Policy headers.

---

## Accessibility (WCAG AA)

- **High-Contrast Dark Palette:** Primary text (`#F1F5F9` on `#0B0F17` / `#121826`, >15:1 contrast), muted labels (`#94A3B8`, >6.3:1), and primary CTA (`#06101C` on `#38BDF8`, >10:1) exceed WCAG AA contrast requirements.
- **Semantic Landmarks & Live Regions:** Uses `<header>`, `<nav>`, `<main>`, `<section>`, `<footer>`, explicit `<label for="...">` bindings, a skip-to-content link, and `aria-live="polite"` status and screen-reader announcements.
- **Keyboard & Assistive Support:** Full ARIA `tablist` / `tab` / `tabpanel` keyboard navigation (`ArrowLeft`, `ArrowRight`, `Home`, `End`), `role="progressbar"` on all 5 score bars, non-color-only state labels (`Strong`, `Fair`, `Needs work`, `Low/Medium/High Risk`), visible `:focus-visible` outlines, `>= 40px` touch targets (`>= 44px` on mobile), and `prefers-reduced-motion` support.

---

## Setup & Testing

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment**
   ```bash
   cp .env.example .env
   # Edit .env and set GEMINI_API_KEY=your_actual_key
   ```
   *(Alternatively, leave `.env` unset and paste a session-only key into the collapsible **API Key (Optional)** panel in the UI.)*

3. **Start the server**
   ```bash
   npm run dev
   # or production:
   npm start
   ```
   Open `http://localhost:3000`.

4. **Run the unit & integration tests**
   ```bash
   npm test
   ```
