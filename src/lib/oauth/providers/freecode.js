// ZamRouter custom provider: freecode.sh browser OAuth sign-in.
// Authorization-code + PKCE with a loopback redirect, exactly like
// freecode Desktop's main sign-in path. (The device-code grant was tried
// first: it produces a CLI-type session and inference rejects it with
// 403 desktop_client_required, even after reconnecting with the full
// Desktop identity headers.) The grant is DPoP-bound; the private JWK is
// persisted in providerSpecificData. On a remote dashboard the browser
// lands on http://127.0.0.1:20128/callback?... which will not load —
// the user pastes that full URL back into the modal.
import {
  buildFreecodeAuthorizeUrl,
  exchangeFreecodeCode,
  FREECODE_AUTHORIZE_URL,
  FREECODE_CLIENT_ID,
  FREECODE_SCOPE,
} from "open-sse/services/freecodeAuth.js";

const freecode = {
  config: {
    clientId: FREECODE_CLIENT_ID,
    scope: FREECODE_SCOPE,
    authorizeUrl: FREECODE_AUTHORIZE_URL,
    authorizationUrl: FREECODE_AUTHORIZE_URL,
    codeChallengeMethod: "S256",
  },
  flowType: "authorization_code_pkce",
  buildAuthUrl: (config, redirectUri, state, codeChallenge) =>
    buildFreecodeAuthorizeUrl(redirectUri, state, codeChallenge),
  exchangeToken: async (config, code, redirectUri, codeVerifier) =>
    exchangeFreecodeCode({ code, codeVerifier, redirectUri }),
  mapTokens: (tokens) => ({
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token || null,
    expiresIn: Number(tokens.expires_in) || 3600,
    email: tokens._email || null,
    defaultModel: "free",
    name: tokens._email ? `Freecode (${tokens._email})` : "Freecode",
    providerSpecificData: {
      dpopJwk: tokens._dpopJwk,
      method: "browser_oauth",
      connectedAt: new Date().toISOString(),
    },
  }),
};

export default freecode;
