import { describe, expect, it } from "vitest";
import { MAX_DISTRICT_BYTES, parseDistrictMap } from "@/lib/crva/district-map";

const rectangle = (west = 0, south = 0, east = 2, north = 1) => [
  [west, south],
  [east, south],
  [east, north],
  [west, north],
  [west, south],
];
const feature = (name: string, coordinates: unknown = [rectangle()]) => ({
  type: "Feature",
  properties: { name },
  geometry: { type: "Polygon", coordinates },
});
const collection = (...features: unknown[]) => ({ type: "FeatureCollection", features });
const parse = (input: unknown) => parseDistrictMap(input, "city-districts.geojson");
function pathBounds(path: string) {
  const points = [...path.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((match) => [
    Number(match[1]),
    Number(match[2]),
  ]);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

describe("district GeoJSON projection", () => {
  it("centres the map within padded SVG bounds and places north upwards", () => {
    const result = parse(collection(feature("Central")));
    expect(result.fileName).toBe("city-districts.geojson");
    expect(result.districts[0].name).toBe("Central");
    expect(result.districts[0].center).toEqual([260, 170]);
    const box = pathBounds(result.districts[0].path);
    expect(box.minX).toBe(20);
    expect(box.maxX).toBe(500);
    expect(box.minY).toBeGreaterThanOrEqual(20);
    expect(box.maxY).toBeLessThanOrEqual(320);
    const ys = [...result.districts[0].path.matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) => Number(m[1]));
    expect(ys[2]).toBeLessThan(ys[0]);
  });

  it("corrects longitude scale for local aspect at high latitudes", () => {
    const result = parse(collection(feature("Northern district", [rectangle(0, 59.5, 2, 60.5)])));
    const box = pathBounds(result.districts[0].path);
    expect((box.maxX - box.minX) / (box.maxY - box.minY)).toBeCloseTo(1, 3);
    expect(box.minY).toBe(20);
    expect(box.maxY).toBe(320);
  });

  it("keeps holes and disconnected islands as separate closed evenodd subpaths", () => {
    const input = collection({
      type: "Feature",
      properties: { name: "River district" },
      geometry: {
        type: "MultiPolygon",
        coordinates: [[rectangle(0, 0, 3, 3), rectangle(1, 1, 2, 2)], [rectangle(5, 0, 6, 1)]],
      },
    });
    const result = parse(input).districts[0];
    expect(result.path.match(/M/g)).toHaveLength(3);
    expect(result.path.match(/Z/g)).toHaveLength(3);
    const largestOuter = pathBounds(result.path.split(" Z")[0]);
    expect(result.center?.[0]).toBeCloseTo((largestOuter.minX + largestOuter.maxX) / 2, 3);
    expect(result.center?.[1]).toBeCloseTo((largestOuter.minY + largestOuter.maxY) / 2, 3);
  });

  it("fits neighbouring districts together rather than stretching each one independently", () => {
    const result = parse(
      collection(feature("West", [rectangle(0, 0, 1, 1)]), feature("East", [rectangle(1, 0, 3, 1)])),
    );
    const west = pathBounds(result.districts[0].path);
    const east = pathBounds(result.districts[1].path);
    expect(west.maxX).toBe(east.minX);
    expect((east.maxX - east.minX) / (west.maxX - west.minX)).toBeCloseTo(2, 3);
  });

  it("keeps the original western boundary when the wrapped longitude would round upwards", () => {
    const { path } = parse(collection(feature("West", [rectangle(-169.996, 0, -169.896, 0.1)]))).districts[0];
    const box = pathBounds(path);
    expect(box.maxX - box.minX).toBeCloseTo(box.maxY - box.minY, 1);
  });

  it("unwraps a local district crossing the antimeridian", () => {
    const result = parse(collection(feature("Island district", [rectangle(179, 0, -179, 1)])));
    const box = pathBounds(result.districts[0].path);
    expect((box.maxX - box.minX) / (box.maxY - box.minY)).toBeCloseTo(2, 2);
    expect(result.districts[0].path).not.toMatch(/NaN|Infinity|undefined/);
  });

  it("reads common Polish administrative names and allows numeric altitude", () => {
    const input = collection({
      ...feature("unused", [rectangle(19, 50, 20, 51).map((p) => [...p, 100])]),
      properties: { JPT_NAZWA_: "  Łódź   Śródmieście  " },
    });
    expect(parse(input).districts[0].name).toBe("Łódź Śródmieście");
    expect(
      parse(collection({ ...feature("unused"), properties: { "Nazwa dzielnicy": "Prądnik Biały" } }))
        .districts[0].name,
    ).toBe("Prądnik Biały");
    expect(
      parse(collection({ ...feature("unused"), properties: { name: null, "name:pl": "Stare Miasto" } }))
        .districts[0].name,
    ).toBe("Stare Miasto");
  });

  it("does not mutate the supplied GeoJSON", () => {
    const input = collection(feature("Central"));
    const before = JSON.stringify(input);
    parse(input);
    expect(JSON.stringify(input)).toBe(before);
    expect(MAX_DISTRICT_BYTES).toBe(2_000_000);
  });
});

describe("district upload errors", () => {
  it.each(
    [null, "{}", [], { type: "FeatureCollection" }, { type: "Polygon", coordinates: [rectangle()] }].map(
      (input) => ({ input }),
    ),
  )("requires an actual feature collection: $input", ({ input }) => {
    expect(() => parse(input)).toThrow(/GeoJSON FeatureCollection/);
  });

  it("enforces between one and 200 features", () => {
    expect(() => parse(collection())).toThrow(/between 1 and 200/);
    expect(() =>
      parse(collection(...Array.from({ length: 201 }, (_, i) => feature(`District ${i}`)))),
    ).toThrow(/between 1 and 200/);
    expect(
      parse(collection(...Array.from({ length: 200 }, (_, i) => feature(`District ${i}`)))).districts,
    ).toHaveLength(200);
  });

  it.each([{}, null, { name: " " }, { name: 7 }, { label: "Central" }])(
    "requires a meaningful district name: %j",
    (properties) => {
      expect(() => parse(collection({ ...feature("Central"), properties }))).toThrow(
        /Feature 1 has no district name/,
      );
    },
  );

  it("rejects duplicate names after whitespace, case and Unicode normalization", () => {
    expect(() => parse(collection(feature("ŁÓDŹ Śródmieście"), feature(" łódź   Śródmieście ")))).toThrow(
      /appears more than once/,
    );
    expect(() => parse(collection(feature("Café"), feature("Cafe\u0301")))).toThrow(/unique name/);
  });

  it.each([
    null,
    { type: "Point", coordinates: [1, 2] },
    { type: "GeometryCollection", geometries: [] },
    { type: "MultiPolygon", coordinates: [] },
    { type: "Polygon", coordinates: [] },
  ])("rejects missing or unsupported district geometry: %j", (geometry) => {
    expect(() => parse(collection({ ...feature("Central"), geometry }))).toThrow(/District “Central”/);
  });

  it.each(
    [
      [
        [
          [0, 0],
          [1, 0],
          [0, 1],
        ],
      ],
      [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      ],
      [
        [
          [0, 0],
          [1, 0],
          [0, 0],
          [0, 0],
        ],
      ],
      [
        [
          [0, 0],
          [1, 1],
          [2, 2],
          [0, 0],
        ],
      ],
      [
        [
          [0, 0],
          [1, 1],
          [0, 1],
          [1, 0],
          [0, 0],
        ],
      ],
    ].map((coordinates) => ({ coordinates })),
  )("rejects incomplete or degenerate polygon rings: $coordinates", ({ coordinates }) => {
    expect(() => parse(collection(feature("Central", coordinates)))).toThrow(/ring|area/);
  });

  it.each(
    [[181, 0], [0, -91], [Infinity, 0], [NaN, 0], ["1", 0], [0], [0, 0, "100"], [0, 0, 0, 0]].map(
      (position) => ({ position }),
    ),
  )("rejects unsafe or non-WGS84 positions: $position", ({ position }) => {
    expect(() => parse(collection(feature("Central", [[position, [1, 0], [1, 1], position]])))).toThrow(
      /finite numeric|WGS84 limits/,
    );
  });

  it("rejects projected coordinates even when a legacy CRS is declared", () => {
    expect(() =>
      parse({ ...collection(feature("Central")), crs: { type: "name", properties: { name: "EPSG:3857" } } }),
    ).toThrow(/Re-export.*EPSG:4326/);
    expect(
      parse({ ...collection(feature("Central")), crs: { type: "name", properties: { name: "EPSG:4326" } } })
        .districts,
    ).toHaveLength(1);
  });

  it("bounds processing and gives a simplification instruction for excessively detailed uploads", () => {
    const ring = Array.from({ length: 50_001 }, (_, i) => [
      Math.cos((i / 50_000) * Math.PI * 2),
      Math.sin((i / 50_000) * Math.PI * 2),
    ]);
    ring[ring.length - 1] = ring[0];
    expect(() => parse(collection(feature("Central", [ring])))).toThrow(/Simplify the district boundaries/);
  });
});
