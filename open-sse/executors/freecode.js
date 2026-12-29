// FreecodeExecutor — freecode.sh internal inference API (Anthropic Messages
// shape at api.freecode.sh/api/workspace/inference/v1/messages), DPoP-bound
// OAuth. buildHeaders is sync in the base pipeline, so the DPoP proof is
// pre-signed in execute() and stashed on a credentials clone.
import { DefaultExecutor } from "./default.js";
import { ensureFreecodeDesktopSession, freecodeApiHeaders, refreshFreecodeToken, FREECODE_INFERENCE_URL } from "../services/freecodeAuth.js";
import { freecodeUserAgent, freecodeUserAgentSync } from "../services/clientVersions.js";

export class FreecodeExecutor extends DefaultExecutor {
  constructor() {
    super("freecode");
  }

  async execute(args) {
    // Register this machine to the account first (Desktop does the same);
    // otherwise inference 403s with desktop_client_required.
    await ensureFreecodeDesktopSession(args.credentials, args.log);
    const userAgent = await freecodeUserAgent();
    const headers = await freecodeApiHeaders(args.credentials, "POST", FREECODE_INFERENCE_URL);
    const credentials = {
      ...args.credentials,
      providerSpecificData: {
        ...(args.credentials?.providerSpecificData || {}),
        _freecodeHeaders: headers,
        _freecodeUserAgent: userAgent,
      },
    };
    return super.execute({ ...args, credentials });
  }

  buildHeaders(credentials, stream = true) {
    const preSigned = credentials?.providerSpecificData?._freecodeHeaders || {};
    const headers = {
      "Content-Type": "application/json",
      ...(this.config.headers || {}),
      ...preSigned,
      // Inference gate (verified 2026-12-28; version gate raised 2026-12-29,
      // so the engine version is resolved dynamically with pinned fallback):
      // session): the gateway only accepts requests that look like they
      // came through Desktop's bundled opencode engine — its exact
      // User-Agent plus a `ses_freecode_chat_<hex>` conversation id.
      // With the FreeCode/<version> UA or a bare-UUID conversation id it
      // returns 403 desktop_client_required even for Desktop's own token;
      // attestation/TPM is not required. The relay forwards the engine
      // UA and session id, which is why Desktop itself passes.
      "User-Agent": credentials?.providerSpecificData?._freecodeUserAgent || freecodeUserAgentSync(),
      "x-freecode-surface": "desktop",
      "x-freecode-desktop-funded-catalog": "1",
      "x-freecode-account-turn": crypto.randomUUID(),
      "x-freecode-conversation": `ses_freecode_chat_${crypto.randomUUID().replace(/-/g, "")}`,
      "x-freecode-conversation-created-at": String(Date.now()),
      "x-freecode-prompt-id": crypto.randomUUID(),
      "x-freecode-request-id": crypto.randomUUID(),
      "accept-encoding": "identity",
    };
    if (stream) headers["Accept"] = "text/event-stream";
    return headers;
  }

  // Desktop sends thinking:{type:"disabled"} unless the model thinks; the
  // translator may add Anthropic-only fields the gateway rejects. Keep the
  // body to the observed Desktop shape.
  transformRequest(model, body, stream, credentials) {
    let transformed = super.transformRequest(model, body, stream, credentials);
    if (transformed && typeof transformed === "object" && !Array.isArray(transformed)) {
      transformed = { ...transformed };
      delete transformed.metadata;
      delete transformed.context_management;
      if (!transformed.thinking) transformed.thinking = { type: "disabled" };
      if (!transformed.max_tokens) transformed.max_tokens = 8192;
    }
    return transformed;
  }

  async refreshCredentials(credentials, log) {
    if (!credentials.refreshToken) return null;
    try {
      const result = await refreshFreecodeToken(credentials, log);
      if (result && !result.error) log?.info?.("TOKEN", "freecode refreshed");
      return result;
    } catch (error) {
      log?.error?.("TOKEN", `freecode refresh error: ${error.message}`);
      return null;
    }
  }
}
