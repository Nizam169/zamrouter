// ZamRouter custom provider (restored from deployed VPS app, v0.7.2)
export default {
  "id": "bitllm",
  "priority": 153,
  "alias": "bitllm",
  "uiAlias": "bitllm",
  "display": {
    "name": "BitLLM",
    "icon": "hub",
    "color": "#1c3f94",
    "textIcon": "BL",
    "website": "https://bitllm.org",
    "notice": {
      "text": "No authentication required. Peer-to-peer open models via local BitLLM node. Peers can see prompts; availability varies."
    }
  },
  "category": "free",
  "noAuth": true,
  "hasFree": true,
  "serviceKinds": [
    "llm"
  ],
  "transport": {
    "baseUrl": "http://127.0.0.1:7778/v1/chat/completions",
    "format": "openai",
    "noAuth": true,
    "validateUrl": "http://127.0.0.1:7778/v1/models"
  },
  "modelsFetcher": {
    "url": "http://127.0.0.1:7778/v1/models",
    "type": "bitllm"
  },
  "passthroughModels": true,
  "models": [
    {
      "id": "deepseek-v4.1-flash-1214-uncensored",
      "name": "DeepSeek V4.1 Flash 1214 Uncensored",
      "contextLength": 1048576,
      "tools": true
    },
    {
      "id": "deepseek-v4.1-flash-1017",
      "name": "DeepSeek V4.1 Flash 1017",
      "tools": true
    },
    {
      "id": "deepseek-v4.1-flash",
      "name": "DeepSeek V4.1 Flash",
      "tools": true
    },
    {
      "id": "glm-5.3-flash",
      "name": "GLM 5.3 Flash",
      "tools": true
    },
    {
      "id": "gpt-6.1-sol",
      "name": "GPT 6.1 Sol",
      "tools": true
    },
    {
      "id": "MiniMax-M2.7",
      "name": "MiniMax M2.7",
      "tools": true
    },
    {
      "id": "minimax-m3.1-flash",
      "name": "MiniMax M3.1 Flash",
      "tools": true
    },
    {
      "id": "qwen3.8-flash",
      "name": "Qwen 3.8 Flash",
      "tools": true
    },
    {
      "id": "qwen3.8-27b-uncensored",
      "name": "Qwen 3.8 27B Uncensored",
      "tools": true
    },
    {
      "id": "qwen4-35b-a3b-abliterated",
      "name": "Qwen4 35B A3B Abliterated",
      "tools": true
    },
    {
      "id": "lyber/kimi-k3.1-pro-uncensored",
      "name": "Kimi K3.1 Pro Uncensored",
      "contextLength": 1048576,
      "tools": true
    },
    {
      "id": "abliterator/kimi-k3.1-pro-abliterated",
      "name": "Kimi K3.1 Pro Abliterated",
      "contextLength": 1048576,
      "tools": true
    },
    {
      "id": "tee/phala/deepseek-v4.1-flash-1214-uncensored",
      "name": "TEE DeepSeek V4.1 Flash 1214 Uncensored",
      "contextLength": 1048576,
      "tools": true
    },
    {
      "id": "tee/deepseek/deepseek-v4.1-flash-1214",
      "name": "TEE DeepSeek V4.1 Flash 1214",
      "contextLength": 1048576,
      "tools": true
    },
    {
      "id": "owl/inkling-2-mini",
      "name": "Inkling 2 Mini",
      "contextLength": 1048576,
      "tools": true
    },
    {
      "id": "owl/inkling-2-small",
      "name": "Inkling 2 Small",
      "contextLength": 1048576,
      "tools": true
    }
  ]
};
