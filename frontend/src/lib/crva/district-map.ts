import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "districts");

export const MAX_DISTRICT_BYTES = 2_000_000;

export type DistrictMap = {
  fileName: string;
  districts: { name: string; path: string; center?: [number, number] }[];
};

type Point = [number, number];
type Polygon = Point[][];
type District = { name: string; polygons: Polygon[] };

const MAX_POSITIONS = 50_000;
const WIDTH = 520;
const HEIGHT = 340;
const PADDING = 20;
const NAME_KEYS = [
  "name",
  "nameen",
  "namepl",
  "districtname",
  "district",
  "neighbourhoodname",
  "neighborhoodname",
  "neighbourhood",
  "neighborhood",
  "borough",
  "wardname",
  "ward",
  "nazwa",
  "nazwadzielnicy",
  "dzielnica",
  "nazwaosiedla",
  "osiedle",
  "jptnazwa",
];

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function propertyKey(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function districtName(properties: unknown, feature: number): string {
  if (record(properties)) {
    const values = new Map(Object.entries(properties).map(([key, value]) => [propertyKey(key), value]));
    for (const key of NAME_KEYS) {
      const value = values.get(key);
      if (typeof value !== "string") continue;
      const name = value.normalize("NFKC").trim().replace(/\s+/gu, " ");
      if (!name) continue;
      if (name.length > 160)
        throw new Error(translate("feature-shorten-the-district-name-to-160-characters", { feature }));
      return name;
    }
  }
  throw new Error(
    translate("feature-has-no-district-name-add-a-non", { feature }),
  );
}

/** Validate WGS84 GeoJSON and project it for an SVG with viewBox="0 0 520 340".
 * Render every returned path with fillRule="evenodd" so inner rings remain holes.
 * This is a local equirectangular view, corrected at the boundaries' mid-latitude.
 */
export function parseDistrictMap(input: unknown, fileName: string): DistrictMap {
  if (!record(input) || input.type !== "FeatureCollection" || !Array.isArray(input.features)) {
    throw new Error(translate("choose-a-geojson-featurecollection-containing-named-district-polygons"));
  }
  if (input.features.length < 1 || input.features.length > 200) {
    throw new Error(
      translate("the-geojson-must-contain-between-1-and-200"),
    );
  }
  if (input.crs !== undefined && input.crs !== null) {
    const crs = record(input.crs) && record(input.crs.properties) ? input.crs.properties.name : null;
    if (
      typeof crs !== "string" ||
      !/^(?:EPSG:4326|urn:ogc:def:crs:EPSG::4326|urn:ogc:def:crs:OGC:1\.3:CRS84|OGC:CRS84)$/i.test(crs)
    ) {
      throw new Error(
        translate("the-boundaries-must-use-wgs84-longitude-and-latitude"),
      );
    }
  }

  let positionCount = 0;
  const allPoints: Point[] = [];
  const names = new Set<string>();
  const readRing = (value: unknown, label: string): Point[] => {
    if (!Array.isArray(value) || value.length < 4) {
      throw new Error(
        translate("each-polygon-ring-needs-at-least-four-positions", { label }),
      );
    }
    const ring: Point[] = [];
    for (const position of value) {
      positionCount++;
      if (positionCount > MAX_POSITIONS)
        throw new Error(
          translate("the-boundaries-contain-more-than-50-000-positions"),
        );
      if (
        !Array.isArray(position) ||
        position.length < 2 ||
        position.length > 3 ||
        position.some((v) => typeof v !== "number" || !Number.isFinite(v))
      ) {
        throw new Error(
          translate("positions-must-contain-finite-numeric-longitude-and-latitude", { label }),
        );
      }
      const [longitude, latitude] = position as number[];
      if (longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) {
        throw new Error(
          translate("coordinates-are-outside-wgs84-limits-use-longitude-latitude", { label }),
        );
      }
      ring.push([longitude, latitude]);
    }
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1])
      throw new Error(
        translate("the-polygon-ring-is-open-make-its-last", { label }),
      );
    if (new Set(ring.map((p) => `${p[0]},${p[1]}`)).size < 3)
      throw new Error(translate("a-polygon-ring-needs-at-least-three-different", { label }));
    allPoints.push(...ring);
    return ring;
  };
  const readPolygon = (value: unknown, label: string): Polygon => {
    if (!Array.isArray(value) || !value.length)
      throw new Error(translate("a-polygon-needs-an-outer-ring-followed-by", { label }));
    return value.map((ring, i) => readRing(ring, translate("ring", { label, value2: i + 1 })));
  };
  const districts: District[] = input.features.map((feature: unknown, i: number) => {
    if (!record(feature) || feature.type !== "Feature")
      throw new Error(translate("feature-is-malformed-each-collection-item-must-be", { value1: i + 1 }));
    const name = districtName(feature.properties, i + 1);
    const comparison = name.toLocaleLowerCase("en-US");
    if (names.has(comparison))
      throw new Error(
        translate("the-district-name-appears-more-than-once-give", { name }),
      );
    names.add(comparison);
    const geometry = feature.geometry;
    const label = translate("district", { name });
    if (!record(geometry))
      throw new Error(translate("has-no-geometry-export-a-polygon-or-multipolygon", { label }));
    if (geometry.type === "Polygon") return { name, polygons: [readPolygon(geometry.coordinates, label)] };
    if (geometry.type === "MultiPolygon") {
      if (!Array.isArray(geometry.coordinates) || !geometry.coordinates.length)
        throw new Error(translate("a-multipolygon-needs-at-least-one-polygon", { label }));
      return {
        name,
        polygons: geometry.coordinates.map((polygon, index) =>
          readPolygon(polygon, translate("polygon", { label, value2: index + 1 })),
        ),
      };
    }
    throw new Error(
      translate("uses-export-district-boundaries-as-polygon-or-multipolygon", { label, value2: String(geometry.type ?? translate("an-unknown-geometry")) }),
    );
  });

  // Cut at the largest empty longitude interval, keeping antimeridian cities local.
  const longitudes = [...new Set(allPoints.map(([longitude]) => (longitude + 360) % 360))].sort(
    (a, b) => a - b,
  );
  let cut = longitudes[0];
  let largestGap = -1;
  longitudes.forEach((longitude, index) => {
    const next = index === longitudes.length - 1 ? longitudes[0] + 360 : longitudes[index + 1];
    if (next - longitude > largestGap) {
      largestGap = next - longitude;
      cut = longitudes[(index + 1) % longitudes.length];
    }
  });
  const unwrap = (longitude: number) => {
    const normalized = (longitude + 360) % 360;
    return normalized < cut ? normalized + 360 : normalized;
  };
  let minLatitude = Infinity;
  let maxLatitude = -Infinity;
  allPoints.forEach(([, latitude]) => {
    minLatitude = Math.min(minLatitude, latitude);
    maxLatitude = Math.max(maxLatitude, latitude);
  });
  const longitudeScale = Math.cos((((minLatitude + maxLatitude) / 2) * Math.PI) / 180);
  const local = ([longitude, latitude]: Point): Point => [unwrap(longitude) * longitudeScale, -latitude];
  const bounds = (points: Point[]) => {
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    points.forEach(([x, y]) => {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    });
    return { minX, minY, maxX, maxY };
  };
  const extent = bounds(allPoints.map(local));
  const width = extent.maxX - extent.minX;
  const height = extent.maxY - extent.minY;
  if (!(width > 0) || !(height > 0))
    throw new Error(
      translate("the-district-boundaries-have-no-usable-area-export"),
    );
  const scale = Math.min((WIDTH - 2 * PADDING) / width, (HEIGHT - 2 * PADDING) / height);
  const offsetX = (WIDTH - width * scale) / 2;
  const offsetY = (HEIGHT - height * scale) / 2;
  const project = ([x, y]: Point): Point => [
    (x - extent.minX) * scale + offsetX,
    (y - extent.minY) * scale + offsetY,
  ];
  const round = (value: number) => Number(value.toFixed(3));
  const area = (ring: Point[]) => {
    const [originX, originY] = ring[0];
    return (
      Math.abs(
        ring
          .slice(1)
          .reduce(
            (sum, point, index) =>
              sum +
              (ring[index][0] - originX) * (point[1] - originY) -
              (point[0] - originX) * (ring[index][1] - originY),
            0,
          ),
      ) / 2
    );
  };
  return {
    fileName,
    districts: districts.map((district) => {
      let largestOuter: Point[] = [];
      let largestArea = 0;
      const paths = district.polygons.flatMap((polygon) =>
        polygon.map((ring, index) => {
          const points = ring.map(local);
          const ringArea = area(points);
          if (!(ringArea > 0))
            throw new Error(
              translate("district-contains-a-ring-with-no-usable-area", { name: district.name }),
            );
          if (index === 0 && ringArea > largestArea) {
            largestArea = ringArea;
            largestOuter = points;
          }
          return (
            points
              .slice(0, -1)
              .map((point, i) => {
                const [x, y] = project(point);
                return `${i ? "L" : "M"}${round(x)} ${round(y)}`;
              })
              .join(" ") + " Z"
          );
        }),
      );
      const box = bounds(largestOuter);
      const center = project([(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2]);
      return {
        name: district.name,
        path: paths.join(" "),
        center: [round(center[0]), round(center[1])] as Point,
      };
    }),
  };
}
