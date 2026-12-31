import { z } from "astro/zod";

export const slugSchema = z
  .string()
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "slugは半角の英小文字・数字・ハイフンで入力してください",
  );

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日付が不正です");

export const frontmatterSchema = z.object({
  title: z.string().min(1, "タイトルを入力してください"),
  description: z.string(),
  pubDate: isoDate,
  updatedDate: isoDate.optional(),
  heroImage: z.string().min(1, "絵文字を入力してください"),
  tags: z.array(z.string().min(1)),
});

export const saveRequestSchema = z.object({
  // 読み込んだ時点のファイルのハッシュ。nullなら新規作成
  version: z.string().nullable(),
  frontmatter: frontmatterSchema,
  body: z.string(),
});

export type Frontmatter = z.infer<typeof frontmatterSchema>;
export type SaveRequest = z.infer<typeof saveRequestSchema>;
export type Post = { version: string; frontmatter: Frontmatter; body: string };
export type PostSummary = { slug: string; title: string; pubDate: string };
