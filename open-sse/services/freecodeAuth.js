// freecode.sh auth + API client (internal API, reverse-engineered from
// freecode Desktop 0.1.0-rc.2043; no public API exists).
//
// Auth: OAuth2 device-code grant, client_id "freecode-cli", scope
// "openid profile email offline_access freecode:inference", resource
// https://api.freecode.sh. Token calls and API calls are DPoP-bound
// (RFC 9449, ES256): Authorization: DPoP <accessToken> + `dpop` proof JWT
// with ath = SHA256(accessToken). The private JWK lives in the connection's
// providerSpecificData.dpopJwk (same pattern as google-ai-plan).
import { generateDpopKey, isDpopPrivateJwk, randomJti, sha256Base64Url, signDpopProof } from "../utils/dpop.js";
import { dedupRefresh } from "./tokenRefresh/dedup.js";

export const FREECODE_PROVIDER = "freecode";
export const FREECODE_AUTH_BASE = "https://auth.freecode.sh";
export const FREECODE_API_BASE = "https://api.freecode.sh";
export const FREECODE_CLIENT_ID = "freecode-cli";
export const FREECODE_SCOPE = "openid profile email offline_access freecode:inference";
export const FREECODE_INFERENCE_URL = `${FREECODE_API_BASE}/api/workspace/inference/v1/messages`;
// Desktop build the protocol was observed from; sent as client identity.
export const FREECODE_CLIENT_VERSION = "0.1.0-rc.2043";

const TIMEOUT_MS = 30_000;

// DPoP keys minted at device-code time, keyed by device_code, until polled.
// Same process serves request + poll in ZamRouter, mirroring the Desktop
// runtime's in-memory map.
const pendingKeys = new Map();

function prunePending() {
  const now = Date.now();
  for (const [k, v] of pendingKeys) if (v.expiresAt < now) pendingKeys.delete(k);
}

export function freecodeIdentityHeaders() {
  const platform = process.platform === "win32" ? "win32" : process.platform === "darwin" ? "darwin" : "linux";
  let timezone = "";
  try { timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { /* ignore */ }
  return {
    "User-Agent": `FreeCode/${FREECODE_CLIENT_VERSION}`,
    "x-freecode-version": FREECODE_CLIENT_VERSION,
    "x-freecode-platform": platform,
    "x-freecode-architecture": process.arch,
    ...(timezone ? { "x-freecode-timezone": timezone } : {}),
  };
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
      ...freecodeIdentityHeaders(),
      ...(await dpopHeaders(key, "POST", url, null)),
    },
    body: new URLSearchParams(form),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

/** Start device-code flow. Returns dashboard-shaped device code payload. */
export async function requestFreecodeDeviceCode() {
  prunePending();
  const key = await generateDpopKey();
  const res = await fetch(`${FREECODE_AUTH_BASE}/api/auth/device/code`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...freecodeIdentityHeaders() },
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
  const headers = { ...freecodeIdentityHeaders(), "x-freecode-surface": "desktop" };
  if (accessToken && isDpopPrivateJwk(key)) {
    Object.assign(headers, await dpopHeaders(key, method, url, accessToken));
  } else if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return headers;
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
