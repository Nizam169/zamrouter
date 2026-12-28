// AntSeed tools-fallback proxy (127.0.0.1:8378 -> buyer 127.0.0.1:8377).
// ZamRouter's AntSeed provider talks to this port. It forwards to the buyer
// and, on 402/429 (free allowance exhausted for that seller/model), retries
// the same seller's other free models. Response "model" is rewritten back to
// the public as/<model> name. No user data or config files: the fallback
// chain is derived from the requested model id itself.
const http = require("http");

const BUYER_PORT = 8377;
const LISTEN_PORT = 8378;
const FALLBACK_MODELS = ["glm-5.3-flash", "deepseek-v4-1-flash", "gpt-oss-120b"];

const server = http.createServer((req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const body = Buffer.concat(chunks);
    let json = null;
    let publicModel = null;
    let candidates = null;
    try { json = JSON.parse(body.toString()); } catch { /* passthrough */ }
    if (json && typeof json.model === "string") {
      const at = json.model.indexOf("@");
      publicModel = at >= 0 ? json.model.slice(at + 1) : json.model;
      if (at > 0) {
        const seller = json.model.slice(0, at);
        candidates = [json.model, ...FALLBACK_MODELS.map((m) => `${seller}@${m}`)]
          .filter((m, i, a) => a.indexOf(m) === i);
      }
    }
    const attempt = (idx) => {
      let sendBody = body;
      if (json && candidates) {
        sendBody = Buffer.from(JSON.stringify({ ...json, model: candidates[idx] }));
      }
      const headers = { ...req.headers, host: `127.0.0.1:${BUYER_PORT}`, "content-length": sendBody.length };
      delete headers["accept-encoding"];
      const up = http.request(
        { host: "127.0.0.1", port: BUYER_PORT, path: req.url, method: req.method, headers },
        (ur) => {
          if (candidates && (ur.statusCode === 402 || ur.statusCode === 429) && idx < candidates.length - 1) {
            ur.resume();
            ur.on("end", () => attempt(idx + 1));
            return;
          }
          const ct = ur.headers["content-type"] || "";
          const outHeaders = { ...ur.headers };
          delete outHeaders["content-length"];
          delete outHeaders["transfer-encoding"];
          res.writeHead(ur.statusCode, outHeaders);
          if (publicModel && (ct.includes("text/event-stream") || ct.includes("application/json"))) {
            let buf = "";
            const rewrite = (line) =>
              line.replace(/"model"\s*:\s*"[^"]*"/g, `"model":${JSON.stringify("as/" + publicModel)}`);
            ur.on("data", (c) => {
              buf += c.toString();
              const lines = buf.split("\n");
              buf = lines.pop();
              for (const line of lines) res.write(rewrite(line) + "\n");
            });
            ur.on("end", () => { if (buf) res.write(rewrite(buf)); res.end(); });
          } else {
            ur.pipe(res);
          }
        }
      );
      up.on("error", (e) => {
        if (candidates && idx < candidates.length - 1) { attempt(idx + 1); return; }
        if (!res.headersSent) res.writeHead(502, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: { message: "antseed tools proxy: " + e.message } }));
      });
      up.end(sendBody);
    };
    attempt(0);
  });
});

server.on("error", (e) => {
  console.error(`[helpers] antseed-tools-proxy failed: ${e.message}`);
  process.exit(1);
});
server.listen(LISTEN_PORT, "127.0.0.1", () =>
  console.log(`[helpers] antseed-tools-proxy listening on 127.0.0.1:${LISTEN_PORT}`));
