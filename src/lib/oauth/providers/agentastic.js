// ZamRouter custom provider: Agentastic browser OAuth (Supabase PKCE).
// User opens signup URL, signs in, callback page shows one-time code
// `agentastic:<state>:<code>` which they paste back into the modal.
import { buildAgentasticAuthorizeUrl, exchangeAgentasticCode } from "open-sse/services/agentasticAuth.js";

const agentastic = {
  config: { codeChallengeMethod: "S256" },
  flowType: "authorization_code_pkce",
  buildAuthUrl: (config, redirectUri, state, codeChallenge) =>
    buildAgentasticAuthorizeUrl(state, codeChallenge),
  exchangeToken: async (config, code, redirectUri, codeVerifier) =>
    exchangeAgentasticCode({ code, codeVerifier }),
  mapTokens: (tokens) => ({
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token || null,
    expiresIn: Number(tokens.expires_in) || 3600,
    email: tokens.user?.email || null,
    defaultModel: "particle",
    name: tokens.user?.email ? `Agentastic (${tokens.user.email})` : "Agentastic",
    providerSpecificData: {
      method: "browser_oauth",
      connectedAt: new Date().toISOString(),
    },
  }),
};

export default agentastic;
