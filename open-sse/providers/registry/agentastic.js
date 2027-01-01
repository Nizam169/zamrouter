// ZamRouter custom provider: Agentastic (free models only).
// OAuth connect in dashboard; upstream model ids are agentastic:<name>,
// exposed here without prefix via upstreamModelId.
export default {
  "id": "agentastic",
  "priority": 155,
  "alias": "agt",
  "uiAlias": "agt",
  "display": {
    "name": "Agentastic",
    "icon": "sparkles",
    "color": "#111111",
    "textIcon": "AGT",
    "website": "https://www.agentastic.dev",
    "notice": {
      "text": "Free models from Agentastic. Connect with OAuth: open the sign-in URL, sign in, then paste the one-time code (agentastic:...) back here. Warning: Particle-1 may retain prompts/code for training (ZDR off).",
      "apiKeyUrl": "https://agentastic.com/signup"
    }
  },
  "category": "oauth",
  "authType": "oauth",
  "authModes": ["oauth"],
  "hasOAuth": true,
  "hasFree": true,
  "serviceKinds": ["llm"],
  "features": { "usage": true, "usageApikey": true },
  "transport": {
    "baseUrl": "https://api.agentastic.ai/v1/responses",
    "format": "openai-responses",
    "forceStream": true,
    "headers": { "x-agentastic-protocol-version": "3" }
  },
  "models": [
    { "id": "particle", "name": "Particle 1 (free)", "isFree": true, "upstreamModelId": "agentastic:particle" },
    { "id": "code-free", "name": "Code Free (Particle-1)", "isFree": true, "upstreamModelId": "agentastic:code-free" },
    { "id": "free", "name": "Free (Agentastic)", "isFree": true, "upstreamModelId": "agentastic:free" },
    { "id": "fast", "name": "Fast (Agentastic)", "isFree": true, "upstreamModelId": "agentastic:fast" },
    { "id": "flash-lite", "name": "Gemini 3.5 Flash-Lite (Agentastic)", "isFree": true, "upstreamModelId": "agentastic:flash-lite" },
    { "id": "muse-ember", "name": "Muse Ember (Agentastic)", "isFree": true, "upstreamModelId": "agentastic:muse-ember" },
    { "id": "gpt-luna", "name": "GPT-6 Luna (Agentastic)", "isFree": true, "upstreamModelId": "agentastic:gpt-luna" },
    { "id": "mistral-flash", "name": "Mistral 5 Flash (Agentastic)", "isFree": true, "upstreamModelId": "agentastic:mistral-flash" }
  ]
};
