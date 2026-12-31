// Agentastic auth (reverse-engineered from official CLI 0.28.1).
// Sign-in: https://agentastic.com/signup?agent_callback=<urlencoded
// https://agentastic.com/agent-login.html?state=<43-char state>>
// &agent_challenge=<S256 PKCE challenge>&agent_flow=3
// After sign-in the callback page shows one-time code
// `agentastic:<state>:<code>`; exchange is Supabase GoTrue PKCE:
// POST https://auth.agentastic.ai/auth/v1/token?grant_type=pkce
// {auth_code, code_verifier} + apikey/Authorization anon key.
// Refresh: POST .../token?grant_type=refresh_token {refresh_token}.
// Inference: POST https://api.agentastic.ai/v1/responses (OpenAI Responses),
// Authorization: Bearer <access_token>, model agentastic:particle etc.
import { dedupRefresh } from "./tokenRefresh/dedup.js";

export const AGENTASTIC_PROVIDER = "agentastic";
export const AGENTASTIC_AUTH_BASE = "https://auth.agentastic.ai/auth/v1";
export const AGENTASTIC_API_BASE = "https://api.agentastic.ai/v1";
export const AGENTASTIC_RESPONSES_URL = `${AGENTASTIC_API_BASE}/responses`;
// Public Supabase anon key shipped in the official CLI / website.
export const AGENTASTIC_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFkYWlqdmV3cm5sbGJ2dWlsYXZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDcwMTkyMDIsImV4cCI6MjA2MjU5NTIwMn0.UZiNOfW1I8D5AIqdp6GXyouxHdVKRsehc38vr4J2ZrU";
const TIMEOUT_MS = 30_000;

export function buildAgentasticAuthorizeUrl(state, codeChallenge) {
  const callback = `https://agentastic.com/agent-login.html?state=${encodeURIComponent(state)}`;
  const url = new URL("https://agentastic.com/signup");
  url.search = new URLSearchParams({
    agent_callback: callback,
    agent_challenge: codeChallenge,
    agent_flow: "3",
  }).toString();
  return url.toString();
}

async function postToken(grantType, body) {
  const res = await fetch(`${AGENTASTIC_AUTH_BASE}/token?grant_type=${grantType}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      apikey: AGENTASTIC_ANON_KEY,
      Authorization: `Bearer ${AGENTASTIC_ANON_KEY}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export async function exchangeAgentasticCode({ code, codeVerifier }) {
  const { ok, status, data } = await postToken("pkce", {
    auth_code: code,
    code_verifier: codeVerifier,
  });
  if (!ok || !data.access_token) {
    throw new Error(`Agentastic token exchange failed (${status} ${data.error_description || data.msg || data.error || ""})`.trim());
  }
  return data;
}

export async function refreshAgentasticToken(credentials, log) {
  const refreshToken = credentials?.refreshToken;
  if (!refreshToken) return null;
  return dedupRefresh(AGENTASTIC_PROVIDER, refreshToken, async () => {
    try {
      const { ok, status, data } = await postToken("refresh_token", { refresh_token: refreshToken });
      if (ok && data.access_token) {
        return {
          accessToken: data.access_token,
          refreshToken: data.refresh_token || refreshToken,
          expiresIn: Number(data.expires_in) || 3600,
        };
      }
      if (status === 400 || status === 401) {
        log?.warn?.("TOKEN_REFRESH", "agentastic grant ended; sign in again");
        return { error: "invalid_grant" };
      }
      log?.error?.("TOKEN_REFRESH", `agentastic refresh failed (${status})`);
      return null;
    } catch (err) {
      log?.error?.("TOKEN_REFRESH", `agentastic refresh network error: ${err?.message || err}`);
      return null;
    }
  }, log);
}

export function agentasticHeaders(credentials) {
  return {
    Authorization: `Bearer ${credentials?.accessToken || ""}`,
    "x-agentastic-protocol-version": "3",
    "User-Agent": "agentastic-cli/0.28.1",
  };
}
