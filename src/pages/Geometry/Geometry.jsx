import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { API_BASE_URL, apiPaths } from "../../services/apiservice.js";
import { DashboardFooter } from "../../components/DashboardFooter.jsx";
import { DashboardNavBar } from "../../components/DashboardNavBar.jsx";
import { StatusMessage } from "../../components/StatusMessage.jsx";
import { StatusBadge } from "../../components/StatusBadge.jsx";
import { FieldError, FieldErrorSummary } from "../../components/FieldErrorSummary.jsx";
import { ToastNotification } from "../../components/ToastNotification.jsx";
import { TableToolbar } from "../../components/TableToolbar.jsx";
import { TablePagination } from "../../components/TablePagination.jsx";
import { ConfirmDeleteModal } from "../../components/ConfirmDeleteModal.jsx";
import { TableRowActions } from "../../components/TableRowActions.jsx";
import { useTableData } from "../../hooks/useTableData.js";
import { parseApiError } from "../../lib/apiError.js";
import { downloadCsv } from "../../lib/csv.js";
import {
  authenticatedFetch,
  getAccessToken,
  hasAuthSession,
  subscribeToAuthSession,
} from "../../lib/auth.js";
import "../../styles/workspace.css";

const materialDimensions = ["a", "b", "c", "d", "e1", "e2", "f1", "f2", "g1", "g2"];
const calculationDimensions = [
  { key: "length", label: "Length (m)" },
  { key: "width_height", label: "Width / Height (m)" },
  { key: "thickness", label: "Thickness (m)" },
];

const MATERIAL_VARS = ["A", "B", "C", "D", "E1", "E2", "F1", "F2", "G1", "G2"];
const MATH_FUNCS = ["PI()", "SIN()", "COS()", "TAN()", "SQRT()", "ABS()"];

const initialFormValues = {
  geometry_name: "",
  used_for: "Calculation",
  status: "Active",
  description: "",
  length: false,
  width_height: false,
  thickness: false,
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

const fieldLabels = {
  geometry_name: "Geometry name",
  used_for: "Used for",
  status: "Status",
  description: "Description",
  length: "Length (m)",
  width_height: "Width / Height (m)",
  thickness: "Thickness (m)",
  calculation_area_formula: "Area formula",
  calculation_volume_formula: "Volume formula",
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

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractList(value, keys) {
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

function normalizeGeometry(raw) {
  if (!isObject(raw)) return null;
  const id = raw.id ?? raw.pk ?? raw.geometry_id;
  if (id === undefined || id === null) return null;

  return {
    id: String(id),
    geometry_name: String(raw.geometry_name ?? raw.name ?? ""),
    used_for: raw.used_for === "Material" ? "Material" : "Calculation",
    status: raw.status === "Inactive" || raw.is_active === false ? "Inactive" : "Active",
    description: String(raw.description ?? ""),
    length: Boolean(raw.length),
    width_height: Boolean(raw.width_height),
    thickness: Boolean(raw.thickness),
    calculation_area_formula: String(raw.calculation_area_formula ?? ""),
    calculation_volume_formula: String(raw.calculation_volume_formula ?? ""),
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
    material_area_formula: String(raw.material_area_formula ?? ""),
    dia: String(raw.dia ?? ""),
    avg: String(raw.avg ?? ""),
    vol: String(raw.vol ?? ""),
  };
}

function parseGeometryList(data) {
  const list = extractList(data, ["results", "geometries", "items", "records", "data"]);
  if (!list) {
    return { records: [], error: "Invalid geometry list format received from server." };
  }
  return { records: list.map(normalizeGeometry).filter(Boolean), error: "" };
}

function FormulaField({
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

    // Cursor ko inserted token ke baad (ya () ke beech) rakhein
    const cursorOffset =
      token.endsWith("()") && token !== "PI()" ? token.length - 1 : token.length;
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + cursorOffset, start + cursorOffset);
    });
  }

  return (
    <div className="project-form-field geometry-formula-field">
      <label htmlFor={`formula-${field}`}>
        <span>{label}</span>
      </label>
      <textarea
        ref={textareaRef}
        id={`formula-${field}`}
        rows={3}
        aria-invalid={Boolean(fieldErrors[field])}
        aria-describedby={fieldErrors[field] ? `${field}-error` : undefined}
        value={value}
        onChange={(event) => setField(field, event.target.value)}
        placeholder={placeholder}
      />
      <small>{help}</small>

      {tokens.length > 0 && (
        <div className="geometry-token-list" role="group" aria-label={`Insert token for ${label}`}>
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

function GeometryFormFields({ values, setField, fieldErrors }) {
  const isMaterial = values.used_for === "Material";
  const dimensions = isMaterial
    ? materialDimensions.map((key) => ({ key, label: key.toUpperCase() }))
    : calculationDimensions;

  const materialAreaTokens = [...MATERIAL_VARS, ...MATH_FUNCS];
  const materialDiaTokens = [...MATERIAL_VARS, "AREA", ...MATH_FUNCS];
  const materialAvgTokens = [...MATERIAL_VARS, "AREA", "DIA", ...MATH_FUNCS];
  const materialVolTokens = [...MATERIAL_VARS, "AREA", "DIA", "AVG", ...MATH_FUNCS];

  const calcAreaTokens = ["LENGTH", "WIDTH_HEIGHT", "THICKNESS", ...MATH_FUNCS];
  const calcVolTokens = ["LENGTH", "WIDTH_HEIGHT", "THICKNESS", "AREA", ...MATH_FUNCS];

  return (
    <>
      <div className="geometry-section-title">
        {isMaterial ? "Material Geometry" : "Calculation Geometry"}
      </div>

      {/* Info Banner */}
      <div className={`geometry-info-banner ${isMaterial ? "is-material" : "is-calculation"}`}>
        <strong>Required Input Fields:</strong>{" "}
        {isMaterial
          ? "Select only the fields required for this Material Geometry."
          : "Select only the fields required for this Calculation Geometry."}
        {isMaterial && (
          <span>AREA, DIA, AVG and VOL are calculated output values and are not input fields.</span>
        )}
      </div>

      {/* Checkboxes Grid */}
      <div
        className={`geometry-dimension-grid ${isMaterial ? "is-material-grid" : "is-calculation-grid"}`}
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

      {/* Formula Fields Grid */}
      {isMaterial ? (
        <>
          <div className="geometry-formula-grid is-four-col">
            <FormulaField
              label="AREA Formula"
              field="material_area_formula"
              value={String(values.material_area_formula ?? "")}
              placeholder="Example: A * B"
              help="Use A,B,C,D,E1,E2,F1,F2,G1,G2."
              tokens={materialAreaTokens}
              setField={setField}
              fieldErrors={fieldErrors}
            />
            <FormulaField
              label="DIA Formula"
              field="dia"
              value={String(values.dia ?? "")}
              placeholder="Example: (A + B) / 2"
              help="Use A,B,C,D,E1,E2,F1,F2,G1,G2,AREA."
              tokens={materialDiaTokens}
              setField={setField}
              fieldErrors={fieldErrors}
            />
            <FormulaField
              label="AVG Formula"
              field="avg"
              value={String(values.avg ?? "")}
              placeholder="Enter AVG formula"
              help="Use A,B,C,D,E1,E2,F1,F2,G1,G2,AREA,DIA."
              tokens={materialAvgTokens}
              setField={setField}
              fieldErrors={fieldErrors}
            />
            <FormulaField
              label="VOL Formula"
              field="vol"
              value={String(values.vol ?? "")}
              placeholder="Enter VOL formula"
              help="Use A,B,C,D,E1,E2,F1,F2,G1,G2,AREA,DIA,AVG."
              tokens={materialVolTokens}
              setField={setField}
              fieldErrors={fieldErrors}
            />
          </div>

          {/* Calculated Output Preview Row */}
          <div className="geometry-calculated-grid">
            {["AREA", "DIA", "AVG", "VOL"].map((output) => (
              <div className="project-form-field" key={output}>
                <span>{output}</span>
                <input type="text" value="Calculated" readOnly disabled />
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="geometry-formula-grid is-two-col">
          <FormulaField
            label="Area Formula"
            field="calculation_area_formula"
            value={String(values.calculation_area_formula ?? "")}
            placeholder="Example: LENGTH * WIDTH_HEIGHT"
            help="Use LENGTH, WIDTH_HEIGHT, THICKNESS. PI/SIN/COS/TAN use degrees."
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

export function Geometry() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [authorized, setAuthorized] = useState(false);
  const [records, setRecords] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");

  const [formValues, setFormValues] = useState(initialFormValues);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [formPathname, setFormPathname] = useState(pathname);
  const [toast, setToast] = useState({ type: "success", message: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingRecordId, setEditingRecordId] = useState(null);

  const [viewRecord, setViewRecord] = useState(null);
  const [isViewingRecord, setIsViewingRecord] = useState(false);
  const [deleteRecordTarget, setDeleteRecordTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  if (formPathname !== pathname) {
    setFormPathname(pathname);
    setFormValues(initialFormValues);
    setFormError("");
    setFieldErrors({});
    setEditingRecordId(null);
    setToast({ type: "success", message: "" });
  }

  // Common Search & Pagination Hook
  const getSearchValues = useCallback(
    (record) => [
      record.geometry_name,
      record.used_for,
      record.description,
      record.status,
    ],
    []
  );

  const {
    query,
    setQuery,
    page,
    setPage,
    pageSize,
    setPageSize,
    filteredRecords,
    visibleRecords,
  } = useTableData(records, getSearchValues, 50);

  const loadRecords = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.Geometries}`, {
        method: "GET",
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        cache: "no-store",
      });

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setLoadError(apiErr.message || `Unable to load geometries (${response.status}).`);
        return false;
      }

      let responseData;
      try {
        responseData = await response.json();
      } catch {
        setLoadError("The geometries API returned invalid JSON.");
        return false;
      }

      const result = parseGeometryList(responseData);
      if (result.error) {
        setLoadError(result.error);
        return false;
      }

      setRecords(result.records);
      return true;
    } catch {
      setLoadError("Unable to connect to the geometries service. Please try again.");
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Geometry | Calderys";
    const updateAuthorization = () => setAuthorized(hasAuthSession());
    const unsubscribe = subscribeToAuthSession(updateAuthorization);
    updateAuthorization();
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!hasAuthSession()) navigate("/login", { replace: true });
  }, [navigate]);

  useEffect(() => {
    if (!hasAuthSession()) return;
    const timer = window.setTimeout(() => void loadRecords(), 0);
    return () => window.clearTimeout(timer);
  }, [loadRecords]);

  function resetForm() {
    setFormValues(initialFormValues);
    setFormError("");
    setFieldErrors({});
    setEditingRecordId(null);
  }

  function setField(key, value) {
    setFormValues((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});
    setActionError("");
    setIsSubmitting(true);

    const isMaterial = formValues.used_for === "Material";
    const payload = {
      geometry_name: formValues.geometry_name.trim(),
      used_for: formValues.used_for,
      status: formValues.status,
      description: formValues.description.trim(),
      ...(isMaterial
        ? {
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
            material_area_formula: formValues.material_area_formula.trim(),
            dia: formValues.dia.trim(),
            avg: formValues.avg.trim(),
            vol: formValues.vol.trim(),
          }
        : {
            length: Boolean(formValues.length),
            width_height: Boolean(formValues.width_height),
            thickness: Boolean(formValues.thickness),
            calculation_area_formula: formValues.calculation_area_formula.trim(),
            calculation_volume_formula: formValues.calculation_volume_formula.trim(),
          }),
    };

    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Geometries}${editingRecordId ? `${encodeURIComponent(editingRecordId)}/` : ""}`,
        {
          method: editingRecordId ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          },
          body: JSON.stringify(payload),
        }
      );

      if (!response.ok) {
        const apiError = parseApiError(await response.text());
        setFieldErrors(apiError.fieldErrors);
        setFormError(
          apiError.message || `Unable to ${editingRecordId ? "update" : "create"} geometry (${response.status}).`
        );
        return;
      }

      const wasEditing = Boolean(editingRecordId);
      resetForm();
      await loadRecords();
      setToast({
        type: "success",
        message: `Geometry ${wasEditing ? "updated" : "added"} successfully.`,
      });
    } catch {
      setFormError("Unable to connect to the geometry service. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function editRecord(record) {
    setFormValues({
      geometry_name: record.geometry_name,
      used_for: record.used_for,
      status: record.status,
      description: record.description,
      length: record.length,
      width_height: record.width_height,
      thickness: record.thickness,
      calculation_area_formula: record.calculation_area_formula,
      calculation_volume_formula: record.calculation_volume_formula,
      a: record.a,
      b: record.b,
      c: record.c,
      d: record.d,
      e1: record.e1,
      e2: record.e2,
      f1: record.f1,
      f2: record.f2,
      g1: record.g1,
      g2: record.g2,
      material_area_formula: record.material_area_formula,
      dia: record.dia,
      avg: record.avg,
      vol: record.vol,
    });
    setEditingRecordId(record.id);
    setFormError("");
    setFieldErrors({});
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function viewRecordDetails(record) {
    setActionError("");
    setIsViewingRecord(true);
    setViewRecord(record);

    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Geometries}${encodeURIComponent(record.id)}/`,
        {
          method: "GET",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to load geometry details (${response.status}).`);
        return;
      }

      const responseData = await response.json();
      const normalized = normalizeGeometry(responseData?.data ?? responseData);
      if (normalized) setViewRecord(normalized);
    } catch {
      setActionError("Unable to load geometry details. Please try again.");
    } finally {
      setIsViewingRecord(false);
    }
  }

  async function confirmDeleteRecord() {
    if (!deleteRecordTarget || isDeleting) return;
    const target = deleteRecordTarget;
    setActionError("");
    setIsDeleting(true);

    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Geometries}${encodeURIComponent(target.id)}/`,
        {
          method: "DELETE",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to delete geometry (${response.status}).`);
        return;
      }

      setRecords((current) => current.filter((item) => item.id !== target.id));
      if (editingRecordId === target.id) resetForm();
      setDeleteRecordTarget(null);
      setToast({ type: "success", message: "Geometry deleted successfully." });
    } catch {
      setActionError("Unable to delete geometry. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  function exportRecords() {
    downloadCsv(
      "calderys-geometries.csv",
      ["Geometry name", "Used for", "Status", "Description"],
      filteredRecords.map((record) => [
        record.geometry_name,
        record.used_for,
        record.status,
        record.description,
      ])
    );
  }

  if (!authorized) {
    return (
      <main className="auth-loading" aria-live="polite">
        <span className="auth-spinner" />
        <span>Checking your session...</span>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <ToastNotification
        type={toast.type}
        message={toast.message}
        onClose={() => setToast({ ...toast, message: "" })}
      />

      <DashboardNavBar />

      <main id="top" className="content-shell project-view">
        <div className="breadcrumb">
          <span>Workspace</span>
          <span className="breadcrumb-slash">/</span>
          <strong>Geometry</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> MASTER DATA WORKSPACE</div>
            <h1>Geometry</h1>
            <p className="welcome-copy">Manage geometry dimensions and calculation formulas.</p>
          </div>
        </section>

        <section className="records-card project-add-card" aria-labelledby="geometry-form-title">
          <div className="section-heading">
            <div>
              <h2 id="geometry-form-title">
                {editingRecordId ? "Edit geometry" : "Add geometry"}
              </h2>
              <p>Fields marked with * are required.</p>
            </div>
          </div>

          <form className="project-page-form" onSubmit={handleSubmit}>
            <div className="project-form-grid master-data-form-grid">
              <label className="project-form-field">
                <span>Geometry name<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.geometry_name)}
                  aria-describedby={fieldErrors.geometry_name ? "geometry_name-error" : undefined}
                  value={formValues.geometry_name}
                  onChange={(event) => setField("geometry_name", event.target.value)}
                  placeholder="e.g. Arch brick formula"
                />
                <FieldError field="geometry_name" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>Used for<strong aria-hidden="true"> *</strong></span>
                <select
                  required
                  aria-invalid={Boolean(fieldErrors.used_for)}
                  aria-describedby={fieldErrors.used_for ? "used_for-error" : undefined}
                  value={formValues.used_for}
                  onChange={(event) => setField("used_for", event.target.value)}
                >
                  <option value="Calculation">Calculation</option>
                  <option value="Material">Material</option>
                </select>
                <FieldError field="used_for" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>Status<strong aria-hidden="true"> *</strong></span>
                <select
                  required
                  aria-invalid={Boolean(fieldErrors.status)}
                  aria-describedby={fieldErrors.status ? "status-error" : undefined}
                  value={formValues.status}
                  onChange={(event) => setField("status", event.target.value)}
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
                <FieldError field="status" errors={fieldErrors} />
              </label>

              <label className="project-form-field project-form-description">
                <span>Description</span>
                <textarea
                  rows={3}
                  aria-invalid={Boolean(fieldErrors.description)}
                  aria-describedby={fieldErrors.description ? "description-error" : undefined}
                  value={formValues.description}
                  onChange={(event) => setField("description", event.target.value)}
                  placeholder="Describe this geometry"
                />
                <FieldError field="description" errors={fieldErrors} />
              </label>

              <GeometryFormFields
                values={formValues}
                setField={setField}
                fieldErrors={fieldErrors}
              />
            </div>

            {formError && <StatusMessage type="error" message={formError} />}
            <FieldErrorSummary errors={fieldErrors} labels={fieldLabels} />

            <div className="project-form-actions">
              <button
                className="project-form-cancel"
                type="button"
                onClick={resetForm}
                disabled={isSubmitting}
              >
                {editingRecordId ? "Cancel edit" : "Reset"}
              </button>
              <button className="force-logout-confirm project-form-submit" type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Saving..." : editingRecordId ? "Save changes" : "Add geometry"}
              </button>
            </div>
          </form>
        </section>

        <section className="records-card project-list-card" aria-labelledby="geometry-list-title">
          <div className="section-heading project-list-heading">
            <div>
              <h2 id="geometry-list-title">All geometries</h2>
              <p>{records.length} {records.length === 1 ? "geometry" : "geometries"}</p>
            </div>
          </div>

          {loadError && (
            <>
              <StatusMessage type="error" message={loadError} />
              <button
                className="secondary-button"
                type="button"
                onClick={() => void loadRecords()}
                disabled={isLoading}
              >
                {isLoading ? "Loading..." : "Retry loading geometries"}
              </button>
            </>
          )}

          <TableToolbar
            searchValue={query}
            onSearchChange={setQuery}
            searchPlaceholder="Search geometries..."
            onExport={exportRecords}
            exportDisabled={!filteredRecords.length}
          />

          {isLoading && records.length > 0 && (
            <div className="unit-refresh-status" role="status" aria-live="polite">
              <span className="auth-spinner" />
              Refreshing geometries...
            </div>
          )}

          <div className="project-table-scroller" role="region" aria-label="Geometry table">
            <table className="project-table">
              <thead>
                <tr>
                  <th scope="col">Geometry name</th>
                  <th scope="col">Used for</th>
                  <th scope="col">Status</th>
                  <th scope="col">Description</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleRecords.length ? (
                  visibleRecords.map((record) => (
                    <tr key={record.id}>
                      <td className="project-name-cell">{record.geometry_name || "—"}</td>
                      <td>{record.used_for || "—"}</td>
                      <td><StatusBadge status={record.status} /></td>
                      <td>{record.description || "—"}</td>
                      <td>
                        <TableRowActions
                          label={record.geometry_name || record.id}
                          onView={() => void viewRecordDetails(record)}
                          onEdit={() => editRecord(record)}
                          onDelete={() => {
                            setActionError("");
                            setDeleteRecordTarget(record);
                          }}
                        />
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="project-table-empty" colSpan={5}>
                      {isLoading ? (
                        <span className="unit-table-loading" role="status" aria-live="polite">
                          <span className="auth-spinner" />
                          Loading geometries...
                        </span>
                      ) : loadError ? (
                        "Geometries could not be loaded."
                      ) : records.length ? (
                        "No geometries match your search."
                      ) : (
                        "No geometries yet. Add the first record above."
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <TablePagination
            totalItems={filteredRecords.length}
            pageSize={pageSize}
            currentPage={page}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="geometries"
          />
        </section>
      </main>

      {viewRecord && (
        <div
          className="force-logout-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setViewRecord(null);
          }}
        >
          <section
            className="force-logout-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="geometry-view-title"
          >
            <span className="force-logout-eyebrow">GEOMETRY DETAILS</span>
            <h2 id="geometry-view-title">{viewRecord.geometry_name || "—"}</h2>
            {isViewingRecord && (
              <div className="unit-refresh-status" role="status" aria-live="polite">
                <span className="auth-spinner" />
                Loading details...
              </div>
            )}
            {actionError && <StatusMessage type="error" message={actionError} />}
            <dl className="unit-details-list">
              <div><dt>ID</dt><dd>{viewRecord.id}</dd></div>
              <div><dt>Geometry name</dt><dd>{viewRecord.geometry_name || "—"}</dd></div>
              <div><dt>Used for</dt><dd>{viewRecord.used_for || "—"}</dd></div>
              <div><dt>Status</dt><dd><StatusBadge status={viewRecord.status} /></dd></div>
              <div><dt>Description</dt><dd>{viewRecord.description || "—"}</dd></div>

              {viewRecord.used_for === "Material" ? (
                <>
                  {materialDimensions.map((dim) => (
                    <div key={dim}>
                      <dt>{dim.toUpperCase()}</dt>
                      <dd>{viewRecord[dim] ? "Yes" : "No"}</dd>
                    </div>
                  ))}
                  <div><dt>Area formula</dt><dd>{viewRecord.material_area_formula || "—"}</dd></div>
                  <div><dt>DIA formula</dt><dd>{viewRecord.dia || "—"}</dd></div>
                  <div><dt>AVG formula</dt><dd>{viewRecord.avg || "—"}</dd></div>
                  <div><dt>VOL formula</dt><dd>{viewRecord.vol || "—"}</dd></div>
                </>
              ) : (
                <>
                  {calculationDimensions.map(({ key, label }) => (
                    <div key={key}>
                      <dt>{label}</dt>
                      <dd>{viewRecord[key] ? "Yes" : "No"}</dd>
                    </div>
                  ))}
                  <div><dt>Area formula</dt><dd>{viewRecord.calculation_area_formula || "—"}</dd></div>
                  <div><dt>Volume formula</dt><dd>{viewRecord.calculation_volume_formula || "—"}</dd></div>
                </>
              )}
            </dl>
            <div className="force-logout-actions">
              <button className="force-logout-cancel" type="button" onClick={() => setViewRecord(null)}>
                Close
              </button>
            </div>
          </section>
        </div>
      )}

      <ConfirmDeleteModal
        isOpen={Boolean(deleteRecordTarget)}
        title="Delete geometry?"
        itemName={deleteRecordTarget?.geometry_name}
        error={actionError}
        isDeleting={isDeleting}
        confirmLabel="Delete geometry"
        onCancel={() => setDeleteRecordTarget(null)}
        onConfirm={() => void confirmDeleteRecord()}
      />

      <DashboardFooter />
    </div>
  );
}

export default Geometry;