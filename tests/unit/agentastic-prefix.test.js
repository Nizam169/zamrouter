import { describe, it, expect } from "vitest";
import { parseModel } from "open-sse/services/model.js";
import { getModelsByProviderId, PROVIDER_ID_TO_ALIAS } from "open-sse/config/providerModels.js";

describe("Agentastic agt prefix vs Antigravity ag", () => {
  it("aliases are distinct", () => {
    expect(PROVIDER_ID_TO_ALIAS.agentastic).toBe("agt");
    expect(PROVIDER_ID_TO_ALIAS.antigravity).toBe("ag");
  });
  it("agt routes to Agentastic, ag to Antigravity", () => {
    expect(parseModel("agt/particle").provider).toBe("agentastic");
    expect(parseModel("agt/gpt-luna").provider).toBe("agentastic");
    expect(parseModel("ag/gemini-3.1-pro").provider).toBe("antigravity");
    expect(parseModel("ag/claude-sonnet-5.5").provider).toBe("antigravity");
  });
  it("legacy ag/<agentastic-model> still routes to Agentastic", () => {
    expect(parseModel("ag/particle").provider).toBe("agentastic");
    expect(parseModel("ag/code-free").provider).toBe("agentastic");
  });
  it("catalogs no longer overwrite each other", () => {
    expect(getModelsByProviderId("agentastic").map((m) => m.id)).toContain("particle");
    expect(getModelsByProviderId("antigravity").length).toBeGreaterThan(40);
  });
});
