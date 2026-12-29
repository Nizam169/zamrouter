// FreePiExecutor — FreePi gates inference on the official CLI version
// (426 upgrade_required below its minimum). Resolve the newest published
// free-pi-cli version dynamically (cached, pinned fallback) instead of
// relying on the static registry header, which rots.
import { DefaultExecutor } from "./default.js";
import { freepiClientVersion, freepiClientVersionSync } from "../services/clientVersions.js";

export class FreepiExecutor extends DefaultExecutor {
  constructor() {
    super("freepi");
  }

  async execute(args) {
    const version = await freepiClientVersion();
    const credentials = {
      ...args.credentials,
      providerSpecificData: {
        ...(args.credentials?.providerSpecificData || {}),
        _freepiClientVersion: version,
      },
    };
    return super.execute({ ...args, credentials });
  }

  buildHeaders(credentials, stream = true, url, model, body = null) {
    const headers = super.buildHeaders(credentials, stream, url, model, body);
    headers["x-client-version"] =
      credentials?.providerSpecificData?._freepiClientVersion || freepiClientVersionSync();
    return headers;
  }
}
