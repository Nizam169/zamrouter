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
import { AI_PROVIDERS, FREE_PROVIDERS, getProviderAlias } from "@/shared/constants/providers";
import { getPricingForModel, FREE_MODEL_NAMESPACES } from "open-sse/providers/pricing.js";
import AGENTASTIC from "open-sse/providers/registry/agentastic.js";

// Provider ids only here — never raw aliases. Alias "ag" is shared by
// Agentastic (all free) and Antigravity (not free), so treating the alias
// as all-free badged every Antigravity chip FREE. An alias counts as
// all-free only when exactly one provider in the registry uses it.
const ALL_FREE_CUSTOM = ["agentastic", "freepi"];
const ALIAS_OWNERS = new Map();
for (const p of Object.values(AI_PROVIDERS)) {
  const alias = String(p.alias || p.id).toLowerCase();
  ALIAS_OWNERS.set(alias, (ALIAS_OWNERS.get(alias) || 0) + 1);
}
function unambiguousAlias(id) {
  const alias = String(getProviderAlias(id) || "").toLowerCase();
  return alias && ALIAS_OWNERS.get(alias) === 1 ? [alias] : [];
}
const ALL_FREE_IDS = [...Object.keys(FREE_PROVIDERS), ...ALL_FREE_CUSTOM];
const ALL_FREE_PROVIDERS = new Set([
  ...ALL_FREE_IDS,
  ...ALL_FREE_IDS.flatMap(unambiguousAlias),
]);

// Chips/picker rows that only carry "ag/<model>" have no providerId to
// disambiguate Agentastic from Antigravity, so resolve those against the
// Agentastic registry catalog itself (auto-updates when models are added).
const AGENTASTIC_MODEL_IDS = new Set(
  (AGENTASTIC.models || []).flatMap((m) => [m.id, m.upstreamModelId].filter(Boolean).map((s) => String(s).toLowerCase()))
);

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
  // Ambiguous "ag" prefix: FREE only for actual Agentastic catalog models,
  // never for Antigravity models sharing the alias (ag/gemini-* etc.).
  if (providerKey === "ag" && (AGENTASTIC_MODEL_IDS.has(id.toLowerCase()) || AGENTASTIC_MODEL_IDS.has(upstreamId.toLowerCase()))) return true;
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
