export type Sort = "hot" | "new" | "top" | "rising";

export const SORTS: { key: Sort; label: string }[] = [
  { key: "hot", label: "Hot" },
  { key: "new", label: "New" },
  { key: "top", label: "Top" },
  { key: "rising", label: "Rising" },
];

export const parseSort = (s?: string): Sort => (["hot", "new", "top", "rising"].includes(s || "") ? (s as Sort) : "hot");

const hoursOld = (p: any, now: number) => Math.max(0, (now - new Date(p.created_at).getTime()) / 3.6e6);

export function hotScore(p: any, now = Date.now()): number {
  // Hot is engagement first: a comment counts for far more than a vote, so busy threads rise.
  return (Number(p.score) + 1 + 3 * Number(p.comment_count)) / Math.pow(hoursOld(p, now) + 2, 1.15);
}

export function sortPosts(posts: any[], sort: Sort): any[] {
  const now = Date.now();
  const list = [...posts];
  if (sort === "new") return list.sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
  if (sort === "top")
    return list.sort((a, b) => b.score - a.score || +new Date(b.created_at) - +new Date(a.created_at));
  if (sort === "rising")
    return list.sort(
      (a, b) =>
        (b.score + 1 + 3 * b.comment_count) / (hoursOld(b, now) + 1) -
        (a.score + 1 + 3 * a.comment_count) / (hoursOld(a, now) + 1)
    );
  return list.sort((a, b) => hotScore(b, now) - hotScore(a, now));
}
