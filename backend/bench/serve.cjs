// Serves a benchmark result so it can be opened in a browser: node bench/serve.cjs flowdesk [port]
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "out", process.argv[2] || "flowdesk"), port = Number(process.argv[3] || 4173);
const mime = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".txt": "text/plain" };
http.createServer((q, res) => { let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f)) { res.statusCode = 404; res.end("Not found"); return; } res.setHeader("content-type", mime[path.extname(f)] || "application/octet-stream"); res.end(fs.readFileSync(f)); }).listen(port, "127.0.0.1", () => console.log(`http://127.0.0.1:${port}/`));
