// Dynamic FREE-model detection for the dashboard badge. One helper, every
// provider: a model that becomes free (new discovery row, :free variant,
// pricing drop to $0) gets the badge automatically, and loses it when the
// signals go away. No per-model list to maintain.
//
// Signals, any one is enough:
//   1. explicit flag from registry/discovery (model.isFree === true;
//      an explicit false from upstream wins over every other signal)
//   2. zero pricing carried on the model row (discovery pricing) or in the
//      pricing table (provider override / free namespace bills $0)
//   3. free marker in the id/name/upstream id as a whole token:
//      ":free", "-free", "/free", "code-free", "(free)", "Free (…)"
//   4. provider whose whole catalog is free: every registry category
//      "free" provider (auto-includes future ones) plus the ZamRouter
//      custom free providers that sit in the oauth category.
import { FREE_PROVIDERS, getProviderAlias } from "@/shared/constants/providers";
import { getPricingForModel, FREE_MODEL_NAMESPACES } from "open-sse/providers/pricing.js";

const ALL_FREE_CUSTOM = ["agentastic", "ag", "freepi", "fp"];
const ALL_FREE_PROVIDERS = new Set([
  ...Object.keys(FREE_PROVIDERS),
  ...Object.keys(FREE_PROVIDERS).map((id) => getProviderAlias(id)),
  ...ALL_FREE_CUSTOM,
  ...ALL_FREE_CUSTOM.map((id) => getProviderAlias(id)),
]);

const FREE_TOKEN = /(^|[/:\-_(\s])free($|[/:\-_)\s])/i;

function zeroPricing(pricing) {
  if (!pricing || typeof pricing !== "object") return false;
  const fields = ["input", "output", "prompt", "completion", "cached", "reasoning"];
  const present = fields.filter((f) => pricing[f] !== undefined && pricing[f] !== null && pricing[f] !== "");
  if (!present.length) return false;
  // Discovery rows carry string prices ("0", "0.0000001"); require the two
  // main directions present-ish and every reported field at exactly $0.
  const main = ["input", "output", "prompt", "completion"].filter((f) => present.includes(f));
  if (!main.length) return false;
  return present.every((f) => Number(pricing[f]) === 0);
}

export function isFreeModel(provider, model) {
  if (!model) return false;
  const m = typeof model === "string" ? { id: model } : model;
  if (m.isFree === false) return false;
  if (m.isFree === true) return true;

  const providerKey = String(provider || "").toLowerCase();
  if (providerKey && ALL_FREE_PROVIDERS.has(providerKey)) return true;

  const id = String(m.id || "");
  const upstreamId = String(m.upstreamModelId || "");
  if (FREE_MODEL_NAMESPACES.some((ns) => id.toLowerCase().startsWith(ns) || upstreamId.toLowerCase().startsWith(ns))) return true;
  if (FREE_TOKEN.test(id) || FREE_TOKEN.test(upstreamId) || FREE_TOKEN.test(String(m.name || ""))) return true;

  if (zeroPricing(m.pricing) || zeroPricing(m.price)) return true;
  const table = getPricingForModel(providerKey, upstreamId || id);
  if (table && table.input === 0 && table.output === 0) return true;

  return false;
}

// "ag/particle" -> { provider: "ag", model: { id: "particle" } } for
// entry strings (Allowed Models chips). Model ids may contain slashes.
export function isFreeModelValue(value) {
  const s = String(value || "");
  const slash = s.indexOf("/");
  if (slash <= 0) return false;
  return isFreeModel(s.slice(0, slash), { id: s.slice(slash + 1) });
}
