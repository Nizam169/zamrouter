import { getApiKeyById, getApiKeyByKey, getApiKeyPeriodUsage, getApiKeyTotalUsage } from "@/lib/db/index.js";
import { isKeyExpired, keyLimitStatus } from "@/shared/utils/keyLimits.js";

// Shared bansos-key state for login + portal. Exhausted (limit reached),
// expired or paused keys cannot log in to the portal; inference is already
// rejected by the /v1 gate (checkKeyLimits).
export async function keyPortalState(record) {
  if (!record) return { error: "API key tidak ditemukan", status: 401 };
  if (!record.isActive) return { error: "API key ini sedang dinonaktifkan owner", status: 403 };
  if (isKeyExpired(record)) return { error: "API key ini sudah kedaluwarsa", status: 403 };
  const period = record.limit ? await getApiKeyPeriodUsage(record.key, record.limit.reset) : null;
  const limitStatus = keyLimitStatus(record, period);
  if (limitStatus?.blocked) return { error: "Token habis — API key ini sudah tidak bisa login lagi", status: 403, exhausted: true };
  const total = await getApiKeyTotalUsage(record.key);
  const limit = record.limit || null;
  const used = limit ? (limit.type === "tokens" ? period.tokens : period.cost) : total.tokens;
  return {
    record, limitStatus, total,
    quota: {
      unlimited: !limit,
      type: limit?.type || "tokens",
      limit: limit?.value ?? null,
      used,
      remaining: limit ? Math.max(0, limit.value - used) : null,
      reset: limit?.reset || "never",
    },
  };
}
export const keyPortalStateByKey = async (key) => keyPortalState(await getApiKeyByKey(key));
export const keyPortalStateById = async (id) => keyPortalState(await getApiKeyById(id));
