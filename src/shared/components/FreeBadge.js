// FREE pill, version A (soft green) — small accent on the B/W theme,
// readable in dark and light. Detection lives in @/shared/utils/freeModel.
export default function FreeBadge({ className = "" }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full border border-green-500/40 bg-green-500/10 px-1.5 py-px text-[9px] font-bold leading-tight tracking-wide text-green-700 dark:text-green-400 ${className}`}>
      FREE
    </span>
  );
}
