// freecode.sh auth + API client (internal API, reverse-engineered from
// freecode Desktop 0.1.0-rc.2043; no public API exists).
//
// Auth: OAuth2 authorization-code + PKCE (Desktop's main browser sign-in;
// the device-code grant produces a CLI-type session that inference rejects
// with 403 desktop_client_required even after reconnecting with identity
// headers), client_id "freecode-cli", scope "openid profile email
// offline_access freecode:inference", resource https://api.freecode.sh,
// loopback redirect http://127.0.0.1:<port>/callback. Token calls and
// API calls are DPoP-bound (RFC 9449, ES256): Authorization: DPoP
// <accessToken> + `dpop` proof JWT with ath = SHA256(accessToken). The
// private JWK lives in the connection's providerSpecificData.dpopJwk (same
// pattern as google-ai-plan).
//
// Inference additionally requires the Desktop client identity on every
// request, otherwise the gateway returns 403 desktop_client_required:
// identity headers (version/platform/device-label), a persisted
// x-freecode-installation id, and x-freecode-machine-identity (base64url
// JSON of hashed hardware snapshot components — plain SHA-256, no
// attestation). Desktop also calls GET /api/auth/get-session with those
// headers before inference so the machine is registered to the account.
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFile, readFileSync, renameSync, writeFileSync } from "node:fs";
import { arch, cpus, homedir, hostname, networkInterfaces, platform, release, totalmem, type } from "node:os";
import { basename, dirname, join } from "node:path";
import { promisify } from "node:util";
import { generateDpopKey, isDpopPrivateJwk, randomJti, sha256Base64Url, signDpopProof } from "../utils/dpop.js";
import { dedupRefresh } from "./tokenRefresh/dedup.js";
import { freecodeDesktopVersion, freecodeDesktopVersionSync } from "./clientVersions.js";

const readFileAsync = promisify(readFile);

export const FREECODE_PROVIDER = "freecode";
export const FREECODE_AUTH_BASE = "https://auth.freecode.sh";
export const FREECODE_API_BASE = "https://api.freecode.sh";
export const FREECODE_CLIENT_ID = "freecode-cli";
export const FREECODE_SCOPE = "openid profile email offline_access freecode:inference";
export const FREECODE_INFERENCE_URL = `${FREECODE_API_BASE}/api/workspace/inference/v1/messages`;
// Desktop build the protocol was observed from; sent as client identity.
export const FREECODE_CLIENT_VERSION = "0.1.0-rc.2045";

const TIMEOUT_MS = 30_000;

// DPoP keys minted at device-code time, keyed by device_code, until polled.
// Same process serves request + poll in ZamRouter, mirroring the Desktop
// runtime's in-memory map.
const pendingKeys = new Map();

function prunePending() {
  const now = Date.now();
  for (const [k, v] of pendingKeys) if (v.expiresAt < now) pendingKeys.delete(k);
}

function clientPlatform() {
  return process.platform === "win32" ? "win32" : process.platform === "darwin" ? "darwin" : "linux";
}

export function freecodeIdentityHeaders() {
  const headers = {
    "User-Agent": `FreeCode/${freecodeDesktopVersionSync()}`,
    "x-freecode-version": freecodeDesktopVersionSync(),
    "x-freecode-platform": clientPlatform(),
    "x-freecode-architecture": process.arch,
    "x-freecode-device-label": clientPlatform() === "darwin" ? "Free Code on macOS"
      : clientPlatform() === "win32" ? "Free Code on Windows" : "Free Code on Linux",
  };
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz) headers["x-freecode-timezone"] = tz;
  } catch { /* optional */ }
  return headers;
}

// --- Desktop installation id (x-freecode-installation) --------------------
// Desktop persists {version:1, installationId:"h1_<sha256(uuid)>"} in
// ~/.config/freecode/installation.json; mirror that exactly.
let cachedInstallationId;

function installationFilePath() {
  const base = process.platform === "win32" && process.env.APPDATA
    ? process.env.APPDATA
    : join(homedir(), ".config");
  return join(base, "freecode", "installation.json");
}

export function freecodeInstallationId() {
  if (cachedInstallationId) return cachedInstallationId;
  const file = installationFilePath();
  try {
    if (existsSync(file)) {
      const parsed = JSON.parse(readFileSync(file, "utf8"));
      if (parsed?.version === 1 && /^h1_[a-f0-9]{64}$/.test(parsed.installationId || "")) {
        cachedInstallationId = parsed.installationId;
        return cachedInstallationId;
      }
    }
  } catch { /* regenerate below */ }
  cachedInstallationId = `h1_${createHash("sha256").update(randomUUID()).digest("hex")}`;
  try {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, `${JSON.stringify({ version: 1, installationId: cachedInstallationId })}\n`, { mode: 0o600 });
    renameSync(tmp, file);
  } catch { /* keep in-memory id for this process */ }
  return cachedInstallationId;
}

// --- Machine identity (x-freecode-machine-identity) -----------------------
// Replicates Desktop's snapshot hashing: canonical JSON of the hardware
// snapshot, SHA-256 base64url fingerprint + per-component hashes.
const PLACEHOLDER_UUIDS = new Set([
  "03000200040005000006000700080009",
  "00020003000400050006000700080009",
  "123456781234567890abcddeefaabbcc",
]);

function cleanValue(value) {
  const text = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  return !text || /^(unknown|none|null|default string|to be filled by o\.e\.m\.?|not specified|not applicable|n\/a|system serial number|system product name|0+)$/i.test(text)
    ? ""
    : text;
}

function cleanUuid(value) {
  const compact = value.replace(/-/g, "").toLowerCase();
  return /^([\da-f]{2})\1{15}$/.test(compact) || PLACEHOLDER_UUIDS.has(compact) ? "" : value;
}

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function hashB64Url(text) {
  return createHash("sha256").update(text).digest("base64url");
}

function componentHash(name, value) {
  if (!value || value === "{}") return undefined;
  return hashB64Url(`freecode:machine-component:v1:${name}\0${value}`);
}

async function readFirst(paths) {
  for (const path of paths) {
    try { return (await readFileAsync(path, "utf8")).trim(); } catch { /* next */ }
  }
  return "";
}

function cpuManufacturer(model) {
  return /apple/i.test(model) ? "Apple Inc." : /intel/i.test(model) ? "Intel" : /amd/i.test(model) ? "AMD" : "";
}

async function hardwareSnapshot() {
  const plat = platform();
  const cpuList = cpus();
  let machineId = "";
  let system = { manufacturer: "", model: "", serial: "", uuid: "" };
  let distro = "";
  if (plat === "linux" || plat === "android") {
    const [mid, vendor, product, serial, uuid, osRelease] = await Promise.all([
      readFirst(["/etc/machine-id", "/var/lib/dbus/machine-id"]),
      readFirst(["/sys/class/dmi/id/sys_vendor"]),
      readFirst(["/sys/class/dmi/id/product_name"]),
      readFirst(["/sys/class/dmi/id/product_serial"]),
      readFirst(["/sys/class/dmi/id/product_uuid"]),
      readFirst(["/etc/os-release"]),
    ]);
    machineId = mid;
    system = { manufacturer: vendor, model: product, serial, uuid };
    distro = (osRelease.split("\n").find((line) => line.startsWith("PRETTY_NAME="))?.slice(12) || "")
      .replace(/^['"]|['"]$/g, "");
    if (!machineId) {
      // No OS machine-id (Termux/container): fall back to a stable id
      // derived from the persisted installation id so quality stays strong
      // and the identity is stable across restarts.
      machineId = createHash("sha256").update(`zamrouter:${freecodeInstallationId()}`).digest("hex");
    }
  }
  const interfaces = networkInterfaces();
  const macAddresses = [...new Set(
    Object.values(interfaces).flat()
      .filter((entry) => entry && !entry.internal
        && typeof entry.mac === "string"
        && !/^00(?::00){5}$/.test(entry.mac)
        && /^[\da-f]{2}(?::[\da-f]{2}){5}$/i.test(entry.mac))
      .map((entry) => entry.mac.toLowerCase()),
  )].sort();
  const cpuModel = cpuList[0]?.model || "";
  const snapshot = {
    machineId: cleanValue(machineId),
    system: {
      manufacturer: cleanValue(system.manufacturer),
      model: cleanValue(system.model),
      serial: cleanValue(system.serial),
      uuid: cleanUuid(cleanValue(system.uuid)),
    },
    cpu: {
      manufacturer: cpuManufacturer(cpuModel),
      brand: cleanValue(cpuModel),
      cores: cpuList.length,
      physicalCores: cpuList.length,
    },
    os: {
      platform: plat === "android" ? "linux" : plat,
      distro: cleanValue(distro) || `${type()} ${release()}`,
      arch: arch(),
      hostname: cleanValue(hostname()),
    },
    runtime: {
      nodeVersion: process.version,
      platform: process.platform === "android" ? "linux" : process.platform,
      arch: process.arch,
      shell: basename(process.env.SHELL || process.env.ComSpec || ""),
      cpuCount: cpuList.length,
      memoryBucketGiB: Math.max(1, 2 ** Math.round(Math.log2(Math.max(1, totalmem() / 2 ** 30)))),
    },
    network: { macAddresses, interfaceCount: Object.keys(interfaces).length },
  };
  return snapshot;
}

let cachedMachineIdentity;

export async function freecodeMachineIdentityHeader() {
  if (cachedMachineIdentity) return cachedMachineIdentity;
  const t = await hardwareSnapshot();
  const quality = [t.machineId, t.system.uuid].filter(Boolean).length > 0
    ? "strong"
    : t.network.macAddresses.length > 0 ? "medium" : "weak";
  const components = Object.fromEntries(Object.entries({
    os_machine: componentHash("os_machine", t.machineId),
    hardware_uuid: componentHash("hardware_uuid", t.system.uuid),
    hardware_serial: componentHash("hardware_serial", t.system.serial),
    hostname: componentHash("hostname", t.os.hostname),
    system_shape: componentHash("system_shape", canonical({
      manufacturer: t.system.manufacturer,
      model: t.system.model,
      cpu: t.cpu,
      platform: t.os.platform,
      distro: t.os.distro,
      arch: t.os.arch,
      memoryBucketGiB: t.runtime.memoryBucketGiB,
    })),
    mac: t.network.macAddresses.slice(0, 8).map((mac) => componentHash("mac", mac)),
  }).filter(([, v]) => (Array.isArray(v) ? v.length > 0 : !!v)));
  const identity = {
    v: 1,
    f: hashB64Url(`freecode:machine-fingerprint:v1\0${canonical(t)}`),
    q: quality,
    c: components,
  };
  cachedMachineIdentity = Buffer.from(JSON.stringify(identity), "utf8").toString("base64url");
  return cachedMachineIdentity;
}

/** Full Desktop client headers sent on every freecode request. */
export async function freecodeClientHeaders() {
  await freecodeDesktopVersion().catch(() => null);
  const headers = { ...freecodeIdentityHeaders() };
  try { headers["x-freecode-installation"] = freecodeInstallationId(); } catch { /* optional */ }
  try { headers["x-freecode-machine-identity"] = await freecodeMachineIdentityHeader(); } catch { /* optional */ }
  return headers;
}

async function dpopHeaders(key, method, url, accessToken) {
  const proof = await signDpopProof({
    key,
    url,
    method,
    jti: randomJti(),
    iat: Math.floor(Date.now() / 1000),
    ...(accessToken ? { ath: await sha256Base64Url(accessToken) } : {}),
  });
  return {
    ...(accessToken ? { Authorization: `DPoP ${accessToken}` } : {}),
    dpop: proof,
  };
}

async function postToken(form, key) {
  const url = `${FREECODE_AUTH_BASE}/api/auth/oauth2/token`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
      ...(await freecodeClientHeaders()),
      ...(await dpopHeaders(key, "POST", url, null)),
    },
    body: new URLSearchParams(form),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export const FREECODE_AUTHORIZE_URL = `${FREECODE_AUTH_BASE}/api/auth/oauth2/authorize`;

/**
 * Browser authorization URL, byte-for-byte the params Desktop builds
 * (local/runtime.mjs): loopback redirect, S256 PKCE, inference scope,
 * resource = API origin.
 */
export function buildFreecodeAuthorizeUrl(redirectUri, state, codeChallenge) {
  const url = new URL(FREECODE_AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_id: FREECODE_CLIENT_ID,
    response_type: "code",
    redirect_uri: redirectUri,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    scope: FREECODE_SCOPE,
    resource: FREECODE_API_BASE,
  }).toString();
  return url.toString();
}

/**
 * Exchange an authorization code with a fresh DPoP key (Desktop mints the
 * key when building the authorize URL; the server only sees it here).
 * Registers the machine via get-session like Desktop does after sign-in.
 * Returns token payload plus _dpopJwk for mapTokens to persist.
 */
export async function exchangeFreecodeCode({ code, codeVerifier, redirectUri }) {
  const key = await generateDpopKey();
  const { ok, status, data } = await postToken({
    grant_type: "authorization_code",
    client_id: FREECODE_CLIENT_ID,
    code,
    code_verifier: codeVerifier,
    redirect_uri: redirectUri,
  }, key);
  if (!ok || !data.access_token) {
    throw new Error(
      `Freecode token exchange failed (${status} ${data.error_description || data.error || ""})`.trim(),
    );
  }
  await ensureFreecodeDesktopSession({
    accessToken: data.access_token,
    providerSpecificData: { dpopJwk: key },
  });
  return { ...data, _dpopJwk: key };
}

/** Start device-code flow. Returns dashboard-shaped device code payload. */
export async function requestFreecodeDeviceCode() {
  prunePending();
  const key = await generateDpopKey();
  const res = await fetch(`${FREECODE_AUTH_BASE}/api/auth/device/code`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...(await freecodeClientHeaders()) },
    body: JSON.stringify({
      client_id: FREECODE_CLIENT_ID,
      scope: FREECODE_SCOPE,
      resource: FREECODE_API_BASE,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.device_code) {
    throw new Error(`Freecode device code failed (${res.status} ${data.error_description || data.error || ""})`.trim());
  }
  pendingKeys.set(data.device_code, {
    key,
    expiresAt: Date.now() + (Number(data.expires_in) || 900) * 1000,
  });
  return {
    device_code: data.device_code,
    user_code: data.user_code,
    verification_uri: data.verification_uri || "https://freecode.sh/activate",
    verification_uri_complete: data.verification_uri_complete
      || `https://freecode.sh/activate?user_code=${encodeURIComponent(data.user_code || "")}`,
    expires_in: Number(data.expires_in) || 900,
    interval: Number(data.interval) || 5,
  };
}

/**
 * Poll once for the device grant. Returns { ok, data } where data carries
 * access_token on success, error=authorization_pending while waiting, and
 * _dpopJwk (the bound key) for mapTokens to persist.
 */
export async function pollFreecodeDeviceCode(deviceCode) {
  prunePending();
  const pending = pendingKeys.get(deviceCode);
  if (!pending) {
    return {
      ok: false,
      fatal: true,
      data: {
        error: "device_code_expired",
        error_description: "Freecode sign-in session expired on the server. Start the connection again.",
      },
    };
  }
  const { ok, status, data } = await postToken({
    grant_type: "urn:ietf:params:oauth:grant-type:device_code",
    device_code: deviceCode,
    client_id: FREECODE_CLIENT_ID,
  }, pending.key);
  if (ok && data.access_token) {
    pendingKeys.delete(deviceCode);
    // Desktop registers the machine to the account right after sign-in
    // (get-session with identity headers); do the same so the session is
    // recognised as a Desktop client for inference.
    await ensureFreecodeDesktopSession({
      accessToken: data.access_token,
      providerSpecificData: { dpopJwk: pending.key },
    });
    return { ok: true, data: { ...data, _dpopJwk: pending.key } };
  }
  const error = data.error || (status === 400 ? "authorization_pending" : "freecode_poll_failed");
  if (error !== "authorization_pending" && error !== "slow_down") pendingKeys.delete(deviceCode);
  return {
    ok: false,
    data: { error, error_description: data.error_description || data.message || "" },
  };
}

/** Refresh with the grant's DPoP key; refresh token rotates. */
export async function refreshFreecodeToken(credentials, log) {
  const refreshToken = credentials?.refreshToken;
  if (!refreshToken) return null;
  const psd = credentials.providerSpecificData || {};
  if (!isDpopPrivateJwk(psd.dpopJwk)) {
    log?.warn?.("TOKEN_REFRESH", "freecode: connection has no DPoP key, sign in again");
    return { error: "unrecoverable_refresh_error" };
  }
  return dedupRefresh(FREECODE_PROVIDER, refreshToken, async () => {
    try {
      const { ok, status, data } = await postToken({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: FREECODE_CLIENT_ID,
      }, psd.dpopJwk);
      if (ok && data.access_token) {
        return {
          accessToken: data.access_token,
          refreshToken: data.refresh_token || refreshToken,
          expiresIn: Number(data.expires_in) || 3600,
        };
      }
      if (data.error === "invalid_grant" || data.error === "unauthorized_client") {
        log?.warn?.("TOKEN_REFRESH", `freecode grant ended (${data.error}); sign in again`);
        return { error: "invalid_grant" };
      }
      log?.error?.("TOKEN_REFRESH", `freecode refresh failed (${status} ${data.error || ""})`);
      return null;
    } catch (err) {
      log?.error?.("TOKEN_REFRESH", `freecode refresh network error: ${err?.message || err}`);
      return null;
    }
  }, log);
}

/** Signed headers for an inference/API call with a stored connection. */
export async function freecodeApiHeaders(credentials, method, url) {
  const accessToken = credentials?.accessToken;
  const key = credentials?.providerSpecificData?.dpopJwk;
  const headers = { ...(await freecodeClientHeaders()), "x-freecode-surface": "desktop" };
  if (accessToken && isDpopPrivateJwk(key)) {
    Object.assign(headers, await dpopHeaders(key, method, url, accessToken));
  } else if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return headers;
}

// Machines (identity header) already registered to an account in this
// process, keyed by access-token hash + identity header.
const registeredSessions = new Map();

/**
 * Desktop calls GET /api/auth/get-session with the machine-identity headers
 * before inference so the machine is registered to the signed-in account;
 * without it inference returns 403 desktop_client_required. Cached per
 * token+identity; failures are non-fatal (inference still attempted).
 */
export async function ensureFreecodeDesktopSession(credentials, log) {
  const accessToken = credentials?.accessToken;
  if (!accessToken) return false;
  let identity = "";
  try { identity = await freecodeMachineIdentityHeader(); } catch { /* ignore */ }
  const cacheKey = `${hashB64Url(accessToken)}:${identity}`;
  if (registeredSessions.has(cacheKey)) return registeredSessions.get(cacheKey);
  const promise = (async () => {
    try {
      // Desktop calls get-session on the API origin, not the auth origin.
      const url = `${FREECODE_API_BASE}/api/auth/get-session`;
      const res = await fetch(url, {
        headers: { Accept: "application/json", ...(await freecodeApiHeaders(credentials, "GET", url)) },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const data = await res.json().catch(() => ({}));
      const ok = res.ok && !!data?.user?.id;
      log?.info?.("FREECODE", `get-session registration ${ok ? "ok" : `failed (${res.status})`}`);
      if (!ok) registeredSessions.delete(cacheKey);
      return ok;
    } catch (err) {
      registeredSessions.delete(cacheKey);
      log?.warn?.("FREECODE", `get-session registration error: ${err?.message || err}`);
      return false;
    }
  })();
  registeredSessions.set(cacheKey, promise);
  if (registeredSessions.size > 16) registeredSessions.delete(registeredSessions.keys().next().value);
  return promise;
}

/** GET a workspace API path with DPoP auth. Returns { ok, status, data }. */
export async function freecodeApiGet(credentials, path) {
  const url = `${FREECODE_API_BASE}${path}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json", ...(await freecodeApiHeaders(credentials, "GET", url)) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}
