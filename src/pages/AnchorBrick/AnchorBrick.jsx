import { useCallback, useEffect, useState } from "react";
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

const initialFormValues = {
  name: "",
  item_type: "",
  geometry: "",
  a: "",
  b: "",
  c: "",
  d: "",
  status: "Active",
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

function parseGeometryOptions(value) {
  const geometries = extractList(value, ["results", "geometries", "items", "records", "data"]);
  if (!geometries) {
    return { options: [], error: "The geometries API returned an invalid list format." };
  }

  const options = geometries.map((geometry) => {
    if (!isObject(geometry)) return null;
    const id = geometry.id ?? geometry.pk ?? geometry.geometry_id;
    const name = geometry.geometry_name ?? geometry.name;
    if (
      (typeof id !== "string" && typeof id !== "number") ||
      !Number.isSafeInteger(Number(id)) ||
      typeof name !== "string" ||
      !name.trim()
    ) {
      return null;
    }
    const usedFor =
      typeof geometry.used_for === "string" && geometry.used_for.trim()
        ? ` (${geometry.used_for})`
        : "";
    return { value: String(id), label: `${name}${usedFor}` };
  });

  if (options.some((option) => option === null)) {
    return { options: [], error: "The geometries API returned a geometry with invalid fields." };
  }

  return { options, error: "" };
}

function normalizeAnchorBrick(raw) {
  if (!isObject(raw)) return null;
  const id = raw.id ?? raw.pk ?? raw.anchor_brick_id;
  if (id === undefined || id === null) return null;

  let geometryId = "";
  let geometryDisplay = "";
  if (isObject(raw.geometry)) {
    geometryId = String(raw.geometry.id ?? raw.geometry.pk ?? "");
    const gName = raw.geometry.geometry_name ?? raw.geometry.name ?? "";
    const gUsed = raw.geometry.used_for ? ` (${raw.geometry.used_for})` : "";
    geometryDisplay = gName ? `${gName}${gUsed}` : geometryId;
  } else if (raw.geometry !== undefined && raw.geometry !== null) {
    geometryId = String(raw.geometry);
    geometryDisplay = String(raw.geometry_name ?? raw.geometry);
  }

  return {
    id: String(id),
    name: String(raw.name ?? ""),
    item_type: String(raw.item_type ?? ""),
    geometry: geometryId,
    geometry_display: geometryDisplay,
    a: raw.a !== undefined && raw.a !== null ? String(raw.a) : "",
    b: raw.b !== undefined && raw.b !== null ? String(raw.b) : "",
    c: raw.c !== undefined && raw.c !== null ? String(raw.c) : "",
    d: raw.d !== undefined && raw.d !== null ? String(raw.d) : "",
    status: raw.status === "Inactive" || raw.is_active === false ? "Inactive" : "Active",
  };
}

function parseAnchorBrickList(data) {
  const list = extractList(data, ["results", "anchor_bricks", "items", "records", "data"]);
  if (!list) {
    return { records: [], error: "Invalid anchor brick list format received from server." };
  }
  return { records: list.map(normalizeAnchorBrick).filter(Boolean), error: "" };
}

export function AnchorBrick() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [authorized, setAuthorized] = useState(false);
  const [records, setRecords] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");

  // Geometry dropdown state
  const [geometryOptions, setGeometryOptions] = useState([]);
  const [isLoadingGeometries, setIsLoadingGeometries] = useState(true);
  const [geometryLoadError, setGeometryLoadError] = useState("");
  const [geometryReloadVersion, setGeometryReloadVersion] = useState(0);

  // Form state
  const [formValues, setFormValues] = useState(initialFormValues);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [formPathname, setFormPathname] = useState(pathname);
  const [toast, setToast] = useState({ type: "success", message: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingRecordId, setEditingRecordId] = useState(null);

  // Modals state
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

  const getGeometryLabel = useCallback(
    (record) => {
      const matched = geometryOptions.find((opt) => opt.value === record.geometry);
      if (matched) return matched.label;
      return record.geometry_display || record.geometry || "—";
    },
    [geometryOptions]
  );

  // Common Search & Pagination Hook
  const getSearchValues = useCallback(
    (record) => [
      record.name,
      record.item_type,
      getGeometryLabel(record),
      record.a,
      record.b,
      record.c,
      record.d,
      record.status,
    ],
    [getGeometryLabel]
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

  // Auth check
  useEffect(() => {
    document.title = "Anchor Brick | Calderys";
    const updateAuthorization = () => {
      const hasSession = hasAuthSession();
      setAuthorized(hasSession);
      if (!hasSession) navigate("/login", { replace: true });
    };
    const unsubscribe = subscribeToAuthSession(updateAuthorization);
    updateAuthorization();
    return unsubscribe;
  }, [navigate]);

  // Fetch Geometries for dropdown
  useEffect(() => {
    if (!authorized) return;
    let isCurrent = true;

    async function fetchGeometries() {
      try {
        const accessToken = getAccessToken();
        const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.Geometries}`, {
          method: "GET",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          cache: "no-store",
        });

        if (!response.ok) {
          const apiErr = parseApiError(await response.text());
          if (isCurrent) setGeometryLoadError(apiErr.message || `Unable to load geometries (${response.status}).`);
          return;
        }

        let responseData;
        try {
          responseData = await response.json();
        } catch {
          if (isCurrent) setGeometryLoadError("The geometries API returned invalid JSON.");
          return;
        }

        const result = parseGeometryOptions(responseData);
        if (result.error) {
          if (isCurrent) setGeometryLoadError(result.error);
          return;
        }

        if (isCurrent) setGeometryOptions(result.options);
      } catch {
        if (isCurrent) setGeometryLoadError("Unable to connect to the geometries service. Please try again.");
      } finally {
        if (isCurrent) setIsLoadingGeometries(false);
      }
    }

    void fetchGeometries();
    return () => {
      isCurrent = false;
    };
  }, [authorized, geometryReloadVersion]);

  // Load Anchor Bricks
  const loadRecords = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.AnchorBricks}`, {
        method: "GET",
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        cache: "no-store",
      });

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setLoadError(apiErr.message || `Unable to load anchor bricks (${response.status}).`);
        return false;
      }

      let responseData;
      try {
        responseData = await response.json();
      } catch {
        setLoadError("The anchor bricks API returned invalid JSON.");
        return false;
      }

      const result = parseAnchorBrickList(responseData);
      if (result.error) {
        setLoadError(result.error);
        return false;
      }

      setRecords(result.records);
      return true;
    } catch {
      setLoadError("Unable to connect to the anchor bricks service. Please try again.");
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authorized) return;
    const timer = window.setTimeout(() => void loadRecords(), 0);
    return () => window.clearTimeout(timer);
  }, [authorized, loadRecords]);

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

    const payload = {
      name: formValues.name.trim(),
      item_type: formValues.item_type.trim(),
      geometry: Number(formValues.geometry),
      a: formValues.a.trim(),
      b: formValues.b.trim(),
      c: formValues.c.trim(),
      d: formValues.d.trim(),
      status: formValues.status,
    };

    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.AnchorBricks}${editingRecordId ? `${encodeURIComponent(editingRecordId)}/` : ""}`,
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
          apiError.message || `Unable to ${editingRecordId ? "update" : "create"} anchor brick (${response.status}).`
        );
        return;
      }

      const wasEditing = Boolean(editingRecordId);
      resetForm();
      await loadRecords();
      setToast({
        type: "success",
        message: `Anchor brick ${wasEditing ? "updated" : "added"} successfully.`,
      });
    } catch {
      setFormError("Unable to connect to the anchor brick service. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function editRecord(record) {
    setFormValues({
      name: record.name,
      item_type: record.item_type,
      geometry: record.geometry,
      a: record.a,
      b: record.b,
      c: record.c,
      d: record.d,
      status: record.status,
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
        `${API_BASE_URL}${apiPaths.AnchorBricks}${encodeURIComponent(record.id)}/`,
        {
          method: "GET",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to load anchor brick details (${response.status}).`);
        return;
      }

      const responseData = await response.json();
      const normalized = normalizeAnchorBrick(responseData?.data ?? responseData);
      if (normalized) setViewRecord(normalized);
    } catch {
      setActionError("Unable to load anchor brick details. Please try again.");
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
        `${API_BASE_URL}${apiPaths.AnchorBricks}${encodeURIComponent(target.id)}/`,
        {
          method: "DELETE",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to delete anchor brick (${response.status}).`);
        return;
      }

      setRecords((current) => current.filter((item) => item.id !== target.id));
      if (editingRecordId === target.id) resetForm();
      setDeleteRecordTarget(null);
      setToast({ type: "success", message: "Anchor brick deleted successfully." });
    } catch {
      setActionError("Unable to delete anchor brick. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  function exportRecords() {
    downloadCsv(
      "calderys-anchor-bricks.csv",
      ["Name", "Item type", "Geometry", "A", "B", "C", "D", "Status"],
      filteredRecords.map((record) => [
        record.name,
        record.item_type,
        getGeometryLabel(record),
        record.a,
        record.b,
        record.c,
        record.d,
        record.status,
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
          <strong>Anchor Brick</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> MASTER DATA WORKSPACE</div>
            <h1>Anchor Brick</h1>
            <p className="welcome-copy">Manage anchor brick dimensions and geometry.</p>
          </div>
        </section>

        <section className="records-card project-add-card" aria-labelledby="anchor-brick-form-title">
          <div className="section-heading">
            <div>
              <h2 id="anchor-brick-form-title">
                {editingRecordId ? "Edit anchor brick" : "Add anchor brick"}
              </h2>
              <p>Fields marked with * are required.</p>
            </div>
          </div>

          <form className="project-page-form" onSubmit={handleSubmit}>
            <div className="project-form-grid master-data-form-grid">
              <label className="project-form-field">
                <span>Name<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={fieldErrors.name ? "name-error" : undefined}
                  value={formValues.name}
                  onChange={(event) => setField("name", event.target.value)}
                  placeholder="e.g. kj"
                />
                <FieldError field="name" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>Item type<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.item_type)}
                  aria-describedby={fieldErrors.item_type ? "item_type-error" : undefined}
                  value={formValues.item_type}
                  onChange={(event) => setField("item_type", event.target.value)}
                  placeholder="e.g. Brick"
                />
                <FieldError field="item_type" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>Geometry<strong aria-hidden="true"> *</strong></span>
                <select
                  required
                  disabled={isLoadingGeometries}
                  aria-invalid={Boolean(fieldErrors.geometry)}
                  aria-describedby={fieldErrors.geometry ? "geometry-error" : undefined}
                  value={formValues.geometry}
                  onChange={(event) => setField("geometry", event.target.value)}
                >
                  <option value="">
                    {isLoadingGeometries ? "Loading geometries..." : "Select geometry"}
                  </option>
                  {geometryOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <FieldError field="geometry" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>A<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.a)}
                  aria-describedby={fieldErrors.a ? "a-error" : undefined}
                  value={formValues.a}
                  onChange={(event) => setField("a", event.target.value)}
                  placeholder="e.g. 177.800"
                />
                <FieldError field="a" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>B<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.b)}
                  aria-describedby={fieldErrors.b ? "b-error" : undefined}
                  value={formValues.b}
                  onChange={(event) => setField("b", event.target.value)}
                  placeholder="e.g. 100.000"
                />
                <FieldError field="b" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>C<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.c)}
                  aria-describedby={fieldErrors.c ? "c-error" : undefined}
                  value={formValues.c}
                  onChange={(event) => setField("c", event.target.value)}
                  placeholder="e.g. 165.000"
                />
                <FieldError field="c" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>D<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.d)}
                  aria-describedby={fieldErrors.d ? "d-error" : undefined}
                  value={formValues.d}
                  onChange={(event) => setField("d", event.target.value)}
                  placeholder="e.g. 135.000"
                />
                <FieldError field="d" errors={fieldErrors} />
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

              {geometryLoadError && (
                <div style={{ display: "grid", gridColumn: "1 / -1", justifyItems: "start", gap: 10 }}>
                  <StatusMessage type="error" message={geometryLoadError} />
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      setGeometryLoadError("");
                      setIsLoadingGeometries(true);
                      setGeometryReloadVersion((version) => version + 1);
                    }}
                    disabled={isLoadingGeometries}
                  >
                    {isLoadingGeometries ? "Loading geometries..." : "Retry loading geometries"}
                  </button>
                </div>
              )}
            </div>

            {formError && <StatusMessage type="error" message={formError} />}
            <FieldErrorSummary
              errors={fieldErrors}
              labels={{
                name: "Name",
                item_type: "Item type",
                geometry: "Geometry",
                a: "A",
                b: "B",
                c: "C",
                d: "D",
                status: "Status",
              }}
            />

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
                {isSubmitting ? "Saving..." : editingRecordId ? "Save changes" : "Add anchor brick"}
              </button>
            </div>
          </form>
        </section>

        <section className="records-card project-list-card" aria-labelledby="anchor-brick-list-title">
          <div className="section-heading project-list-heading">
            <div>
              <h2 id="anchor-brick-list-title">All anchor bricks</h2>
              <p>{records.length} {records.length === 1 ? "anchor brick" : "anchor bricks"}</p>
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
                {isLoading ? "Loading..." : "Retry loading anchor bricks"}
              </button>
            </>
          )}

          <TableToolbar
            searchValue={query}
            onSearchChange={setQuery}
            searchPlaceholder="Search anchor bricks..."
            onExport={exportRecords}
            exportDisabled={!filteredRecords.length}
          />

          {isLoading && records.length > 0 && (
            <div className="unit-refresh-status" role="status" aria-live="polite">
              <span className="auth-spinner" />
              Refreshing anchor bricks...
            </div>
          )}

          <div className="project-table-scroller" role="region" aria-label="Anchor Brick table">
            <table className="project-table">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Item type</th>
                  <th scope="col">Geometry</th>
                  <th scope="col">A</th>
                  <th scope="col">B</th>
                  <th scope="col">C</th>
                  <th scope="col">D</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleRecords.length ? (
                  visibleRecords.map((record) => (
                    <tr key={record.id}>
                      <td className="project-name-cell">{record.name || "—"}</td>
                      <td>{record.item_type || "—"}</td>
                      <td>{getGeometryLabel(record)}</td>
                      <td>{record.a || "—"}</td>
                      <td>{record.b || "—"}</td>
                      <td>{record.c || "—"}</td>
                      <td>{record.d || "—"}</td>
                      <td><StatusBadge status={record.status} /></td>
                      <td>
                        <TableRowActions
                          label={record.name || record.id}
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
                    <td className="project-table-empty" colSpan={9}>
                      {isLoading ? (
                        <span className="unit-table-loading" role="status" aria-live="polite">
                          <span className="auth-spinner" />
                          Loading anchor bricks...
                        </span>
                      ) : loadError ? (
                        "Anchor bricks could not be loaded."
                      ) : records.length ? (
                        "No anchor bricks match your search."
                      ) : (
                        "No anchor bricks yet. Add the first record above."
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
            itemLabel="anchor bricks"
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
            aria-labelledby="anchor-brick-view-title"
          >
            <span className="force-logout-eyebrow">ANCHOR BRICK DETAILS</span>
            <h2 id="anchor-brick-view-title">{viewRecord.name || "—"}</h2>
            {isViewingRecord && (
              <div className="unit-refresh-status" role="status" aria-live="polite">
                <span className="auth-spinner" />
                Loading details...
              </div>
            )}
            {actionError && <StatusMessage type="error" message={actionError} />}
            <dl className="unit-details-list">
              <div><dt>ID</dt><dd>{viewRecord.id}</dd></div>
              <div><dt>Name</dt><dd>{viewRecord.name || "—"}</dd></div>
              <div><dt>Item type</dt><dd>{viewRecord.item_type || "—"}</dd></div>
              <div><dt>Geometry</dt><dd>{getGeometryLabel(viewRecord)}</dd></div>
              <div><dt>A</dt><dd>{viewRecord.a || "—"}</dd></div>
              <div><dt>B</dt><dd>{viewRecord.b || "—"}</dd></div>
              <div><dt>C</dt><dd>{viewRecord.c || "—"}</dd></div>
              <div><dt>D</dt><dd>{viewRecord.d || "—"}</dd></div>
              <div><dt>Status</dt><dd><StatusBadge status={viewRecord.status} /></dd></div>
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
        title="Delete anchor brick?"
        itemName={deleteRecordTarget?.name}
        error={actionError}
        isDeleting={isDeleting}
        confirmLabel="Delete anchor brick"
        onCancel={() => setDeleteRecordTarget(null)}
        onConfirm={() => void confirmDeleteRecord()}
      />

      <DashboardFooter />
    </div>
  );
}

export default AnchorBrick;