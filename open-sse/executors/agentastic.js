import { randomUUID } from "crypto";
import { DefaultExecutor } from "./default.js";
import { agentasticHeaders, refreshAgentasticToken } from "../services/agentasticAuth.js";

// Free-coding models (agentastic:particle / agentastic:code-free) reject
// requests without a conversation + turn identifier (400 "Free coding
// requires a conversation and turn identifier."). Verified live against
// api.agentastic.ai (CLI 0.28.1 protocol v3): the conversation id is the
// `thread-id` header, the turn id is `client_metadata.turn_id` in the
// body, and `input` must be an explicit item array (a bare string fails
// with "Free coding requires explicit conversation input."). Harmless for
// agentastic:free, so it is applied to every model.
export class AgentasticExecutor extends DefaultExecutor {
  constructor() { super("agentastic"); }
  transformRequest(model, body, stream, credentials) {
    let transformed = super.transformRequest(model, body, stream, credentials);
    if (transformed && typeof transformed === "object" && !Array.isArray(transformed)) {
      transformed = { ...transformed };
      this._threadId = randomUUID();
      const clientMetadata =
        transformed.client_metadata && typeof transformed.client_metadata === "object" && !Array.isArray(transformed.client_metadata)
          ? transformed.client_metadata
          : {};
      transformed.client_metadata = { ...clientMetadata, turn_id: clientMetadata.turn_id || randomUUID() };
      if (typeof transformed.input === "string") {
        transformed.input = [
          { type: "message", role: "user", content: [{ type: "input_text", text: transformed.input }] },
        ];
      }
    }
    return transformed;
  }
  buildHeaders(credentials, stream = true) {
    const headers = {
      "Content-Type": "application/json",
      ...(this.config.headers || {}),
      ...agentasticHeaders(credentials),
      "thread-id": this._threadId || randomUUID(),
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
