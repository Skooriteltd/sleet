import { copyFileSync } from "node:fs";

const source = "node_modules/@electric-sql/pglite/dist/";
const dest = ".vercel/output/functions/__server.func/_libs/";
for (const file of ["pglite.data", "pglite.wasm", "initdb.wasm"]) {
  copyFileSync(source + file, dest + file);
}
