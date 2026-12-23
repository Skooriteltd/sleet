import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Wordmark } from "@/components/studio/wordmark";
import { Button, Field, Input } from "@/components/ui";
import { GROK_PROVIDERS, authClient, signIn } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { fetchPublicConfig, lookupInvite, takeInvite } from "@/lib/sleet/fns";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { invite?: string; token?: string; error?: string } => ({
    invite: typeof search.invite === "string" && search.invite ? search.invite : undefined,
    token: typeof search.token === "string" && search.token ? search.token : undefined,
    error: typeof search.error === "string" && search.error ? search.error : undefined,
  }),
  component: Login,
});

function linkProblem(code: string | undefined): string {
  if (code === "TOKEN_EXPIRED") return "That link has expired. Ask for another.";
  if (code === "INVALID_TOKEN") return "That link is no longer valid. Ask for another.";
  return "";
}

function Login() {
  const { invite, token, error: linkError } = Route.useSearch();
  const { user, isPending } = useCurrentUserState();
  const config = useQuery({ queryKey: ["public-config"], queryFn: () => fetchPublicConfig() });
  const canCreate = Boolean(invite) || config.data?.openSignup === true;
  const mail = config.data?.mail === true;
  const [mode, setMode] = useState<"in" | "up" | "forgot" | "sent" | "reset">(token ? "reset" : "in");
  const [letter, setLetter] = useState<"reset" | "verify">("reset");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(linkProblem(linkError));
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
    if (!canCreate && mode === "up") setMode("in");
  }, [canCreate, mode]);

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
    if (mode === "sent") return;
    setBusy(true);
    setError("");
    if (mode === "forgot") {
      const result = await authClient.requestPasswordReset({ email: email.trim(), redirectTo: "/login" });
      setBusy(false);
      if (result.error) {
        setError(result.error.message ?? "Could not send the reset.");
        return;
      }
      setLetter("reset");
      setMode("sent");
      return;
    }
    if (mode === "reset") {
      if (!token) {
        setBusy(false);
        setError("This reset link is missing its token.");
        return;
      }
      const result = await authClient.resetPassword({ newPassword: password, token });
      setBusy(false);
      if (result.error) {
        setError(result.error.message ?? "Could not reset the password.");
        return;
      }
      setPassword("");
      setNotice("Password updated. Sign in with the new one.");
      setMode("in");
      window.history.replaceState(null, "", "/login");
      return;
    }
    const result =
      mode === "up"
        ? await authClient.signUp.email({ name: name.trim() || "Studio", email: email.trim(), password, callbackURL: "/login" })
        : await authClient.signIn.email({ email: email.trim(), password, callbackURL: "/login" });
    setBusy(false);
    if (result.error) {
      const unverified = /not verified/i.test(result.error.message ?? "") || result.error.code === "EMAIL_NOT_VERIFIED";
      if (unverified && mail) {
        setLetter("verify");
        setNotice("");
        setError("");
        setMode("sent");
        return;
      }
      setError(result.error.message ?? "Could not sign in.");
      return;
    }
    if (mode === "up" && mail && result.data?.user && result.data.user.emailVerified === false) {
      setLetter("verify");
      setMode("sent");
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
    <main className="min-h-screen bg-paper md:grid md:grid-cols-2">
      <section className="bg-ink px-6 py-6 text-paper md:flex md:flex-col md:justify-between md:px-10 md:py-8">
        <Wordmark tone="paper" />
        <div className="mt-8 hidden md:block">
          <h1 className="font-display text-5xl leading-tight">A studio for symbols that leave the building.</h1>
          <p className="mt-4 max-w-md text-paper/75">Sign in to mint codes, read the scan ledger, and issue keys with the exact scope a partner should have.</p>
        </div>
        <p className="mt-10 hidden font-mono text-xs text-paper/50 md:block">Google, X, or email</p>
      </section>
      <section className="flex items-center px-6 py-8 md:px-12 md:py-10">
        <div className="w-full max-w-sm">
          <h2 className="font-display text-3xl">
            {mode === "up" ? "Create the studio" : mode === "sent" ? (letter === "verify" ? "Confirm your email" : "Reset the password") : mode === "forgot" ? "Reset the password" : mode === "reset" ? "Choose a new password" : "Welcome back"}
          </h2>
          {mode === "up" ? <p className="mt-2 text-sm text-ink-soft">Free. A studio holds 200 symbols.{mail ? " Confirm the email before the studio opens." : ""}</p> : null}
          {mode === "sent" && letter === "verify" ? <p className="mt-2 text-sm text-ink-soft">Open the message and confirm this address. The studio opens after that. The link expires in one hour.</p> : null}
          {mode === "sent" && letter === "reset" ? <p className="mt-2 text-sm text-ink-soft">If the account can receive mail, the link is on its way. It expires in one hour.</p> : null}
          {notice ? <p className="mt-2 text-sm text-signal">{notice}</p> : null}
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
            {mode !== "reset" ? (
              <Field label="Email">
                <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" readOnly={lockedEmail} />
              </Field>
            ) : null}
            {mode === "forgot" || mode === "sent" ? null : (
              <Field label="Password" hint="At least 8 characters.">
                <Input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "up" || mode === "reset" ? "new-password" : "current-password"} />
              </Field>
            )}
            {error ? <p className="text-sm text-danger">{error}</p> : null}
            {mode === "sent" ? null : (
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Working…" : mode === "up" ? "Create account" : mode === "forgot" ? "Send reset link" : mode === "reset" ? "Save password" : "Sign in"}
              </Button>
            )}
          </form>
          {mode === "sent" && letter === "verify" ? (
            <Button
              type="button"
              tone="ghost"
              className="mt-3 w-full"
              disabled={busy || !email.trim()}
              onClick={() => {
                setBusy(true);
                setError("");
                void authClient.sendVerificationEmail({ email: email.trim(), callbackURL: "/login" }).then((result) => {
                  setBusy(false);
                  if (result.error) setError(result.error.message ?? "Could not send the confirmation.");
                  else setNotice("Sent again.");
                });
              }}
            >
              {busy ? "Working…" : "Send the confirmation again"}
            </Button>
          ) : null}
          {mode === "sent" ? (
            <button type="button" className="mt-4 min-h-11 text-sm text-ink-soft" onClick={() => { setMode("in"); setError(""); setNotice(""); }}>
              Back to sign in
            </button>
          ) : null}
          {canCreate && mode !== "reset" && mode !== "sent" ? (
            <button type="button" className="mt-4 min-h-11 text-sm text-ink-soft" onClick={() => setMode(mode === "up" ? "in" : "up")}>
              {mode === "up" ? "Already have a studio? Sign in" : "New here? Create an account"}
            </button>
          ) : mode === "reset" || mode === "sent" ? null : (
            <p className="mt-4 text-sm text-ink-soft">Accounts are invite-only.</p>
          )}
          {mail && mode !== "forgot" && mode !== "reset" && mode !== "sent" ? (
            <button type="button" className="mt-2 block min-h-11 text-sm text-ink-soft" onClick={() => { setMode("forgot"); setError(""); setNotice(""); }}>
              Forgot password?
            </button>
          ) : null}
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
