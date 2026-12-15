// Generates src/lib/crva/contract.ts from the CRVA contract (crva/openapi.json in
// CityCatalyst, CC-1381). The commit is pinned so the types change only on purpose:
// bump CRVA_CONTRACT_REF, run `npm run crva:types`, and commit both.
import { writeFileSync } from "node:fs";
import openapiTS, { astToString, COMMENT_HEADER } from "openapi-typescript";

const CRVA_CONTRACT_REF = "0ac351a1aac5bd3da833bfb1643c42a938cdeac4"; // PR #3514 head
const url = `https://raw.githubusercontent.com/Open-Earth-Foundation/CityCatalyst/${CRVA_CONTRACT_REF}/crva/openapi.json`;

const response = await fetch(url);
if (!response.ok) throw new Error(`Could not fetch ${url}: ${response.status}`);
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
const ast = await openapiTS(contract);
writeFileSync("src/lib/crva/contract.ts", COMMENT_HEADER + astToString(ast), "utf8");
console.log(`CRVA contract types generated from CityCatalyst@${CRVA_CONTRACT_REF.slice(0, 9)}`);
