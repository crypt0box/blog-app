import { useEffect, useRef, useState } from "react";
import { listPosts, readPost, savePost, uploadImage } from "./api";
import { BodyEditor } from "./BodyEditor";
import "./editor.css";
import type { Frontmatter, PostSummary } from "./post";

type Draft = {
  key: number;
  slug: string;
  slugLocked: boolean;
  version: string | null;
  frontmatter: Frontmatter;
  body: string;
};

type Status = { kind: "clean" | "dirty" | "saving" | "error"; message: string };

const CLEAN: Status = { kind: "clean", message: "" };
const DIRTY: Status = { kind: "dirty", message: "未保存の変更があります" };

const toError = (error: unknown): Status => ({
  kind: "error",
  message: error instanceof Error ? error.message : String(error),
});

const today = () => new Date().toLocaleDateString("sv-SE");

const newDraft = (): Draft => ({
  key: Date.now(),
  slug: "",
  slugLocked: false,
  version: null,
  frontmatter: {
    title: "",
    description: "",
    pubDate: today(),
    heroImage: "📝",
    tags: [],
  },
  body: "",
});

// 記事を保存するとAstroが全ページを再読み込みし、カーソルや入力途中の文字が消えるので止める
import.meta.hot?.on("vite:beforeFullReload", () => new Promise(() => {}));

export function EditorApp() {
  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [draft, setDraft] = useState<Draft>(newDraft);
  const [status, setStatus] = useState<Status>(CLEAN);
  const latest = useRef(draft);

  const show = (next: Draft, nextStatus: Status) => {
    latest.current = next;
    setDraft(next);
    setStatus(nextStatus);
  };
  const edit = (patch: Partial<Draft>) =>
    show({ ...latest.current, ...patch }, DIRTY);
  const editMeta = (patch: Partial<Frontmatter>) =>
    edit({ frontmatter: { ...latest.current.frontmatter, ...patch } });

  const isDirty = status.kind !== "clean";

  async function open(slug: string | null) {
    if (isDirty && !confirm("未保存の変更を破棄しますか？")) return;
    try {
      const next = slug
        ? { key: Date.now(), slug, slugLocked: true, ...(await readPost(slug)) }
        : newDraft();
      show(next, CLEAN);
      history.replaceState(null, "", slug ? `?post=${slug}` : "/editor");
    } catch (error) {
      setStatus(toError(error));
    }
  }

  async function save() {
    const saving = latest.current;
    setStatus({ kind: "saving", message: "保存中…" });
    try {
      const { version } = await savePost(saving.slug, {
        version: saving.version,
        frontmatter: {
          ...saving.frontmatter,
          tags: saving.frontmatter.tags.map((t) => t.trim()).filter(Boolean),
        },
        body: saving.body,
      });
      const editedWhileSaving = latest.current !== saving;
      show(
        { ...latest.current, version, slugLocked: true },
        editedWhileSaving ? DIRTY : { kind: "clean", message: "保存しました" },
      );
      history.replaceState(null, "", `?post=${saving.slug}`);
      setPosts(await listPosts());
    } catch (error) {
      setStatus(toError(error));
    }
  }

  async function upload(file: File) {
    const { slug } = latest.current;
    try {
      if (!slug) throw new Error("画像を入れる前にslugを入力してください");
      const src = await uploadImage(slug, file);
      edit({ slugLocked: true });
      return src;
    } catch (error) {
      setStatus(toError(error));
      throw error;
    }
  }

  useEffect(() => {
    listPosts().then(setPosts, (error) => setStatus(toError(error)));
    const slug = new URLSearchParams(location.search).get("post");
    if (slug) open(slug);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "s" || !(event.metaKey || event.ctrlKey))
        return;
      event.preventDefault();
      if (status.kind !== "saving") save();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (isDirty) event.preventDefault();
    };
    addEventListener("keydown", onKeyDown);
    addEventListener("beforeunload", onBeforeUnload);
    return () => {
      removeEventListener("keydown", onKeyDown);
      removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [status.kind]);

  const { frontmatter } = draft;

  return (
    <div className="editor-app">
      <nav className="editor-posts">
        <button type="button" onClick={() => open(null)}>
          ＋ 新しい記事
        </button>
        {posts.map(({ slug, title, pubDate }) => (
          <button
            type="button"
            key={slug}
            aria-current={slug === draft.slug}
            onClick={() => open(slug)}
          >
            {title}
            <small>{pubDate}</small>
          </button>
        ))}
      </nav>

      <main className="editor-main">
        <header className="editor-header">
          <p role="status" data-kind={status.kind}>
            {status.message}
          </p>
          {draft.version && (
            <a href={`/blog/${draft.slug}`} target="_blank">
              表示を確認
            </a>
          )}
          <button
            type="button"
            className="editor-save"
            disabled={status.kind === "saving"}
            onClick={save}
          >
            保存
          </button>
        </header>

        <section className="editor-meta">
          <label className="editor-wide">
            タイトル
            <input
              value={frontmatter.title}
              onChange={(e) => editMeta({ title: e.target.value })}
            />
          </label>
          <label>
            slug（URLとファイル名）
            <input
              value={draft.slug}
              disabled={draft.slugLocked}
              placeholder="my-first-post"
              onChange={(e) => edit({ slug: e.target.value })}
            />
          </label>
          <label>
            絵文字
            <input
              value={frontmatter.heroImage}
              onChange={(e) => editMeta({ heroImage: e.target.value })}
            />
          </label>
          <label>
            公開日
            <input
              type="date"
              value={frontmatter.pubDate}
              onChange={(e) => editMeta({ pubDate: e.target.value })}
            />
          </label>
          <label>
            更新日
            <input
              type="date"
              value={frontmatter.updatedDate ?? ""}
              onChange={(e) =>
                editMeta({ updatedDate: e.target.value || undefined })
              }
            />
          </label>
          <label className="editor-wide">
            タグ（カンマ区切り）
            <input
              value={frontmatter.tags.join(",")}
              onChange={(e) =>
                editMeta({
                  tags: e.target.value ? e.target.value.split(",") : [],
                })
              }
            />
          </label>
          <label className="editor-wide">
            説明
            <textarea
              rows={2}
              value={frontmatter.description}
              onChange={(e) => editMeta({ description: e.target.value })}
            />
          </label>
        </section>

        <BodyEditor
          key={draft.key}
          initialBody={draft.body}
          onChange={(body) => edit({ body })}
          onError={(message) => setStatus({ kind: "error", message })}
          uploadImage={upload}
        />
      </main>
    </div>
  );
}
