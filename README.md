# PromptDoctor — AI Prompt Grader, Optimizer, Battle, Vision & Detector

**Built by The Architects**

PromptDoctor is a full-stack diagnostic workbench built with Node.js, Express, `dotenv`, modular vanilla HTML/CSS/JS, and the official `@google/genai` SDK (`gemini-3.5-flash-lite`). Organized into five dedicated scrollable chapters with instant jump buttons on the landing hero, it grades and optimizes prompts, proves gains live in Gemini, measures before/after AI vs. Human percentages while humanizing prose, reverse-engineers reference images into prompts, and detects AI signals across both text and images.

---

## PromptWars Alignment

PromptDoctor treats prompt engineering as a measurable, testable discipline across five connected workflows:

1. **Prompt Grader & Optimizer (`01`):** Scores any prompt `0–100` (`A+` to `F`) across Clarity, Role, Context, Formatting, and Safety, flags concrete flaws, offers actionable tips, and outputs clean **Production (Katana)**, **Concise (Haiku)**, and **Chain of Thought (Sensei)** rewrites with interactive `( ... )` detail blanks.
2. **Before vs. After Prompt Battle (`02`):** Runs the original weak prompt and the improved rewrite side-by-side in Gemini in parallel and summarizes concrete efficiency and quality gains.
3. **Humanizer & AI % Meter (`03`):** Strips robotic AI clichés (`delve`, `tapestry`, `crucial`, `furthermore`, `leverage`) into natural prose and displays **Before vs. After AI % / Human %** dual split meters plus the list of removed clichés.
4. **Image → Prompt Studio (`04`):** Reverse-engineers any uploaded PNG, JPEG, or WebP image into a detailed generation prompt, an editable `( ... )` template prompt, a 5-part visual breakdown (`Subject`, `Lighting`, `Composition`, `Style`, `Color Palette`), and remix tips—with 1-click loading into the Grader or Detector.
5. **AI Signal Detector (`05`):** Inspects either pasted text or an uploaded image and returns an estimated **AI % vs. Human %** split, verdict (`Likely Human`, `Mixed Signals`, `Likely AI`), confidence level, observed cues, and an honest signal-estimate disclaimer.

---

## Architecture

```text
.
├── lib/
│   ├── constants.js     # Model defaults, payload bounds, MIME allowlist, valid enums
│   ├── prompts.js       # System instructions and structured @google/genai JSON schemas
│   ├── validators.js    # Input validation, image magic-byte verification, normalizers, error mapping
│   ├── rateLimit.js     # Zero-dependency fixed-window API rate limiter with RateLimit headers
│   ├── geminiService.js # @google/genai client wrapper with upstream timeouts & transient retries
│   └── app.js           # Express composition root, security headers, strict CSP, API routes
├── server.js            # Root Node.js entrypoint & module re-export
├── server.ts            # Thin TypeScript entrypoint invoking lib/app.js (tsx / Node 22+)
├── public/
│   ├── index.html       # Semantic WCAG AA 5-chapter UI (zero inline styles/scripts)
│   ├── styles.css       # Consolidated single-source-of-truth design tokens & scroll-story styles
│   ├── app.js           # Main UI controller orchestrating all 5 chapters (strict textContent)
│   └── js/
│       ├── constants.js # Presets, samples, rubric metadata, scroll chapters, deterministic backdrop data
│       ├── utils.js     # Shared clipboard/file helpers, ARIA keyboard wiring, animations, toasts
│       └── effects.js   # Scroll-story backdrop engine, cursor spotlight, ripple, scroll reveal
├── tests/
│   └── app.test.js      # Unit, HTTP integration, rate-limit, magic-byte, CSP & WCAG AA tests
├── .env.example         # Environment variable template (GEMINI_API_KEY=your_key_here)
└── .gitignore           # Excludes node_modules/, .env*, dist/, logs
```

### API Endpoints

| Method & Path | Request Body | Response | Description |
| --- | --- | --- | --- |
| `GET /api/health` | — | `{ status, model, serverKeyConfigured }` | Health check and model/key availability status (never exposes secrets). |
| `POST /api/analyze` | `{ "prompt": string }` (5–3,000 chars) | `{ overallScore, grade, ambiguityRisk, subScores, flaws, tips, rewrites }` | Structured 5-axis rubric audit, tips, and 3 clean rewrites with `( )` blanks. |
| `POST /api/compare` | `{ "originalPrompt": string, "improvedPrompt": string }` | `{ originalOutput, improvedOutput, comparisonSummary }` | Runs original and improved prompts in parallel on Gemini and compares results. |
| `POST /api/humanize` | `{ "text": string }` (5–3,000 chars) | `{ humanizedText, beforeAiPercent, beforeHumanPercent, afterAiPercent, afterHumanPercent, removedCliches }` | Rewrites robotic text into natural prose with before/after AI vs. Human % estimates. |
| `POST /api/image-to-prompt` | `{ "imageData": base64, "mimeType": "image/png"\|"image/jpeg"\|"image/webp" }` | `{ detailedPrompt, templatePrompt, breakdown, tips }` | Reverse-engineers an uploaded image into a generation prompt, template, and breakdown. |
| `POST /api/detect` | `{ "mode": "text", "text" }` or `{ "mode": "image", "imageData", "mimeType" }` | `{ mode, aiPercent, humanPercent, verdict, confidence, summary, signals, disclaimer }` | Estimates AI vs. Human stylistic or visual cues with an explicit non-forensic disclaimer. |

---

## Security

- **Server-Side SDK Execution:** `@google/genai` runs strictly on the Node.js backend. `GEMINI_API_KEY` from `.env` (or Settings > Secrets) is never exposed to the browser.
- **Strict Content Security Policy & Hardened Headers:** Enforces `Content-Security-Policy` with zero `'unsafe-inline'` or `'unsafe-eval'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cross-Origin-Resource-Policy: same-origin`, and disables `X-Powered-By`.
- **Rate Limiting, Content-Type & Timeout Guardrails:** Protects all `POST /api/*` routes with fixed-window rate limiting (`RateLimit-*` / `Retry-After` headers), strict `application/json` validation (`415`), plain-object body checks, route-scoped payload caps (`32kb` text / `8mb` image), and upstream timeout guards (`504`).
- **Image Magic-Byte Verification:** Image endpoints enforce an explicit MIME allowlist (`image/png`, `image/jpeg`, `image/webp`), block SVG uploads, validate base64 encoding, and verify binary file signatures (PNG, JPEG, WebP magic bytes) to prevent MIME spoofing.
- **XSS & Prompt Injection Defenses:** All dynamic output is rendered strictly via `textContent` and `document.createElement` across all client modules (zero `innerHTML`/`outerHTML`/`document.write`/`eval`), and user text inputs are isolated inside explicit XML delimiters (`<user_prompt>`, `<source_text>`, `<inspect_text>`).

---

## Accessibility (WCAG AA)

- **WCAG AA Contrast:** High-contrast dark ink surfaces (`#eef2fb` on `#0a0b10` / `#10131e`, >15:1 contrast), muted labels (`#94a3b8`, >6.3:1), and primary CTA buttons (`#ffffff` on deep cyan-indigo-violet `#0284c7` → `#4f46e5` → `#7c3aed`, >5:1 contrast).
- **Complete Semantic & WAI-ARIA Support:** Uses semantic `<header>`, `<nav>`, `<main>`, `<section>`, `<footer>`, explicit `<label for="...">` bindings for every text and file input, complete `role="tablist"` / `role="tab"` / `aria-controls` / `role="tabpanel"` / `aria-labelledby` wiring with keyboard navigation (`ArrowLeft`, `ArrowRight`, `Home`, `End`), `role="progressbar"` meters, `role="status" aria-live="polite"` announcements, `focusable="false"` on decorative SVGs, and `prefers-reduced-motion` support.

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

3. **Start the server**
   ```bash
   npm run dev
   # or production:
   npm start
   ```
   Open `http://localhost:3000`.

4. **Run the unit & integration test suite**
   ```bash
   npm test
   ```
