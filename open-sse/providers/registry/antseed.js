// ZamRouter custom provider (restored from deployed VPS app, v0.7.2)
export default {
  "id": "antseed",
  "priority": 151,
  "alias": "as",
  "uiAlias": "as",
  "display": {
    "name": "AntSeed",
    "icon": "hub",
    "color": "#65A30D",
    "textIcon": "AS",
    "website": "https://antseed.com",
    "notice": {
      "text": "No authentication required. Free AntSeed models via local buyer proxy (daily free allowance)."
    }
  },
  "category": "free",
  "noAuth": true,
  "hasFree": true,
  "features": {
    "usage": true,
    "usageApikey": true
  },
  "serviceKinds": [
    "llm"
  ],
  "transport": {
    "baseUrl": "http://127.0.0.1:8378/v1/chat/completions",
    "format": "openai",
    "noAuth": true,
    "validateUrl": "http://127.0.0.1:8377/v1/models"
  },
  "modelsFetcher": {
    "url": "http://127.0.0.1:8377/v1/models",
    "type": "openai"
  },
  "passthroughModels": true,
  "models": [
    {
      "id": "claude-haiku-5-5",
      "name": "Claude Haiku 5.5 (Free)",
      "upstreamModelId": "d19ffae0e85b5230422019926b2f37ec0f1f41f3@claude-haiku-5-5"
    },
    {
      "id": "deepseek-ai/DeepSeek-OCR",
      "name": "deepseek-ai/DeepSeek-OCR (Free)",
      "upstreamModelId": "b269dc2c211dfcd926222b4b2b82a731d22fb1a6@deepseek-ai/DeepSeek-OCR"
    },
    {
      "id": "deepseek-ai/DeepSeek-R1-0528-Qwen3-8B",
      "name": "deepseek-ai/DeepSeek-R1-0528-Qwen3-8B (Free)",
      "upstreamModelId": "b269dc2c211dfcd926222b4b2b82a731d22fb1a6@deepseek-ai/DeepSeek-R1-0528-Qwen3-8B"
    },
    {
      "id": "deepseek-v4-1-flash",
      "name": "DeepSeek V4 1 Flash (Free)",
      "upstreamModelId": "1d90f467689d499dc435e5744b4613c3203eb0aa@deepseek-v4-1-flash"
    },
    {
      "id": "deepseek-v4-flash",
      "name": "DeepSeek V4 Flash (Free)",
      "upstreamModelId": "1d90f467689d499dc435e5744b4613c3203eb0aa@deepseek-v4-flash"
    },
    {
      "id": "gemma-4-e4b",
      "name": "Gemma 4 E4b (Free)",
      "upstreamModelId": "1d90f467689d499dc435e5744b4613c3203eb0aa@gemma-4-e4b"
    },
    {
      "id": "glm-4-flash-250414",
      "name": "GLM 4 Flash (Free)",
      "upstreamModelId": "b269dc2c211dfcd926222b4b2b82a731d22fb1a6@glm-4-flash-250414"
    },
    {
      "id": "glm-4.1v-thinking-flash",
      "name": "GLM 4.1v Thinking Flash (Free)",
      "upstreamModelId": "b269dc2c211dfcd926222b4b2b82a731d22fb1a6@glm-4.1v-thinking-flash"
    },
    {
      "id": "glm-4.6v-flash",
      "name": "GLM 4.6v Flash (Free)",
      "upstreamModelId": "b269dc2c211dfcd926222b4b2b82a731d22fb1a6@glm-4.6v-flash"
    },
    {
      "id": "glm-4.7-flash",
      "name": "GLM 4.7 Flash (Free)",
      "upstreamModelId": "0c90fa28fa0cd002a6eb42167a929e7f3987f70e@glm-4.7-flash"
    },
    {
      "id": "glm-4v-flash",
      "name": "GLM 4v Flash (Free)",
      "upstreamModelId": "b269dc2c211dfcd926222b4b2b82a731d22fb1a6@glm-4v-flash"
    },
    {
      "id": "glm-5.3-flash",
      "name": "GLM 5.3 Flash (Free)",
      "upstreamModelId": "1d90f467689d499dc435e5744b4613c3203eb0aa@glm-5.3-flash"
    },
    {
      "id": "glm-z1-flash",
      "name": "GLM Z1 Flash (Free)",
      "upstreamModelId": "b269dc2c211dfcd926222b4b2b82a731d22fb1a6@glm-z1-flash"
    },
    {
      "id": "google-gemma-4-26b-a4b-it",
      "name": "Google Gemma 4 26b A4b It (Free)",
      "upstreamModelId": "d19ffae0e85b5230422019926b2f37ec0f1f41f3@google-gemma-4-26b-a4b-it"
    },
    {
      "id": "google-gemma-4-31b-it",
      "name": "Google Gemma 4 31b It (Free)",
      "upstreamModelId": "d19ffae0e85b5230422019926b2f37ec0f1f41f3@google-gemma-4-31b-it"
    },
    {
      "id": "gpt-oss-120b",
      "name": "GPT OSS 120b (Free)",
      "upstreamModelId": "1d90f467689d499dc435e5744b4613c3203eb0aa@gpt-oss-120b"
    },
    {
      "id": "llama-3.1-8b",
      "name": "Llama 3.1 8b (Free)",
      "upstreamModelId": "1d90f467689d499dc435e5744b4613c3203eb0aa@llama-3.1-8b"
    },
    {
      "id": "minimax-m3-1-flash",
      "name": "MiniMax M3.1 Flash (Free)",
      "upstreamModelId": "6c8044f5e6fb2ad70dd31fd7a20fae05a73fa139@minimax-m3-1-flash"
    },
    {
      "id": "mistral-nemo",
      "name": "Mistral Nemo (Free)",
      "upstreamModelId": "1d90f467689d499dc435e5744b4613c3203eb0aa@mistral-nemo"
    },
    {
      "id": "mistral-small-3-2-24b-instruct",
      "name": "Mistral Small 3 2 24b Instruct (Free)",
      "upstreamModelId": "d19ffae0e85b5230422019926b2f37ec0f1f41f3@mistral-small-3-2-24b-instruct"
    },
    {
      "id": "nvidia-nemotron-3-5-lightning-30b-a3b",
      "name": "Nvidia Nemotron 3 5 Lightning 30b A3b (Free)",
      "upstreamModelId": "d19ffae0e85b5230422019926b2f37ec0f1f41f3@nvidia-nemotron-3-5-lightning-30b-a3b"
    },
    {
      "id": "PaddlePaddle/PaddleOCR-VL-1.5",
      "name": "PaddlePaddle/PaddleOCR-VL-1.5 (Free)",
      "upstreamModelId": "b269dc2c211dfcd926222b4b2b82a731d22fb1a6@PaddlePaddle/PaddleOCR-VL-1.5"
    },
    {
      "id": "Qwen/Qwen2.5-7B-Instruct",
      "name": "Qwen/Qwen2.5-7B-Instruct (Free)",
      "upstreamModelId": "b269dc2c211dfcd926222b4b2b82a731d22fb1a6@qwen/qwen-2.5-7b-instruct"
    },
    {
      "id": "Qwen/Qwen3-8B",
      "name": "Qwen/Qwen3-8B (Free)",
      "upstreamModelId": "b269dc2c211dfcd926222b4b2b82a731d22fb1a6@Qwen/Qwen3-8B"
    },
    {
      "id": "Qwen/Qwen3.5-4B",
      "name": "Qwen/Qwen3.5-4B (Free)",
      "upstreamModelId": "b269dc2c211dfcd926222b4b2b82a731d22fb1a6@Qwen/Qwen3.5-4B"
    },
    {
      "id": "qwen3-235b-instruct",
      "name": "Qwen3 235b Instruct (Free)",
      "upstreamModelId": "1d90f467689d499dc435e5744b4613c3203eb0aa@qwen3-235b-instruct"
    },
    {
      "id": "tencent/Hunyuan-MT-7B",
      "name": "tencent/Hunyuan-MT-7B (Free)",
      "upstreamModelId": "b269dc2c211dfcd926222b4b2b82a731d22fb1a6@tencent/Hunyuan-MT-7B"
    },
    {
      "id": "THUDM/GLM-4-9B-0414",
      "name": "THUDM/GLM-4-9B-0414 (Free)",
      "upstreamModelId": "b269dc2c211dfcd926222b4b2b82a731d22fb1a6@THUDM/GLM-4-9B-0414"
    },
    {
      "id": "THUDM/GLM-Z1-9B-0414",
      "name": "THUDM/GLM-Z1-9B-0414 (Free)",
      "upstreamModelId": "b269dc2c211dfcd926222b4b2b82a731d22fb1a6@THUDM/GLM-Z1-9B-0414"
    }
  ]
};
