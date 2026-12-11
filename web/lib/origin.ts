/**
 * The public address this request came in on. Telegram webhooks use it, so they always point at the real site
 * even if APP_URL is missing or wrong. APP_URL is only the fallback.
 */
export function appOrigin(req: Request): string {
  const h = req.headers;
  const host = h.get("x-forwarded-host") || h.get("host") || "";
  const proto = h.get("x-forwarded-proto") || "https";
  if (host && !/^(localhost|127\.)/.test(host)) return `${proto}://${host}`;
  return (process.env.APP_URL || "").replace(/\/+$/, "");
}
