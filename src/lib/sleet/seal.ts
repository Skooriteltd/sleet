import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function keyBytes(secret: string): Buffer {
  return createHash("sha256").update(secret).digest();
}

/** AES-256-GCM. The stored value does not contain the plaintext. */
export function sealSecret(plain: string, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBytes(secret), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${body.toString("base64url")}`;
}

export function sealedSecret(stored: string): boolean {
  return stored.startsWith("v1.");
}

/** Legacy rows are still the plaintext `whsec_` value. Callers rewrite those. */
export function openSecret(stored: string, secret: string): string {
  if (!sealedSecret(stored)) return stored;
  const parts = stored.split(".");
  if (parts.length !== 4) throw new Error("Secret could not be read.");
  const decipher = createDecipheriv("aes-256-gcm", keyBytes(secret), Buffer.from(parts[1] ?? "", "base64url"));
  decipher.setAuthTag(Buffer.from(parts[2] ?? "", "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(parts[3] ?? "", "base64url")), decipher.final()]).toString("utf8");
}
