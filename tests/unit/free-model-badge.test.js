import { describe, it, expect } from "vitest";
import { isFreeModel, isFreeModelValue } from "@/shared/utils/freeModel";

// Agentastic prefix is "agt"; Antigravity keeps "ag". Legacy "ag/<model>"
// chips must still resolve against the Agentastic catalog, not treat the
// alias itself as all-free.
describe("FREE badge alias collision (ag)", () => {
  it("Agentastic agt chips are FREE", () => {
    expect(isFreeModelValue("agt/particle")).toBe(true);
    expect(isFreeModelValue("agt/code-free")).toBe(true);
    expect(isFreeModelValue("agt/gpt-luna")).toBe(true);
    expect(isFreeModel("agt", { id: "particle" })).toBe(true);
  });

  it("legacy Agentastic ag chips stay FREE", () => {
    expect(isFreeModelValue("ag/particle")).toBe(true);
    expect(isFreeModelValue("ag/code-free")).toBe(true);
    expect(isFreeModelValue("ag/gpt-luna")).toBe(true);
    expect(isFreeModelValue("ag/mistral-flash")).toBe(true);
  });

  it("Antigravity chips are not FREE", () => {
    expect(isFreeModelValue("ag/gemini-3.1-pro")).toBe(false);
    expect(isFreeModelValue("ag/gemini-nano-banana-3")).toBe(false);
    expect(isFreeModelValue("ag/claude-sonnet-5.5")).toBe(false);
  });

  it("providerId form: agentastic free, antigravity not", () => {
    expect(isFreeModel("agentastic", { id: "particle" })).toBe(true);
    expect(isFreeModel("antigravity", { id: "gemini-3.1-pro" })).toBe(false);
    expect(isFreeModel("ag", { id: "particle" })).toBe(true);
    expect(isFreeModel("ag", { id: "gemini-3.1-pro" })).toBe(false);
  });

  it("other free signals still work", () => {
    expect(isFreeModel("openrouter", { id: "some/model:free" })).toBe(true);
    expect(isFreeModel("glm", { id: "glm-5.4" })).toBe(false);
    expect(isFreeModel("freecode", { id: "free" })).toBe(true);
    // Funded again on Freecode (verified live, $0) — registry isFree flag.
    expect(isFreeModel("freecode", { id: "muse-ember" })).toBe(true);
    expect(isFreeModelValue("fc/muse-ember")).toBe(true);
    expect(isFreeModel("freecode", { id: "gemini-neon" })).toBe(false);
    expect(isFreeModelValue("fc/gemini-neon")).toBe(false);
    expect(isFreeModel("whatever", { id: "x", isFree: false })).toBe(false);
  });
});

describe("FREE badge BitLLM dynamic state", () => {
  it("not_free discovery flag drops the badge despite free category", () => {
    expect(isFreeModel("bitllm", { id: "deepseek-v4.1-flash-1214-uncensored", isFree: false })).toBe(false);
  });
  it("free discovery flag keeps the badge", () => {
    expect(isFreeModel("bitllm", { id: "owl/inkling-2-small", isFree: true })).toBe(true);
    expect(isFreeModel("bitllm", { id: "owl/inkling-2-mini", isFree: true })).toBe(true);
  });
});
