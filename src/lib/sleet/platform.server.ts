import { getSql } from "@/lib/db";
import { auth } from "@/lib/auth/server";
import { isPlatformAdmin } from "./hosts";
import { newId } from "./model";
import { asRole, roleChange, type PlatformRole } from "./platform";

type Row = Record<string, unknown>;

function str(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

let booted = false;

/** Create the first owner from SLEET_OWNER_EMAIL and SLEET_OWNER_PASSWORD when none exists. */
export async function ensurePlatformOwner(): Promise<void> {
  if (booted) return;
  booted = true;
  const email = (process.env.SLEET_OWNER_EMAIL ?? "").trim().toLowerCase();
  const password = process.env.SLEET_OWNER_PASSWORD ?? "";
  if (!email || password.length < 8) return;
  const sql = await getSql();
  const existing = await sql.query<Row>(`select user_id from platform_roles where role = 'owner' limit 1`);
  if (existing.length) return;
  const found = await sql.query<Row>(`select id from "user" where lower(email) = $1`, [email]);
  let userId = str(found[0]?.id);
  if (!userId) {
    try {
      const signed = await auth.api.signUpEmail({
        body: { name: "Platform owner", email, password },
      });
      userId = signed?.user?.id ?? "";
    } catch {
      const again = await sql.query<Row>(`select id from "user" where lower(email) = $1`, [email]);
      userId = str(again[0]?.id);
    }
  }
  if (!userId) return;
  await sql.query(
    `insert into platform_roles (user_id, role) values ($1, 'owner') on conflict (user_id) do update set role = 'owner'`,
    [userId],
  );
}

export async function platformAccess(userId: string): Promise<{ role: PlatformRole; admin: boolean; email: string }> {
  await ensurePlatformOwner();
  const sql = await getSql();
  const people = await sql.query<Row>(`select email from "user" where id = $1`, [userId]);
  const email = str(people[0]?.email);
  const roles = await sql.query<Row>(`select role from platform_roles where user_id = $1`, [userId]);
  let role = asRole(str(roles[0]?.role));
  if (role === "member" && isPlatformAdmin(userId, email, process.env.SLEET_ADMINS)) role = "owner";
  return { role, admin: role !== "member", email };
}

export async function acceptInvite(userId: string, token: string): Promise<{ role: PlatformRole } | { error: string }> {
  const access = await platformAccess(userId);
  const key = token.trim();
  if (!key) return { error: "This invite is not valid." };
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select id, email, role from platform_invites where token = $1 and accepted_at is null`,
    [key],
  );
  const invite = rows[0];
  if (!invite) return { error: "This invite is no longer valid." };
  if (str(invite.email).toLowerCase() !== access.email.toLowerCase()) return { error: "Sign in with the invited email." };
  const role = asRole(str(invite.role));
  if (access.role !== "owner") {
    if (role === "member") {
      await sql.query(`delete from platform_roles where user_id = $1 and role <> 'owner'`, [userId]);
    } else {
      await sql.query(
        `insert into platform_roles (user_id, role) values ($1, $2)
         on conflict (user_id) do update set role = case when platform_roles.role = 'owner' then platform_roles.role else excluded.role end`,
        [userId, role],
      );
    }
  }
  await sql.query(`update platform_invites set accepted_at = now() where id = $1`, [str(invite.id)]);
  return { role: access.role === "owner" ? "owner" : role };
}

export async function peekInvite(token: string): Promise<{ email: string } | { error: string }> {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select email from platform_invites where token = $1 and accepted_at is null`,
    [token.trim()],
  );
  const email = str(rows[0]?.email);
  if (!email) return { error: "This invite is no longer valid." };
  return { email };
}

export async function platformOverview(userId: string) {
  const access = await platformAccess(userId);
  if (!access.admin) return { error: "Only a platform admin can see this." as const };
  const sql = await getSql();
  const totals = await sql.query<Row>(
    `select
       (select count(*) from "user") as users,
       (select count(*) from qr_codes) as codes,
       (select count(*) from scans) as scans,
       (select count(*) from campaigns) as campaigns`,
  );
  const people = await sql.query<Row>(
    `select u.id, u.email, u.name, u."createdAt" as created_at,
            coalesce(r.role, 'member') as role,
            (select count(*) from qr_codes c where c.user_id = u.id) as codes,
            (select count(*) from scans s where s.user_id = u.id) as scans
     from "user" u
     left join platform_roles r on r.user_id = u.id
     order by u."createdAt" desc
     limit 200`,
  );
  const invites = await sql.query<Row>(
    `select id, email, role, token, created_at from platform_invites where accepted_at is null order by created_at desc limit 100`,
  );
  const row = totals[0];
  return {
    role: access.role,
    totals: {
      users: num(row?.users),
      codes: num(row?.codes),
      scans: num(row?.scans),
      campaigns: num(row?.campaigns),
    },
    people: people.map((person) => ({
      id: str(person.id),
      email: str(person.email),
      name: str(person.name),
      createdAt: person.created_at instanceof Date ? person.created_at.toISOString() : str(person.created_at),
      role: asRole(str(person.role)),
      codes: num(person.codes),
      scans: num(person.scans),
    })),
    invites: invites.map((invite) => ({
      id: str(invite.id),
      email: str(invite.email),
      role: asRole(str(invite.role)),
      token: str(invite.token),
      createdAt: invite.created_at instanceof Date ? invite.created_at.toISOString() : str(invite.created_at),
    })),
  };
}

export async function setPlatformRole(actorId: string, targetId: string, next: PlatformRole) {
  const access = await platformAccess(actorId);
  const sql = await getSql();
  const target = await sql.query<Row>(
    `select u.id, coalesce(r.role, 'member') as role from "user" u left join platform_roles r on r.user_id = u.id where u.id = $1`,
    [targetId],
  );
  if (!target[0]) return { error: "That person does not have an account." };
  const owners = await sql.query<Row>(`select count(*) as n from platform_roles where role = 'owner'`);
  const problem = roleChange(access.role, asRole(str(target[0].role)), next, num(owners[0]?.n));
  if (problem) return { error: problem };
  if (next === "member") await sql.query(`delete from platform_roles where user_id = $1`, [targetId]);
  else {
    await sql.query(
      `insert into platform_roles (user_id, role) values ($1, $2) on conflict (user_id) do update set role = excluded.role`,
      [targetId, next],
    );
  }
  return { role: next };
}

export async function createPlatformInvite(actorId: string, emailInput: string, role: PlatformRole) {
  const access = await platformAccess(actorId);
  if (!access.admin) return { error: "Only a platform admin can invite." };
  if (role === "owner" && access.role !== "owner") return { error: "Only an owner can invite an owner." };
  const email = emailInput.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter an email address." };
  const sql = await getSql();
  const token = newId("inv");
  const id = newId("pi");
  await sql.query(
    `insert into platform_invites (id, email, role, token, created_by) values ($1, $2, $3, $4, $5)`,
    [id, email, role, token, actorId],
  );
  return { id, email, role, token };
}

export async function revokePlatformInvite(actorId: string, id: string) {
  const access = await platformAccess(actorId);
  if (!access.admin) return { error: "Only a platform admin can revoke an invite." };
  const sql = await getSql();
  await sql.query(`delete from platform_invites where id = $1 and accepted_at is null`, [id]);
  return { revoked: true };
}
