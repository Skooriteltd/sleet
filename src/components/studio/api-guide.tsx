import { useState } from "react";
import { Button } from "@/components/ui";
import type { ApiIndex } from "@/lib/sleet/index-doc";

function Block({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <div className="mb-2 flex justify-end">
        <Button
          tone="ghost"
          className="h-9"
          onClick={() => {
            void navigator.clipboard.writeText(text).then(() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1200);
            });
          }}
        >
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <pre className="overflow-x-auto rounded-md bg-ink p-4 font-mono text-xs text-paper">{text}</pre>
    </div>
  );
}

export function ApiGuide({ doc }: { doc: ApiIndex }) {
  const kinds = Object.entries(doc.create.kinds);
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="font-display text-2xl">First call</h2>
        <p className="max-w-2xl text-sm text-ink-soft">{doc.about}</p>
        <p className="max-w-2xl text-sm text-ink-soft">{doc.contract}</p>
        <Block text={doc.curl} />
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-2xl">Auth</h2>
        <p className="font-mono text-sm">{doc.auth.header}</p>
        <p className="max-w-2xl text-sm text-ink-soft">{doc.auth.obtain}</p>
        <p className="max-w-2xl text-sm text-ink-soft">{doc.auth.keep}</p>
        <p className="text-sm text-ink-soft">{doc.auth.implies}</p>
        <ul className="divide-y divide-line border-y border-line">
          {doc.auth.scopes.map((scope) => (
            <li key={scope.id} className="grid gap-1 py-3 sm:grid-cols-[11rem_1fr] sm:gap-4">
              <span className="font-mono text-xs">{scope.id}</span>
              <span className="text-sm text-ink-soft">{scope.detail}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-2xl">Limits</h2>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="border border-line px-3 py-3">
            <dt className="text-muted">Per key</dt>
            <dd>{doc.limits.requests_per_key_per_minute} requests a minute</dd>
          </div>
          <div className="border border-line px-3 py-3">
            <dt className="text-muted">Unsigned reads</dt>
            <dd>{doc.limits.unauthenticated_reads_per_minute} reads a minute</dd>
          </div>
          <div className="border border-line px-3 py-3">
            <dt className="text-muted">Symbols, keys, webhooks</dt>
            <dd>{doc.limits.symbols} symbols, {doc.limits.keys} keys, {doc.limits.webhooks} webhooks</dd>
          </div>
          <div className="border border-line px-3 py-3">
            <dt className="text-muted">When limited</dt>
            <dd>{doc.limits.over_limit}</dd>
          </div>
        </dl>
        <p className="max-w-2xl text-sm text-ink-soft">{doc.limits.page}</p>
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-2xl">Errors</h2>
        <Block text={JSON.stringify(doc.errors.shape, null, 2)} />
        <p className="font-mono text-xs text-ink-soft">{doc.errors.codes.join(" · ")}</p>
        <p className="max-w-2xl text-sm text-ink-soft">{doc.idempotency}</p>
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-2xl">Create a symbol</h2>
        <p className="text-sm text-ink-soft">{doc.create.method} {doc.create.path} · {doc.create.scope}</p>
        <Block text={JSON.stringify(doc.create.example, null, 2)} />
        <p className="max-w-2xl text-sm text-ink-soft">{doc.create.success}</p>
        <p className="max-w-2xl text-sm text-ink-soft">{doc.create.edit}</p>
        <p className="max-w-2xl text-sm text-ink-soft">{doc.create.bulk}</p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-ink-soft">
          {doc.create.shared.map((line) => <li key={line}>{line}</li>)}
        </ul>
        <ul className="divide-y divide-line border-y border-line">
          {kinds.map(([kind, detail]) => (
            <li key={kind} className="grid gap-1 py-3 sm:grid-cols-[8rem_1fr] sm:gap-4">
              <span className="text-sm font-medium">{doc.create.labels[kind as keyof typeof doc.create.labels] ?? kind}</span>
              <span className="text-sm text-ink-soft">{detail}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-2xl">Files</h2>
        <ul className="space-y-1 font-mono text-xs">
          {doc.files.paths.map((path) => <li key={path}>{path}</li>)}
        </ul>
        <p className="max-w-2xl text-sm text-ink-soft">{doc.files.rule}</p>
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-2xl">Scans</h2>
        <p className="font-mono text-sm">{doc.scans.rows} · {doc.scans.scope}</p>
        <p className="font-mono text-xs text-ink-soft">{doc.scans.fields.join(", ")}</p>
        <p className="max-w-2xl text-sm text-ink-soft">{doc.scans.absent}</p>
        <p className="max-w-2xl text-sm text-ink-soft">{doc.scans.unique}</p>
        <p className="max-w-2xl text-sm text-ink-soft">{doc.scans.retention}</p>
        <p className="max-w-2xl text-sm text-ink-soft">{doc.scans.analytics}</p>
        <p className="max-w-2xl text-sm text-ink-soft">{doc.scans.close}</p>
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-2xl">Webhooks</h2>
        <p className="max-w-2xl text-sm text-ink-soft">{doc.webhooks.create}</p>
        <p className="max-w-2xl text-sm text-ink-soft">{doc.webhooks.delivery.signature}</p>
        <p className="font-mono text-xs text-ink-soft">{doc.webhooks.delivery.headers.join(" · ")}</p>
        <p className="font-mono text-xs text-ink-soft">{doc.webhooks.delivery.scan_recorded.join(", ")}</p>
        <p className="max-w-2xl text-sm text-ink-soft">{doc.webhooks.test}</p>
        <p className="max-w-2xl text-sm text-ink-soft">{doc.webhooks.prefer}</p>
      </section>
      <section>
        <h2 className="font-display text-2xl">Endpoints</h2>
        <div className="mt-3 overflow-x-auto border border-line">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="bg-paper-2 text-muted">
              <tr>
                <th className="px-3 py-3 font-medium">Method</th>
                <th className="px-3 py-3 font-medium">Path</th>
                <th className="px-3 py-3 font-medium">Scope</th>
                <th className="px-3 py-3 font-medium">What it does</th>
              </tr>
            </thead>
            <tbody>
              {doc.endpoints.map((row) => (
                <tr key={row.method + row.path} className="border-t border-line">
                  <td className="px-3 py-3 font-mono text-xs">{row.method}</td>
                  <td className="px-3 py-3 font-mono text-xs break-all">{row.path}</td>
                  <td className="px-3 py-3">{row.scope}</td>
                  <td className="px-3 py-3 text-ink-soft">{row.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
