import { strToU8, zipSync } from "fflate";
import { dashboardCsv, dashboardExport } from "@domain/results-model";
import type { AssessmentForm } from "@domain/workflow";
import { downloadFile, downloadJson } from "@/lib/download";
import { recordSlug } from "@domain/context-model";
import { redactPrivateSourceNames, reportCsv, reportExport } from "@domain/report-model";
import type { ReportProps } from "@domain/result-view";

export type ReportFormat = "print" | "doc" | "csv" | "json" | "zip";

export function reportZip(files: { name: string; text: string }[]): Uint8Array<ArrayBuffer> {
  const entries = Object.fromEntries(files.map(({ name, text }) => [name, strToU8(text)]));
  return zipSync(entries, { level: 0 });
}

const escapeHtml = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

function documentHtml(props: ReportProps, name: string) {
  const title = escapeHtml(name);
  const { form } = props;
  const node = document.querySelector("[data-report-document]")?.cloneNode(true) as HTMLElement | undefined;
  node?.querySelectorAll("button, textarea, select, [data-export-exclude]").forEach((element) => element.remove());
  node?.querySelectorAll("details").forEach((element) => { element.open = true; });
  if (node) {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    while (walker.nextNode())
      walker.currentNode.textContent = redactPrivateSourceNames(form, walker.currentNode.textContent);
  }
  const sheetStyles = Array.from(document.styleSheets)
    .map((sheet) => { try { return Array.from(sheet.cssRules).map((rule) => rule.cssText).join("\n"); } catch { return ""; } })
    .join("\n");
  const content = node?.innerHTML ?? `<h1>${title}</h1><pre>${
    escapeHtml(JSON.stringify(reportExport(props), null, 2))
  }</pre>`;
  return `<!doctype html><html lang="en" data-theme="light"><head><meta charset="utf-8"><title>${title}</title><style>${sheetStyles}\nbody{font-family:Arial,sans-serif;line-height:1.6;color:#202020;max-width:900px;margin:40px auto;background:white}
table{border-collapse:collapse;width:100%;min-width:0!important}
td,th{min-width:0!important;border:1px solid #d9d9d9;padding:8px}section{margin-top:24px}svg{max-width:100%}
</style></head><body>${content}</body></html>`;
}

export function downloadReport(props: ReportProps, format: ReportFormat, title: string) {
  const { city, crva } = props.form;
  const filename = `${recordSlug(city.name ?? crva.title)}-crva-v${props.version.version}`;
  if (format === "print") {
    const collapsed = Array.from(document.querySelectorAll<HTMLDetailsElement>("[data-report-document] details:not([open])"));
    collapsed.forEach((element) => { element.open = true; });
    try {
      window.print();
    } finally {
      collapsed.forEach((element) => { element.open = false; });
    }
    return;
  }
  const json = () => JSON.stringify(reportExport(props), null, 2);
  if (format === "csv")
    downloadFile("\ufeff" + reportCsv(props), `${filename}.csv`, "text/csv;charset=utf-8");
  if (format === "json")
    downloadFile(json(), `${filename}.json`, "application/json;charset=utf-8");
  if (format === "doc")
    downloadFile(documentHtml(props, title), `${filename}.doc`, "application/msword;charset=utf-8");
  if (format === "zip")
    downloadFile(
      reportZip([
        { name: "report.html", text: documentHtml(props, title) }, { name: "priority-risks.csv", text: reportCsv(props) },
        { name: "assessment.json", text: json() },
      ]),
      `${filename}.zip`,
      "application/zip",
    );
}

export function downloadResults(form: AssessmentForm, version: number, kind: "json" | "csv") {
  const filename = `crva-version-${version}.${kind}`;
  if (kind === "json") downloadJson(dashboardExport(form, version), filename);
  // The byte order mark tells Excel the file is UTF-8, as in the report CSV.
  else downloadFile("\ufeff" + dashboardCsv(form), filename, "text/csv;charset=utf-8");
}
