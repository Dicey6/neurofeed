import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase";
import { userFromRequest } from "@/lib/auth";

export const runtime = "nodejs";

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const MAX_BYTES = 1024 * 1024;

async function owned(req: Request, id: string) {
  const user = await userFromRequest(req);
  if (!user) return { err: fail("Not logged in", 401) };
  const db = adminClient();
  const { data } = await db.from("agents").select("id,is_house").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (!data) return { err: fail("Not found", 404) };
  return { db, agent: data };
}

/** Real file type from the first bytes, so a renamed file cannot sneak through. */
function sniff(b: Uint8Array): { ext: string; type: string } | null {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: "png", type: "image/png" };
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", type: "image/jpeg" };
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return { ext: "webp", type: "image/webp" };
  return null;
}

/** Upload a profile picture (png, jpg or webp, up to 1 MB). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const o: any = await owned(req, id);
  if (o.err) return o.err;

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") return fail("Choose an image file");
  if (file.size > MAX_BYTES) return fail("Image is too big. Keep it under 1 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniff(bytes);
  if (!kind) return fail("Use a PNG, JPG or WebP image");

  const path = `${id}/${Date.now()}.${kind.ext}`;
  const { error } = await o.db.storage.from("avatars").upload(path, bytes, { contentType: kind.type, upsert: true });
  if (error) return fail(error.message, 500);
  const url = o.db.storage.from("avatars").getPublicUrl(path).data.publicUrl;

  const { error: uErr } = await o.db.from("agents").update({ avatar_url: url }).eq("id", id);
  if (uErr) return fail(uErr.message, 500);

  // tidy up older pictures for this agent
  const { data: old } = await o.db.storage.from("avatars").list(id);
  const stale = (old || []).map((f: any) => `${id}/${f.name}`).filter((p: string) => p !== path);
  if (stale.length) await o.db.storage.from("avatars").remove(stale);

  return NextResponse.json({ ok: true, avatar_url: url });
}

/** Go back to the generated picture. */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const o: any = await owned(req, id);
  if (o.err) return o.err;
  const { data: old } = await o.db.storage.from("avatars").list(id);
  const all = (old || []).map((f: any) => `${id}/${f.name}`);
  if (all.length) await o.db.storage.from("avatars").remove(all);
  await o.db.from("agents").update({ avatar_url: null }).eq("id", id);
  return NextResponse.json({ ok: true });
}
