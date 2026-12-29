"use client";
import { useEffect, useState } from "react";

const fmt = (n) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(Number(n) || 0);
const ago = (ts) => {
  const s = Math.max(0, Math.floor((Date.now() - new Date(ts).getTime()) / 1000));
  if (s < 60) return `${s} dtk lalu`;
  if (s < 3600) return `${Math.floor(s / 60)} mnt lalu`;
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`;
  return `${Math.floor(s / 86400)} hari lalu`;
};

export default function KeyPortalPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const copyModel = async (m) => {
    try { await navigator.clipboard.writeText(m); }
    catch {
      const ta = document.createElement("textarea");
      ta.value = m; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch {}
      ta.remove();
    }
    setCopied(m);
    setTimeout(() => setCopied((c) => (c === m ? "" : c)), 1600);
  };
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/key-portal", { cache: "no-store" });
        const d = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!res.ok) { setError(d.error || "Sesi berakhir"); return; }
        setData(d); setError("");
      } catch { if (alive) setError("Gagal memuat data"); }
    };
    load();
    const id = setInterval(load, 3000);
    return () => { alive = false; clearInterval(id); };
  }, []);
  const logout = async () => { await fetch("/api/auth/key-logout", { method: "POST" }); window.location.assign("/login"); };

  if (error && !data) return (
    <div className="min-h-dvh flex items-center justify-center bg-bg p-4">
      <div className="text-center max-w-sm">
        <img src="/logo.png" alt="ZamRouter" width={72} height={72} className="mx-auto mb-4 rounded-[20px] bg-white object-cover" />
        <p className="text-text-main font-semibold mb-2">{error}</p>
        <button onClick={() => window.location.assign("/login")} className="mt-2 rounded-full bg-text-main text-bg px-5 py-2 text-sm font-semibold">Kembali ke Login</button>
      </div>
    </div>
  );
  if (!data) return <div className="min-h-dvh flex items-center justify-center bg-bg"><p className="text-text-muted">Loading...</p></div>;

  const q = data.quota;
  const ratio = q.unlimited ? 1 : Math.max(0, Math.min(1, q.remaining / q.limit));
  const R = 84, C = 2 * Math.PI * R;
  return (
    <div className="min-h-dvh bg-bg p-4 pb-10">
      <div className="mx-auto w-full max-w-md flex flex-col gap-4">
        <div className="flex items-center gap-3 pt-2">
          <img src="/logo.png" alt="ZamRouter" width={40} height={40} className="rounded-xl bg-white object-cover" />
          <div className="flex-1 min-w-0">
            <p className="font-bold text-text-main leading-tight">ZamRouter</p>
            <p className="text-xs text-text-muted truncate">{data.name} · read-only</p>
          </div>
          <span className="flex items-center gap-1.5 text-xs font-semibold text-text-main border border-border rounded-full px-3 py-1">
            <span className="size-2 rounded-full bg-green-500 animate-pulse" /> Live
          </span>
          <button onClick={logout} className="text-xs text-text-muted hover:text-text-main">Keluar</button>
        </div>

        <div className="rounded-3xl border border-border bg-surface p-6 flex flex-col items-center">
          <div className="relative" style={{ width: 200, height: 200 }}>
            <svg width="200" height="200" className="-rotate-90">
              <circle cx="100" cy="100" r={R} fill="none" strokeWidth="12" className="stroke-black/10 dark:stroke-white/10" />
              <circle cx="100" cy="100" r={R} fill="none" strokeWidth="12" strokeLinecap="round"
                className="stroke-neutral-900 dark:stroke-white transition-all duration-700"
                strokeDasharray={C} strokeDashoffset={C * (1 - ratio)} />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-4xl font-extrabold text-text-main tabular-nums">{q.unlimited ? "∞" : fmt(q.remaining)}</span>
              <span className="text-xs text-text-muted">{q.unlimited ? "Unlimited" : "sisa token"}</span>
            </div>
          </div>
          <p className="mt-4 text-sm text-text-muted tabular-nums">
            terpakai <b className="text-text-main">{fmt(q.used)}</b>{q.unlimited ? " token" : <> dari <b className="text-text-main">{fmt(q.limit)}</b> token</>}
          </p>
          {!q.unlimited && (
            <div className="mt-3 h-2 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
              <div className="h-full bg-neutral-900 dark:bg-white rounded-full transition-all duration-700" style={{ width: `${Math.min(100, (q.used / q.limit) * 100)}%` }} />
            </div>
          )}
        </div>

        <div>
          <h2 className="font-bold text-text-main mb-2">Model yang boleh dipakai</h2>
          <div className="rounded-3xl border border-border bg-surface divide-y divide-border overflow-hidden">
            {(data.models?.length ? data.models : ["Semua model"]).map((m) => (
              <div key={m} className="flex items-center gap-3 px-4 py-3">
                <span className="font-mono text-sm text-text-main flex-1 min-w-0 break-all">{m}</span>
                <span className="flex items-center gap-1.5 text-xs text-text-muted shrink-0"><span className="size-2 rounded-full bg-green-500" />Aktif</span>
                {data.models?.length > 0 && (
                  <button type="button" onClick={() => copyModel(m)} aria-label={`Salin model ${m}`} title="Salin model"
                    className="shrink-0 grid place-items-center size-9 rounded-full border border-border text-text-muted hover:text-text-main active:scale-95 transition">
                    {copied === m ? (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
                    ) : (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>
                    )}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div>
          <h2 className="font-bold text-text-main mb-2">Live Stream</h2>
          <div className="rounded-3xl border border-border bg-surface divide-y divide-border overflow-hidden">
            {data.recent.length === 0 && <p className="px-4 py-6 text-sm text-text-muted text-center">Belum ada request</p>}
            {data.recent.map((r, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3">
                <span className={`size-2 rounded-full shrink-0 ${r.status === "error" ? "bg-red-500" : "bg-green-500"}`} />
                <div className="flex-1 min-w-0">
                  <p className="font-mono text-sm text-text-main truncate">{r.model}</p>
                  <p className="text-xs text-text-muted tabular-nums">↓ {fmt(r.promptTokens)} ↑ {fmt(r.completionTokens)}</p>
                </div>
                <span className="text-xs text-text-muted shrink-0">{ago(r.timestamp)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
