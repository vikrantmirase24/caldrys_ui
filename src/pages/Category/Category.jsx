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
  category_code: "",
  category_name: "",
  description: "",
  status: "Active",
};

const categoryFields = [
  { key: "category_code", label: "Category code", kind: "text", required: true, placeholder: "e.g. 01" },
  { key: "category_name", label: "Category name", kind: "text", required: true, placeholder: "e.g. Refractory Material" },
  { key: "description", label: "Description", kind: "textarea", required: false, placeholder: "Describe this category" },
  { key: "status", label: "Status", kind: "select", required: true, options: ["Active", "Inactive"] },
];

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractNextCategoryCode(data) {
  if (typeof data === "string") return data.trim();
  if (!isObject(data)) return "";

  const rawCode =
    data.next_category_code ??
    data.next_material_category_code ??
    data.category_code ??
    data.next_code ??
    data.code ??
    data.data?.next_category_code ??
    data.data?.next_material_category_code ??
    data.data?.category_code ??
    data.data?.next_code ??
    data.data?.code ??
    "";

  return typeof rawCode === "string" || typeof rawCode === "number"
    ? String(rawCode).trim()
    : "";
}

function normalizeCategory(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = raw.id ?? raw.pk ?? raw.category_id;
  if (id === undefined || id === null) return null;
  return {
    id: String(id),
    category_code: String(raw.category_code ?? ""),
    category_name: String(raw.category_name ?? ""),
    description: String(raw.description ?? ""),
    status: raw.status === "Inactive" || raw.is_active === false ? "Inactive" : "Active",
  };
}

function parseCategoryList(data) {
  const list = Array.isArray(data)
    ? data
    : Array.isArray(data?.results)
      ? data.results
      : Array.isArray(data?.categories)
        ? data.categories
        : Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data?.records)
            ? data.records
            : Array.isArray(data?.data)
              ? data.data
              : null;

  if (!list) return { records: [], error: "Invalid category list format received from server." };
  return { records: list.map(normalizeCategory).filter(Boolean), error: "" };
}

export function Category() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [authorized, setAuthorized] = useState(false);
  const [records, setRecords] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");

  const [formValues, setFormValues] = useState(initialFormValues);
  const [isLoadingNextCode, setIsLoadingNextCode] = useState(false);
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
      record.category_code,
      record.category_name,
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

  // Fetch Next Material Category Code from API
  const fetchNextCategoryCode = useCallback(async () => {
    setIsLoadingNextCode(true);
    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.NextMaterialCategoryCode || "/api/next-material-category-code/"}`,
        {
          method: "GET",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          cache: "no-store",
        }
      );

      if (!response.ok) return "";

      const data = await response.json();
      const nextCode = extractNextCategoryCode(data);
      if (nextCode) {
        setFormValues((current) => ({ ...current, category_code: nextCode }));
      }
      return nextCode;
    } catch {
      return "";
    } finally {
      setIsLoadingNextCode(false);
    }
  }, []);

  const loadRecords = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.MaterialCategories}`, {
        method: "GET",
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        cache: "no-store",
      });

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setLoadError(apiErr.message || `Unable to load categories (${response.status}).`);
        return false;
      }

      let responseData;
      try {
        responseData = await response.json();
      } catch {
        setLoadError("The categories API returned invalid JSON.");
        return false;
      }

      const result = parseCategoryList(responseData);
      if (result.error) {
        setLoadError(result.error);
        return false;
      }

      setRecords(result.records);
      return true;
    } catch {
      setLoadError("Unable to connect to the categories service. Please try again.");
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Material Category | Calderys";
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
    const timer = window.setTimeout(() => {
      void loadRecords();
      void fetchNextCategoryCode();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadRecords, fetchNextCategoryCode]);

  function resetForm() {
    setFormValues(initialFormValues);
    setFormError("");
    setFieldErrors({});
    setEditingRecordId(null);
    void fetchNextCategoryCode();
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
      category_code: formValues.category_code.trim(),
      category_name: formValues.category_name.trim(),
      description: formValues.description.trim(),
      status: formValues.status,
    };

    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.MaterialCategories}${editingRecordId ? `${encodeURIComponent(editingRecordId)}/` : ""}`,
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
          apiError.message || `Unable to ${editingRecordId ? "update" : "create"} category (${response.status}).`
        );
        return;
      }

      const wasEditing = Boolean(editingRecordId);
      resetForm();
      await loadRecords();
      setToast({
        type: "success",
        message: `Category ${wasEditing ? "updated" : "added"} successfully.`,
      });
    } catch {
      setFormError("Unable to connect to the category service. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function editRecord(record) {
    setFormValues({
      category_code: record.category_code,
      category_name: record.category_name,
      description: record.description,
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
        `${API_BASE_URL}${apiPaths.MaterialCategories}${encodeURIComponent(record.id)}/`,
        {
          method: "GET",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to load category details (${response.status}).`);
        return;
      }

      const responseData = await response.json();
      const normalized = normalizeCategory(responseData?.data ?? responseData);
      if (normalized) setViewRecord(normalized);
    } catch {
      setActionError("Unable to load category details. Please try again.");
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
        `${API_BASE_URL}${apiPaths.MaterialCategories}${encodeURIComponent(target.id)}/`,
        {
          method: "DELETE",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to delete category (${response.status}).`);
        return;
      }

      setRecords((current) => current.filter((item) => item.id !== target.id));
      if (editingRecordId === target.id) resetForm();
      setDeleteRecordTarget(null);
      setToast({ type: "success", message: "Category deleted successfully." });
    } catch {
      setActionError("Unable to delete category. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  function exportRecords() {
    downloadCsv(
      "calderys-material-categories.csv",
      ["Category code", "Category name", "Description", "Status"],
      filteredRecords.map((record) => [
        record.category_code,
        record.category_name,
        record.description,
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
      {/* Common Right-Side Toast */}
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
          <strong>Material Category</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> MASTER DATA WORKSPACE</div>
            <h1>Material Category</h1>
            <p className="welcome-copy">Manage material categories and their status.</p>
          </div>
        </section>

        {/* Add / Edit Form */}
        <section className="records-card project-add-card" aria-labelledby="category-form-title">
          <div className="section-heading">
            <div>
              <h2 id="category-form-title">
                {editingRecordId ? "Edit category" : "Add category"}
              </h2>
              <p>Fields marked with * are required.</p>
            </div>
          </div>

          <form className="project-page-form" onSubmit={handleSubmit}>
            <div className="project-form-grid master-data-form-grid">
              {categoryFields.map((field) => (
                <label
                  className={`project-form-field${field.kind === "textarea" ? " project-form-description" : ""}`}
                  key={field.key}
                >
                  <span>{field.label}{field.required && <strong aria-hidden="true"> *</strong>}</span>
                  {field.kind === "textarea" ? (
                    <textarea
                      rows={3}
                      required={field.required}
                      aria-invalid={Boolean(fieldErrors[field.key])}
                      aria-describedby={fieldErrors[field.key] ? `${field.key}-error` : undefined}
                      value={formValues[field.key]}
                      onChange={(event) => setField(field.key, event.target.value)}
                      placeholder={field.placeholder}
                    />
                  ) : field.kind === "select" ? (
                    <select
                      required={field.required}
                      aria-invalid={Boolean(fieldErrors[field.key])}
                      aria-describedby={fieldErrors[field.key] ? `${field.key}-error` : undefined}
                      value={formValues[field.key]}
                      onChange={(event) => setField(field.key, event.target.value)}
                    >
                      {field.options.map((option) => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      autoComplete="off"
                      required={field.required}
                      aria-invalid={Boolean(fieldErrors[field.key])}
                      aria-describedby={fieldErrors[field.key] ? `${field.key}-error` : undefined}
                      value={formValues[field.key]}
                      onChange={(event) => setField(field.key, event.target.value)}
                      placeholder={
                        field.key === "category_code" && isLoadingNextCode
                          ? "Loading category code..."
                          : field.placeholder
                      }
                    />
                  )}
                  <FieldError field={field.key} errors={fieldErrors} />
                </label>
              ))}
            </div>

            {formError && <StatusMessage type="error" message={formError} />}
            <FieldErrorSummary
              errors={fieldErrors}
              labels={Object.fromEntries(categoryFields.map((field) => [field.key, field.label]))}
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
                {isSubmitting ? "Saving..." : editingRecordId ? "Save changes" : "Add category"}
              </button>
            </div>
          </form>
        </section>

        {/* Categories List Card */}
        <section className="records-card project-list-card" aria-labelledby="category-list-title">
          <div className="section-heading project-list-heading">
            <div>
              <h2 id="category-list-title">All categories</h2>
              <p>{records.length} {records.length === 1 ? "category" : "categories"}</p>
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
                {isLoading ? "Loading..." : "Retry loading categories"}
              </button>
            </>
          )}

          {/* Common Search + Export Toolbar */}
          <TableToolbar
            searchValue={query}
            onSearchChange={setQuery}
            searchPlaceholder="Search categories..."
            onExport={exportRecords}
            exportDisabled={!filteredRecords.length}
          />

          {isLoading && records.length > 0 && (
            <div className="unit-refresh-status" role="status" aria-live="polite">
              <span className="auth-spinner" />
              Refreshing categories...
            </div>
          )}

          <div className="project-table-scroller" role="region" aria-label="Material Category table">
            <table className="project-table">
              <thead>
                <tr>
                  <th scope="col">Category code</th>
                  <th scope="col">Category name</th>
                  <th scope="col">Description</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleRecords.length ? (
                  visibleRecords.map((record) => (
                    <tr key={record.id}>
                      <td>{record.category_code || "—"}</td>
                      <td className="project-name-cell">{record.category_name || "—"}</td>
                      <td>{record.description || "—"}</td>
                      <td><StatusBadge status={record.status} /></td>
                      <td>
                        <TableRowActions
                          label={record.category_name || record.id}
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
                          Loading categories...
                        </span>
                      ) : loadError ? (
                        "Categories could not be loaded."
                      ) : records.length ? (
                        "No categories match your search."
                      ) : (
                        "No categories yet. Add the first record above."
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Common Pagination Footer */}
          <TablePagination
            totalItems={filteredRecords.length}
            pageSize={pageSize}
            currentPage={page}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="categories"
          />
        </section>
      </main>

      {/* View Details Modal */}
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
            aria-labelledby="category-view-title"
          >
            <span className="force-logout-eyebrow">MATERIAL CATEGORY DETAILS</span>
            <h2 id="category-view-title">{viewRecord.category_name || "—"}</h2>
            {isViewingRecord && (
              <div className="unit-refresh-status" role="status" aria-live="polite">
                <span className="auth-spinner" />
                Loading details...
              </div>
            )}
            {actionError && <StatusMessage type="error" message={actionError} />}
            <dl className="unit-details-list">
              <div><dt>ID</dt><dd>{viewRecord.id}</dd></div>
              <div><dt>Category code</dt><dd>{viewRecord.category_code || "—"}</dd></div>
              <div><dt>Category name</dt><dd>{viewRecord.category_name || "—"}</dd></div>
              <div><dt>Description</dt><dd>{viewRecord.description || "—"}</dd></div>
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

      {/* Common Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteRecordTarget)}
        title="Delete category?"
        itemName={deleteRecordTarget?.category_name}
        error={actionError}
        isDeleting={isDeleting}
        confirmLabel="Delete category"
        onCancel={() => setDeleteRecordTarget(null)}
        onConfirm={() => void confirmDeleteRecord()}
      />

      <DashboardFooter />
    </div>
  );
}

export default Category;