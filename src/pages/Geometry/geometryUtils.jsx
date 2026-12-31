import { useRef } from "react";
import { FieldError } from "../../components/FieldErrorSummary.jsx";

export const materialDimensions = ["a", "b", "c", "d", "e1", "e2", "f1", "f2", "g1", "g2"];
export const calculationDimensions = [
  { key: "length", label: "Length (m)" },
  { key: "width", label: "Width (m)" },
  { key: "height", label: "Height (m)" },
  { key: "thickness", label: "Thickness (m)" },
  { key: "p_1", label: "P1" },
  { key: "p_2", label: "P2" },
  { key: "d_1", label: "D1" },
  { key: "d_2", label: "D2" },
];

export const MATERIAL_VARS = ["A", "B", "C", "D", "E1", "E2", "F1", "F2", "G1", "G2"];
export const CALC_VARS = ["LENGTH", "WIDTH", "HEIGHT", "THICKNESS", "P_1", "P_2", "D_1", "D_2"];
export const MATH_FUNCS = ["PI()", "SIN()", "COS()", "TAN()", "SQRT()", "ABS()"];

export const initialFormValues = {
  geometry_name: "",
  used_for: "Calculation",
  status: "Active",
  description: "",
  length: false,
  width: false,
  height: false,
  thickness: false,
  p_1: false,
  p_2: false,
  d_1: false,
  d_2: false,
  calculation_area_formula: "",
  calculation_volume_formula: "",
  a: false,
  b: false,
  c: false,
  d: false,
  e1: false,
  e2: false,
  f1: false,
  f2: false,
  g1: false,
  g2: false,
  material_area_formula: "",
  dia: "",
  avg: "",
  vol: "",
};

export const fieldLabels = {
  geometry_name: "Geometry name",
  used_for: "Used for",
  status: "Status",
  description: "Description",
  length: "Length (m)",
  width: "Width (m)",
  height: "Height (m)",
  thickness: "Thickness (m)",
  p_1: "P1",
  p_2: "P2",
  d_1: "D1",
  d_2: "D2",
  area: "Area formula",
  volume: "Volume formula",
  a: "A",
  b: "B",
  c: "C",
  d: "D",
  e1: "E1",
  e2: "E2",
  f1: "F1",
  f2: "F2",
  g1: "G1",
  g2: "G2",
  material_area_formula: "Area formula",
  dia: "DIA formula",
  avg: "AVG formula",
  vol: "VOL formula",
};

export function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function extractList(value, keys) {
  if (Array.isArray(value)) return value;
  if (!isObject(value)) return null;

  for (const key of keys) {
    const nested = value[key];
    if (Array.isArray(nested)) return nested;
    if (isObject(nested)) {
      const nestedList = extractList(nested, keys);
      if (nestedList) return nestedList;
    }
  }
  return null;
}

export function normalizeGeometry(raw) {
  if (!isObject(raw)) return null;
  const id = raw.id ?? raw.pk ?? raw.geometry_id;
  if (id === undefined || id === null) return null;

  const usedForRaw = String(raw.used_for ?? "").toUpperCase();
  const statusRaw = String(raw.status ?? "").toUpperCase();

  return {
    id: String(id),
    geometry_name: String(raw.geometry_name ?? raw.name ?? ""),
    used_for: usedForRaw === "MATERIAL" ? "Material" : "Calculation",
    status: statusRaw === "INACTIVE" || raw.is_active === false ? "Inactive" : "Active",
    description: String(raw.description ?? ""),
    length: Boolean(raw.length),
    width: Boolean(raw.width),
    height: Boolean(raw.height),
    thickness: Boolean(raw.thickness),
    p_1: Boolean(raw.p_1),
    p_2: Boolean(raw.p_2),
    d_1: Boolean(raw.d_1),
    d_2: Boolean(raw.d_2),
    calculation_area_formula: String(raw.calculation_area_formula ?? raw.area ?? ""),
    calculation_volume_formula: String(raw.calculation_volume_formula ?? raw.volume ?? ""),
    a: Boolean(raw.a),
    b: Boolean(raw.b),
    c: Boolean(raw.c),
    d: Boolean(raw.d),
    e1: Boolean(raw.e1),
    e2: Boolean(raw.e2),
    f1: Boolean(raw.f1),
    f2: Boolean(raw.f2),
    g1: Boolean(raw.g1),
    g2: Boolean(raw.g2),
    material_area_formula: String(raw.material_area_formula ?? raw.area ?? ""),
    dia: String(raw.dia ?? ""),
    avg: String(raw.avg ?? ""),
    vol: String(raw.volume ?? ""),
  };
}

export function parseGeometryList(data) {
  const list = extractList(data, ["results", "geometries", "items", "records", "data"]);
  if (!list) {
    return { records: [], error: "Invalid geometry list format received from server." };
  }
  return { records: list.map(normalizeGeometry).filter(Boolean), error: "" };
}

export function buildGeometryPayload(formValues) {
  const isMaterial = formValues.used_for === "Material";
  return {
    geometry_name: formValues.geometry_name.trim(),
    used_for: formValues.used_for,
    status: formValues.status,
    description: formValues.description.trim(),
    length: Boolean(formValues.length),
    width: Boolean(formValues.width),
    height: Boolean(formValues.height),
    thickness: Boolean(formValues.thickness),
    p_1: Boolean(formValues.p_1),
    p_2: Boolean(formValues.p_2),
    d_1: Boolean(formValues.d_1),
    d_2: Boolean(formValues.d_2),
    area: (isMaterial
      ? formValues.material_area_formula
      : formValues.calculation_area_formula
    ).trim(),
    volume: (isMaterial
      ? formValues.vol
      : formValues.calculation_volume_formula
    ).trim(),
    a: Boolean(formValues.a),
    b: Boolean(formValues.b),
    c: Boolean(formValues.c),
    d: Boolean(formValues.d),
    e1: Boolean(formValues.e1),
    e2: Boolean(formValues.e2),
    f1: Boolean(formValues.f1),
    f2: Boolean(formValues.f2),
    g1: Boolean(formValues.g1),
    g2: Boolean(formValues.g2),
    dia: isMaterial ? formValues.dia.trim() : "",
    avg: isMaterial ? formValues.avg.trim() : "",
  };
}

export function FormulaField({
  label,
  field,
  value,
  placeholder,
  help,
  tokens = [],
  tokenHint,
  setField,
  fieldErrors,
}) {
  const textareaRef = useRef(null);

  function insertToken(token) {
    const el = textareaRef.current;
    if (!el) {
      setField(field, `${value}${token}`);
      return;
    }

    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const nextValue = `${value.slice(0, start)}${token}${value.slice(end)}`;
    setField(field, nextValue);

    const cursorOffset =
      token.endsWith("()") && token !== "PI()" ? token.length - 1 : token.length;
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + cursorOffset, start + cursorOffset);
    });
  }

  return (
    <div
      className="project-form-field geometry-formula-field"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "stretch",
        justifyContent: "flex-start",
        width: "100%",
        margin: 0,
      }}
    >
      <label htmlFor={`formula-${field}`} style={{ marginBottom: "6px" }}>
        <span>{label}</span>
      </label>

      <textarea
        ref={textareaRef}
        id={`formula-${field}`}
        rows={3}
        style={{ width: "100%", minHeight: "88px", resize: "vertical" }}
        aria-invalid={Boolean(fieldErrors[field])}
        aria-describedby={fieldErrors[field] ? `${field}-error` : undefined}
        value={value}
        onChange={(event) => setField(field, event.target.value)}
        placeholder={placeholder}
      />

      <small
        style={{
          minHeight: "34px",
          lineHeight: "1.35",
          marginTop: "6px",
          wordBreak: "break-word",
        }}
      >
        {help}
      </small>

      {tokens.length > 0 && (
        <div
          className="geometry-token-list"
          role="group"
          aria-label={`Insert token for ${label}`}
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "6px",
            marginTop: "8px",
          }}
        >
          {tokens.map((token) => (
            <button
              key={token}
              type="button"
              className="geometry-token-chip"
              onClick={() => insertToken(token)}
            >
              {token}
            </button>
          ))}
        </div>
      )}

      {tokenHint && <small className="geometry-token-hint">{tokenHint}</small>}
      <FieldError field={field} errors={fieldErrors} />
    </div>
  );
}

export function GeometryFormFields({ values, setField, fieldErrors }) {
  const isMaterial = values.used_for === "Material";
  const dimensions = isMaterial
    ? materialDimensions.map((key) => ({ key, label: key.toUpperCase() }))
    : calculationDimensions;

  const materialAreaTokens = [...MATERIAL_VARS, ...MATH_FUNCS];
  const materialDiaTokens = [...MATERIAL_VARS, "AREA", ...MATH_FUNCS];
  const materialAvgTokens = [...MATERIAL_VARS, "AREA", "DIA", ...MATH_FUNCS];
  const materialVolTokens = [...MATERIAL_VARS, "AREA", "DIA", "AVG", ...MATH_FUNCS];

  const calcAreaTokens = [...CALC_VARS, ...MATH_FUNCS];
  const calcVolTokens = [...CALC_VARS, "AREA", ...MATH_FUNCS];

  return (
    <>
      <div className="geometry-section-title" style={{ gridColumn: "1 / -1" }}>
        {isMaterial ? "Material Geometry" : "Calculation Geometry"}
      </div>

      <div
        className={`geometry-info-banner ${isMaterial ? "is-material" : "is-calculation"}`}
        style={{ gridColumn: "1 / -1" }}
      >
        <strong>Required Input Fields:</strong>{" "}
        {isMaterial
          ? "Select only the fields required for this Material Geometry."
          : "Select only the fields required for this Calculation Geometry."}
        {isMaterial && (
          <span>AREA, DIA, AVG and VOL are calculated output values and are not input fields.</span>
        )}
      </div>

      <div
        className={`geometry-dimension-grid ${isMaterial ? "is-material-grid" : "is-calculation-grid"}`}
        style={{ gridColumn: "1 / -1" }}
      >
        {dimensions.map(({ key, label }) => (
          <label className="master-data-boolean-field" key={key}>
            <input
              type="checkbox"
              aria-invalid={Boolean(fieldErrors[key])}
              aria-describedby={fieldErrors[key] ? `${key}-error` : undefined}
              checked={Boolean(values[key])}
              onChange={(event) => setField(key, event.target.checked)}
            />
            <span>{label}</span>
            <FieldError field={key} errors={fieldErrors} />
          </label>
        ))}
      </div>

      {isMaterial ? (
        <div
          className="geometry-formula-grid is-four-col"
          style={{
            gridColumn: "1 / -1",
            display: "grid",
            gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
            gap: "16px",
            alignItems: "start",
          }}
        >
          <FormulaField
            label="AREA Formula"
            field="material_area_formula"
            value={String(values.material_area_formula ?? "")}
            placeholder="Example: A * B"
            help="Use A, B, C, D, E1, E2, F1, F2, G1, G2."
            tokens={materialAreaTokens}
            setField={setField}
            fieldErrors={fieldErrors}
          />
          <FormulaField
            label="DIA Formula"
            field="dia"
            value={String(values.dia ?? "")}
            placeholder="Example: (A + B) / 2"
            help="Use A, B, C, D, E1, E2, F1, F2, G1, G2, AREA."
            tokens={materialDiaTokens}
            setField={setField}
            fieldErrors={fieldErrors}
          />
          <FormulaField
            label="AVG Formula"
            field="avg"
            value={String(values.avg ?? "")}
            placeholder="Example: (C + D) * 0.5"
            help="Use A, B, C, D, E1, E2, F1, F2, G1, G2, AREA, DIA."
            tokens={materialAvgTokens}
            setField={setField}
            fieldErrors={fieldErrors}
          />
          <FormulaField
            label="VOLUME Formula"
            field="vol"
            value={String(values.vol ?? "")}
            placeholder="Example: AREA * AVG"
            help="Use A, B, C, D, E1, E2, F1, F2, G1, G2, AREA, DIA, AVG."
            tokens={materialVolTokens}
            setField={setField}
            fieldErrors={fieldErrors}
          />
        </div>
      ) : (
        <div className="geometry-formula-grid is-two-col" style={{ gridColumn: "1 / -1" }}>
          <FormulaField
            label="Area Formula"
            field="calculation_area_formula"
            value={String(values.calculation_area_formula ?? "")}
            placeholder="Example: LENGTH * WIDTH"
            help="Use LENGTH, WIDTH, HEIGHT, THICKNESS, P_1, P_2, D_1, D_2. PI/SIN/COS/TAN use degrees."
            tokens={calcAreaTokens}
            tokenHint="Click a variable or function to insert it at the cursor position."
            setField={setField}
            fieldErrors={fieldErrors}
          />
          <FormulaField
            label="Volume Formula"
            field="calculation_volume_formula"
            value={String(values.calculation_volume_formula ?? "")}
            placeholder="Example: AREA * THICKNESS"
            help="AREA is the calculated Area. PI/SIN/COS/TAN use degrees."
            tokens={calcVolTokens}
            tokenHint="Click a variable or function to insert it at the cursor position."
            setField={setField}
            fieldErrors={fieldErrors}
          />
        </div>
      )}
    </>
  );
}