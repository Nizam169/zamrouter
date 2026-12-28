// ZamRouter custom provider (restored from deployed VPS app, v0.7.2)
export default {
  "id": "adcode",
  "priority": 152,
  "alias": "adc",
  "aliases": [
    "adcode",
    "tagflow"
  ],
  "uiAlias": "adc",
  "display": {
    "name": "ADCode Tagflow",
    "icon": "auto_awesome",
    "color": "#6366F1",
    "textIcon": "ADC",
    "website": "https://adcode.bluethenics.com",
    "notice": {
      "text": "Sign in with ADCode via GitHub Device Flow OAuth.",
      "apiKeyUrl": "https://adcode.bluethenics.com"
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
    "usage": true
  },
  "transport": {
    "baseUrl": "https://adcode.bluethenics.com/v1/ai/tagflow/chat/completions",
    "format": "openai",
    "headers": {
      "x-adcode-ai-source": "agent",
      "x-adcode-paid-credits": "0",
      "x-adcode-ai-persona": "coding-assistant",
      "Accept": "text/event-stream, application/json"
    }
  },
  "passthroughModels": true,
  "models": [
    {
      "id": "tagflow-code-flash-1",
      "name": "Tagflow Code Flash 1",
      "contextLength": 1000000,
      "maxOutputTokens": 50000,
      "tools": true
    },
    {
      "id": "tagflow-code-27b",
      "name": "Tagflow Code 27B",
      "contextLength": 262144,
      "maxOutputTokens": 50000,
      "tools": true
    },
    {
      "id": "gpt-6-luna",
      "name": "GPT 6 Luna",
      "contextLength": 1050000,
      "maxOutputTokens": 50000,
      "tools": true
    },
    {
      "id": "xpl-deepseek-v4.1-flash",
      "name": "DeepSeek V4.1 Flash",
      "contextLength": 1048576,
      "maxOutputTokens": 50000,
      "tools": true
    },
    {
      "id": "xpl-deepseek-v4.1-flash-1017",
      "name": "DeepSeek V4.1 Flash 1017",
      "contextLength": 1048576,
      "maxOutputTokens": 50000,
      "tools": true
    }
  ]
};
