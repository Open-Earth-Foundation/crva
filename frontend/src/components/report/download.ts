import { dashboardCsv, dashboardExport } from "@domain/results-model";
import type { AssessmentForm } from "@domain/workflow";
import { downloadFile, downloadJson } from "@/lib/download";
import { redactPrivateSourceNames, reportCsv, reportExport } from "@domain/report-model";
import type { ReportProps } from "@domain/result-view";

export type ReportFormat = "print" | "doc" | "csv" | "json" | "zip";

export function reportZip(files: { name: string; text: string }[]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder(), chunks: Uint8Array<ArrayBuffer>[] = [], central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  const header = (length: number) => new Uint8Array(length);
  const crc32 = (bytes: Uint8Array) => {
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
  };
  for (const file of files) {
    const name = encoder.encode(file.name),
      body = encoder.encode(file.text),
      crc = crc32(body),
      local = header(30),
      directory = header(46);
    const lv = new DataView(local.buffer), dv = new DataView(directory.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, body.length, true);
    lv.setUint32(22, body.length, true);
    lv.setUint16(26, name.length, true);
    dv.setUint32(0, 0x02014b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, 20, true);
    dv.setUint32(16, crc, true);
    dv.setUint32(20, body.length, true);
    dv.setUint32(24, body.length, true);
    dv.setUint16(28, name.length, true);
    dv.setUint32(42, offset, true);
    chunks.push(local, name, body);
    central.push(directory, name);
    offset += local.length + name.length + body.length;
  }
  const directorySize = central.reduce((sum, chunk) => sum + chunk.length, 0), end = header(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, directorySize, true);
  ev.setUint32(16, offset, true);
  const result = header(offset + directorySize + end.length);
  let position = 0;
  for (const chunk of [...chunks, ...central, end]) {
    result.set(chunk, position);
    position += chunk.length;
  }
  return result;
}

function documentHtml(props: ReportProps, title: string) {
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
    JSON.stringify(reportExport(props), null, 2).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  }</pre>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>${sheetStyles}\nbody{font-family:Arial,sans-serif;line-height:1.6;color:#1c3567;max-width:900px;margin:40px auto;background:white}
table{border-collapse:collapse;width:100%;min-width:0!important}
td,th{min-width:0!important;border:1px solid #dce0e8;padding:8px}section{margin-top:24px}svg{max-width:100%}
</style></head><body>${content}</body></html>`;
}

export function downloadReport(props: ReportProps, format: ReportFormat, title: string) {
  const filename = `riverton-crva-v${props.version.version}`;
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
  else downloadFile(dashboardCsv(form), filename, "text/csv;charset=utf-8");
}
