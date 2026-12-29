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
export function LiveQuotaUsage({ apiKey, onEditModels }) {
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
  const tokensLabel = `Tokens: ${limit ? `${formatLimitAmount(limit.type, used, { unit: false })} / ${formatLimitAmount(limit.type, limit.value, { unit: false })}` : `${formatLimitAmount("tokens", usedTokens, { unit: false })} / Unlimited`}`;
  const createdLabel = apiKey.createdAt
    ? `Created ${new Date(apiKey.createdAt).toLocaleDateString()}`
    : null;
  return (
    <div className="zam-ep3-quota">
      <div className="zam-ep3-quota-head">
        <span className="zam-ep3-quota-label">
          <span className="size-1.5 shrink-0 rounded-full bg-green-500" /> Live Quota Usage
        </span>
        <span className="zam-ep3-quota-badge">{badge}</span>
      </div>
      <div role="progressbar" aria-label="Live quota usage" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}
        className="h-1.5 w-full overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
        <div className="h-full rounded-full bg-neutral-900 dark:bg-white transition-all" style={{ width: limit ? `${pct}%` : "100%", opacity: limit ? 1 : 0.25 }} />
      </div>
      <div className="zam-ep3-quota-chips">
        <span className="zam-ep3-quota-chip" title={tokensLabel}>{tokensLabel}</span>
        {createdLabel && <span className="zam-ep3-quota-chip" title={createdLabel}>{createdLabel}</span>}
        {onEditModels ? (
          <button type="button" onClick={onEditModels} title={`Models: ${models}`}
            className="zam-ep3-quota-chip zam-ep3-quota-chip--wide zam-ep3-quota-chip--btn">
            Models: {models}
          </button>
        ) : (
          <span className="zam-ep3-quota-chip zam-ep3-quota-chip--wide" title={`Models: ${models}`}>Models: {models}</span>
        )}
      </div>
    </div>
  );
}
LiveQuotaUsage.propTypes = { apiKey: PropTypes.object.isRequired, onEditModels: PropTypes.func };
