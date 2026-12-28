// ZamRouter custom provider (restored from deployed VPS app, v0.7.2)
export default {
  "id": "riverpilot",
  "priority": 162,
  "alias": "riverpilot",
  "aliases": [
    "river-pilot",
    "rp"
  ],
  "uiAlias": "riverpilot",
  "display": {
    "name": "River Pilot",
    "icon": "water",
    "color": "#0A1433",
    "textIcon": "RP",
    "website": "https://river.ai/pilot",
    "notice": {
      "text": "Sign in with a River account. Free Kimi 3.1 Pro + DeepSeek V4.1 Flash launch offer while model trace sharing is on (enable it in River Pilot), usage limits apply. Blocked accounts can appeal at services.river.ai/river-pilot/appeal.",
      "signupUrl": "https://river.ai/pilot"
    }
  },
  "category": "oauth",
  "authType": "oauth",
  "authModes": [
    "oauth"
  ],
  "hasOAuth": true,
  "serviceKinds": [
    "llm"
  ],
  "transport": {
    "baseUrl": "https://services.river.ai/river-pilot/v1/responses",
    "format": "openai-responses",
    "headers": {
      "User-Agent": "river-pilot/261227-14b02315"
    }
  },
  "models": [
    {
      "id": "moonshotai/Kimi-K3.1-Pro",
      "name": "Kimi 3.1 Pro"
    },
    {
      "id": "deepseek-ai/DeepSeek-V4.1-Flash-1214",
      "name": "DeepSeek V4.1 Flash"
    }
  ],
  "oauth": {
    "issuer": "https://services.river.ai/river-pilot",
    "clientId": "river-pilot",
    "authorizationUrl": "https://services.river.ai/river-pilot/oauth/authorize",
    "authorizeUrl": "https://services.river.ai/river-pilot/oauth/authorize",
    "tokenUrl": "https://services.river.ai/river-pilot/oauth/token",
    "revocationUrl": "https://services.river.ai/river-pilot/oauth/revoke",
    "codeChallengeMethod": "S256"
  },
  "features": {
    "usage": true
  }
};
