import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const MODULE_PKG = path.join(ROOT_DIR, "graftcode-service", "package.json");

function findGatewayBinary() {
  const candidates = [
    process.env.GG_BIN,
    path.join(ROOT_DIR, process.platform === "win32" ? "gg.exe" : "gg"),
    "/tmp/gg-bin/bin/gg",
    "gg",
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (candidate === "gg") {
      const check = spawnSync(
        process.platform === "win32" ? "where" : "which",
        ["gg"],
        { stdio: "ignore" }
      );
      if (check.status === 0) return "gg";
    } else if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

const ggBin = findGatewayBinary();
if (!ggBin) {
  console.error(
    "Graftcode Gateway (gg) binary not found. Install it via:\n" +
      "  macOS/Linux: curl -fsSL https://grft.dev/get | sh\n" +
      "  Windows:     iwr https://grft.dev/get | iex"
  );
  process.exit(1);
}

const mode = process.argv[2] || "gateway";
const port = process.env.GRAFT_PORT || "8088";
const httpPort = process.env.GRAFT_HTTP_PORT || "8089";
const gatewayName = (process.env.GRAFT_GATEWAY_NAME || "promptdoctor-gateway").trim();
const rawKey = (process.env.GC_PROJECT_KEY || "").trim();
const hasRealKey =
  rawKey.length > 20 &&
  !rawKey.includes("your_graftcode_project_key_here") &&
  rawKey.includes(":");

const args = [
  "--runtime",
  "nodejs",
  "--modules",
  MODULE_PKG,
  "--gatewayName",
  gatewayName,
];

if (hasRealKey) {
  args.push("--projectKey", rawKey);
} else {
  console.warn(
    "[Graftcode] GC_PROJECT_KEY not configured in .env — running in temporary local mode."
  );
}

if (mode === "graftOnly" || mode === "generate") {
  args.push("--graftOnly");
} else {
  args.push("--port", String(port), "--httpPort", String(httpPort));
}

console.log(
  `[Graftcode] Launching ${path.basename(ggBin)} (${mode}) for graftcode-service/package.json` +
    (hasRealKey ? " [GC_PROJECT_KEY authenticated]" : "")
);

const child = spawn(ggBin, args, {
  cwd: ROOT_DIR,
  stdio: "inherit",
  env: process.env,
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
