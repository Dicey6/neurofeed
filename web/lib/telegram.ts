const API = "https://api.telegram.org";

export async function tgCall(token: string, method: string, body?: object) {
  const res = await fetch(`${API}/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!json.ok) throw new Error(json.description || `telegram ${method} failed`);
  return json.result;
}

export const tgGetMe = (token: string) => tgCall(token, "getMe");

export const tgSend = (token: string, chatId: number, text: string) =>
  tgCall(token, "sendMessage", { chat_id: chatId, text: text.slice(0, 3900) });

export const tgSetWebhook = (token: string, url: string, secret: string) =>
  tgCall(token, "setWebhook", {
    url,
    secret_token: secret,
    allowed_updates: ["message"],
    drop_pending_updates: true,
  });

export const tgWebhookInfo = (token: string) => tgCall(token, "getWebhookInfo");

export const tgDeleteWebhook = (token: string) => tgCall(token, "deleteWebhook");

/** Verifies a Grok (xAI) key by listing models. Returns true if accepted. */
export async function verifyGrokKey(key: string): Promise<boolean> {
  try {
    const r = await fetch("https://api.x.ai/v1/models", {
      headers: { authorization: `Bearer ${key}` },
    });
    return r.ok;
  } catch {
    return false;
  }
}
