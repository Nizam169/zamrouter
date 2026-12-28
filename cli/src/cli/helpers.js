// Bundled provider helpers: BitLLM node (127.0.0.1:7778), AntSeed buyer
// (127.0.0.1:8377) and AntSeed tools proxy (127.0.0.1:8378).
//
// ZamRouter's bitllm/antseed providers talk to these local helpers. On a
// fresh install they don't exist yet, so the CLI auto-starts them:
//   - BitLLM: official binary from github.com/bitllm-org/bitllm releases
//     (pinned version, SHA256 verified against the release SHA256SUMS),
//     cached under <dataDir>/helpers/. An existing ~/.local/bin/bitllm or
//     $BITLLM_BIN is used instead of downloading.
//   - AntSeed buyer: @antseed/cli from npm, lazy-installed into
//     <dataDir>/runtime (same pattern as the SQLite runtime deps).
//   - Tools proxy: bundled script next to this file, no deps.
// Helpers generate their own identity/data under <dataDir>/helpers/home-*.
// Nothing user-specific is bundled. If a port already responds, that helper
// is left alone. Failures are logged and never crash the main server.
// Disable everything with ZAMROUTER_NO_HELPERS=1 or --no-helpers.
const { spawn } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const https = require("https");
const net = require("net");
const os = require("os");
const path = require("path");

const BITLLM_VERSION = "v0.8.26";
const ANTSEED_CLI_VERSION = "0.1.291";
const MAX_RESTARTS = 3;

const children = new Set();
let stopped = false;

function log(msg) { console.log(`[helpers] ${msg}`); }
function warn(msg) { console.log(`[helpers] ⚠ ${msg}`); }

function portResponds(port, timeoutMs = 600) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: "127.0.0.1", port });
    const done = (v) => { socket.destroy(); resolve(v); };
    socket.setTimeout(timeoutMs);
    socket.on("connect", () => done(true));
    socket.on("timeout", () => done(false));
    socket.on("error", () => done(false));
  });
}

function spawnHelper(name, cmd, args, { env, logFile, restarts = 0 } = {}) {
  if (stopped) return null;
  let out = "ignore";
  try {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    out = fs.openSync(logFile, "a");
  } catch { /* log to nowhere */ }
  const child = spawn(cmd, args, {
    env: { ...process.env, ...env },
    stdio: ["ignore", out, out],
    windowsHide: true,
  });
  children.add(child);
  child.on("error", (e) => {
    children.delete(child);
    warn(`${name} failed to start: ${e.message} (provider will be unavailable; see ${logFile})`);
  });
  child.on("exit", (code) => {
    children.delete(child);
    if (stopped) return;
    if (restarts < MAX_RESTARTS) {
      const delay = 2000 * (restarts + 1);
      warn(`${name} exited (code ${code}), restarting in ${delay / 1000}s…`);
      setTimeout(() => spawnHelper(name, cmd, args, { env, logFile, restarts: restarts + 1 }), delay).unref?.();
    } else {
      warn(`${name} exited (code ${code}) and will not be restarted. Log: ${logFile}`);
    }
  });
  return child;
}

function download(url, dest, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) return reject(new Error("too many redirects"));
    https.get(url, { headers: { "user-agent": "zamrouter-helpers" } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        return resolve(download(res.headers.location, dest, redirects + 1));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
      }
      const file = fs.createWriteStream(dest);
      res.pipe(file);
      file.on("finish", () => file.close(() => resolve(dest)));
      file.on("error", reject);
    }).on("error", reject);
  });
}

function fetchText(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) return reject(new Error("too many redirects"));
    https.get(url, { headers: { "user-agent": "zamrouter-helpers" } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        return resolve(fetchText(res.headers.location, redirects + 1));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`HTTP ${res.statusCode}`)); }
      let data = "";
      res.on("data", (c) => { data += c; });
      res.on("end", () => resolve(data));
    }).on("error", reject);
  });
}

function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    fs.createReadStream(file).on("data", (c) => hash.update(c)).on("end", () => resolve(hash.digest("hex"))).on("error", reject);
  });
}

function bitllmAsset() {
  const arch = process.arch === "x64" ? "amd64" : process.arch === "arm64" ? "arm64" : null;
  if (!arch) return null;
  if (process.platform === "linux" || process.platform === "android") return `bitllm-linux-${arch}`;
  if (process.platform === "darwin" && arch === "arm64") return "bitllm-darwin-arm64";
  if (process.platform === "win32" && arch === "amd64") return "bitllm-windows-amd64.exe";
  return null;
}

async function ensureBitllmBinary(helpersDir) {
  const candidates = [
    process.env.BITLLM_BIN,
    path.join(os.homedir(), ".local", "bin", process.platform === "win32" ? "bitllm.exe" : "bitllm"),
    path.join(helpersDir, process.platform === "win32" ? "bitllm.exe" : "bitllm"),
  ].filter(Boolean);
  for (const c of candidates) {
    try { fs.accessSync(c, fs.constants.X_OK); return c; } catch { /* next */ }
  }
  const asset = bitllmAsset();
  if (!asset) throw new Error(`no BitLLM build for ${process.platform}/${process.arch}`);
  const dest = path.join(helpersDir, process.platform === "win32" ? "bitllm.exe" : "bitllm");
  const base = `https://github.com/bitllm-org/bitllm/releases/download/${BITLLM_VERSION}`;
  log(`downloading BitLLM ${BITLLM_VERSION} (${asset}, ~28 MB, one time)…`);
  const sums = await fetchText(`${base}/SHA256SUMS`);
  const expected = sums.split("\n").map((l) => l.trim().split(/\s+/)).find((p) => p[1] === asset)?.[0];
  if (!expected) throw new Error(`checksum for ${asset} not found in release SHA256SUMS`);
  const tmp = `${dest}.download`;
  await download(`${base}/${asset}`, tmp);
  const actual = await sha256File(tmp);
  if (actual !== expected.toLowerCase()) {
    try { fs.unlinkSync(tmp); } catch { /* ignore */ }
    throw new Error("BitLLM download checksum mismatch, discarded");
  }
  fs.renameSync(tmp, dest);
  if (process.platform !== "win32") fs.chmodSync(dest, 0o755);
  log("BitLLM binary verified and cached");
  return dest;
}

async function startBitllm(dataDir, helpersDir) {
  if (await portResponds(7778)) { log("BitLLM already running on 127.0.0.1:7778, leaving it alone"); return; }
  const bin = await ensureBitllmBinary(helpersDir);
  const home = path.join(helpersDir, "home-bitllm");
  fs.mkdirSync(home, { recursive: true });
  spawnHelper("bitllm", bin,
    ["--gateway", "127.0.0.1:7778", "--ipv6=false", "--upnp=false"],
    { env: { HOME: home }, logFile: path.join(helpersDir, "bitllm.log") });
  log("BitLLM node starting on 127.0.0.1:7778");
}

function antseedEntry(dataDir) {
  const candidates = [
    path.join(dataDir, "runtime", "node_modules", "@antseed", "cli", "dist", "cli", "index.js"),
    path.join(__dirname, "..", "..", "node_modules", "@antseed", "cli", "dist", "cli", "index.js"),
  ];
  return candidates.find((c) => fs.existsSync(c)) || null;
}

function npmInstallAntseed(dataDir) {
  return new Promise((resolve, reject) => {
    const runtimeDir = path.join(dataDir, "runtime");
    fs.mkdirSync(runtimeDir, { recursive: true });
    const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
    log(`installing @antseed/cli@${ANTSEED_CLI_VERSION} into runtime dir (one time)…`);
    const child = spawn(npmCmd,
      ["install", "--prefix", runtimeDir, "--no-save", "--no-audit", "--no-fund", `@antseed/cli@${ANTSEED_CLI_VERSION}`],
      { stdio: ["ignore", "pipe", "pipe"], windowsHide: true, shell: process.platform === "win32" });
    let tail = "";
    const keep = (d) => { tail = (tail + d.toString()).slice(-2000); };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    const timer = setTimeout(() => { try { child.kill("SIGKILL"); } catch { /* ignore */ } }, 5 * 60 * 1000);
    child.on("error", (e) => { clearTimeout(timer); reject(e); });
    child.on("exit", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`npm install @antseed/cli exited ${code}: ${tail.split("\n").filter(Boolean).slice(-3).join(" | ")}`));
    });
  });
}

async function startAntseed(dataDir, helpersDir) {
  if (await portResponds(8377)) {
    log("AntSeed buyer already running on 127.0.0.1:8377, leaving it alone");
  } else {
    let entry = antseedEntry(dataDir);
    if (!entry) {
      await npmInstallAntseed(dataDir);
      entry = antseedEntry(dataDir);
      if (!entry) throw new Error("@antseed/cli installed but entry point not found");
    }
    const home = path.join(helpersDir, "home-antseed");
    fs.mkdirSync(home, { recursive: true });
    spawnHelper("antseed-buyer", process.execPath, [entry, "buyer", "start", "--port", "8377"],
      { env: { HOME: home }, logFile: path.join(helpersDir, "antseed-buyer.log") });
    log("AntSeed buyer starting on 127.0.0.1:8377");
  }
  if (await portResponds(8378)) {
    log("AntSeed tools proxy already running on 127.0.0.1:8378, leaving it alone");
  } else {
    spawnHelper("antseed-tools-proxy", process.execPath, [path.join(__dirname, "antseedToolsProxy.js")],
      { env: {}, logFile: path.join(helpersDir, "antseed-tools-proxy.log") });
  }
}

// Fire-and-forget: helpers come up in the background, main server never waits.
function startHelpers(dataDir) {
  if (process.env.ZAMROUTER_NO_HELPERS === "1" || process.argv.includes("--no-helpers")) {
    log("disabled via ZAMROUTER_NO_HELPERS/--no-helpers (bitllm/antseed providers need their helpers running manually)");
    return;
  }
  stopped = false;
  const helpersDir = path.join(dataDir, "helpers");
  try { fs.mkdirSync(helpersDir, { recursive: true }); } catch { /* spawn will report */ }
  startBitllm(dataDir, helpersDir).catch((e) =>
    warn(`BitLLM helper unavailable: ${e.message}. BitLLM provider will fail until the node runs (https://bitllm.org).`));
  startAntseed(dataDir, helpersDir).catch((e) =>
    warn(`AntSeed helper unavailable: ${e.message}. AntSeed provider will fail until the buyer runs.`));
}

function stopHelpers() {
  stopped = true;
  for (const child of children) {
    try { child.kill("SIGTERM"); } catch { /* already gone */ }
  }
  children.clear();
}

module.exports = { startHelpers, stopHelpers };
