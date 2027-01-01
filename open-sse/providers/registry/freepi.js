// ZamRouter custom provider (restored from deployed VPS app, v0.7.2)
export default {
  "id": "freepi",
  "priority": 150,
  "alias": "fp",
  "uiAlias": "fp",
  "display": {
    "name": "FreePi",
    "icon": "bolt",
    "color": "#10B981",
    "textIcon": "FP",
    "website": "https://freepi.ai",
    "notice": {
      "text": "Free AI models from FreePi. Sign in with GitHub to get a JWT.",
      "apiKeyUrl": "https://freepi.ai/sign-in"
    }
  },
  "category": "oauth",
  "authType": "apikey",
  "authModes": [
    "oauth",
    "apikey"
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
    "baseUrl": "https://api.freepi.ai/v1/chat/completions",
    "format": "openai",
    "headers": {
      "x-client-version": "0.6.46"
    }
  },
  "models": [
    {
      "id": "particle",
      "name": "Particle-1",
      "isFree": true
    },
    {
      "id": "deepseek-v4.1-flash",
      "name": "DeepSeek V4.1 Flash",
      "isFree": true
    },
    {
      "id": "glm-5.3-flash",
      "name": "GLM 5.3 Flash",
      "isFree": true
    }
  ]
};
