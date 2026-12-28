// ZamRouter custom provider: freecode.sh device-code sign-in.
// User opens https://freecode.sh/activate and enters the code; the grant is
// DPoP-bound, the private JWK is persisted in providerSpecificData.
import {
  requestFreecodeDeviceCode,
  pollFreecodeDeviceCode,
  FREECODE_CLIENT_ID,
  FREECODE_SCOPE,
} from "open-sse/services/freecodeAuth.js";

const freecode = {
  config: {
    clientId: FREECODE_CLIENT_ID,
    scope: FREECODE_SCOPE,
  },
  flowType: "device_code",
  requestDeviceCode: async () => requestFreecodeDeviceCode(),
  pollToken: async (config, deviceCode) => pollFreecodeDeviceCode(deviceCode),
  mapTokens: (tokens) => ({
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token || null,
    expiresIn: Number(tokens.expires_in) || 3600,
    email: tokens._email || null,
    defaultModel: "free",
    name: tokens._email ? `Freecode (${tokens._email})` : "Freecode",
    providerSpecificData: {
      dpopJwk: tokens._dpopJwk,
      method: "device_code",
      connectedAt: new Date().toISOString(),
    },
  }),
};

export default freecode;
