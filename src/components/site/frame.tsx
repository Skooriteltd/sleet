import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Wordmark } from "@/components/studio/wordmark";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import type { Kind } from "@/lib/sleet/model";

export function SiteFrame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="flex items-center justify-between gap-3 px-5 py-4 md:px-10">
        <Link to="/" aria-label="Sleet home">
          <Wordmark />
        </Link>
        <nav className="flex items-center gap-1">
          <Link to="/markets" className="inline-flex h-11 items-center px-3 text-sm">
            Markets
          </Link>
          <Link to="/codes" className="hidden h-11 items-center px-3 text-sm sm:inline-flex">
            Codes
          </Link>
          <Link to="/developers" className="hidden h-11 items-center px-3 text-sm text-ink-soft md:inline-flex">
            Developers
          </Link>
          <Account />
        </nav>
      </header>
      {children}
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-8 text-sm text-muted md:px-10">
        <span>Sleet</span>
        <span className="flex items-center gap-4">
          <Link to="/markets" className="inline-flex h-11 items-center">
            Markets
          </Link>
          <Link to="/codes" className="inline-flex h-11 items-center">
            Codes
          </Link>
          <Link to="/developers" className="inline-flex h-11 items-center">
            Developers
          </Link>
          <Link to="/scan" className="inline-flex h-11 items-center">
            Reader
          </Link>
        </span>
      </footer>
    </div>
  );
}

function Account() {
  const { user, isPending } = useCurrentUserState();
  if (isPending) return <div className="h-11 w-24 animate-pulse rounded-md bg-paper-2" />;
  if (user) {
    return (
      <Link to="/app" className="inline-flex h-11 items-center px-3 text-sm">
        Studio
      </Link>
    );
  }
  return (
    <Link to="/login" className="inline-flex h-11 items-center rounded-md bg-ink px-4 text-sm font-medium text-paper">
      Sign in
    </Link>
  );
}

export function StudioLink({ kind, children }: { kind?: Kind; children: ReactNode }) {
  const { user, isPending } = useCurrentUserState();
  if (isPending) return <div className="h-11 w-36 animate-pulse rounded-md bg-paper-2" />;
  if (!user) {
    return (
      <Link to="/login" className="inline-flex h-11 items-center rounded-md bg-ink px-4 text-sm font-medium text-paper">
        {children}
      </Link>
    );
  }
  if (kind) {
    return (
      <Link to="/app/codes/new" search={{ kind }} className="inline-flex h-11 items-center rounded-md bg-ink px-4 text-sm font-medium text-paper">
        {children}
      </Link>
    );
  }
  return (
    <Link to="/app" className="inline-flex h-11 items-center rounded-md bg-ink px-4 text-sm font-medium text-paper">
      {children}
    </Link>
  );
}
