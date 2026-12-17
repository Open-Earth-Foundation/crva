import type { SourceDetails } from "@domain/sources";
import { RIVERTON_POPULATION } from "@domain/workflow";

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
