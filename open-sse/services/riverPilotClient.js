// River Pilot client identity.
//
// The River service gates free inference on the official app's build:
// requests carry `User-Agent: river-pilot/<build>` (build id =
// YYMMDD-<commit8>, e.g. river-pilot/261227-14b02315) and an outdated
// build is refused with 403 `client_required` ("Free usage requires the
// official River Pilot app"). Builds ship roughly daily, so a pinned UA
// rots within days — that is exactly what broke the provider (pinned
// 261222 build, refused from 2026-12-22). Resolve the newest published
// build tag from the open-source repo, cache it, and fail open to the
// pinned build when GitHub is unreachable.
export const RIVER_PILOT_PINNED_BUILD = "261227-14b02315";
export const RIVER_PILOT_DEVICE_NAME = "zamrouter";

const TAGS_URL =
  "https://api.github.com/repos/riverai-org/river-pilot/git/matching-refs/tags/river-pilot/26";
const CACHE_MS = 6 * 60 * 60 * 1000;

let cachedBuild = RIVER_PILOT_PINNED_BUILD;
let cachedAt = 0;
let inflight = null;

export function riverPilotUserAgentSync() {
  return `river-pilot/${cachedBuild}`;
}

export async function riverPilotUserAgent() {
  if (Date.now() - cachedAt < CACHE_MS) return riverPilotUserAgentSync();
  if (!inflight) {
    inflight = (async () => {
      try {
        const res = await fetch(TAGS_URL, {
          headers: { Accept: "application/vnd.github+json", "User-Agent": "zamrouter" },
          signal: AbortSignal.timeout(3000),
        });
        if (res.ok) {
          const refs = await res.json().catch(() => []);
          const builds = (Array.isArray(refs) ? refs : [])
            .map((r) => String(r?.ref || "").replace("refs/tags/river-pilot/", ""))
            .filter((b) => /^\d{6}-[0-9a-f]{8}$/.test(b))
            .sort();
          if (builds.length) cachedBuild = builds[builds.length - 1];
        }
      } catch {
        // fail open to the last known / pinned build
      } finally {
        cachedAt = Date.now();
        inflight = null;
      }
    })();
  }
  await inflight;
  return riverPilotUserAgentSync();
}
