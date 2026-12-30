// Plays the three-player modes (Draft Onslaught, Rotating 1v1v1) on this PC: a local rooms server (wrangler dev), the
// web client (vite) pointed at it, and three browser windows, one per player. Nothing is deployed. Close the windows or
// press Ctrl+C to stop.
//   node tools/onslaught_local.mjs            the source, reloading as it changes
//   node tools/onslaught_local.mjs --built    the built web app, as a release would serve it
// Another copy of the repository can run its own servers beside these: ONSLAUGHT_ROOMS_PORT and ONSLAUGHT_PAGE_PORT.
// Needs the three-player engine (tools/onslaught_engine/build.sh), wrangler and Microsoft Edge.
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createServer, preview } from "vite";
import { chromium } from "@playwright/test";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE = path.join(
  ROOT,
  "android/web/vendor/onslaught/ocgcore.sync.wasm",
);
const ROOMS_PORT = Number(process.env.ONSLAUGHT_ROOMS_PORT) || 8799;
const PAGE_PORT = Number(process.env.ONSLAUGHT_PAGE_PORT) || 5199;
const ROOMS_URL = `http://127.0.0.1:${ROOMS_PORT}`;
const PAGE_URL = `http://127.0.0.1:${PAGE_PORT}/`;
const START_TIMEOUT_MS = 90000;
const POLL_MS = 500;
const PLAYERS = 3;

// Points the page at the local rooms server and lets its security policy reach it.
// A block body: vite runs whatever a configureServer hook returns, and use() returns the server.
function serveConfig(server) {
  server.middlewares.use("/multiplayer-config.json", (_, response) => {
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ signalingUrl: ROOMS_URL }));
  });
}
const allowRooms = (html) =>
  html.replace(
    "connect-src 'self'",
    `connect-src 'self' ${ROOMS_URL} ${ROOMS_URL.replace("http", "ws")}`,
  );
const localRooms = {
  name: "local-rooms",
  configureServer: serveConfig,
  transformIndexHtml: allowRooms,
};

// The same for the built files, which vite preview serves as they are.
const builtRooms = (dir) => ({
  name: "local-rooms-built",
  configurePreviewServer(server) {
    serveConfig(server);
    server.middlewares.use((request, response, next) => {
      const file = request.url.split("?")[0];
      if (file !== "/" && file !== "/index.html") return next();
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.end(
        allowRooms(fs.readFileSync(path.join(dir, "index.html"), "utf8")),
      );
    });
  },
});

// Builds the web app into a new temporary folder.
function buildWeb() {
  // The long form of the temporary folder: the bundler mis-resolves a short (8.3) Windows path.
  const temp = fs.realpathSync.native(os.tmpdir());
  const dir = path.join(
    fs.mkdtempSync(path.join(temp, "onslaught-web-")),
    "web",
  );
  console.log("Building the web app (a few minutes)…");
  execFileSync("python", ["-B", "tools/build_pwa.py", "--output", dir], {
    cwd: ROOT,
    stdio: ["ignore", "ignore", "inherit"],
  });
  return dir;
}

const port = { host: "127.0.0.1", port: PAGE_PORT, strictPort: true };

async function servePage(built) {
  // vite.config.mjs names its folders relative to the current one.
  process.chdir(ROOT);
  if (built) {
    const dir = buildWeb();
    return preview({
      configFile: false,
      root: path.dirname(dir),
      build: { outDir: path.basename(dir) },
      preview: port,
      plugins: [builtRooms(dir)],
    });
  }
  const server = await createServer({
    configFile: path.join(ROOT, "vite.config.mjs"),
    server: port,
    plugins: [localRooms],
  });
  return server.listen();
}

async function answers(url) {
  try {
    await fetch(url);
    return true;
  } catch {
    return false;
  }
}

async function waitFor(url) {
  const end = Date.now() + START_TIMEOUT_MS;
  while (!(await answers(url))) {
    if (Date.now() > end) throw Error(`${url} did not start`);
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

// Ends a child and what it started (wrangler runs its server as a grandchild).
function stopTree(child) {
  if (process.platform !== "win32") return void child.kill();
  try {
    execFileSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
      stdio: "ignore",
    });
  } catch {
    // Already gone.
  }
}

// Starts both servers. `state` = where the rooms are kept; a new empty folder by default.
export async function startServers({
  state = fs.mkdtempSync(path.join(os.tmpdir(), "onslaught-rooms-")),
  log = "ignore",
  built = false,
} = {}) {
  if (!fs.existsSync(ENGINE))
    throw Error("Build the engine first: tools/onslaught_engine/build.sh");
  if (await answers(ROOMS_URL))
    throw Error(`Something already listens on port ${ROOMS_PORT}`);
  // --local keeps everything on this PC; the empty key turns the official-build check off for this run only.
  const rooms = spawn(
    `wrangler dev --local --ip 127.0.0.1 --port ${ROOMS_PORT} --persist-to "${state}" --var BUILD_PUBLIC_KEY:`,
    {
      cwd: path.join(ROOT, "multiplayer/cloudflare"),
      shell: true,
      stdio: ["ignore", log, log],
    },
  );
  let page;
  const stop = async () => {
    stopTree(rooms);
    await page?.close();
  };
  try {
    page = await servePage(built);
    await waitFor(ROOMS_URL);
  } catch (error) {
    await stop();
    throw error;
  }
  return { url: PAGE_URL, stop };
}

async function main() {
  const servers = await startServers({
    log: "inherit",
    built: process.argv.includes("--built"),
  });
  const browser = await chromium.launch({
    channel: "msedge",
    headless: false,
  });
  const stop = async () => {
    await browser.close().catch(() => {});
    await servers.stop();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  let open = 0;
  for (let player = 0; player < PLAYERS; player++) {
    // A context of its own keeps each player's saves apart.
    const context = await browser.newContext({ viewport: null });
    const page = await context.newPage();
    open++;
    page.on("close", () => {
      if (--open === 0) stop();
    });
    await page.goto(servers.url);
  }
  console.log(`\nThree players are open at ${servers.url}. Ctrl+C stops.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) await main();
