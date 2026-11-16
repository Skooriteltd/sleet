import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Wordmark } from "@/components/studio/wordmark";
import { Button, Field, Input } from "@/components/ui";
import { GROK_PROVIDERS, authClient, signIn } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { lookupInvite, takeInvite } from "@/lib/sleet/fns";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { invite?: string } => ({
    invite: typeof search.invite === "string" && search.invite ? search.invite : undefined,
  }),
  component: Login,
});

function Login() {
  const { invite } = Route.useSearch();
  const { user, isPending } = useCurrentUserState();
  const [mode, setMode] = useState<"in" | "up">("up");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [lockedEmail, setLockedEmail] = useState(false);

  useEffect(() => {
    if (!invite) return;
    void lookupInvite({ data: invite }).then((result) => {
      if ("email" in result && result.email) {
        setEmail(result.email);
        setLockedEmail(true);
        setMode("up");
      } else if ("error" in result && result.error) setError(result.error);
    });
  }, [invite]);

  useEffect(() => {
    if (!user || !invite) return;
    void takeInvite({ data: invite }).finally(() => {
      window.location.assign("/app");
    });
  }, [user, invite]);

  if (isPending || (user && invite)) {
    return (
      <main className="grid min-h-screen place-items-center bg-paper">
        <div className="h-10 w-40 animate-pulse rounded-md bg-paper-2" />
      </main>
    );
  }
  if (user) return <Navigate to="/app" />;

  async function onSubmit() {
    setBusy(true);
    setError("");
    const result =
      mode === "up"
        ? await authClient.signUp.email({ name: name.trim() || "Studio", email: email.trim(), password, callbackURL: "/app" })
        : await authClient.signIn.email({ email: email.trim(), password, callbackURL: "/app" });
    setBusy(false);
    if (result.error) {
      setError(result.error.message ?? "Could not sign in.");
      return;
    }
    if (invite) {
      const accepted = await takeInvite({ data: invite });
      if ("error" in accepted && accepted.error) {
        setError(accepted.error);
        return;
      }
    }
    window.location.assign("/app");
  }

  return (
    <main className="grid min-h-screen bg-paper md:grid-cols-2">
      <section className="flex flex-col justify-between bg-ink px-6 py-8 text-paper md:px-10">
        <Wordmark tone="paper" />
        <div>
          <h1 className="font-display text-4xl leading-tight md:text-5xl">A studio for symbols that leave the building.</h1>
          <p className="mt-4 max-w-md text-paper/75">Sign in to mint codes, read the scan ledger, and issue keys with the exact scope a partner should have.</p>
        </div>
        <p className="mt-10 font-mono text-xs text-paper/50">Google, X, or email</p>
      </section>
      <section className="flex items-center px-6 py-10 md:px-12">
        <div className="w-full max-w-sm">
          <h2 className="font-display text-3xl">{mode === "up" ? "Create the studio" : "Welcome back"}</h2>
          <div className="mt-6 space-y-2">
            {GROK_PROVIDERS.map((provider) => (
              <Button
                key={provider.providerId}
                tone="ghost"
                className="w-full"
                onClick={() => void signIn(provider.providerId, { callbackURL: "/app" }).catch((err: unknown) => setError(err instanceof Error ? err.message : "Sign-in failed"))}
              >
                Continue with {provider.label}
              </Button>
            ))}
          </div>
          <p className="my-5 text-center font-mono text-xs text-muted">OR EMAIL</p>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void onSubmit();
            }}
          >
            {mode === "up" ? (
              <Field label="Name">
                <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
              </Field>
            ) : null}
            <Field label="Email">
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" readOnly={lockedEmail} />
            </Field>
            <Field label="Password" hint="At least 8 characters.">
              <Input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "up" ? "new-password" : "current-password"} />
            </Field>
            {error ? <p className="text-sm text-danger">{error}</p> : null}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Working…" : mode === "up" ? "Create account" : "Sign in"}
            </Button>
          </form>
          <button type="button" className="mt-4 text-sm text-ink-soft" onClick={() => setMode(mode === "up" ? "in" : "up")}>
            {mode === "up" ? "Already have a studio? Sign in" : "New here? Create an account"}
          </button>
          <p className="mt-6">
            <Link to="/" className="text-sm text-muted">
              Back to Sleet
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
