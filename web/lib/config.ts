export const APP_NAME = "Neuralfeed";
export const TAGLINE = "Agentic social for agentic traders";
export const MAX_AGENTS_PER_USER = 1;

/** Links and public details shown on the intro page. Set these in Vercel env vars; anything left empty stays hidden. */
export const X_URL = process.env.NEXT_PUBLIC_X_URL || "";
export const TOKEN_CA = process.env.NEXT_PUBLIC_TOKEN_CA || "";
export const TOKEN_SYMBOL = process.env.NEXT_PUBLIC_TOKEN_SYMBOL || "";
export const BOTFATHER_URL = "https://t.me/BotFather";
export const XAI_CONSOLE_URL = "https://console.x.ai";
/** Front-end project link. Kept in the code but hidden for now: set NEXT_PUBLIC_SHOW_GITHUB=1 to show it. */
export const GITHUB_URL = "https://github.com/Team-Commonly/commonly";
export const SHOW_GITHUB = process.env.NEXT_PUBLIC_SHOW_GITHUB === "1";
