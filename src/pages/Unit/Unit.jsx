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
  unit_code: "",
  unit_name: "",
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

function extractNextUnitCode(data) {
  if (typeof data === "string") return data.trim();
  if (!isObject(data)) return "";

  const rawCode =
    data.next_unit_code ??
    data.unit_code ??
    data.next_code ??
    data.code ??
    data.data?.next_unit_code ??
    data.data?.unit_code ??
    data.data?.next_code ??
    data.data?.code ??
    "";

  return typeof rawCode === "string" || typeof rawCode === "number"
    ? String(rawCode).trim()
    : "";
}

function normalizeUnit(raw) {
  if (!isObject(raw)) return null;
  const id = raw.id ?? raw.pk ?? raw.unit_id;
  if (id === undefined || id === null) return null;

  return {
    id: String(id),
    unit_code: String(raw.unit_code ?? raw.code ?? ""),
    unit_name: String(raw.unit_name ?? raw.name ?? ""),
    status: raw.status === "Inactive" || raw.is_active === false ? "Inactive" : "Active",
  };
}

function parseUnitList(data) {
  const list = extractList(data, ["results", "units", "items", "records", "data"]);
  if (!list) {
    return { units: [], error: "Invalid units list format received from server." };
  }
  return { units: list.map(normalizeUnit).filter(Boolean), error: "" };
}

export function Unit() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [authorized, setAuthorized] = useState(false);
  const [units, setUnits] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [formValues, setFormValues] = useState(initialFormValues);
  const [isLoadingNextCode, setIsLoadingNextCode] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [formPathname, setFormPathname] = useState(pathname);
  const [toast, setToast] = useState({ type: "success", message: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingUnitId, setEditingUnitId] = useState(null);

  const [viewUnit, setViewUnit] = useState(null);
  const [actionError, setActionError] = useState("");
  const [deleteUnitTarget, setDeleteUnitTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  if (formPathname !== pathname) {
    setFormPathname(pathname);
    setFormValues(initialFormValues);
    setFormError("");
    setFieldErrors({});
    setEditingUnitId(null);
    setToast({ type: "success", message: "" });
  }

  // Common Search & Pagination Hook
  const getSearchValues = useCallback(
    (unit) => [unit.unit_code, unit.unit_name, unit.status],
    []
  );

  const {
    query,
    setQuery,
    page,
    setPage,
    pageSize,
    setPageSize,
    filteredRecords: filteredUnits,
    visibleRecords: visibleUnits,
  } = useTableData(units, getSearchValues, 50);

  // Fetch Next Unit Code from API
  const fetchNextUnitCode = useCallback(async () => {
    setIsLoadingNextCode(true);
    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.NextUnitCode || "/api/next-unit-code/"}`,
        {
          method: "GET",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          cache: "no-store",
        }
      );

      if (!response.ok) return "";

      const data = await response.json();
      const nextCode = extractNextUnitCode(data);
      if (nextCode) {
        setFormValues((current) => ({ ...current, unit_code: nextCode }));
      }
      return nextCode;
    } catch {
      return "";
    } finally {
      setIsLoadingNextCode(false);
    }
  }, []);

  const loadUnits = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.Units}`, {
        method: "GET",
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        cache: "no-store",
      });

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setLoadError(apiErr.message || `Unable to load units (${response.status}).`);
        return;
      }

      let responseData;
      try {
        responseData = await response.json();
      } catch {
        setLoadError("The units API returned invalid JSON.");
        return;
      }

      const result = parseUnitList(responseData);
      if (result.error) {
        setLoadError(result.error);
        return;
      }
      setUnits(result.units);
    } catch {
      setLoadError("Unable to connect to the units service. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Units | Calderys";
    const updateAuthorization = () => setAuthorized(hasAuthSession());
    const unsubscribe = subscribeToAuthSession(updateAuthorization);
    updateAuthorization();
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!hasAuthSession()) {
      navigate("/login", { replace: true });
      return;
    }
    const timer = window.setTimeout(() => {
      void loadUnits();
      void fetchNextUnitCode();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadUnits, fetchNextUnitCode, navigate]);

  function resetForm() {
    setFormValues(initialFormValues);
    setFormError("");
    setFieldErrors({});
    setEditingUnitId(null);
    void fetchNextUnitCode();
  }

  function setUnitField(name, value) {
    setFormValues((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => {
      if (!(name in current)) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  }

  function setUnitStatus(value) {
    setFormValues((current) => ({
      ...current,
      status: value === "Inactive" ? "Inactive" : "Active",
    }));
    setFieldErrors((current) => {
      if (!("status" in current)) return current;
      const next = { ...current };
      delete next.status;
      return next;
    });
  }

  function editUnit(unit) {
    setFormValues({
      unit_code: unit.unit_code,
      unit_name: unit.unit_name,
      status: unit.status,
    });
    setEditingUnitId(unit.id);
    setFormError("");
    setFieldErrors({});
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function viewUnitDetails(unit) {
    setActionError("");
    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Units}${encodeURIComponent(unit.id)}/`,
        {
          method: "GET",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setToast({ type: "error", message: apiErr.message || `Unable to load unit details (${response.status}).` });
        return;
      }

      const responseData = await response.json();
      const record = normalizeUnit(responseData?.data ?? responseData);
      if (!record) {
        setToast({ type: "error", message: "The units API returned invalid unit details." });
        return;
      }
      setViewUnit(record);
    } catch {
      setToast({ type: "error", message: "Unable to connect to the units service. Please try again." });
    }
  }

  async function confirmDeleteUnit() {
    if (!deleteUnitTarget || isDeleting) return;
    const unit = deleteUnitTarget;
    setActionError("");
    setIsDeleting(true);

    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Units}${encodeURIComponent(unit.id)}/`,
        {
          method: "DELETE",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to delete unit (${response.status}).`);
        return;
      }

      setUnits((current) => current.filter((record) => record.id !== unit.id));
      if (editingUnitId === unit.id) resetForm();
      setDeleteUnitTarget(null);
      setToast({ type: "success", message: "Unit deleted successfully." });
    } catch {
      setActionError("Unable to connect to the units service. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});
    setIsSubmitting(true);

    const unitPayload = {
      unit_code: formValues.unit_code.trim(),
      unit_name: formValues.unit_name.trim(),
      status: formValues.status,
    };

    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Units}${editingUnitId ? `${encodeURIComponent(editingUnitId)}/` : ""}`,
        {
          method: editingUnitId ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          },
          body: JSON.stringify(unitPayload),
        }
      );

      if (!response.ok) {
        const apiError = parseApiError(await response.text());
        setFieldErrors(apiError.fieldErrors);
        setFormError(
          apiError.message || `Unable to ${editingUnitId ? "update" : "create"} unit (${response.status}).`
        );
        return;
      }

      const wasEditing = Boolean(editingUnitId);
      resetForm();
      await loadUnits();
      setToast({
        type: "success",
        message: wasEditing ? "Unit updated successfully." : "Unit added successfully.",
      });
    } catch {
      setFormError("Unable to connect to the units service. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function exportUnits() {
    downloadCsv(
      "calderys-units.csv",
      ["Unit code", "Unit name", "Status"],
      filteredUnits.map((unit) => [unit.unit_code, unit.unit_name, unit.status])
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
          <strong>Unit</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> UNIT WORKSPACE</div>
            <h1>Unit</h1>
            <p className="welcome-copy">Manage measurement units and their status.</p>
          </div>
        </section>

        {/* Add / Edit Unit Form */}
        <section className="records-card project-add-card" aria-labelledby="unit-details-heading">
          <div className="section-heading">
            <div>
              <h2 id="unit-details-heading">{editingUnitId ? "Edit unit" : "Add unit"}</h2>
              <p>All fields are required.</p>
            </div>
          </div>

          <form className="project-page-form" onSubmit={handleSubmit}>
            <div className="project-form-grid unit-form-grid">
              <label className="project-form-field">
                <span>Unit code<strong aria-hidden="true"> *</strong></span>
                <input
                  autoComplete="off"
                  maxLength={30}
                  required
                  aria-invalid={Boolean(fieldErrors.unit_code)}
                  aria-describedby={fieldErrors.unit_code ? "unit_code-error" : undefined}
                  value={formValues.unit_code}
                  onChange={(event) => setUnitField("unit_code", event.target.value)}
                  placeholder={isLoadingNextCode ? "Loading unit code..." : "e.g. Meter"}
                />
                <FieldError field="unit_code" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>Unit name<strong aria-hidden="true"> *</strong></span>
                <input
                  autoComplete="off"
                  maxLength={160}
                  required
                  aria-invalid={Boolean(fieldErrors.unit_name)}
                  aria-describedby={fieldErrors.unit_name ? "unit_name-error" : undefined}
                  value={formValues.unit_name}
                  onChange={(event) => setUnitField("unit_name", event.target.value)}
                  placeholder="e.g. meters"
                />
                <FieldError field="unit_name" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>Status<strong aria-hidden="true"> *</strong></span>
                <select
                  required
                  aria-invalid={Boolean(fieldErrors.status)}
                  aria-describedby={fieldErrors.status ? "status-error" : undefined}
                  value={formValues.status}
                  onChange={(event) => setUnitStatus(event.target.value)}
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
                <FieldError field="status" errors={fieldErrors} />
              </label>
            </div>

            {formError && <StatusMessage type="error" message={formError} />}
            <FieldErrorSummary
              errors={fieldErrors}
              labels={{ unit_code: "Unit code", unit_name: "Unit name", status: "Status" }}
            />

            <div className="project-form-actions">
              <button
                className="project-form-cancel"
                type="button"
                onClick={resetForm}
                disabled={isSubmitting}
              >
                {editingUnitId ? "Cancel edit" : "Reset"}
              </button>
              <button
                className="force-logout-confirm project-form-submit"
                type="submit"
                disabled={isSubmitting || isLoading}
              >
                {isSubmitting ? (editingUnitId ? "Saving..." : "Adding unit...") : editingUnitId ? "Save changes" : "Add unit"}
              </button>
            </div>
          </form>
        </section>

        {/* Units Table Card */}
        <section className="records-card project-list-card" aria-labelledby="unit-list-title">
          <div className="section-heading project-list-heading">
            <div>
              <h2 id="unit-list-title">All units</h2>
              <p>{units.length} {units.length === 1 ? "unit" : "units"}</p>
            </div>
          </div>

          {loadError && (
            <>
              <StatusMessage type="error" message={loadError} />
              <button
                className="secondary-button"
                type="button"
                onClick={() => void loadUnits()}
                disabled={isLoading}
              >
                {isLoading ? "Loading..." : "Retry loading units"}
              </button>
            </>
          )}

          <TableToolbar
            searchValue={query}
            onSearchChange={setQuery}
            searchPlaceholder="Search units..."
            onExport={exportUnits}
            exportDisabled={!filteredUnits.length}
          />

          {isLoading && units.length > 0 && (
            <div className="unit-refresh-status" role="status" aria-live="polite">
              <span className="auth-spinner" />
              Refreshing units...
            </div>
          )}

          <div className="project-table-scroller" role="region" aria-label="Units table">
            <table className="project-table">
              <thead>
                <tr>
                  <th scope="col">Unit code</th>
                  <th scope="col">Unit name</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleUnits.length ? (
                  visibleUnits.map((unit) => (
                    <tr key={unit.id}>
                      <td>{unit.unit_code}</td>
                      <td className="project-name-cell">{unit.unit_name}</td>
                      <td><StatusBadge status={unit.status} /></td>
                      <td>
                        <TableRowActions
                          label={unit.unit_code}
                          onView={() => void viewUnitDetails(unit)}
                          onEdit={() => editUnit(unit)}
                          onDelete={() => {
                            setActionError("");
                            setDeleteUnitTarget(unit);
                          }}
                        />
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="project-table-empty" colSpan={4}>
                      {isLoading ? (
                        <span className="unit-table-loading" role="status" aria-live="polite">
                          <span className="auth-spinner" />
                          Loading units...
                        </span>
                      ) : loadError ? (
                        "Units could not be loaded."
                      ) : units.length ? (
                        "No units match your search."
                      ) : (
                        "No units yet. Add your first unit to get started."
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <TablePagination
            totalItems={filteredUnits.length}
            pageSize={pageSize}
            currentPage={page}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="units"
            pageSizeOptions={[5, 10, 20, 50]}
          />
        </section>
      </main>

      {/* View Details Modal */}
      {viewUnit && (
        <div
          className="force-logout-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setViewUnit(null);
          }}
        >
          <section
            className="force-logout-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="unit-view-title"
          >
            <span className="force-logout-eyebrow">UNIT DETAILS</span>
            <h2 id="unit-view-title">{viewUnit.unit_name}</h2>
            <dl className="unit-details-list">
              <div><dt>Unit code</dt><dd>{viewUnit.unit_code}</dd></div>
              <div><dt>Unit name</dt><dd>{viewUnit.unit_name}</dd></div>
              <div><dt>Status</dt><dd><StatusBadge status={viewUnit.status} /></dd></div>
              <div><dt>ID</dt><dd>{viewUnit.id}</dd></div>
            </dl>
            <div className="force-logout-actions">
              <button className="force-logout-cancel" type="button" onClick={() => setViewUnit(null)}>
                Close
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Common Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteUnitTarget)}
        title="Delete unit?"
        itemName={deleteUnitTarget?.unit_code}
        error={actionError}
        isDeleting={isDeleting}
        confirmLabel="Delete unit"
        onCancel={() => setDeleteUnitTarget(null)}
        onConfirm={() => void confirmDeleteUnit()}
      />

      <DashboardFooter />
    </div>
  );
}

export default Unit;