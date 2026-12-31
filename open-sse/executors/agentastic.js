import { DefaultExecutor } from "./default.js";
import { agentasticHeaders, refreshAgentasticToken } from "../services/agentasticAuth.js";

export class AgentasticExecutor extends DefaultExecutor {
  constructor() { super("agentastic"); }
  buildHeaders(credentials, stream = true) {
    const headers = {
      "Content-Type": "application/json",
      ...(this.config.headers || {}),
      ...agentasticHeaders(credentials),
    };
    if (stream) headers["Accept"] = "text/event-stream";
    return headers;
  }
  async refreshCredentials(credentials, log) {
    if (!credentials.refreshToken) return null;
    try {
      const result = await refreshAgentasticToken(credentials, log);
      if (result && !result.error) log?.info?.("TOKEN", "agentastic refreshed");
      return result;
    } catch (error) {
      log?.error?.("TOKEN", `agentastic refresh error: ${error.message}`);
      return null;
    }
  }
}
