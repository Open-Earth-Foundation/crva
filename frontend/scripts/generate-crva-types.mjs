import { readFileSync, writeFileSync } from "node:fs";
import openapiTS, { astToString, COMMENT_HEADER } from "openapi-typescript";

const contract = JSON.parse(readFileSync(new URL("../../contracts/crva.openapi.json", import.meta.url), "utf8"));
// The proxy route sets Authorization and X-City-Id, so the browser-side types
// leave header parameters out: components can't send them by mistake.
for (const operations of Object.values(contract.paths)) {
  for (const operation of Object.values(operations)) {
    if (operation.parameters) {
      operation.parameters = operation.parameters.filter((p) => p.in !== "header");
    }
  }
}
const ast = await openapiTS(contract);
writeFileSync("../contracts/crva.ts", COMMENT_HEADER + astToString(ast), "utf8");
