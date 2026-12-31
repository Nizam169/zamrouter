/**
 * ZamRouter custom-provider usage handlers.
 * Restored from the deployed v0.6.3 VPS app (these existed only in its
 * bundle, so Quota Tracker showed "Usage API not implemented" for them).
 */
import os from "node:os";
import path from "node:path";
import { riverPilotUserAgent } from "../riverPilotClient.js";

export async function getFreePiUsage(c) {
  const token = c.apiKey || c.accessToken;
  if (!token) return { message: "No FreePi token available" };
  const res = await fetch("https://api.freepi.ai/me/stats", {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`FreePi stats error: ${res.status}`);
  const e = await res.json();
  const total = e.allowance_credits || 0;
  const rem = e.remaining_credits_today ?? 0;
  const used = Math.max(0, total - rem);
  return {
    plan: "FreePi",
    quotas: {
      "Credits (today)": {
        used,
        total,
        remaining: rem,
        remainingPercentage: total ? Math.round((rem / total) * 100) : 0,
        resetAt: e.refill_at || e.reset_at || e.resets_at || null,
        unlimited: false,
        remainingCredits: rem,
        bonusCredits: Number(e.bonus_wallet_credits ?? e.bonus_credits) || 0,
      },
    },
  };
}

export async function getAdcodeUsage(c) {
  const token = c.accessToken || c.apiKey;
  if (!token) return { plan: "ADCode Free", message: "No ADCode token available" };
  const res = await fetch("https://adcode.bluethenics.com/v1/ai/tagflow/usage", {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  const e = await res.json().catch(() => ({}));
  if (res.status === 401 || res.status === 403) {
    return {
      plan: "ADCode Free",
      message:
        e?.error?.code === "verify-account"
          ? "ADCode account requires email/Google verification."
          : e?.error?.message || `ADCode auth failed (${res.status})`,
    };
  }
  if (!res.ok) {
    return { plan: "ADCode Free", message: e?.error?.message || `ADCode usage API error (${res.status})` };
  }
  const quotas = {};
  const add = (name, q) => {
    if (q && typeof q === "object") {
      const total = Number(q.limit) || 0;
      const used = Number(q.used) || 0;
      const rem = q.remaining != null ? Number(q.remaining) : Math.max(0, total - used);
      if (total > 0) {
        quotas[name] = {
          used,
          total,
          remaining: rem,
          remainingPercentage: total ? Math.round((rem / total) * 100) : 0,
          resetAt: q.resetsAt || null,
          unlimited: false,
        };
      }
    }
  };
  add("Session (5h)", e?.credits?.session);
  add("Weekly", e?.credits?.weekly);
  add("Free Tokens", e?.tokens?.free);
  const plan = e?.wallet?.promo?.name ? `ADCode Free (${e.wallet.promo.name} promo)` : "ADCode Free";
  return e?.blocked
    ? { plan, quotas, message: "Account is currently blocked by ADCode." }
    : { plan, quotas };
}

export async function getRiverPilotUsage(c) {
  const token = c.accessToken || c.apiKey;
  if (!token) {
    return { plan: "River Pilot", message: "River Pilot not connected. Sign in with Google to view the launch offer." };
  }
  try {
    const [modelsRes, offerRes] = await Promise.all([
      fetch("https://services.river.ai/river-pilot/v1/models", {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "User-Agent": await riverPilotUserAgent() },
      }),
      fetch("https://services.river.ai/river-pilot/v1/offer", {
        headers: { Accept: "application/json", "User-Agent": await riverPilotUserAgent() },
      }),
    ]);
    if (modelsRes.status === 401 || modelsRes.status === 403) {
      return { plan: "River Pilot", message: "River Pilot session expired. Reconnect to refresh it." };
    }
    const offerData = offerRes.ok ? await offerRes.json().catch(() => null) : null;
    const offer = offerData?.offer || null;
    const noNumbers = "River tidak melaporkan angka pemakaian";
    const entry = (name, emptyMessage) => ({ name, used: 0, total: 0, unlimited: true, emptyMessage });
    return {
      plan: `River Pilot — ${offer?.title || "Launch offer"}`,
      quotas: {
        "Launch offer": entry("Launch offer", offer?.model || "Kimi 3.1 Pro"),
        "Limit 5 jam": entry("Limit 5 jam", noNumbers),
        "Limit 7 hari": entry("Limit 7 hari", noNumbers),
      },
    };
  } catch (e) {
    return { plan: "River Pilot", message: `River Pilot usage check failed: ${e.message}` };
  }
}

const ANTSEED_REGISTRY_MODELS = [
  "claude-haiku-5-5", "deepseek-ai/DeepSeek-OCR", "deepseek-ai/DeepSeek-R1-0528-Qwen3-8B",
  "deepseek-v4-1-flash", "deepseek-v4-flash", "gemma-4-e4b", "glm-4-flash-250414",
  "glm-4.1v-thinking-flash", "glm-4.6v-flash", "glm-4.7-flash", "glm-4v-flash",
  "glm-5.3-flash", "glm-z1-flash", "google-gemma-4-26b-a4b-it", "google-gemma-4-31b-it",
  "gpt-oss-120b", "llama-3.1-8b", "minimax-m3-1-flash", "mistral-nemo",
  "mistral-small-3-2-24b-instruct", "nvidia-nemotron-3-5-lightning-30b-a3b",
  "PaddlePaddle/PaddleOCR-VL-1.5", "Qwen/Qwen2.5-7B-Instruct", "Qwen/Qwen3-8B",
  "Qwen/Qwen3.5-4B", "qwen3-235b-instruct", "tencent/Hunyuan-MT-7B",
  "THUDM/GLM-4-9B-0414", "THUDM/GLM-Z1-9B-0414",
];

export async function getAntSeedUsage() {
  try {
    const res = await fetch("http://127.0.0.1:8377/v1/models", {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`buyer HTTP ${res.status}`);
    const data = await res.json();
    const used = {};
    const oldest = {};
    let oldestAll = null;
    try {
      const { DatabaseSync } = await import("node:sqlite");
      const dataDir = process.env.DATA_DIR || path.join(os.homedir(), ".9router");
      const db = new DatabaseSync(path.join(dataDir, "db", "data.sqlite"), { readOnly: true });
      db.prepare(
        "select model,count(*) c,min(timestamp) mn from usageHistory where provider=? and timestamp>=? group by model",
      )
        .all("antseed", new Date(Date.now() - 864e5).toISOString())
        .forEach((x) => {
          used[x.model] = x.c;
          oldest[x.model] = x.mn;
          if (x.mn && (!oldestAll || x.mn < oldestAll)) oldestAll = x.mn;
        });
      db.close();
    } catch {
      // usage history is best-effort; allowance still reported
    }
    const byId = {};
    (data.data || []).forEach((m) => {
      byId[m.id] = m;
      (m.aliases || []).forEach((alias) => {
        byId[alias] = byId[alias] || m;
      });
    });
    const quotas = {};
    let totalAllowance = 0;
    let totalUsed = 0;
    ANTSEED_REGISTRY_MODELS.forEach((id) => {
      const model = byId[id];
      if (!model) return;
      let allow = 0;
      (model.peers || []).forEach((peer) => {
        const base = peer.freeTier && peer.freeTier.base;
        if (base && !base.stakersOnly && base.maxRequestsPerAddress) {
          allow = Math.max(allow, base.maxRequestsPerAddress);
        }
      });
      const u = used[id] || 0;
      if (allow > 0) {
        totalAllowance += allow;
        totalUsed += u;
        quotas[id] = {
          used: u,
          total: allow,
          remaining: Math.max(0, allow - u),
          remainingPercentage: Math.round((Math.max(0, allow - u) / allow) * 100),
          resetAt: new Date((oldest[id] ? Date.parse(oldest[id]) : Date.now()) + 864e5).toISOString(),
          unit: "req/24h",
          unlimited: false,
        };
      }
    });
    return {
      plan: "AntSeed Free",
      quotas: {
        "Free allowance (24h)": {
          used: totalUsed,
          total: totalAllowance,
          remaining: Math.max(0, totalAllowance - totalUsed),
          remainingPercentage: totalAllowance
            ? Math.round((Math.max(0, totalAllowance - totalUsed) / totalAllowance) * 100)
            : 0,
          resetAt: new Date((oldestAll ? Date.parse(oldestAll) : Date.now()) + 864e5).toISOString(),
          unit: "req/24h",
          unlimited: false,
        },
        ...quotas,
      },
    };
  } catch (e) {
    return { message: `AntSeed buyer unreachable: ${e.message}` };
  }
}

// Freecode daily allowance: GET /api/workspace/usage?view=today (DPoP auth).
// Desktop UI reads today.usedRatio (0..1); parse defensively since the
// internal shape is unversioned.
export async function getFreecodeUsage(c) {
  if (!c.accessToken) return { plan: "Freecode", message: "No Freecode token available" };
  const { freecodeApiGet } = await import("../freecodeAuth.js");
  const { ok, status, data } = await freecodeApiGet(c, "/api/workspace/usage?view=today");
  if (!ok) {
    if (status === 401 || status === 403) {
      return { plan: "Freecode", message: "Freecode session expired. Reconnect the provider." };
    }
    throw new Error(`Freecode usage error: ${status}`);
  }
  const usage = data?.usage || data || {};
  const today = usage.today || data?.today || {};
  const usedRatio = typeof today.usedRatio === "number" ? today.usedRatio
    : typeof today.used_ratio === "number" ? today.used_ratio : null;
  if (usedRatio === null) {
    return { plan: "Freecode", message: "Daily allowance active (no cap reported)." };
  }
  const usedPct = Math.min(100, Math.max(0, Math.round(usedRatio * 10000) / 100));
  const days = Array.isArray(usage.activity?.days) ? usage.activity.days : [];
  const tokensToday = days.reduce((sum, d) => sum + (Number(d?.tokens) || 0), 0);
  const totalTokens = Number(usage.totals?.tokens);
  const messagesToday = Number(usage.totals?.messages);
  return {
    plan: "Freecode",
    quotas: {
      "Daily allowance": {
        used: usedPct,
        total: 100,
        remainingPercentage: 100 - usedPct,
        resetAt: today.resetAt || today.resetsAt || today.reset_at || null,
        unit: "%",
        unlimited: false,
        tokensToday: days.length ? tokensToday : (Number.isFinite(totalTokens) ? totalTokens : null),
        messagesToday: Number.isFinite(messagesToday) ? messagesToday : null,
        // Freecode never reports the cap (official UI is % only), so this is
        // an estimate from used tokens / usedRatio, labelled approx in UI.
        estTotalTokens: tokensToday > 0 && usedRatio > 0 ? Math.round(tokensToday / usedRatio) : null,
        estRemainingTokens: tokensToday > 0 && usedRatio > 0
          ? Math.max(0, Math.round(tokensToday / usedRatio) - tokensToday) : null,
      },
    },
  };
}

// Agentastic free account: GET /v1/usage?days=30 reports real token/request
// counts but no cap/limit fields (guest-usage is guest-session only, 403 for
// signed-in accounts), so the row is unlimited with real usage numbers.
export async function getAgentasticUsage(c) {
  if (!c.accessToken) return { plan: "Agentastic", message: "No Agentastic token available" };
  const warning = "Particle-1 free, no daily cap (rate/concurrency limits apply). Prompts may be used for training.";
  try {
    const res = await fetch("https://api.agentastic.ai/v1/usage?days=30", {
      headers: { Authorization: `Bearer ${c.accessToken}`, Accept: "application/json" },
    });
    if (res.status === 401 || res.status === 403) {
      return { plan: "Agentastic Free", message: "Agentastic session expired. Reconnect the provider." };
    }
    if (!res.ok) return { plan: "Agentastic Free", message: warning };
    const e = await res.json().catch(() => ({}));
    const tokens = Number(e.total_tokens_used) || 0;
    const requests = Number(e.total_requests) || 0;
    const okReq = Number(e.successful_requests) || 0;
    const avg = Number(e.average_daily_requests);
    const cost = Number(e.total_cost) || 0;
    const avgCost = Number(e.average_daily_cost);
    const fmtUsd = (v) => `$${v > 0 && v < 0.01 ? v.toFixed(4) : v.toFixed(2)}`;
    const row = (extra) => ({
      total: 0,
      unlimited: true,
      showFullBar: true,
      neutralBar: true,
      emptyMessage: "\u221e Unlimited",
      ...extra,
    });
    return {
      plan: "Agentastic Free",
      message: warning,
      quotas: {
        "Requests (30d)": row({
          used: requests,
          detailLeft: `${okReq.toLocaleString()} ok`,
          detailRight: Number.isFinite(avg) ? `avg ${avg.toFixed(2)}/day` : null,
        }),
        "Tokens (30d)": row({ used: tokens }),
        "Estimated Value (30d)": row({
          used: cost,
          usedDisplay: fmtUsd(cost),
          detailLeft: "total_cost reported by Agentastic",
          detailRight: Number.isFinite(avgCost) ? `avg ${fmtUsd(avgCost)}/day` : null,
        }),
      },
    };
  } catch {
    return { plan: "Agentastic Free", message: warning };
  }
}
