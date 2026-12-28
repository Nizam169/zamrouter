// River Pilot — authorization_code + PKCE (restored from deployed VPS app)
import { riverPilotUserAgent, RIVER_PILOT_DEVICE_NAME } from "open-sse/services/riverPilotClient.js";
const riverpilot = {
  config: {
    clientId: "river-pilot",
    authorizationUrl: "https://services.river.ai/river-pilot/oauth/authorize",
    authorizeUrl: "https://services.river.ai/river-pilot/oauth/authorize",
    tokenUrl: "https://services.river.ai/river-pilot/oauth/token",
    codeChallengeMethod: "S256",
  },
  flowType: "authorization_code_pkce",
  buildAuthUrl: (config, redirectUri, state, codeChallenge) =>
    `${config.authorizationUrl}?${new URLSearchParams({
      client_id: config.clientId,
      response_type: "code",
      redirect_uri: redirectUri,
      state,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      // Official app names the device on the authorize request too (pasted
      // callback mode); without it the issued session is not bound to a
      // device and inference rejects its token as invalid_token.
      device_name: RIVER_PILOT_DEVICE_NAME,
    }).toString()}`,
  exchangeToken: async (config, code, redirectUri, codeVerifier) => {
    const res = await fetch(config.tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", "User-Agent": await riverPilotUserAgent() },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: config.clientId,
        // Stable device name: the official app sends its computer name on
        // every session-making/renewing request; refresh must match it.
        device_name: RIVER_PILOT_DEVICE_NAME,
        code,
        redirect_uri: redirectUri,
        code_verifier: codeVerifier,
      }).toString(),
    });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch {}
    if (!res.ok || !data?.access_token) {
      throw new Error("River Pilot token request failed (" + (data?.error || res.status) + "): " + (data?.error_description || text));
    }
    return data;
  },
  mapTokens: (tokens) => {
    let claims = null;
    try {
      claims = JSON.parse(Buffer.from(String(tokens.id_token || "").split(".")[1] || "", "base64url").toString("utf8"));
    } catch {}
    return {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token || null,
      expiresIn: tokens.expires_in,
      idToken: tokens.id_token || null,
      scope: tokens.scope || null,
      providerSpecificData: {
        authKind: "oauth",
        issuer: "https://services.river.ai/river-pilot",
        deviceName: RIVER_PILOT_DEVICE_NAME,
        email: claims?.email || null,
        subject: claims?.sub || null,
      },
    };
  },
};

export default riverpilot;
