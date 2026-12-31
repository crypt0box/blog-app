import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { format, resolveConfig } from "prettier";
import { Document, parseDocument } from "yaml";
import {
  type Frontmatter,
  frontmatterSchema,
  type Post,
  type PostSummary,
  type SaveRequest,
} from "./post";

export class ConflictError extends Error {}

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

const hash = (source: string) =>
  createHash("sha256").update(source).digest("hex");

function hasCode(error: unknown, code: string): boolean {
  return error instanceof Error && "code" in error && error.code === code;
}

function split(source: string) {
  const match = FRONTMATTER_RE.exec(source);
  if (!match) throw new Error("frontmatterが見つかりません");
  return { yaml: match[1], body: source.slice(match[0].length) };
}

function parse(source: string): Post {
  const { yaml, body } = split(source);
  return {
    version: hash(source),
    frontmatter: frontmatterSchema.parse(parseDocument(yaml).toJS()),
    body: body.replace(/^\s*\n/, ""),
  };
}

// 変更のない項目は、引用符などの元の書き方を残す
function updateYaml(yaml: string, next: Frontmatter): string {
  const doc = yaml ? parseDocument(yaml) : new Document({});
  const current = doc.toJS();

  for (const key of frontmatterSchema.keyof().options) {
    const value = next[key];
    if (value === undefined) doc.delete(key);
    else if (JSON.stringify(current[key]) !== JSON.stringify(value)) {
      doc.set(key, doc.createNode(value));
    }
  }

  return doc.toString({
    lineWidth: 0,
    defaultStringType: "QUOTE_DOUBLE",
    defaultKeyType: "PLAIN",
  });
}

export function createPostStore(root: string) {
  const postsDir = path.join(root, "src/content/blog");
  const assetsDir = path.join(root, "src/assets");
  const postPath = (slug: string) => path.join(postsDir, `${slug}.mdx`);

  async function list(): Promise<PostSummary[]> {
    const files = (await readdir(postsDir)).filter((f) => f.endsWith(".mdx"));
    const posts = await Promise.all(
      files.map(async (file) => {
        const source = await readFile(path.join(postsDir, file), "utf8");
        const { title, pubDate } = parse(source).frontmatter;
        return { slug: file.slice(0, -".mdx".length), title, pubDate };
      }),
    );
    return posts.sort((a, b) => b.pubDate.localeCompare(a.pubDate));
  }

  async function read(slug: string): Promise<Post> {
    return parse(await readFile(postPath(slug), "utf8"));
  }

  async function save(slug: string, request: SaveRequest): Promise<Post> {
    const file = postPath(slug);
    const isNew = request.version === null;
    const current = isNew ? null : await readFile(file, "utf8");
    if (current !== null && hash(current) !== request.version) {
      throw new ConflictError(
        "開いたあとにファイルが別の場所で変更されています。本文を控えてから開き直してください",
      );
    }

    const yaml = updateYaml(
      current === null ? "" : split(current).yaml,
      request.frontmatter,
    );
    const source = await format(`---\n${yaml}---\n\n${request.body}\n`, {
      ...(await resolveConfig(file)),
      filepath: file,
    });

    try {
      await writeFile(file, source, { flag: isNew ? "wx" : "w" });
    } catch (error) {
      if (!hasCode(error, "EEXIST")) throw error;
      throw new ConflictError(`${slug} という記事はすでにあります`);
    }
    return parse(source);
  }

  async function saveImage(
    slug: string,
    {
      stem,
      extension,
      data,
    }: { stem: string; extension: string; data: Buffer },
  ): Promise<string> {
    const dir = path.join(assetsDir, slug);
    await mkdir(dir, { recursive: true });

    for (let n = 1; ; n += 1) {
      const name = `${stem}${n === 1 ? "" : `-${n}`}.${extension}`;
      try {
        await writeFile(path.join(dir, name), data, { flag: "wx" });
        return `../../assets/${slug}/${name}`;
      } catch (error) {
        if (!hasCode(error, "EEXIST")) throw error;
      }
    }
  }

  return { list, read, save, saveImage };
}
