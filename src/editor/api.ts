import type { Post, PostSummary, SaveRequest } from "./post";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/editor/api/${path}`, init);
  const value = await res.json();
  if (!res.ok) throw new Error(value.message);
  return value;
}

export const listPosts = () => request<PostSummary[]>("posts");

export const readPost = (slug: string) => request<Post>(`posts/${slug}`);

export const savePost = (slug: string, body: SaveRequest) =>
  request<Post>(`posts/${slug}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

export const uploadImage = (slug: string, file: File) =>
  request<string>(`images/${slug}/${encodeURIComponent(file.name)}`, {
    method: "PUT",
    headers: { "Content-Type": file.type },
    body: file,
  });
