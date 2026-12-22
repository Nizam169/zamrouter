# ZamRouter

**One endpoint for all your AI providers — with a clean black-and-white dashboard.**

ZamRouter routes requests from your AI coding tools (Claude Code, Codex, Cursor, Copilot, Gemini, OpenCode, Cline, and more) to your connected AI providers, with smart fallback, multi-account rotation, quota tracking, and a web dashboard in a calm black-and-white Vercel style (dark and light).

## Install

```bash
npm i -g zamrouter
zamrouter
```

Then open the dashboard at `http://localhost:20128`, connect a provider under **Providers**, and point your tool at:

```
Endpoint: http://localhost:20128/v1
API Key:  copy one from Dashboard → Endpoint & Key
Model:    pick any model id from Dashboard → Providers
```

## Update

```bash
npm i -g zamrouter@latest
```

or simply:

```bash
npm i zamrouter@latest
```

## Why ZamRouter?

- **One endpoint** for every tool instead of one setup per provider
- **Smart fallback**: subscription → cheap → free tiers
- **Multi-account** rotation with automatic token refresh
- **Quota & usage analytics** so limits never surprise you
- **Format translation** between OpenAI-style and Claude-style APIs
- **Custom combos**: your own fallback chains behind one model id
- **Agent Skills** links you can paste into your AI tool
- **Responsive monochrome dashboard**, tidy on phone and desktop

## Supported tools & providers

Works with Claude Code, Codex, GitHub Copilot, Cursor, Gemini CLI, OpenCode, Cline, Continue, RooCode, OpenClaw, and other OpenAI/Anthropic-compatible tools. Providers include OAuth/device-login accounts (Claude, Codex, Copilot, Antigravity, Kiro...), free providers, dozens of API-key providers (GLM, MiniMax, Kimi, DeepSeek...), and self-hosted models. See the Providers page in the dashboard for the current list.

## Data

ZamRouter keeps its data in `~/.9router` for compatibility with existing 9router installs, so upgrading keeps your providers, keys, and settings.

## Documentation

Full guide, setup, and API reference: https://github.com/Nizam169/zamrouter

## Attribution & license

ZamRouter is a fork/modification of [9router](https://github.com/decolua/9router) by decolua and contributors, used under the MIT License. See the LICENSE file in the package/repository.
