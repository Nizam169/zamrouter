// ADCode Tagflow — GitHub device flow exchanged via Firebase (restored from deployed VPS app)
const GITHUB_CLIENT_ID = "Ov23lienZUTAiNKAM0UV";

export function adcodeFirebaseKey() {
  return (
    process.env.ADCODE_FB_KEY ||
    process.env.ADCODE_FIREBASE_API_KEY ||
    Buffer.from("QUl6YVN5QVRaelg1RncySGpSMzRWeEIzVVFXVG1sanByQTV1WHFF", "base64").toString("utf8")
  );
}

const adcode = {
  config: {},
  flowType: "device_code",
  requestDeviceCode: async () => {
    const res = await fetch("https://github.com/login/device/code", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: GITHUB_CLIENT_ID, scope: "read:user user:email" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.device_code) {
      throw new Error(data.error_description || data.error || "Failed to start GitHub Device Flow (" + res.status + ")");
    }
    return {
      device_code: data.device_code,
      user_code: data.user_code,
      verification_uri: data.verification_uri || "https://github.com/login/device",
      verification_uri_complete: data.verification_uri_complete || data.verification_uri || "https://github.com/login/device",
      expires_in: data.expires_in || 900,
      interval: data.interval || 5,
    };
  },
  pollToken: async (config, deviceCode) => {
    const ghRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: GITHUB_CLIENT_ID,
        device_code: deviceCode,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      }),
    });
    const gh = await ghRes.json().catch(() => ({}));
    if (!ghRes.ok) return { ok: false, data: { error: "github_poll_failed", error_description: "GitHub token poll failed (" + ghRes.status + ")" } };
    if (gh.error) return { ok: false, data: { error: gh.error, error_description: gh.error_description || "" } };
    if (!gh.access_token) return { ok: false, data: { error: "authorization_pending" } };

    const fbRes = await fetch(
      "https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=" + encodeURIComponent(adcodeFirebaseKey()),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postBody: "access_token=" + encodeURIComponent(gh.access_token) + "&providerId=github.com",
          requestUri: "http://localhost",
          returnIdpCredential: true,
          returnSecureToken: true,
        }),
      }
    );
    const fb = await fbRes.json().catch(() => ({}));
    if (!fbRes.ok || fb.errorMessage || fb.needConfirmation || !fb.refreshToken || !fb.idToken) {
      return {
        ok: false,
        data: {
          error: "adcode_exchange_failed",
          error_description:
            "ADCode Firebase GitHub exchange failed: " +
            (fb.error?.message || fb.errorMessage || (fb.needConfirmation ? "NEED_CONFIRMATION" : "HTTP_" + fbRes.status)),
        },
      };
    }
    return {
      ok: true,
      data: {
        access_token: fb.idToken,
        refresh_token: fb.refreshToken,
        expires_in: Number(fb.expiresIn || 3600),
        _email: fb.email || "",
        _localId: fb.localId || "",
      },
    };
  },
  postExchange: async (tokens) => {
    const res = await fetch("https://adcode.bluethenics.com/v1/ai/tagflow/usage", {
      headers: { Authorization: "Bearer " + tokens.access_token, Accept: "application/json" },
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 403 && data?.error?.code === "verify-account") {
      throw new Error("ADCode account is not verified yet. Please verify your email first.");
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error(data?.error?.message || "ADCode token rejected by upstream.");
    }
    return { usage: res.ok ? data : null };
  },
  mapTokens: (tokens) => ({
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresIn: tokens.expires_in,
    email: tokens._email || null,
    defaultModel: "tagflow-code-flash-1",
    name: tokens._email ? "ADCode (" + tokens._email + ")" : "ADCode Tagflow",
    providerSpecificData: {
      refreshToken: tokens.refresh_token,
      idToken: tokens.access_token,
      localId: tokens._localId || "",
      email: tokens._email || "",
      method: "github_device",
      connectedAt: new Date().toISOString(),
    },
  }),
};

export default adcode;
