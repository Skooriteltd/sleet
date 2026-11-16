import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Field, Input, Select } from "@/components/ui";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { dropInvite, fetchPlatform, savePlatformRole, sendInvite } from "@/lib/sleet/fns";
import { type PlatformRole } from "@/lib/sleet/platform";

export const Route = createFileRoute("/app/platform")({ component: PlatformPage });

function PlatformPage() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["platform"], queryFn: () => fetchPlatform() });
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<PlatformRole>("member");
  const [link, setLink] = useState("");
  const [error, setError] = useState("");

  const err = query.error;
  if (err) {
    const message = err instanceof Error ? err.message : "Could not load.";
    if (/unauthorized/i.test(message)) return <RedirectToSignIn />;
  }
  const data = query.data;
  if (!data) return <p className="text-sm text-muted">Loading.</p>;
  if ("error" in data) return <p className="text-sm text-danger">{data.error}</p>;

  async function invite(event: { preventDefault: () => void }) {
    event.preventDefault();
    setError("");
    const result = await sendInvite({ data: { email, role } });
    if ("error" in result && result.error) {
      setError(result.error);
      return;
    }
    if ("token" in result) {
      setLink(`${window.location.origin}/login?invite=${result.token}`);
      setEmail("");
    }
    await queryClient.invalidateQueries({ queryKey: ["platform"] });
  }

  return (
    <div className="space-y-10">
      <div>
        <p className="font-mono text-xs tracking-widest text-signal">PLATFORM</p>
        <h1 className="mt-2 font-display text-4xl">Oversight</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-soft">People, roles, and invites. A workspace still owns its own symbols.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="People" value={data.totals.users} />
        <Stat label="Symbols" value={data.totals.codes} />
        <Stat label="Scans" value={data.totals.scans} />
        <Stat label="Campaigns" value={data.totals.campaigns} />
      </div>
      <section className="space-y-3">
        <h2 className="font-display text-2xl">People</h2>
        <div className="overflow-x-auto border border-line bg-surface">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="bg-paper-2 text-muted">
              <tr>
                <th className="px-3 py-3 font-medium">Person</th>
                <th className="px-3 py-3 font-medium">Symbols</th>
                <th className="px-3 py-3 font-medium">Scans</th>
                <th className="px-3 py-3 font-medium">Role</th>
              </tr>
            </thead>
            <tbody>
              {data.people.map((person) => (
                <tr key={person.id} className="border-t border-line">
                  <td className="px-3 py-3">
                    <p className="font-medium">{person.name || person.email}</p>
                    <p className="font-mono text-xs text-muted">{person.email}</p>
                  </td>
                  <td className="px-3 py-3">{person.codes}</td>
                  <td className="px-3 py-3">{person.scans}</td>
                  <td className="px-3 py-3">
                    <Select
                      value={person.role}
                      onChange={(event) => {
                        setError("");
                        void savePlatformRole({ data: { userId: person.id, role: event.target.value as PlatformRole } }).then(async (result) => {
                          if ("error" in result && result.error) setError(result.error);
                          await queryClient.invalidateQueries({ queryKey: ["platform"] });
                          await queryClient.invalidateQueries({ queryKey: ["settings"] });
                        });
                      }}
                    >
                      <option value="member">Member</option>
                      <option value="admin">Admin</option>
                      {data.role === "owner" ? <option value="owner">Owner</option> : null}
                    </Select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="space-y-4 border border-line bg-surface p-4 md:p-5">
        <h2 className="font-medium">Invite</h2>
        <p className="text-sm text-muted">Send the link. The person signs up or signs in with that email, and the role is applied.</p>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => void invite(event)}>
          <Field label="Email">
            <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </Field>
          <Field label="Role">
            <Select value={role} onChange={(event) => setRole(event.target.value as PlatformRole)}>
              <option value="member">Member</option>
              <option value="admin">Admin</option>
              {data.role === "owner" ? <option value="owner">Owner</option> : null}
            </Select>
          </Field>
          <Button tone="ink">Create invite</Button>
        </form>
        {link ? <p className="break-all font-mono text-xs">{link}</p> : null}
        <ul className="space-y-2">
          {data.invites.map((invite) => (
            <li key={invite.id} className="flex flex-wrap items-center justify-between gap-2 border border-line px-3 py-2 text-sm">
              <span>{invite.email} · {invite.role}</span>
              <Button tone="quiet" className="h-9" onClick={() => void dropInvite({ data: invite.id }).then(() => queryClient.invalidateQueries({ queryKey: ["platform"] }))}>Revoke</Button>
            </li>
          ))}
        </ul>
      </section>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="border border-line bg-surface px-4 py-3">
      <p className="font-mono text-xs text-muted">{label}</p>
      <p className="mt-1 font-display text-3xl">{value}</p>
    </div>
  );
}
