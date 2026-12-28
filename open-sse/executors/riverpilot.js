// RiverPilotExecutor — services.river.ai launch-offer inference.
// Free usage is gated on the official app's client build (403
// `client_required` for an outdated User-Agent), and builds ship roughly
// daily, so resolve the current build UA before each request (cached in
// riverPilotClient) instead of trusting the pinned registry header.
import { DefaultExecutor } from "./default.js";
import { riverPilotUserAgent } from "../services/riverPilotClient.js";

export class RiverPilotExecutor extends DefaultExecutor {
  constructor() {
    super("riverpilot");
  }

  async execute(args) {
    const userAgent = await riverPilotUserAgent();
    const credentials = {
      ...args.credentials,
      providerSpecificData: {
        ...(args.credentials?.providerSpecificData || {}),
        _riverPilotUserAgent: userAgent,
      },
    };
    return super.execute({ ...args, credentials });
  }

  buildHeaders(credentials, stream = true, url, model, body = null) {
    const headers = super.buildHeaders(credentials, stream, url, model, body);
    const userAgent = credentials?.providerSpecificData?._riverPilotUserAgent;
    if (userAgent) headers["User-Agent"] = userAgent;
    return headers;
  }
}
