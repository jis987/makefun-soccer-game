// Tiny static server for playing Harbor Derby locally: node serve.ts
// Serves game/ at http://localhost:8080 with no dependencies.

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const gameRoot = join(dirname(fileURLToPath(import.meta.url)), "game");
const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  const rel = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
  const path = normalize(join(gameRoot, rel));
  if (!path.startsWith(gameRoot)) {
    res.writeHead(403).end("forbidden");
    return;
  }
  try {
    const body = await readFile(path);
    res.writeHead(200, { "Content-Type": types[extname(path)] || "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end("not found");
  }
});

server.listen(8080, () => {
  console.log("Harbor Derby at http://localhost:8080");
});
