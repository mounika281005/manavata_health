"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Activity, AlertCircle, LockKeyhole } from "lucide-react";
import { authApi, isBackendConfigured } from "@/services/api/health-service";
import { useDemoMode } from "@/services/demo/demo-mode";

export function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const demoMode = useDemoMode();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const configured = isBackendConfigured();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await authApi.login(email, password);
      const next = searchParams.get("next");
      router.replace(next?.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to sign in. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="auth-page"><section className="auth-card" aria-labelledby="login-title">
    <div className="auth-brand"><span className="auth-mark"><Activity size={23} /></span><div><strong>MANAVATA</strong><span>Health & Medical Camps</span></div></div>
    <div className="auth-heading"><span className="eyebrow">Secure workspace</span><h1 id="login-title">Sign in to Manavata</h1><p>Use your organization account to continue.</p></div>
    {error && <div className="notice-banner api-disconnected" role="alert"><AlertCircle size={15} />{error}</div>}
    {!configured && <div className="notice-banner api-disconnected" role="status">The live API is not configured. Set <code>NEXT_PUBLIC_MANAVATA_API_ENABLED=true</code> and configure PostgreSQL to enable sign-in.</div>}
    {demoMode.enabled && <div className="notice-banner" role="status">Demo Mode is active. Turn it off in Settings before connecting a live account.</div>}
    <form onSubmit={submit} className="auth-form">
      <label className="form-field"><span className="form-label">Email address</span><input className="form-control" type="email" autoComplete="username" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
      <label className="form-field"><span className="form-label">Password</span><input className="form-control" type="password" autoComplete="current-password" required maxLength={256} value={password} onChange={(event) => setPassword(event.target.value)} /></label>
      <button className="button button-primary auth-submit" type="submit" disabled={busy || !configured || demoMode.enabled}><LockKeyhole size={15} />{busy ? "Signing in…" : "Sign in"}</button>
    </form>
    <p className="auth-footnote">Access is protected by server-side role permissions and an expiring secure session.</p>
  </section><div className="auth-footer">Manavata · Healthy communities</div></main>;
}
