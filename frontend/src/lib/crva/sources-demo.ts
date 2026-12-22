import type { SourceDetails } from "@domain/sources";
import { cityArea, type Taxonomy } from "@domain/workflow";
import { population } from "../../../../backend/app/mock/fixtures/riverton/city.json";
import { uploads } from "../../../../backend/app/mock/fixtures/riverton/sources.json";

export const demoFiles = Object.keys(uploads);

/** Only the explicit demo button supplies metadata. Keep city edits. */
export function demoSourceDetails(fileName: string, previous: SourceDetails, taxonomy: Taxonomy): SourceDetails {
  const lower = fileName.toLowerCase();
  const sample = Object.hasOwn(uploads, lower) ? uploads[lower as keyof typeof uploads] : undefined;
  const fallback = fileName.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").replace(/^\w/, letter => letter.toUpperCase());
  const category = sample ?? (/heat|health/.test(lower) ? uploads["heat_health_report.pdf"]
    : /weather/.test(lower) ? uploads["weather_station_records_2024.pdf"]
    : /projection/.test(lower) ? uploads["climate_projections_2022.pdf"]
    : /transport/.test(lower) ? uploads["public_transport_2021.pdf"]
    : /vulnerab/.test(lower) ? uploads["social_vulnerability_index.pdf"] : uploads["climate_action_plan_2020.pdf"]);
  const area = taxonomy.areas.find(area => area.id === sample?.area) ?? taxonomy.areas.find(area => area.scope === "city");
  const licence = taxonomy.licences.find(item => item.id === sample?.licence) ?? taxonomy.licences.find(item => item.shareable);
  return {
    title: previous.title?.trim() || sample?.title || fallback,
    publisher: previous.publisher?.trim() || category.publisher,
    year: previous.year || sample?.year || Number(fileName.match(/20\d{2}/)?.[0] || 2023),
    area: previous.area || area?.id || cityArea({ taxonomy }),
    language: previous.language || taxonomy.languages.find(language => language.id === "en")?.id || taxonomy.languages[0]?.id || "en",
    licence: previous.licence || licence?.id || "public",
    covers: previous.covers.length ? previous.covers : [...category.covers],
  };
}

/** Small, valid, locally created PDF used only through the labelled demo shortcut. */
export function createDemoSourceFile(name: string): File {
  const heading = name.replace(/[_-]/g, " ").replace(/\.pdf$/i, "");
  const content = `BT /F1 14 Tf 50 750 Td (Demo document: ${heading}) Tj 0 -24 Td (Fictional Riverton data for interface testing only.) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(pdf.length); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new File([pdf], name, { type: "application/pdf" });
}

export function providedSourceDownload(number: number): { name: string; type: string; content: string } {
  return number === 1
    ? {
        name: "riverton-city-boundary-2024.geojson", type: "application/geo+json",
        content: JSON.stringify(
          {
            type: "FeatureCollection", name: "Riverton city boundary (fictional demo)",
            features: [
              {
                type: "Feature", properties: { name: "Riverton", demo: true },
                geometry: {
                  type: "Polygon",
                  coordinates: [[[-58.46, -34.66], [-58.34, -34.66], [-58.34, -34.55], [-58.46, -34.55], [-58.46, -34.66]]],
                },
              },
            ],
          },
          null,
          2,
        ),
      }
    : {
        name: "riverton-population-census-2022.csv", type: "text/csv;charset=utf-8",
        content: `city,year,population,source\nRiverton,${population.year},${population.value},Fictional demo data\n`,
      };
}
