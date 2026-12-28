<div align="center">

<img src="./public/zamrouter-logo.svg" alt="ZamRouter logo" width="160" />

# ZamRouter

**One endpoint for all your AI providers — with a clean black-and-white dashboard.**

Connect your AI coding tools (Claude Code, Codex, Cursor, Copilot, Gemini, OpenCode, Cline, and more) to the providers you already pay for, plus free and low-cost fallbacks, through a single local endpoint.

[![npm](https://img.shields.io/npm/v/zamrouter.svg)](https://www.npmjs.com/package/zamrouter)
[![Downloads](https://img.shields.io/npm/dm/zamrouter.svg)](https://www.npmjs.com/package/zamrouter)
[![License](https://img.shields.io/badge/license-MIT-black.svg)](./LICENSE)

[Quick Start](#-quick-start) • [Features](#-key-features) • [Providers](#-supported-providers) • [Setup](#-setup-guide) • [API](#-api-reference)

</div>

---

## 🤔 Why ZamRouter?

Coding with AI usually means juggling subscriptions, quotas, and API keys across many tools:

- Subscription quota expires unused at the end of the month
- Rate limits stop you in the middle of a task
- Every tool wants its own provider setup
- Switching providers by hand is slow and easy to forget

ZamRouter puts one router in front of everything:

- ✅ **One endpoint** — point every tool at `http://localhost:20128/v1`
- ✅ **Smart fallback** — subscription first, then cheap, then free tiers
- ✅ **Multi-account** — several accounts per provider, rotated automatically
- ✅ **Quota & usage tracking** — see what is left before you hit a wall
- ✅ **Token saving** — tool output is compressed before it reaches the model
- ✅ **Black-and-white Vercel-style dashboard** — calm dark and light themes, responsive on phone and desktop

---

## 🔄 How It Works

```
┌──────────────────┐
│  Your AI tool    │  Claude Code, Codex, Cursor, Cline, OpenCode...
└────────┬─────────┘
         │  http://localhost:20128/v1
         ▼
┌──────────────────────────────────────────────┐
│                 ZamRouter                    │
│  • Format translation (OpenAI ⇄ Claude)      │
│  • Token saver for tool output               │
│  • Quota tracking & auto token refresh       │
│  • Multi-account rotation                    │
└────────┬─────────────────────────────────────┘
         │
         ├─→ Tier 1 · Subscription   Claude, Codex, Copilot...
         │      quota exhausted ↓
         ├─→ Tier 2 · Cheap          GLM, MiniMax, Kimi...
         │      budget reached ↓
         └─→ Tier 3 · Free           Kiro, OpenCode Free...
```

Your tools keep working; ZamRouter decides which provider answers.

---

## ⚡ Quick Start

**1. Install and run**

```bash
npm i -g zamrouter
zamrouter
```

The dashboard opens at `http://localhost:20128`.

> **BitLLM & AntSeed helpers:** these free providers need local helper services, so ZamRouter auto-starts them with the CLI — BitLLM node on `127.0.0.1:7778` (official binary downloaded once, checksum-verified, cached in the data dir), AntSeed buyer on `127.0.0.1:8377` (`@antseed/cli` installed once into the runtime dir) and its tools proxy on `127.0.0.1:8378`. Helpers already running are left alone and they stop with ZamRouter. Disable with `ZAMROUTER_NO_HELPERS=1` or `zamrouter --no-helpers`.

**2. Connect a provider**

Open **Dashboard → Providers**, then connect an account with OAuth/device login where supported, add an API key, or start with a free provider that needs no signup.

**3. Point your tool at ZamRouter**

```
Endpoint: http://localhost:20128/v1
API Key:  copy one from Dashboard → Endpoint & Key
Model:    pick any model id from Dashboard → Providers
```

That's it — your tool now talks to ZamRouter, and ZamRouter talks to your providers.

### Update

```bash
npm i -g zamrouter@latest
```

or simply:

```bash
npm i zamrouter@latest
```

### Run from source

```bash
git clone https://github.com/Nizam169/zamrouter.git
cd zamrouter
cp .env.example .env
npm install
PORT=20128 NEXT_PUBLIC_BASE_URL=http://localhost:20128 npm run dev
```

Production build:

```bash
npm run build
PORT=20128 HOSTNAME=0.0.0.0 NEXT_PUBLIC_BASE_URL=http://localhost:20128 npm run start
```

Default URLs:

- Dashboard: `http://localhost:20128/dashboard`
- OpenAI-compatible API: `http://localhost:20128/v1`

---

## 🛠️ Supported CLI Tools

Claude Code · OpenAI Codex · GitHub Copilot · Cursor · Gemini CLI · OpenCode · Cline · Continue · RooCode · OpenClaw — and anything else that speaks the OpenAI or Anthropic API format.

---

## 🌐 Supported Providers

### 🔐 OAuth / device-login providers

Claude Code (Pro/Max), OpenAI Codex (Plus/Pro), GitHub Copilot, Antigravity, Kiro AI, and other account-based providers with automatic token refresh.

### 🆓 Free providers

Providers with a free tier or no-auth access, such as Kiro AI and OpenCode Free, so you can start coding without a credit card.

### 🔑 API-key providers

Dozens of API-key providers — including GLM, MiniMax, Kimi, DeepSeek, OpenRouter-style gateways, and more — managed from one dashboard instead of one config file per tool.

### 🏠 Self-hosted providers

Point ZamRouter at models you run yourself, for example through Ollama or another local OpenAI-compatible server.

> Provider availability and free-tier limits belong to each provider and can change; check the Providers page in the dashboard for the current list.

---

## 💡 Key Features

### 🎯 Smart tiered fallback
Requests try your subscription providers first, fall back to cheap providers when quota runs out, and finally to free providers — so a rate limit rarely stops your session.

### 👥 Multi-account support
Connect more than one account per provider. ZamRouter rotates between them and skips accounts that are cooling down.

### 🔄 Auto token refresh
OAuth sessions are refreshed in the background, so connected accounts stay connected.

### 📊 Quota tracking & usage analytics
See remaining quota, request history, token usage, and estimated cost from the Usage page.

### 🔀 Format translation
OpenAI-style and Claude-style requests are translated both ways, so tools and providers that speak different dialects still work together.

### 🧩 Custom combos
Group models into your own fallback chains and expose each combo as a single model id.

### 🔑 Endpoint & API keys
Create, pause, and delete API keys for your tools, require a key for every request, and expose the endpoint through a tunnel or Tailscale when you need remote access.

### 🤖 Agent Skills
Copy ready-made skill links from the dashboard and paste them into your AI tool — no installation needed.

### 🎨 Black-and-white Vercel-style UI
A calm monochrome dashboard with distinct dark and light themes, compact aligned layouts, and a phone-friendly responsive design.

### 🌐 Deploy anywhere
Run it on your laptop, a VPS, or in Docker. Your data stays in `~/.9router` for compatibility with existing 9router installs, so upgrading keeps your providers, keys, and settings.

---

## 🎯 Use Cases

**"I have a Claude Pro subscription"**
Route Claude Code through ZamRouter, watch the quota in the dashboard, and let cheap/free providers take over when the subscription limit hits.

**"I want zero cost"**
Connect only free providers and code without paying for an API.

**"I code all day and hate interruptions"**
Stack subscription + cheap + free tiers with multi-account rotation, and let fallback keep sessions alive.

**"I use several tools"**
Configure providers once in ZamRouter, then point every tool at the same endpoint and key.

---

## 📖 Setup Guide

1. Install ZamRouter and open the dashboard (see [Quick Start](#-quick-start)).
2. **Providers** — connect at least one provider account or API key.
3. **Endpoint & Key** — copy the base URL and create an API key.
4. In your AI tool, set the endpoint to `http://localhost:20128/v1`, paste the key, and choose a model id shown in the dashboard.
5. Optional: build a **combo** so one model id falls back across providers automatically.

### VPS / Docker

ZamRouter runs anywhere Node.js 20+ runs. On a VPS, install it the same way as locally and put it behind your usual reverse proxy or tunnel; keep the dashboard password strong and changed from the default before exposing it. A `Dockerfile` and compose file are included in this repository for container deployments.

### Environment variables

Copy `.env.example` to `.env` and adjust what you need. Common ones:

- `PORT` — dashboard/API port (default `20128`)
- `HOSTNAME` — bind address
- `NEXT_PUBLIC_BASE_URL` — public base URL of the dashboard
- `DATA_DIR` — where ZamRouter stores its data (default `~/.9router`)

---

## 📝 API Reference

### Chat completions

```bash
curl http://localhost:20128/v1/chat/completions \
  -H "Authorization: Bearer YOUR_ZAMROUTER_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "your-model-id",
    "messages": [{ "role": "user", "content": "Hello!" }]
  }'
```

### List models

```bash
curl http://localhost:20128/v1/models \
  -H "Authorization: Bearer YOUR_ZAMROUTER_KEY"
```

---

## ❓ Frequently Asked Questions

**Is ZamRouter free?**
ZamRouter itself is open source under the MIT License. Providers keep their own pricing and free tiers.

**Where is my data stored?**
Locally, in `~/.9router` by default — the same folder 9router uses, so existing installs keep working.

**How do I update?**
Run `npm i zamrouter@latest` (or `npm i -g zamrouter@latest` for a global install), then restart ZamRouter.

**Does it work on my phone?**
The dashboard is responsive and designed to stay tidy at phone widths, in both dark and light themes.

---

## 🐛 Troubleshooting

- **401 Unauthorized** — the request has no valid API key, or a provider session expired. Check **Endpoint & Key**, and reconnect the provider if its token is stale.
- **Model not found** — copy the exact model id from the dashboard; ids include the provider prefix.
- **Dashboard shows an old UI** — hard-refresh the page; static assets are cached aggressively.
- **Port already in use** — start ZamRouter with a different `PORT`.

---

## 🛠️ Tech Stack

Next.js dashboard, Node.js CLI package (`cli/`), SQLite-backed local data, and provider executors that translate between OpenAI and Anthropic API formats.

---

## 🙏 Acknowledgments & Attribution

ZamRouter is a fork/modification of [9router](https://github.com/decolua/9router) by decolua and contributors, used under the MIT License. The original copyright notice and license text are preserved in [LICENSE](./LICENSE). Thank you to the upstream project and its community.

## 📄 License

MIT — see [LICENSE](./LICENSE).
