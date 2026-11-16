export type PlatformRole = "owner" | "admin" | "member";

export function asRole(value: string): PlatformRole {
  return value === "owner" || value === "admin" ? value : "member";
}

/** Null means the change is allowed. */
export function roleChange(actor: PlatformRole, target: PlatformRole, next: PlatformRole, owners: number): string | null {
  if (actor === "member") return "Only a platform admin can change roles.";
  if (target === "owner" && actor !== "owner") return "Only an owner can change an owner.";
  if (next === "owner" && actor !== "owner") return "Only an owner can name an owner.";
  if (target === "owner" && next !== "owner" && owners < 2) return "Keep at least one owner.";
  if (next !== "owner" && next !== "admin" && next !== "member") return "Unknown role.";
  return null;
}
