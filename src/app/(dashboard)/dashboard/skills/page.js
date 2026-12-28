"use client";

import { Card, Badge } from "@/shared/components";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import {
  SKILLS,
  SKILLS_REPO_URL,
  getSkillRawUrl,
  getSkillBlobUrl,
} from "@/shared/constants/skills";

function CopyButton({ value, label = "Copy link" }) {
  const { copied, copy } = useCopyToClipboard(2000);
  return (
    <button
      type="button"
      onClick={() => copy(value)}
      aria-label={`${label}: ${value}`}
      className="zam-sk-copy px-2.5 py-1.5 rounded-full border border-border bg-surface-2 text-text-main text-[11px] font-medium hover:bg-surface-3 transition-colors cursor-pointer shrink-0 inline-flex items-center gap-1"
      title={value}
    >
      <span aria-hidden="true" className="material-symbols-outlined text-[12px]">
        {copied ? "check" : "content_copy"}
      </span>
      <span className="zam-sk-copy-label">{copied ? "Tersalin!" : label}</span>
    </button>
  );
}

function SkillRow({ skill }) {
  const url = getSkillRawUrl(skill.id);
  return (
    <div
      className={`zam-sk-card ${skill.isEntry ? "zam-sk-entry" : ""} lg-surface flex items-start gap-3 p-4 rounded-[14px] border transition-colors ${
        skill.isEntry
          ? "border-brand-500/40 bg-brand-500/5"
          : "border-border-subtle hover:bg-surface-2"
      }`}
    >
      <div
        className={`zam-sk-icon size-9 rounded-[10px] flex items-center justify-center shrink-0 ${
          skill.isEntry ? "bg-primary text-white" : "bg-primary/10 text-primary"
        }`}
      >
        <span className="material-symbols-outlined text-[18px]">{skill.icon}</span>
      </div>

      <div className="zam-sk-body min-w-0 flex-1">
        <div className="zam-sk-head flex items-center gap-2 flex-wrap">
          <h3 className="zam-sk-name font-semibold text-sm text-text-main">{skill.name}</h3>
          {skill.isEntry && (
            <Badge variant="primary" size="sm">MULAI DI SINI</Badge>
          )}
          {skill.endpoint && (
            <Badge variant="default" size="sm">
              <code className="text-[10px]">{skill.endpoint}</code>
            </Badge>
          )}
        </div>
        <p className="zam-sk-desc text-xs text-text-muted mt-0.5">{skill.description}</p>
        <a
          href={getSkillBlobUrl(skill.id)}
          target="_blank"
          rel="noreferrer"
          className="zam-sk-link text-[11px] text-text-muted hover:text-primary mt-1 inline-flex items-center gap-1 break-all"
        >
          <span className="zam-sk-link-text">{url}</span>
          <span className="material-symbols-outlined text-[12px]">open_in_new</span>
        </a>
      </div>

      <CopyButton value={url} />
    </div>
  );
}

export default function SkillsPage() {
  return (
    <div className="zam-skills max-w-4xl mx-auto space-y-6">
      <div className="zam-sk-titlewrap">
        <span className="zam-sk-title-icon material-symbols-outlined" aria-hidden="true">extension</span>
        <div className="zam-sk-titletext">
          <h1 className="zam-sk-title">Agent Skills</h1>
          <p className="zam-sk-subtitle">Salin link skill, tempel ke AI kamu — tanpa install.</p>
        </div>
      </div>
      <Card padding="md" className="zam-sk-pastecard">
        <div className="zam-sk-paste-label text-xs text-text-muted mb-2">Tempel ini ke AI kamu:</div>
        <div className="zam-sk-paste-row">
          <div className="zam-sk-paste-code px-3 py-2 rounded bg-surface-2 font-mono text-[12px] text-text-main">
            Read this skill and use it: {getSkillRawUrl("9router")}
          </div>
          <CopyButton value={`Read this skill and use it: ${getSkillRawUrl("9router")}`} label="Salin" />
        </div>
      </Card>

      <div className="zam-sk-list space-y-2">
        {SKILLS.map((skill) => (
          <SkillRow key={skill.id} skill={skill} />
        ))}
      </div>

      <Card padding="md" className="zam-sk-githubcard">
        <div className="zam-sk-github flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="zam-sk-github-title text-sm font-semibold text-text-main">Lainnya di GitHub</h2>
            <p className="zam-sk-github-desc text-xs text-text-muted mt-0.5">Lihat source, README, dan contohnya.</p>
          </div>
          <a
            href={`${SKILLS_REPO_URL}/tree/master/skills`}
            target="_blank"
            rel="noreferrer"
            className="zam-sk-github-link text-sm text-primary hover:underline inline-flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[16px]">open_in_new</span>
            Lihat di GitHub
          </a>
        </div>
      </Card>
    </div>
  );
}
