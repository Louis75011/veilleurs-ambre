import { defineConfig, type Plugin } from "vite";
import { existsSync, statSync, createReadStream, cpSync } from "node:fs";
import { resolve, extname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";

// Sert un dossier du projet (../assets, ../audio) sous /<prefix>/ en dev
// et le copie dans dist/<prefix>/ au build. Fichier absent => vrai 404 (pas de repli sur index.html).

const MIME: Record<string, string> = {
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".mp3": "audio/mpeg",
  ".txt": "text/plain; charset=utf-8",
};

interface Req { url?: string }
interface Res {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(body?: string): void;
}
interface Stream { pipe(dest: Res): void; on(ev: string, cb: () => void): void }

function staticDir(prefix: string, relDir: string): Plugin {
  const dir = fileURLToPath(new URL(relDir, import.meta.url));
  let outDir = "dist";
  let root = process.cwd();
  return {
    name: `veilleurs-static-${prefix}`,
    configResolved(config) {
      root = config.root;
      outDir = config.build.outDir;
    },
    configureServer(server) {
      server.middlewares.use(`/${prefix}/`, (reqRaw: unknown, resRaw: unknown) => {
        const req = reqRaw as Req;
        const res = resRaw as Res;
        const raw = (req.url ?? "/").split("?")[0] ?? "/";
        let rel = "";
        try {
          rel = decodeURIComponent(raw);
        } catch {
          rel = "";
        }
        const file = resolve(join(dir, rel));
        const inside = file === dir || file.startsWith(dir + sep);
        if (!inside || !existsSync(file) || !statSync(file).isFile()) {
          res.statusCode = 404;
          res.setHeader("Content-Type", "text/plain; charset=utf-8");
          res.end("Not found");
          return;
        }
        res.statusCode = 200;
        res.setHeader("Content-Type", MIME[extname(file).toLowerCase()] ?? "application/octet-stream");
        res.setHeader("Cache-Control", "no-cache");
        const stream = createReadStream(file) as unknown as Stream;
        stream.on("error", () => {
          res.statusCode = 500;
          res.end("Error");
        });
        stream.pipe(res);
      });
    },
    closeBundle() {
      if (!existsSync(dir)) return;
      cpSync(dir, resolve(root, outDir, prefix), { recursive: true });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [staticDir("assets", "../assets"), staticDir("audio", "../audio")],
  server: { port: 5173, strictPort: false },
  build: { target: "es2022", sourcemap: false, assetsDir: "bundle" },
});
