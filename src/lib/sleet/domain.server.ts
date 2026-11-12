import { Resolver } from "node:dns/promises";

export async function txtRecords(name: string): Promise<string[]> {
  const resolver = new Resolver();
  resolver.setServers(["1.1.1.1", "8.8.8.8"]);
  const rows = await resolver.resolveTxt(name);
  return rows.map((parts) => parts.join(""));
}
