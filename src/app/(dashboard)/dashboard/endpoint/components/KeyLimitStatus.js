"use client";

// Read-only limit state for one API key row: a status badge (next to the name)
// and a compact usage meter + expiry line (in the row footer).
import PropTypes from "prop-types";
import { KEY_LIMIT_RESETS, KEY_LIMIT_WARN_RATIO } from "@/shared/constants/apiKeys.js";
import { formatLimitAmount } from "@/shared/utils/keyLimits.js";

const fmtDate = (iso) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const fmtFullDate = (iso) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export function KeyLimitBadge({ status }) {
  if (!status?.expired && !status?.blocked) return null;
  return (
    <span className="rounded-full bg-red-500/10 px-2 py-0.5 text-[10px] font-medium text-red-600 dark:text-red-400">
      {status.expired ? "Expired" : "Limit reached"}
    </span>
  );
}

export function KeyLimitMeter({ status }) {
  if (!status) return null;
  const { limit, used, ratio, resetsAt, expiresAt, expired } = status;
  const pct = limit ? Math.min(100, Math.round(ratio * 100)) : 0;
  const barColor = !limit ? "" : ratio >= 1 ? "bg-red-500" : ratio >= KEY_LIMIT_WARN_RATIO ? "bg-amber-500" : "bg-primary";
  const resetLabel = limit && (resetsAt ? `resets ${fmtDate(resetsAt)}` : KEY_LIMIT_RESETS.find((r) => r.value === limit.reset)?.per);

  return (
    <>
      {limit && (
        <div
          className="flex items-center gap-2 text-xs text-text-muted"
          title={`${formatLimitAmount(limit.type, used)} of ${formatLimitAmount(limit.type, limit.value)} used (${pct}%)`}
        >
          <div
            role="progressbar"
            aria-label="Usage limit"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            className="h-1.5 w-20 overflow-hidden rounded-full bg-black/5 dark:bg-white/10"
          >
            <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
          </div>
          <span className="tabular-nums">
            {formatLimitAmount(limit.type, used, { unit: false })} / {formatLimitAmount(limit.type, limit.value)}
          </span>
          <span>· {resetLabel}</span>
        </div>
      )}
      {expiresAt && (
        <span className={`text-xs ${expired ? "text-red-600 dark:text-red-400" : "text-text-muted"}`}>
          {expired ? "Expired" : "Expires"} {fmtFullDate(expiresAt)}
        </span>
      )}
    </>
  );
}

const statusShape = PropTypes.shape({
  expired: PropTypes.bool,
  blocked: PropTypes.bool,
  expiresAt: PropTypes.string,
  limit: PropTypes.shape({ type: PropTypes.string, value: PropTypes.number, reset: PropTypes.string }),
  used: PropTypes.number,
  ratio: PropTypes.number,
  resetsAt: PropTypes.string,
});
KeyLimitBadge.propTypes = { status: statusShape };
KeyLimitMeter.propTypes = { status: statusShape };

// xrouter-style Live Quota Usage block on the owner key card.
export function LiveQuotaUsage({ apiKey }) {
  const limit = apiKey.limit || null;
  const usedTokens = apiKey.usage?.tokens || 0;
  const status = apiKey.limitStatus;
  const used = status?.used ?? usedTokens;
  const pct = limit ? Math.min(100, Math.round((used / limit.value) * 100)) : 0;
  const models = apiKey.access?.restricted
    ? (apiKey.access.allow?.length ? apiKey.access.allow.join(", ") : "—")
    : "All models";
  const badge = !limit
    ? `∞ Unlimited (${formatLimitAmount("tokens", usedTokens, { unit: false })} used)`
    : status?.blocked ? "Token habis" : `${formatLimitAmount(limit.type, Math.max(0, limit.value - used), { unit: false })} sisa`;
  return (
    <div className="zam-ep3-quota w-full min-w-0 flex flex-col gap-1.5 pt-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1.5 text-text-muted">
          <span className="size-1.5 rounded-full bg-green-500" /> Live Quota Usage
        </span>
        <span className="rounded-full border border-border px-2 py-0.5 font-medium text-text-main tabular-nums">{badge}</span>
      </div>
      <div role="progressbar" aria-label="Live quota usage" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}
        className="h-1.5 w-full overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
        <div className="h-full rounded-full bg-neutral-900 dark:bg-white transition-all" style={{ width: limit ? `${pct}%` : "100%", opacity: limit ? 1 : 0.25 }} />
      </div>
      <div className="flex flex-wrap gap-1.5 text-[11px]">
        <span className="max-w-full rounded-full border border-border px-2 py-0.5 text-text-muted tabular-nums">
          Tokens: {limit ? `${formatLimitAmount(limit.type, used, { unit: false })} / ${formatLimitAmount(limit.type, limit.value, { unit: false })}` : `${formatLimitAmount("tokens", usedTokens, { unit: false })} / Unlimited`}
        </span>
        <span className="max-w-full rounded-full border border-border px-2 py-0.5 text-text-muted font-mono break-all">Models: {models}</span>
      </div>
    </div>
  );
}
LiveQuotaUsage.propTypes = { apiKey: PropTypes.object.isRequired };
