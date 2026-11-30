"use client";

import { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2, Lock, Mail, TriangleAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isNetworkError } from "@/lib/offline/net";
import { safeRedirect } from "@/lib/auth/redirect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

/** After this many wrong attempts in a row the form pauses for a while. */
const MAX_FAILURES = 5;
const COOLDOWN_SECONDS = 30;

/** Brand header: the star on its own black tile (the artwork has a black background). */
function Brand() {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="rounded-2xl bg-black p-1.5 shadow-[0_0_44px_rgba(31,184,224,0.22)] ring-1 ring-white/10">
        <Image
          src="/sirius-mark-512.png"
          alt=""
          width={88}
          height={88}
          priority
          className="h-[88px] w-[88px] rounded-xl"
        />
      </div>
      <div className="text-center leading-none">
        <p className="font-heading text-3xl font-bold uppercase tracking-wide text-sirius-teal">
          Sirius
        </p>
        <p className="mt-1.5 font-heading text-[11px] font-medium uppercase tracking-[0.32em] text-sirius-subtext">
          Assurances
        </p>
      </div>
    </div>
  );
}

const DEACTIVATED = "Ce compte est désactivé. Contactez votre administrateur.";

/** Message for a failed sign-in. Wrong email and wrong password look the same on purpose. */
function describeError(error: { status?: number; code?: string; message?: string }): string {
  if (isNetworkError(error)) {
    return "Réseau indisponible. Vérifiez votre connexion et réessayez.";
  }
  if (error.status === 429 || error.code === "over_request_rate_limit") {
    return "Trop de tentatives. Patientez quelques minutes avant de réessayer.";
  }
  if (error.code === "user_banned") {
    return DEACTIVATED;
  }
  if (error.code === "email_not_confirmed") {
    return "Ce compte n'est pas encore activé. Contactez votre administrateur.";
  }
  return "Email ou mot de passe incorrect.";
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const destination = safeRedirect(params.get("redirect"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failures, setFailures] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  // Tick once a second while the form is paused, to show the countdown.
  useEffect(() => {
    if (lockedUntil <= now) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [lockedUntil, now]);

  const secondsLeft = Math.max(0, Math.ceil((lockedUntil - now) / 1000));
  const paused = secondsLeft > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (paused) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setError("Connexion impossible hors-ligne. Reconnectez-vous à Internet.");
      return;
    }

    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (signInError || !data.user) {
      const message = describeError(signInError ?? {});
      setError(message);
      setLoading(false);
      // Only wrong credentials count toward the pause (not network problems).
      if (message === "Email ou mot de passe incorrect.") {
        const next = failures + 1;
        if (next >= MAX_FAILURES) {
          setFailures(0);
          setNow(Date.now());
          setLockedUntil(Date.now() + COOLDOWN_SECONDS * 1000);
        } else {
          setFailures(next);
        }
      }
      return;
    }

    // A deactivated account must not get in, even with the right password.
    // The database hides the profile of a deactivated user, so a missing
    // profile is refused too.
    const { data: profile } = await supabase
      .from("profiles")
      .select("active")
      .eq("id", data.user.id)
      .maybeSingle();
    if (!profile || profile.active === false) {
      await supabase.auth.signOut();
      setError(DEACTIVATED);
      setLoading(false);
      return;
    }

    router.push(destination);
    router.refresh();
  };

  const trackCapsLock = (e: React.KeyboardEvent) =>
    setCapsLock(e.getModifierState("CapsLock"));

  return (
    <Card className="z-10 w-full max-w-md border-border bg-sirius-muted/80 shadow-xl backdrop-blur">
      <CardHeader className="items-center space-y-5 pb-4 text-center">
        <Brand />
        <div className="space-y-1">
          <CardTitle className="text-xl">Connexion</CardTitle>
          <CardDescription>Accédez à votre espace de courtage</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="vous@siriusassurances.com"
                className="pl-9"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "login-error" : undefined}
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Mot de passe</Label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={trackCapsLock}
                onKeyUp={trackCapsLock}
                placeholder="••••••••"
                className="px-9"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "login-error" : undefined}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={
                  showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"
                }
                aria-pressed={showPassword}
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {capsLock && (
              <p className="flex items-center gap-1.5 text-xs text-sirius-warning">
                <TriangleAlert className="h-3.5 w-3.5" />
                Verrouillage majuscules activé
              </p>
            )}
          </div>

          <div aria-live="polite">
            {error && (
              <p
                id="login-error"
                role="alert"
                className="rounded-md border border-sirius-danger/30 bg-sirius-danger/10 px-3 py-2 text-sm text-sirius-danger"
              >
                {error}
              </p>
            )}
            {paused && (
              <p className="mt-2 text-sm text-muted-foreground">
                Trop d&apos;essais. Nouvelle tentative possible dans{" "}
                <span className="font-semibold text-foreground">{secondsLeft} s</span>.
              </p>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={loading || paused}>
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {loading ? "Connexion…" : "Se connecter"}
          </Button>
        </form>

        <div className="mt-6 space-y-1 text-center text-xs text-muted-foreground">
          <p>Mot de passe oublié ? Contactez votre administrateur.</p>
          <p>Cabinet de courtage agréé — Dakar, Sénégal</p>
        </div>
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <div className="relative flex min-h-screen items-center justify-center bg-sirius-navy p-4">
      <div
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          background:
            "radial-gradient(640px circle at 50% 0%, rgba(234,193,75,0.09), transparent 70%), radial-gradient(520px circle at 50% 100%, rgba(31,184,224,0.07), transparent 70%)",
        }}
      />
      {/* useSearchParams needs a Suspense boundary during static rendering. */}
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
