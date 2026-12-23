export type StudioRole = "owner" | "editor" | "viewer";
export type GrantRole = "editor" | "viewer";

export function grantRole(value: string): GrantRole | null {
  return value === "editor" || value === "viewer" ? value : null;
}

export function inviteIssue(input: { email: string; ownerEmail: string; role: string }): string | null {
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return "Enter an email address.";
  if (email === input.ownerEmail.trim().toLowerCase()) return "That address is already the owner.";
  if (!grantRole(input.role)) return "Choose editor or viewer.";
  return null;
}

export function writeDenied(role: StudioRole): string | null {
  return role === "viewer" ? "You can read this workspace. You cannot change it." : null;
}

export function ownerDenied(role: StudioRole): string | null {
  return role === "owner" ? null : "Only the workspace owner can do that.";
}
