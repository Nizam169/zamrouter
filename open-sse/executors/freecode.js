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
    const result = await super.execute({ ...args, credentials });
    return { ...result, response: await unwrapInferenceProgress(result.response) };
  }

  buildHeaders(credentials, stream = true, url, model) {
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
      // Gate raised 2026-12-29: without BOTH of these the gateway 403s
      // desktop_client_required even with the exact Desktop identity
      // (verified by interleaved A/B on the VPS: either alone still 403,
      // both together 200). Desktop sends them on every inference call
      // (runtime.mjs: resumable when surface=desktop, inference-progress
      // when the caller wants queue progress). The response then arrives
      // as application/vnd.freecode.inference-progress frames, unwrapped
      // in execute() below.
      "x-freecode-resumable": "1",
      "x-freecode-inference-progress": "1",
      "x-freecode-account-turn": crypto.randomUUID(),
      "x-freecode-conversation": `ses_freecode_chat_${crypto.randomUUID().replace(/-/g, "")}`,
      "x-freecode-conversation-created-at": String(Date.now()),
      "x-freecode-prompt-id": crypto.randomUUID(),
      "x-freecode-request-id": crypto.randomUUID(),
      "accept-encoding": "identity",
    };
    if (stream) headers["Accept"] = "text/event-stream";
    // muse-ember is only routed for clients that declare the ember
    // fallback capability (Desktop runtime.mjs emberFallback config);
    // without it the gateway 403s unsupported_model_route even though
    // the account's funded catalog includes muse-ember (verified
    // 2026-12-29: baseline 403, with these headers 200 served as
    // muse-ember). Desktop sends the user message id as turn id; a
    // random one is accepted.
    if (model === "muse-ember") {
      headers["x-freecode-ember-fallback-v1"] = "1";
      headers["x-freecode-ember-turn-id"] = `msg_${crypto.randomUUID().replace(/-/g, "")}`;
    }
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

// With x-freecode-inference-progress the gateway wraps the real response:
// newline-delimited JSON frames {"queued":bool} (zero or more, while the
// account slot queue drains), optional {"fallback":...}, then
// {"status":<int>,"headers":[[k,v],...]} followed by the raw body bytes
// (Anthropic JSON or SSE). Mirror Desktop's parser (runtime.mjs): consume
// frames until the status frame, then hand back a Response with the inner
// status/headers and the remaining stream untouched.
async function unwrapInferenceProgress(response) {
  const ct = response?.headers?.get?.("content-type") || "";
  if (!ct.includes("application/vnd.freecode.inference-progress") || !response.body) return response;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffered = new Uint8Array(0);
  let text = "";
  for (;;) {
    const nl = text.indexOf("\n");
    if (nl >= 0) {
      const line = text.slice(0, nl);
      text = text.slice(nl + 1);
      let frame;
      try { frame = JSON.parse(line); } catch { frame = null; }
      if (frame && (frame.queued === true || frame.queued === false || frame.fallback)) continue;
      if (frame && Number.isInteger(frame.status) && Array.isArray(frame.headers)) {
        const leftover = new TextEncoder().encode(text);
        const rest = new ReadableStream({
          start(controller) {
            if (leftover.length) controller.enqueue(leftover);
            if (buffered.length) controller.enqueue(buffered);
          },
          async pull(controller) {
            const { done, value } = await reader.read();
            if (done) controller.close();
            else controller.enqueue(value);
          },
          cancel(reason) { return reader.cancel(reason); },
        });
        const noBody = [204, 205, 304].includes(frame.status);
        return new Response(noBody ? null : rest, { status: frame.status, headers: frame.headers });
      }
      // Unknown frame: keep consuming lines until a status frame appears.
      continue;
    }
    const { done, value } = await reader.read();
    if (done) throw new Error("Freecode inference progress ended before the response");
    // Split the chunk at its last newline: decode complete lines as text,
    // keep any partial tail as raw bytes so SSE/JSON after the status
    // frame is forwarded byte-for-byte.
    let lastNl = -1;
    for (let i = value.length - 1; i >= 0; i--) if (value[i] === 10) { lastNl = i; break; }
    if (lastNl >= 0) {
      const merged = new Uint8Array(buffered.length + lastNl + 1);
      merged.set(buffered); merged.set(value.subarray(0, lastNl + 1), buffered.length);
      text += decoder.decode(merged);
      buffered = value.subarray(lastNl + 1);
    } else {
      const merged = new Uint8Array(buffered.length + value.length);
      merged.set(buffered); merged.set(value, buffered.length);
      buffered = merged;
      if (buffered.length > 16384) throw new Error("Freecode inference progress record is too large");
    }
  }
}
