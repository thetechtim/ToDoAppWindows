import http from "node:http";
import { createReadStream } from "node:fs";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const dataDirectory = join(root, "data");
const dataFile = join(dataDirectory, "todos.json");
const groups = new Set(["focus", "next", "later"]);
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };

await mkdir(dataDirectory, { recursive: true });
try { await stat(dataFile); }
catch { await writeFile(dataFile, JSON.stringify({ version: 1, todos: [] }, null, 2) + "\n", { flag: "wx" }); }

function sendJson(response, status, value) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(JSON.stringify(value));
}

async function readRequestBody(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 1_000_000) throw new Error("Die Datei ist zu groß.");
  }
  return JSON.parse(body);
}

function validTodos(value) {
  return value && Array.isArray(value.todos) && value.todos.length <= 10000 && value.todos.every((todo) =>
    todo && typeof todo.id === "string" && todo.id.length <= 100 &&
    typeof todo.title === "string" && todo.title.trim().length > 0 && todo.title.length <= 120 &&
    groups.has(todo.group) && typeof todo.completed === "boolean");
}

let writeQueue = Promise.resolve();
const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://localhost");
    if (url.pathname === "/api/todos" && request.method === "GET") {
      const saved = JSON.parse(await readFile(dataFile, "utf8"));
      return sendJson(response, 200, validTodos(saved) ? saved : { version: 1, todos: [] });
    }
    if (url.pathname === "/api/todos" && request.method === "PUT") {
      const data = await readRequestBody(request);
      if (!validTodos(data)) return sendJson(response, 400, { error: "Ungültige Aufgabenliste." });
      writeQueue = writeQueue.catch(() => {}).then(async () => {
        const temporaryFile = `${dataFile}.tmp`;
        await writeFile(temporaryFile, JSON.stringify({ version: 1, todos: data.todos }, null, 2) + "\n", "utf8");
        await rename(temporaryFile, dataFile);
      });
      await writeQueue;
      return sendJson(response, 200, { saved: true });
    }
    if (url.pathname.startsWith("/api/")) return sendJson(response, 404, { error: "Schnittstelle nicht gefunden." });

    const relative = normalize(decodeURIComponent(url.pathname === "/" ? "index.html" : url.pathname.slice(1)));
    if (relative === "data" || relative.startsWith(`data${process.platform === "win32" ? "\\" : "/"}`)) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return response.end("Nicht gefunden");
    }
    const file = join(root, relative);
    if (!file.startsWith(root) || !(await stat(file).catch(() => null))?.isFile()) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return response.end("Nicht gefunden");
    }
    response.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-cache" });
    createReadStream(file).pipe(response);
  } catch (error) {
    if (response.headersSent) return response.destroy(error);
    sendJson(response, 500, { error: "Speichern fehlgeschlagen." });
  }
});

const port = Number(process.env.PORT ?? 4173);
server.listen(port, "127.0.0.1", () => console.log(`Klar ist bereit: http://localhost:${port}`));
