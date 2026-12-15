import type { components } from "./contract";
import { RIVERTON_POPULATION } from "./workflow";

export type SourceDocument = components["schemas"]["Document"];
export type SourceDetails = components["schemas"]["DocumentDetails"];
export type SourceCoverage = components["schemas"]["SourceCoverage"];
export type EssentialSource = components["schemas"]["EssentialSource"];
export type SourceRequest = components["schemas"]["SourceRequest"];

export const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
export const MAX_SOURCE_DOCUMENTS = 50;
export const SOURCE_GROUPS = [
  { title: "City and people", numbers: [1, 2, 3, 10] },
  { title: "Plans and policies", numbers: [4, 5, 12] },
  { title: "Climate and weather", numbers: [7, 8] },
  { title: "Past events and impacts", numbers: [6, 11] },
  { title: "Sectors and assets", numbers: [9] },
  { title: "Expert and stakeholder input", numbers: [13] },
];

export function sourceDetailsComplete(details: SourceDetails): boolean {
  return (
    [details.title, details.publisher, details.area, details.language, details.licence].every(
      (value) => !!value?.trim(),
    ) &&
    Number.isInteger(details.year) &&
    (details.year ?? 0) >= 1000 &&
    (details.year ?? 0) <= new Date().getFullYear() &&
    details.covers.length > 0
  );
}

export function sourceFileIssue(file: File): string | null {
  if (!/\.pdf$/i.test(file.name) || (file.type && file.type !== "application/pdf"))
    return `${file.name}: only PDF documents are supported.`;
  if (!file.size) return `${file.name}: the file is empty. Choose a PDF with content.`;
  if (file.size > MAX_SOURCE_BYTES) return `${file.name}: the maximum file size is 20 MB.`;
  return null;
}

export function sourceWarnings(document: SourceDocument): string[] {
  if (!sourceDetailsComplete(document.details)) return ["Add its details to check it"];
  return document.checks.filter((check) => !check.ok).map((check) => check.message);
}

export function sourceIsCovered(status: SourceCoverage["rows"][number]["status"]): boolean {
  return status === "provided" || status === "covered" || status === "limited";
}

/** Manual declarations cover the checklist. Clima needs a positive result for the
 * actual document; an absent negative result never establishes a positive match.
 */
export function calculateSourceCoverage(
  documents: SourceDocument[],
  coverage: SourceCoverage | undefined,
  essentialSources: EssentialSource[],
  mode: "clima" | "manual",
): SourceCoverage {
  const rows = essentialSources.map((source) => {
    const remote = coverage?.rows.find((row) => row.n === source.n);
    const provided = remote?.status === "provided" || source.n === 1 || source.n === 2;
    const declared = documents.filter((document) => document.details.covers.includes(source.n));
    const notFound =
      mode === "clima" && coverage?.validation === "completed"
        ? declared.filter(
            (document) =>
              document.latestRun?.status !== "failed" &&
              remote?.notFoundIn.some((id) => id === document.documentId || id === document.file),
          )
        : [];
    const found =
      mode === "manual"
        ? declared
        : coverage?.validation === "completed"
          ? declared.filter(
              (document) =>
                document.latestRun?.status !== "failed" &&
                !notFound.includes(document) &&
                (remote?.status === "covered" || remote?.status === "limited") &&
                remote.matchedDocs.some((id) => id === document.documentId || id === document.file),
            )
          : [];
    const status = provided
      ? "provided"
      : found.length
        ? !(mode === "clima" && remote?.status === "limited") &&
          found.some((document) => sourceWarnings(document).length === 0)
          ? "covered"
          : "limited"
        : notFound.length
          ? "notFound"
          : remote?.status === "requested"
            ? "requested"
            : "pending";
    return {
      ...source,
      status,
      matchedDocs: found.map((document) => document.documentId),
      notFoundIn: notFound.map((document) => document.documentId),
    } satisfies SourceCoverage["rows"][number];
  });
  return {
    rows,
    covered: rows.filter((row) => sourceIsCovered(row.status)).length,
    total: rows.length,
    validation: coverage?.validation ?? "idle",
  };
}

/** Explicit demo metadata; it never replaces the selected File or its name. */
export function demoSourceDetails(
  fileName: string,
  previous: SourceDetails,
  taxonomy: {
    areas: { id: string; scope: string }[];
    languages: { id: string }[];
    licences: { id: string; shareable: boolean }[];
  },
): SourceDetails {
  const lower = fileName.toLowerCase();
  const covers = /heat|health/.test(lower)
    ? [10, 11]
    : /weather/.test(lower)
      ? [7]
      : /projection/.test(lower)
        ? [7, 8]
        : /transport/.test(lower)
          ? [6, 9]
          : /vulnerab/.test(lower)
            ? [10]
            : [4, 5, 6];
  const title = /climate_action_plan_2020/i.test(fileName)
    ? "Climate Action Plan 2020"
    : /heat_health_report/i.test(fileName)
      ? "Heat and health in Riverton"
      : /weather_station_records_2024/i.test(fileName)
        ? "Weather station records 2015–2024"
        : /climate_projections_2022/i.test(fileName)
          ? "Climate projections to 2050"
          : /public_transport_2021/i.test(fileName)
            ? "Public transport network report"
            : fileName
                .replace(/\.pdf$/i, "")
                .replace(/[_-]+/g, " ")
                .replace(/^\w/, (letter) => letter.toUpperCase());
  return {
    title: previous.title?.trim() || title,
    publisher:
      previous.publisher?.trim() ||
      (/weather|projection/.test(lower)
        ? "National Weather Service"
        : /heat|health/.test(lower)
          ? "Ministry of Health, Riverton"
          : /transport/.test(lower)
            ? "Riverton Transport Authority"
            : /vulnerab/.test(lower)
              ? "Social Development Ministry, Riverton"
              : "City of Riverton"),
    year: previous.year || Number(fileName.match(/20\d{2}/)?.[0] || 2023),
    area: previous.area || taxonomy.areas.find((area) => area.scope === "city")?.id || "riverton_city",
    language:
      previous.language ||
      taxonomy.languages.find((language) => language.id === "en")?.id ||
      taxonomy.languages[0]?.id ||
      "en",
    licence: previous.licence || taxonomy.licences.find((licence) => licence.shareable)?.id || "public",
    covers: previous.covers.length ? previous.covers : covers,
  };
}

/** Small, valid, locally created PDF used only through the labelled demo shortcut. */
export function createDemoSourceFile(name: string): File {
  const heading = name.replace(/[_-]/g, " ").replace(/\.pdf$/i, "");
  const content = `BT /F1 14 Tf 50 750 Td (Demo document: ${heading}) Tj 0 -24 Td (Fictional Riverton data for interface testing only.) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`)
    .join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new File([pdf], name, { type: "application/pdf" });
}

export function providedSourceDownload(number: number): { name: string; type: string; content: string } {
  return number === 1
    ? {
        name: "riverton-city-boundary-2024.geojson",
        type: "application/geo+json",
        content: JSON.stringify(
          {
            type: "FeatureCollection",
            name: "Riverton city boundary (fictional demo)",
            features: [
              {
                type: "Feature",
                properties: { name: "Riverton", demo: true },
                geometry: {
                  type: "Polygon",
                  coordinates: [
                    [
                      [-58.46, -34.66],
                      [-58.34, -34.66],
                      [-58.34, -34.55],
                      [-58.46, -34.55],
                      [-58.46, -34.66],
                    ],
                  ],
                },
              },
            ],
          },
          null,
          2,
        ),
      }
    : {
        name: "riverton-population-census-2022.csv",
        type: "text/csv;charset=utf-8",
        content: `city,year,population,source\nRiverton,2022,${RIVERTON_POPULATION},Fictional demo data\n`,
      };
}
