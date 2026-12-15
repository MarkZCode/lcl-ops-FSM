"use client";

import { useState } from "react";
import { FiEye, FiEyeOff } from "react-icons/fi";
import { useAuth } from "@/lib/auth";

export default function LoginScreen() {
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const markSignedIn = () => {
    try {
      sessionStorage.setItem("lcl-welcome", "1");
    } catch {}
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    const res = await login(identifier, password);
    if (res.ok) {
      markSignedIn();
      fetch("/api/auth/check-ip", { method: "POST" }).catch(() => {});
      window.location.href = "/";
    } else {
      setError(res.error || "Invalid username or password.");
      setBusy(false);
    }
  };

  const field =
    "w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-base text-white placeholder:text-white/35 outline-none transition focus:border-emerald-500/70";

  return (
    <div
      className="flex min-h-[var(--app-height,100dvh)] w-full items-center justify-center bg-black px-6 py-10"
      style={{ colorScheme: "dark" }}
    >
      <div className="w-full max-w-[320px]">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/lcl-logo.png" alt="LCL Ops" className="h-10 w-10 object-contain" />
        </span>

        <form onSubmit={submit} className="mt-8 space-y-3">
          <input
            type="text"
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="username"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="Username"
            autoFocus
            className={field}
          />

          <div className="relative">
            <input
              type={show ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className={`${field} pr-11`}
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-white/40 transition hover:text-white"
              aria-label={show ? "Hide password" : "Show password"}
            >
              {show ? <FiEyeOff className="h-4 w-4" /> : <FiEye className="h-4 w-4" />}
            </button>
          </div>

          {error && <p className="text-center text-[13px] text-rose-400">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-emerald-600 py-3 text-[15px] font-semibold text-white transition hover:bg-emerald-500 active:scale-[0.99] disabled:opacity-50"
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
