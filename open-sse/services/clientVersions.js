// Dynamic official-client versions for providers that gate inference on
// the client release (Freecode's bundled opencode engine, FreePi CLI).
// A pinned version rots when upstream raises its minimum, so resolve the
// newest published version, cache it for 6h, and fail open to the last
// known / pinned version when the source is unreachable. Never downgrade
// below the pinned fallback.
export const FREECODE_OPENCODE_PINNED = "2.6.7";
export const FREEPI_PINNED = "0.6.46";
export const FREECODE_DESKTOP_PINNED = "0.1.0-rc.2045";

const CACHE_MS = 6 * 60 * 60 * 1000;
const TIMEOUT_MS = 3000;

function parseSemver(v) {
  const m = String(v || "").match(/^(\d+)\.(\d+)\.(\d+)$/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
function maxSemver(a, b) {
  const pa = parseSemver(a), pb = parseSemver(b);
  if (!pa) return b;
  if (!pb) return a;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? a : b;
  }
  return a;
}

function parseRc(v) {
  const m = String(v || "").match(/^(\d+)\.(\d+)\.(\d+)-rc\.(\d+)$/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])] : null;
}
function maxRc(a, b) {
  const pa = parseRc(a), pb = parseRc(b);
  if (!pa) return b;
  if (!pb) return a;
  for (let i = 0; i < 4; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? a : b;
  }
  return a;
}

function makeResolver(pinned, resolve, parse = parseSemver, max = maxSemver) {
  let cached = pinned;
  let cachedAt = 0;
  let inflight = null;
  return {
    sync: () => cached,
    async get() {
      if (Date.now() - cachedAt < CACHE_MS) return cached;
      if (!inflight) {
        inflight = (async () => {
          try {
            const found = await resolve();
            if (found && parse(found)) cached = max(cached, found);
          } catch {
            // fail open to last known / pinned
          } finally {
            cachedAt = Date.now();
            inflight = null;
          }
        })();
      }
      await inflight;
      return cached;
    },
  };
}

async function fetchText(url, init = {}) {
  const res = await fetch(url, {
    ...init,
    headers: { "User-Agent": "zamrouter", ...(init.headers || {}) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return res;
}

// Freecode Desktop bundles the opencode engine; its UA version tracks
// opencode releases. GitHub /releases/latest redirects to the newest tag
// (avoids the unauthenticated API rate limit).
const freecodeOpencode = makeResolver(FREECODE_OPENCODE_PINNED, async () => {
  const res = await fetchText("https://github.com/anomalyco/opencode/releases/latest", {
    method: "HEAD",
    redirect: "manual",
  });
  const loc = res.headers.get("location") || "";
  const m = loc.match(/\/releases\/tag\/v(\d+\.\d+\.\d+)$/);
  return m ? m[1] : null;
});

// FreePi: newest version from the official changelog (can lead npm) and
// npm dist-tag latest; take the higher of the two.
const freepi = makeResolver(FREEPI_PINNED, async () => {
  const candidates = [];
  try {
    const res = await fetchText("https://freepi.ai/changelog");
    if (res.ok) {
      const text = await res.text();
      const m = text.match(/v(\d+\.\d+\.\d+)/);
      if (m) candidates.push(m[1]);
    }
  } catch {}
  try {
    const res = await fetchText("https://registry.npmjs.org/free-pi-cli/latest", {
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data?.version) candidates.push(String(data.version));
    }
  } catch {}
  return candidates.reduce((acc, v) => maxSemver(acc, v), null);
});

// Freecode Desktop identity version (x-freecode-version / FreeCode/<v> UA).
// The gateway rejects stale Desktop builds with desktop_client_required,
// so track the newest Linux build from the official APT repo index.
const freecodeDesktop = makeResolver(FREECODE_DESKTOP_PINNED, async () => {
  const res = await fetchText(
    "https://releases.freecode.sh/native/desktop-linux/dists/freecode/main/binary-amd64/Packages.gz"
  );
  if (!res.ok) return null;
  const { gunzipSync } = await import("node:zlib");
  const text = gunzipSync(Buffer.from(await res.arrayBuffer())).toString("utf8");
  const m = text.match(/^Version:\s*(\d+\.\d+\.\d+)~rc\.(\d+)/m);
  return m ? `${m[1]}-rc.${m[2]}` : null;
}, parseRc, maxRc);

export function freecodeDesktopVersionSync() {
  return freecodeDesktop.sync();
}
export async function freecodeDesktopVersion() {
  return freecodeDesktop.get();
}
export function freecodeUserAgentSync() {
  return `opencode/latest/${freecodeOpencode.sync()}/cli`;
}
export async function freecodeUserAgent() {
  return `opencode/latest/${await freecodeOpencode.get()}/cli`;
}
export function freepiClientVersionSync() {
  return freepi.sync();
}
export async function freepiClientVersion() {
  return freepi.get();
}
