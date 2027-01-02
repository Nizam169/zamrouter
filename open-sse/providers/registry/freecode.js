// ZamRouter custom provider: freecode.sh (sponsor-funded free models).
// Internal API reverse-engineered from freecode Desktop 0.1.0-rc.2043:
// browser OAuth authorization-code+PKCE (client freecode-cli, DPoP-bound)
// + Anthropic-format
// inference at api.freecode.sh. No public API; may break if upstream changes.
export default {
  "id": "freecode",
  "priority": 154,
  "alias": "fc",
  "uiAlias": "fc",
  "display": {
    "name": "Freecode",
    "icon": "terminal",
    "color": "#111111",
    "textIcon": "FC",
    "website": "https://freecode.sh",
    "notice": {
      "text": "Free sponsor-funded models from freecode.sh. Sign in with your freecode account in the browser to use your daily allowance. On a remote dashboard, paste the 127.0.0.1 callback URL back into the connect dialog.",
      "apiKeyUrl": "https://freecode.sh"
    }
  },
  "category": "oauth",
  "authType": "oauth",
  "authModes": [
    "oauth"
  ],
  "hasOAuth": true,
  "hasFree": true,
  "serviceKinds": [
    "llm"
  ],
  "features": {
    "usage": true,
    "usageApikey": true
  },
  "transport": {
    "baseUrl": "https://api.freecode.sh/api/workspace/inference/v1/messages",
    "format": "claude",
    "headers": {
      "anthropic-version": "2023-06-01",
      "x-freecode-surface": "desktop"
    }
  },
  "models": [
    {
      "id": "free",
      "name": "DeepSeek 4.1 Flash (Freecode)",
      "isFree": true
    },
    {
      "id": "muse-ember",
      "name": "Muse Ember 1.1 (Freecode)",
      "isFree": true
    },
    {
      "id": "gemini-neon",
      "name": "Gemini Helium (Freecode)"
    },
    {
      "id": "gpt-astra",
      "name": "GPT-6.3 Astra (Freecode)"
    },
    {
      "id": "ergo",
      "name": "Ergo (Freecode)"
    }
  ]
};
