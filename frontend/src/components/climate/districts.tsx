import { useRef, useState } from "react";
import type { AssessmentForm } from "@domain/workflow";
import { districtMapKey, type AffectedArea, type ClimateItem } from "@domain/climate-model";
import { MAX_DISTRICT_BYTES, parseDistrictMap, type DistrictMap } from "@/lib/crva/district-map";
import styles from "./districts.module.css";
import { i18n } from "@/i18n";

const translate = i18n.getFixedT(null, "districts");

type Props = {
  form: AssessmentForm;
  hazards: ClimateItem[];
  areas: AffectedArea[];
  onChange: (areas: AffectedArea[]) => void;
};

const normalize = (s: string) => s.trim().normalize("NFKC").replace(/\s+/gu, " ").toLowerCase();

export function DistrictPicker({ form, hazards, areas, onChange }: Props) {
  const map = form.value<DistrictMap | null>(districtMapKey, null);
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [focus, setFocus] = useState("");
  const [filter, setFilter] = useState("");
  const [chosen, setChosen] = useState(
    () => hazards.find((h) => areas.some((a) => a.hazards.includes(h.id)))?.id ?? "",
  );
  const hazard = hazards.find((h) => h.id === chosen) ?? hazards[0];

  async function load(file: File) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (file.size > MAX_DISTRICT_BYTES) throw Error(translate("choose-a-geojson-file-up-to-2-mb"));
      const next = parseDistrictMap(JSON.parse(await file.text()), file.name);
      form.set(districtMapKey, next);
      setFilter("");
      setFocus("");
    } catch (e) {
      setError(
        e instanceof SyntaxError
          ? translate("the-file-is-not-valid-geojson-check-the")
          : e instanceof Error
            ? e.message
            : translate("unable-to-read-the-file"),
      );
    } finally {
      setBusy(false);
    }
  }
  const selected = new Set(areas.filter((a) => a.hazards.includes(hazard?.id)).map((a) => normalize(a.name)));
  function toggle(name: string) {
    if (!hazard) return;
    const key = normalize(name);
    const match = areas.findIndex((a) => normalize(a.name) === key);
    if (selected.has(key)) {
      // Deselect only this hazard. Never discard an explanation, source or other hazard.
      onChange(
        areas.flatMap((a) => {
          if (normalize(a.name) !== key || !a.hazards.includes(hazard.id)) return [a];
          const hazards = a.hazards.filter((id) => id !== hazard.id);
          return hazards.length || a.reason || a.source ? [{ ...a, hazards }] : [];
        }),
      );
    } else if (match !== -1) {
      onChange(areas.map((a, i) => (i === match ? { ...a, hazards: [...a.hazards, hazard.id] } : a)));
    } else {
      const empty = areas.findIndex((a) => !a.name && !a.hazards.length && !a.reason && !a.source);
      const area = { name, hazards: [hazard.id], reason: "" };
      onChange(empty < 0 ? [...areas, area] : areas.map((a, i) => (i === empty ? area : a)));
    }
  }
  const upload = (
    <button type="button" className="secondary" disabled={busy} onClick={() => input.current?.click()}>
      {busy ? translate("reading-file") : map ? translate("replace-boundaries") : translate("upload-geojson")}
    </button>
  );
  const visible = map?.districts.filter((d) => normalize(d.name).includes(normalize(filter))) ?? [];
  const count = map?.districts.filter((d) => selected.has(normalize(d.name))).length;
  return (
    <div
      className={styles.root}
      data-dragging={dragging}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget))
          setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer.files.length === 1) void load(e.dataTransfer.files[0]);
        else setError(translate("drop-one-geojson-file-at-a-time"));
      }}
    >
      <input
        hidden
        ref={input}
        type="file"
        aria-label={translate("district-boundary-file")}
        accept=".geojson,.json,application/geo+json,application/json"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void load(file);
        }}
      />
      {!map ? (
        <div className={styles.empty}>
          <svg
            width="38"
            height="38"
            viewBox="0 0 32 32"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 8l9-4 9 4 8-4v20l-8 4-9-4-9 4zM12 4v20M21 8v20" />
          </svg>
          <strong>{translate("add-district-boundaries-to-use-the-map")}</strong>
          <p>{translate("drop-a-geojson-file-here-or-enter-areas")}</p>
          {upload}
          <small>{translate("up-to-2-mb-wgs84-polygon-or-multipolygon")}</small>
        </div>
      ) : (
        <>
          <div className={styles.toolbar}>
            <div>
              <strong>{map.fileName}</strong>
              <small>{translate("shared-across-today-and-2050-replacing-the-map")}</small>
            </div>
            {upload}
          </div>
          {hazard ? (
            <label className={styles.hazard}>
              {translate("hazard")}
              <select value={hazard.id} onChange={(e) => setChosen(e.target.value)}>
                {hazards.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.label}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p>
              {translate("select-hazards-in")}{" "}
              <button
                type="button"
                className="link"
                onClick={() => form.go(form.step === "c23" ? "b22" : "b12")}
              >
                {form.step === "c23" ? "B2.2" : "B1.2"}
              </button>{" "}
              {translate("to-assign-districts")}
            </p>
          )}
          <div className={styles.atlas}>
            <div className={styles.drawing}>
              <svg role="img" aria-label={translate("district-boundaries")} viewBox="0 0 520 340">
                {map.districts.map(({ name, path }) => (
                  <path
                    key={name}
                    d={path}
                    fillRule="evenodd"
                    data-active={selected.has(normalize(name))}
                    data-focus={name === focus}
                    onMouseEnter={() => setFocus(name)}
                    onMouseLeave={() => setFocus("")}
                    onClick={() => toggle(name)}
                  >
                    <title>{name}</title>
                  </path>
                ))}
                {map.districts.length <= 12 &&
                  map.districts.map(
                    ({ name, center }, i) =>
                      center && (
                        <text
                          key={name}
                          x={center[0]}
                          y={center[1]}
                          dy=".35em"
                          textAnchor="middle"
                          data-active={selected.has(normalize(name))}
                        >
                          {i + 1}
                        </text>
                      ),
                  )}
              </svg>
              <small>{focus || translate("select-districts-on-the-map-or-in-the")}</small>
            </div>
            <div className={styles.list}>
              <strong aria-live="polite">
                {count} {translate("of")} {map.districts.length} {translate("selected")}
              </strong>
              {map.districts.length > 8 && (
                <input
                  type="search"
                  aria-label={translate("find-a-district")}
                  placeholder={translate("find-a-district")}
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                />
              )}
              <div>
                {visible.map((d) => (
                  <label
                    key={d.name}
                    onMouseEnter={() => setFocus(d.name)}
                    onMouseLeave={() => setFocus("")}
                    onFocus={() => setFocus(d.name)}
                    onBlur={() => setFocus("")}
                  >
                    <input
                      type="checkbox"
                      disabled={!hazard}
                      checked={selected.has(normalize(d.name))}
                      onChange={() => toggle(d.name)}
                      aria-label={d.name}
                    />
                    {map.districts.length <= 12 && <span>{map.districts.indexOf(d) + 1}</span>}
                    {d.name}
                  </label>
                ))}
                {!visible.length && <p>{translate("no-matching-districts")}</p>}
              </div>
            </div>
          </div>
        </>
      )}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
