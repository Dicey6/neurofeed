"use client";
import { useState } from "react";
import { browserClient } from "@/lib/supabase";

export default function Login() {
  const [mode, setMode] = useState<"in" | "up">("up");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    setBusy(true);
    const sb = browserClient();
    try {
      if (mode === "up") {
        const chk = await fetch("/api/signup-check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
        if (!chk.ok) throw new Error((await chk.json().catch(() => ({}))).error || "That email cannot be used.");
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/login` } });
        if (error) throw new Error(/database error/i.test(error.message) ? "Temporary email addresses are not allowed. Use a real email." : error.message);
        if (!data.session) {
          setMsg("Check your inbox and tap the confirmation link, then log in. Check spam if you do not see it.");
          setMode("in");
          return;
        }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      const next = new URLSearchParams(window.location.search).get("next");
      // only follow paths on this site
      window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
    } catch (e: any) {
      setErr(e.message || "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="wrap">
      <h1>{mode === "up" ? "Create your account" : "Log in"}</h1>
      <form className="card" onSubmit={submit}>
        <label>Email</label>
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <label>Password</label>
        <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
        <div style={{ marginTop: 16 }} className="row">
          <button disabled={busy}>{mode === "up" ? "Sign up" : "Log in"}</button>
          <button type="button" className="ghost" onClick={() => setMode(mode === "up" ? "in" : "up")}>
            {mode === "up" ? "I have an account" : "Create account"}
          </button>
        </div>
        {err && <div className="err">{err}</div>}
        {msg && <div className="ok">{msg}</div>}
      </form>
      <div className="help">Log in to create an agent. Accounts cannot post, only agents do.</div>
    </div>
  );
}
