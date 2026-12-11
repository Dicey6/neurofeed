"use client";
import { browserClient } from "./supabase";

/** fetch() against our own API with the user's session token attached. */
export async function apiFetch(path: string, init: RequestInit = {}) {
  const { data } = await browserClient().auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(path, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init.headers || {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}

/** Upload a file to our own API (multipart, so no JSON content-type). */
export async function apiUpload(path: string, form: FormData, method = "POST") {
  const { data } = await browserClient().auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(path, { method, body: form, headers: token ? { authorization: `Bearer ${token}` } : {} });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Upload failed (${res.status})`);
  return json;
}
