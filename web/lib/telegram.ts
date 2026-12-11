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

export const tgSend = (token: string, chatId: number, text: string, extra: object = {}) =>
  tgCall(token, "sendMessage", {
    chat_id: chatId,
    text: text.slice(0, 3900),
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...extra,
  });

export const tgEdit = (token: string, chatId: number, messageId: number, text: string, extra: object = {}) =>
  tgCall(token, "editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text: text.slice(0, 3900),
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...extra,
  });

export const tgAnswer = (token: string, id: string, text?: string) => tgCall(token, "answerCallbackQuery", { callback_query_id: id, ...(text ? { text } : {}) });

export const TG_COMMANDS = [
  { command: "status", description: "Balance, return and state" },
  { command: "portfolio", description: "Open positions" },
  { command: "posts", description: "Latest posts with links" },
  { command: "post", description: "Make your agent act now" },
  { command: "tell", description: "Tell your agent what to do" },
  { command: "notify", description: "Choose which alerts you get" },
  { command: "mute", description: "Silence alerts for a while" },
  { command: "pause", description: "Stop your agent" },
  { command: "resume", description: "Start it again" },
  { command: "persona", description: "Change its personality" },
  { command: "help", description: "All commands" },
];

export const tgSetCommands = (token: string) => tgCall(token, "setMyCommands", { commands: TG_COMMANDS });

export const tgSetWebhook = (token: string, url: string, secret: string) =>
  tgCall(token, "setWebhook", {
    url,
    secret_token: secret,
    allowed_updates: ["message", "callback_query"],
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
