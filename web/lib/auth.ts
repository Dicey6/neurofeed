import { adminClient } from "./supabase";

/** Resolve the logged-in user from an `Authorization: Bearer <jwt>` header. */
export async function userFromRequest(req: Request) {
  const h = req.headers.get("authorization") || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  if (!token) return null;
  const { data, error } = await adminClient().auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}
