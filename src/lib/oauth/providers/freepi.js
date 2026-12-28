// FreePi — GitHub device flow via api.freepi.ai (restored from deployed VPS app)
const freepi = {
  config: {},
  flowType: "device_code",
  requestDeviceCode: async () => {
    const res = await fetch("https://api.freepi.ai/auth/github/device", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ poll_secret: true }),
    });
    if (!res.ok) throw new Error("FreePi device code request failed: " + res.status);
    const data = await res.json();
    await fetch("https://api.freepi.ai/auth/consent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: data.session_id, consent_version: "4" }),
    }).catch(() => {});
    return {
      device_code: data.session_id + "|" + (data.poll_secret || ""),
      user_code: data.user_code,
      verification_uri: data.verification_uri || "https://github.com/login/device",
      verification_uri_complete: data.verification_uri_complete || data.verification_uri || "https://github.com/login/device",
      expires_in: data.expires_in || 900,
      interval: data.interval || 5,
    };
  },
  pollToken: async (config, deviceCode) => {
    const [sessionId, pollSecret] = String(deviceCode).split("|");
    const res = await fetch("https://api.freepi.ai/auth/token", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ session_id: sessionId, ...(pollSecret ? { poll_secret: pollSecret } : {}) }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.token) return { ok: true, data: { access_token: data.token, token: data.token } };
    if (res.ok || data.status === "pending") return { ok: false, data: { error: "authorization_pending" } };
    return { ok: false, data: { error: data.code || data.error || "freepi_poll_failed", error_description: data.message || "" } };
  },
  postExchange: async (tokens) => {
    try {
      const res = await fetch("https://api.freepi.ai/me/stats", {
        headers: { Authorization: "Bearer " + tokens.token, Accept: "application/json" },
      });
      if (res.ok) return { stats: await res.json() };
    } catch {}
    return { stats: null };
  },
  mapTokens: (tokens, extra) => ({
    apiKey: tokens.token,
    accessToken: tokens.token,
    defaultModel: "particle",
    name: extra?.stats?.handle ? "FreePi " + extra.stats.handle : "FreePi GitHub",
  }),
};

export default freepi;
