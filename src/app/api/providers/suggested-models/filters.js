import openCode from "open-sse/providers/registry/opencode.js";
import { getCapabilitiesForModel, PROVIDER_CAPABILITIES } from "open-sse/providers/capabilities.js";
import { normalizeNousFreeModels } from "open-sse/services/nous.js";

// Free OpenCode models that don't use the "-free" id suffix
const KNOWN_FREE_OPENCODE_MODELS = ["big-pickle"];

// Upstream returns "Model is unavailable" for this id (2026-09-02) — re-enable when fixed
const DEAD_FREE_OPENCODE_MODELS = new Set(["deepseek-v4-flash-free"]);

function isOpenCodeFreeId(id) {
  return typeof id === "string" && (id.endsWith("-free") || KNOWN_FREE_OPENCODE_MODELS.includes(id)) && !DEAD_FREE_OPENCODE_MODELS.has(id);
}

// Verified provider limits take precedence over live and saved catalog values.
export function openCodeFreeLimits(id, model) {
  const verified = PROVIDER_CAPABILITIES[openCode.id]?.[id];
  const contextWindow = verified?.contextWindow ?? model?.contextLength ?? model?.capabilities?.contextWindow ?? model?.limit?.context;
  const maxOutput = verified?.maxOutput ?? model?.maxOutputTokens ?? model?.capabilities?.maxOutput ?? model?.limit?.output;
  return {
    ...(Number.isSafeInteger(contextWindow) && contextWindow > 0 && { contextWindow }),
    ...(Number.isSafeInteger(maxOutput) && maxOutput > 0 && { maxOutput }),
  };
}

// Live free signal carried by a discovery row, whichever shape the
// provider uses. Explicit paid state wins; unknown stays undefined so
// registry/category signals still apply.
export function liveIsFree(m) {
  if (!m || typeof m !== "object") return undefined;
  if (typeof m.isFree === "boolean") return m.isFree;
  if (m.state === "not_free" || m.accessible === false) return false;
  if (m.access_tier === "free" || m.tier === "free") return true;
  const pricing = m.pricing || m.price;
  if (pricing && typeof pricing === "object") {
    const vals = ["input", "output", "prompt", "completion"].filter((f) => pricing[f] !== undefined && pricing[f] !== "");
    if (vals.length && vals.every((f) => Number(pricing[f]) === 0)) return true;
    if (vals.some((f) => Number(pricing[f]) > 0)) return false;
  }
  return undefined;
}

export const FILTERS = {
  // Full OpenAI-style catalog (antseed local node, public gateways):
  // every listed model, with its live free/paid signal attached.
  "openai": (models) =>
    (Array.isArray(models) ? models : [])
      .filter((m) => typeof m?.id === "string" && m.id.trim() !== "")
      .map((m) => ({
        id: m.id,
        name: m.name || m.id,
        contextLength: m.context_length ?? m.contextLength ?? undefined,
        ...(liveIsFree(m) !== undefined ? { isFree: liveIsFree(m) } : {}),
      })),
  "openrouter-free": (models) =>
    models
      .filter(
        (m) =>
          m.pricing?.prompt === "0" &&
          m.pricing?.completion === "0" &&
          m.context_length >= 200000
      )
      .map((m) => ({ id: m.id, name: m.name, contextLength: m.context_length }))
      .sort((a, b) => b.contextLength - a.contextLength),

  "opencode-free": (models) =>
    models
      .filter((m) => isOpenCodeFreeId(m?.id))
      .map((m) => ({ id: m.id, name: m.id })),

  // Go subscription catalogue — every /models id is selectable; the endpoint lane
  // per model is resolved by the family regex (see open-sse/providers/models/helpers.js)
  "opencode-go": (models) =>
    (Array.isArray(models) ? models : [])
      .filter((m) => typeof m?.id === "string")
      .map((m) => ({ id: m.id, name: m.id })),

  // models.dev returns a large catalog; keep only mimo models
  "mimo-free": (models) =>
    (Array.isArray(models) ? models : [])
      .filter((m) => m.id?.startsWith("mimo") || m.name?.toLowerCase().includes("mimo"))
      .map((m) => ({ id: m.id, name: m.name || m.id })),

  // MiniMax Code (mcode) live catalog: {providers:[{providerId:"minimax",
  // config:{models:{<id>:{name, limit, modalities, thinking_config}}}}]} —
  // arrives wrapped in a single-element array (see route normalization).
  "minimax-code": (raw) => {
    const env = Array.isArray(raw) ? raw[0] : raw;
    const p = (Array.isArray(env?.providers) ? env.providers : []).find((x) => x?.providerId === "minimax");
    const ms = p?.config?.models;
    if (!ms || typeof ms !== "object") return [];
    return Object.entries(ms)
      .filter(([id, m]) => typeof id === "string" && id.trim() !== "" && m && typeof m === "object")
      .map(([id, m]) => ({ id, name: m?.name || id, contextLength: Number(m?.limit?.context) || undefined }))
      .sort((a, b) => (b.contextLength || 0) - (a.contextLength || 0));
  },

  "airforce-free": (models) =>
    (Array.isArray(models) ? models : [])
      .filter((m) => (m.tier === "free" || m.id?.endsWith(":free")) && m.supports_chat === true && (!m.media_type || m.media_type === "chat" || m.media_type === "text"))
      .map((m) => ({ id: m.id, name: m.name || m.id, contextLength: m.context_length }))
      .sort((a, b) => String(a.id).localeCompare(String(b.id))),

  "nous-free": normalizeNousFreeModels,

  // BitLLM node catalog: peers flip between free and paid, reported per
  // model as state. "not_free" is paid-only — carry it as an explicit
  // isFree:false so the FREE badge drops on its own; anything else the
  // node lists is answering free peers.
  "bitllm": (models) =>
    (Array.isArray(models) ? models : [])
      .filter((m) => typeof m?.id === "string" && m.id.trim() !== "")
      .map((m) => ({
        id: m.id,
        name: m.name || m.id,
        contextLength: m.context_length ?? m.contextLength ?? undefined,
        isFree: liveIsFree(m) ?? true,
      })),
};

const OPENCODE_CACHE_TTL_MS = 5 * 60 * 1000;
const OPENCODE_ERROR_TTL_MS = 30 * 1000;
const OPENCODE_FETCH_TIMEOUT_MS = 4000;
let opencodeModelsCache = { result: null, expiresAt: 0 };
let opencodeModelsInflight = null;

export function resetOpencodeModelsCache() {
  opencodeModelsCache = { result: null, expiresAt: 0 };
  opencodeModelsInflight = null;
}

export async function fetchOpencodeLiveModels() {
  const now = Date.now();
  if (opencodeModelsCache.expiresAt > now) {
    return opencodeModelsCache.result;
  }
  if (opencodeModelsInflight) return opencodeModelsInflight;

  opencodeModelsInflight = (async () => {
    try {
      const res = await fetch(openCode.modelsFetcher.url, {
        headers: openCode.transport.headers,
        cache: "no-store",
        signal: AbortSignal.timeout(OPENCODE_FETCH_TIMEOUT_MS),
      });
      if (!res.ok) {
        opencodeModelsCache = { result: opencodeModelsCache.result, expiresAt: Date.now() + OPENCODE_ERROR_TTL_MS };
        return opencodeModelsCache.result;
      }
      const data = await res.json();
      const raw = Array.isArray(data?.models) ? data.models : Array.isArray(data?.data) ? data.data : [];
      const models = raw
        .filter((m) => isOpenCodeFreeId(m?.id || m?.name))
        .map((m) => {
          const id = m.id || m.name;
          const caps = { ...getCapabilitiesForModel(openCode.id, id), ...openCodeFreeLimits(id, m) };
          if (m.capabilities?.reasoning?.supported) caps.reasoning = true;
          if (m.capabilities?.tools?.supported) caps.tools = true;
          return { id, name: typeof m.name === "string" ? m.name : id, capabilities: caps };
        });
      const result = models.length ? { models } : null;
      opencodeModelsCache = { result, expiresAt: Date.now() + OPENCODE_CACHE_TTL_MS };
      return result;
    } catch (error) {
      console.warn("[models] OpenCode catalog unavailable", error?.name);
      opencodeModelsCache = { result: opencodeModelsCache.result, expiresAt: Date.now() + OPENCODE_ERROR_TTL_MS };
      return opencodeModelsCache.result;
    } finally {
      opencodeModelsInflight = null;
    }
  })();

  return opencodeModelsInflight;
}
