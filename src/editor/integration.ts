import type { IncomingMessage, ServerResponse } from "node:http";
import { buffer } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";
import { z } from "astro/zod";
import { saveRequestSchema, slugSchema } from "./post";
import { ConflictError, createPostStore } from "./postStore";

const IMAGE_EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/svg+xml": "svg",
};

function toStem(filename: string): string {
  const stem = filename
    .replace(/\.[^.]*$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return stem || "image";
}

function createApi(root: string) {
  const store = createPostStore(root);

  return async (req: IncomingMessage): Promise<unknown> => {
    const [resource, rawSlug, filename] = new URL(
      req.url ?? "/",
      "http://localhost",
    ).pathname
      .split("/")
      .slice(1)
      .map(decodeURIComponent);
    const route = `${req.method} ${resource}`;

    if (route === "GET posts" && !rawSlug) return store.list();

    const slug = slugSchema.parse(rawSlug);
    switch (route) {
      case "GET posts":
        return store.read(slug);
      case "PUT posts": {
        const body: unknown = JSON.parse((await buffer(req)).toString("utf8"));
        return store.save(slug, saveRequestSchema.parse(body));
      }
      case "PUT images": {
        const extension = IMAGE_EXTENSIONS[req.headers["content-type"] ?? ""];
        if (!extension) throw new Error("対応していない画像形式です");
        return store.saveImage(slug, {
          stem: toStem(filename ?? ""),
          extension,
          data: await buffer(req),
        });
      }
      default:
        throw new Error(`未対応のリクエストです: ${route}`);
    }
  };
}

function sendJson(res: ServerResponse, status: number, value: unknown) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(value));
}

function toMessage(error: unknown): string {
  if (error instanceof z.ZodError) {
    return error.issues.map((issue) => issue.message).join("\n");
  }
  return error instanceof Error ? error.message : String(error);
}

// astro devのときだけ /editor を追加する。ビルド結果には何も含めない
export default function editor(): AstroIntegration {
  return {
    name: "blog-editor",
    hooks: {
      "astro:config:setup": ({
        command,
        config,
        injectRoute,
        updateConfig,
      }) => {
        if (command !== "dev") return;

        injectRoute({
          pattern: "/editor",
          entrypoint: new URL("./page.astro", import.meta.url),
        });

        const api = createApi(fileURLToPath(config.root));
        updateConfig({
          vite: {
            optimizeDeps: { include: ["@mdxeditor/editor"] },
            plugins: [
              {
                name: "blog-editor-api",
                configureServer(server) {
                  server.middlewares.use("/editor/api", (req, res) => {
                    api(req).then(
                      (value) => sendJson(res, 200, value),
                      (error: unknown) =>
                        sendJson(
                          res,
                          error instanceof ConflictError ? 409 : 400,
                          {
                            message: toMessage(error),
                          },
                        ),
                    );
                  });
                },
              },
            ],
          },
        });
      },
    },
  };
}
