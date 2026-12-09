// Generates src/lib/crva/contract.ts from the CRVA contract (crva/openapi.json in
// CityCatalyst, CC-1381). The commit is pinned so the types change only on purpose:
// bump CRVA_CONTRACT_REF, run `npm run crva:types`, and commit both.
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CRVA_CONTRACT_REF = "f7a9ce62b00ac07bef90097f31acdda028996c6c"; // PR #3514 head
const url = `https://raw.githubusercontent.com/Open-Earth-Foundation/CityCatalyst/${CRVA_CONTRACT_REF}/crva/openapi.json`;

const response = await fetch(url);
if (!response.ok) throw new Error(`Could not fetch ${url}: ${response.status}`);
const spec = join(mkdtempSync(join(tmpdir(), "crva-")), "openapi.json");
// The proxy route sets Authorization and X-City-Id, so the browser-side types
// leave header parameters out: components can't send them by mistake.
const contract = await response.json();
for (const operations of Object.values(contract.paths)) {
  for (const operation of Object.values(operations)) {
    if (operation.parameters) {
      operation.parameters = operation.parameters.filter((p) => p.in !== "header");
    }
  }
}
writeFileSync(spec, JSON.stringify(contract));

execFileSync("npx", ["openapi-typescript", spec, "-o", "src/lib/crva/contract.ts"], {
  stdio: "inherit",
});
console.log(`CRVA contract types generated from CityCatalyst@${CRVA_CONTRACT_REF.slice(0, 9)}`);
