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
import { Icon } from "../../components/Icon.jsx";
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

const initialEquipmentForm = {
  equipment_code: "",
  equipment_name: "",
  description: "",
  status: "Active",
};

const initialSectionForm = {
  section_code: "",
  section_name: "",
  description: "",
  is_active: true,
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

function extractNextCode(data, keys = []) {
  if (typeof data === "string") return data.trim();
  if (!isObject(data)) return "";

  const candidateKeys = [...keys, "next_code", "code"];
  for (const key of candidateKeys) {
    const val = data[key] ?? data.data?.[key];
    if (typeof val === "string" || typeof val === "number") {
      const trimmed = String(val).trim();
      if (trimmed) return trimmed;
    }
  }
  return "";
}

function normalizeEquipment(raw) {
  if (!isObject(raw)) return null;
  const id = raw.id ?? raw.pk ?? raw.equipment_id;
  if (id === undefined || id === null) return null;
  return {
    id: String(id),
    equipment_code: String(raw.equipment_code ?? ""),
    equipment_name: String(raw.equipment_name ?? ""),
    description: String(raw.description ?? ""),
    status: raw.status === "Inactive" || raw.is_active === false ? "Inactive" : "Active",
  };
}

function parseEquipmentList(data) {
  const list = extractList(data, ["results", "equipment", "equipments", "items", "records", "data"]);
  if (!list) {
    return { records: [], error: "Invalid equipment list format received from server." };
  }
  return { records: list.map(normalizeEquipment).filter(Boolean), error: "" };
}

function normalizeSection(raw) {
  if (!isObject(raw)) return null;
  const id = raw.id ?? raw.pk ?? raw.section_id;
  if (id === undefined || id === null) return null;

  const rawEquipment = isObject(raw.equipment)
    ? raw.equipment.id ?? raw.equipment.pk
    : raw.equipment ?? raw.equipment_id;

  return {
    id: String(id),
    equipment: rawEquipment !== undefined && rawEquipment !== null ? String(rawEquipment) : "",
    section_code: String(raw.section_code ?? ""),
    section_name: String(raw.section_name ?? ""),
    description: String(raw.description ?? ""),
    is_active: Boolean(raw.is_active ?? (raw.status ? raw.status === "Active" : true)),
  };
}

function parseSectionList(data) {
  const list = extractList(data, ["results", "sections", "equipment_sections", "items", "records", "data"]);
  if (!list) {
    return { records: [], error: "Invalid sections list format received from server." };
  }
  return { records: list.map(normalizeSection).filter(Boolean), error: "" };
}

// ============================================================================
// EMBEDDED SECTIONS MODAL COMPONENT
// ============================================================================
function EquipmentSectionsModal({ equipment, onClose }) {
  const parentId = Number(equipment.id);
  const parentLabel = equipment.equipment_name || equipment.equipment_code || `Equipment ${equipment.id}`;

  const [records, setRecords] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");

  const [formValues, setFormValues] = useState(initialSectionForm);
  const [isLoadingNextCode, setIsLoadingNextCode] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [toast, setToast] = useState({ type: "success", message: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingRecordId, setEditingRecordId] = useState(null);

  const [viewRecord, setViewRecord] = useState(null);
  const [isViewingRecord, setIsViewingRecord] = useState(false);
  const [deleteRecordTarget, setDeleteRecordTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const getSearchValues = useCallback(
    (rec) => [
      rec.section_code,
      rec.section_name,
      rec.description,
      rec.is_active ? "active" : "inactive",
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
  } = useTableData(records, getSearchValues, 25);

  // Fetch Next Section Code from API
  const fetchNextSectionCode = useCallback(async () => {
    setIsLoadingNextCode(true);
    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.NextSectionCode || "/api/next-section-code/"}`,
        {
          method: "GET",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          cache: "no-store",
        }
      );

      if (!response.ok) return "";

      const data = await response.json();
      const nextCode = extractNextCode(data, ["next_section_code", "section_code"]);
      if (nextCode) {
        setFormValues((current) => ({ ...current, section_code: nextCode }));
      }
      return nextCode;
    } catch {
      return "";
    } finally {
      setIsLoadingNextCode(false);
    }
  }, []);

  const loadSections = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.EquipmentSections}`, {
        method: "GET",
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        cache: "no-store",
      });

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setLoadError(apiErr.message || `Unable to load sections (${response.status}).`);
        return;
      }

      let responseData;
      try {
        responseData = await response.json();
      } catch {
        setLoadError("The sections API returned invalid JSON.");
        return;
      }

      const result = parseSectionList(responseData);
      if (result.error) {
        setLoadError(result.error);
        return;
      }

      const linkedSections = result.records.filter(
        (sec) => !sec.equipment || sec.equipment === String(parentId)
      );
      setRecords(linkedSections);
    } catch {
      setLoadError("Unable to connect to the sections service. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [parentId]);

  useEffect(() => {
    void loadSections();
    void fetchNextSectionCode();
  }, [loadSections, fetchNextSectionCode]);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape" && !viewRecord && !deleteRecordTarget) {
        onClose();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose, viewRecord, deleteRecordTarget]);

  function resetForm() {
    setFormValues(initialSectionForm);
    setFormError("");
    setFieldErrors({});
    setEditingRecordId(null);
    void fetchNextSectionCode();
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
      equipment: parentId,
      section_code: formValues.section_code.trim(),
      section_name: formValues.section_name.trim(),
      description: formValues.description.trim(),
      is_active: Boolean(formValues.is_active),
    };

    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.EquipmentSections}${editingRecordId ? `${encodeURIComponent(editingRecordId)}/` : ""}`,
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
          apiError.message || `Unable to ${editingRecordId ? "update" : "create"} section (${response.status}).`
        );
        return;
      }

      const wasEditing = Boolean(editingRecordId);
      resetForm();
      await loadSections();
      setToast({
        type: "success",
        message: `Section ${wasEditing ? "updated" : "added"} successfully.`,
      });
    } catch {
      setFormError("Unable to connect to the section service. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function editRecord(record) {
    setFormValues({
      section_code: record.section_code,
      section_name: record.section_name,
      description: record.description,
      is_active: record.is_active,
    });
    setEditingRecordId(record.id);
    setFormError("");
    setFieldErrors({});
  }

  async function viewRecordDetails(record) {
    setActionError("");
    setIsViewingRecord(true);
    setViewRecord(record);

    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.EquipmentSections}${encodeURIComponent(record.id)}/`,
        {
          method: "GET",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to load section details (${response.status}).`);
        return;
      }

      const responseData = await response.json();
      const normalized = normalizeSection(responseData?.data ?? responseData);
      if (normalized) setViewRecord(normalized);
    } catch {
      setActionError("Unable to load section details. Please try again.");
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
        `${API_BASE_URL}${apiPaths.EquipmentSections}${encodeURIComponent(target.id)}/`,
        {
          method: "DELETE",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to delete section (${response.status}).`);
        return;
      }

      setRecords((current) => current.filter((item) => item.id !== target.id));
      if (editingRecordId === target.id) resetForm();
      setDeleteRecordTarget(null);
      setToast({ type: "success", message: "Section deleted successfully." });
    } catch {
      setActionError("Unable to delete section. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  function exportRecords() {
    downloadCsv(
      `calderys-sections-${equipment.equipment_code || equipment.id}.csv`,
      ["Section code", "Section name", "Description", "Active"],
      filteredRecords.map((record) => [
        record.section_code,
        record.section_name,
        record.description,
        record.is_active ? "Yes" : "No",
      ])
    );
  }

  return (
    <div
      className="app-shell master-data-workspace-embedded"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <ToastNotification
        type={toast.type}
        message={toast.message}
        onClose={() => setToast({ ...toast, message: "" })}
      />

      <main
        className="master-data-embedded-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="section-modal-title"
      >
        <section className="project-view-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> MASTER DATA WORKSPACE</div>
            <h1 id="section-modal-title">Sections for {parentLabel}</h1>
            <p className="welcome-copy">Manage the sections linked to this equipment.</p>
          </div>
          <button
            className="master-data-modal-close"
            type="button"
            onClick={onClose}
            aria-label="Close sections"
          >
            <Icon name="close" size={18} />
          </button>
        </section>

        <section className="records-card project-add-card" aria-labelledby="section-form-title">
          <div className="section-heading">
            <div>
              <h2 id="section-form-title">
                {editingRecordId ? "Edit section" : "Add section"}
              </h2>
              <p>Fields marked with * are required.</p>
            </div>
          </div>

          <form className="project-page-form" onSubmit={handleSubmit}>
            <div className="project-form-grid master-data-form-grid">
              <label className="project-form-field">
                <span>Section code<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.section_code)}
                  aria-describedby={fieldErrors.section_code ? "section_code-error" : undefined}
                  value={formValues.section_code}
                  onChange={(event) => setField("section_code", event.target.value)}
                  placeholder={isLoadingNextCode ? "Loading section code..." : "e.g. SEC-02"}
                />
                <FieldError field="section_code" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>Section name<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.section_name)}
                  aria-describedby={fieldErrors.section_name ? "section_name-error" : undefined}
                  value={formValues.section_name}
                  onChange={(event) => setField("section_name", event.target.value)}
                  placeholder="e.g. Cooling System"
                />
                <FieldError field="section_name" errors={fieldErrors} />
              </label>

              <label className="project-form-field master-data-boolean-field">
                <input
                  type="checkbox"
                  aria-invalid={Boolean(fieldErrors.is_active)}
                  aria-describedby={fieldErrors.is_active ? "is_active-error" : undefined}
                  checked={Boolean(formValues.is_active)}
                  onChange={(event) => setField("is_active", event.target.checked)}
                />
                <span>Active</span>
                <FieldError field="is_active" errors={fieldErrors} />
              </label>

              <label className="project-form-field project-form-description">
                <span>Description</span>
                <textarea
                  rows={3}
                  aria-invalid={Boolean(fieldErrors.description)}
                  aria-describedby={fieldErrors.description ? "description-error" : undefined}
                  value={formValues.description}
                  onChange={(event) => setField("description", event.target.value)}
                  placeholder="Describe this section"
                />
                <FieldError field="description" errors={fieldErrors} />
              </label>
            </div>

            {formError && <StatusMessage type="error" message={formError} />}
            <FieldErrorSummary
              errors={fieldErrors}
              labels={{
                section_code: "Section code",
                section_name: "Section name",
                description: "Description",
                is_active: "Active",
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
                {isSubmitting ? "Saving..." : editingRecordId ? "Save changes" : "Add section"}
              </button>
            </div>
          </form>
        </section>

        <section className="records-card project-list-card" aria-labelledby="section-list-title">
          <div className="section-heading project-list-heading">
            <div>
              <h2 id="section-list-title">All sections</h2>
              <p>{filteredRecords.length} {filteredRecords.length === 1 ? "section" : "sections"}</p>
            </div>
          </div>

          {loadError && (
            <>
              <StatusMessage type="error" message={loadError} />
              <button
                className="secondary-button"
                type="button"
                onClick={() => void loadSections()}
                disabled={isLoading}
              >
                {isLoading ? "Loading..." : "Retry loading sections"}
              </button>
            </>
          )}

          <TableToolbar
            searchValue={query}
            onSearchChange={setQuery}
            searchPlaceholder="Search sections..."
            onExport={exportRecords}
            exportDisabled={!filteredRecords.length}
          />

          {isLoading && records.length > 0 && (
            <div className="unit-refresh-status" role="status" aria-live="polite">
              <span className="auth-spinner" />
              Refreshing sections...
            </div>
          )}

          <div className="project-table-scroller" role="region" aria-label="Sections table">
            <table className="project-table">
              <thead>
                <tr>
                  <th scope="col">Section code</th>
                  <th scope="col">Section name</th>
                  <th scope="col">Description</th>
                  <th scope="col">Active</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleRecords.length ? (
                  visibleRecords.map((record) => (
                    <tr key={record.id}>
                      <td>{record.section_code || "—"}</td>
                      <td className="project-name-cell">{record.section_name || "—"}</td>
                      <td>{record.description || "—"}</td>
                      <td>
                        <StatusBadge status={record.is_active ? "Active" : "Inactive"} />
                      </td>
                      <td>
                        <TableRowActions
                          label={record.section_name || record.id}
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
                          Loading sections...
                        </span>
                      ) : loadError ? (
                        "Sections could not be loaded."
                      ) : records.length ? (
                        "No sections match your search."
                      ) : (
                        "No sections yet for this record. Add the first record above."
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
            itemLabel="sections"
          />
        </section>
      </main>

      {viewRecord && (
        <div
          className="force-logout-overlay"
          style={{ zIndex: 1300 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setViewRecord(null);
          }}
        >
          <section
            className="force-logout-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="section-view-title"
          >
            <span className="force-logout-eyebrow">SECTION DETAILS</span>
            <h2 id="section-view-title">{viewRecord.section_name || "—"}</h2>
            {isViewingRecord && (
              <div className="unit-refresh-status" role="status" aria-live="polite">
                <span className="auth-spinner" />
                Loading details...
              </div>
            )}
            {actionError && <StatusMessage type="error" message={actionError} />}
            <dl className="unit-details-list">
              <div><dt>ID</dt><dd>{viewRecord.id}</dd></div>
              <div><dt>Section code</dt><dd>{viewRecord.section_code || "—"}</dd></div>
              <div><dt>Section name</dt><dd>{viewRecord.section_name || "—"}</dd></div>
              <div><dt>Description</dt><dd>{viewRecord.description || "—"}</dd></div>
              <div><dt>Active</dt><dd><StatusBadge status={viewRecord.is_active ? "Active" : "Inactive"} /></dd></div>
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
        title="Delete section?"
        itemName={deleteRecordTarget?.section_name}
        error={actionError}
        isDeleting={isDeleting}
        confirmLabel="Delete section"
        onCancel={() => setDeleteRecordTarget(null)}
        onConfirm={() => void confirmDeleteRecord()}
      />
    </div>
  );
}

// ============================================================================
// MAIN EQUIPMENT PAGE COMPONENT
// ============================================================================
export function Equipment() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [authorized, setAuthorized] = useState(false);
  const [records, setRecords] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");

  const [formValues, setFormValues] = useState(initialEquipmentForm);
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
  const [activeSectionEquipment, setActiveSectionEquipment] = useState(null);

  if (formPathname !== pathname) {
    setFormPathname(pathname);
    setFormValues(initialEquipmentForm);
    setFormError("");
    setFieldErrors({});
    setEditingRecordId(null);
    setToast({ type: "success", message: "" });
    setActiveSectionEquipment(null);
  }

  const getSearchValues = useCallback(
    (rec) => [rec.equipment_code, rec.equipment_name, rec.description, rec.status],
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

  // Fetch Next Equipment Code from API
  const fetchNextEquipmentCode = useCallback(async () => {
    setIsLoadingNextCode(true);
    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.NextEquipmentCode || "/api/next-equipment-code/"}`,
        {
          method: "GET",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          cache: "no-store",
        }
      );

      if (!response.ok) return "";

      const data = await response.json();
      const nextCode = extractNextCode(data, ["next_equipment_code", "equipment_code"]);
      if (nextCode) {
        setFormValues((current) => ({ ...current, equipment_code: nextCode }));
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
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.Equipment}`, {
        method: "GET",
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        cache: "no-store",
      });

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setLoadError(apiErr.message || `Unable to load equipment (${response.status}).`);
        return false;
      }

      let responseData;
      try {
        responseData = await response.json();
      } catch {
        setLoadError("The equipment API returned invalid JSON.");
        return false;
      }

      const result = parseEquipmentList(responseData);
      if (result.error) {
        setLoadError(result.error);
        return false;
      }

      setRecords(result.records);
      return true;
    } catch {
      setLoadError("Unable to connect to the equipment service. Please try again.");
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Equipment | Calderys";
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
      void fetchNextEquipmentCode();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadRecords, fetchNextEquipmentCode]);

  function resetForm() {
    setFormValues(initialEquipmentForm);
    setFormError("");
    setFieldErrors({});
    setEditingRecordId(null);
    void fetchNextEquipmentCode();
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
      equipment_code: formValues.equipment_code.trim(),
      equipment_name: formValues.equipment_name.trim(),
      description: formValues.description.trim(),
      status: formValues.status,
    };

    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Equipment}${editingRecordId ? `${encodeURIComponent(editingRecordId)}/` : ""}`,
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
          apiError.message || `Unable to ${editingRecordId ? "update" : "create"} equipment (${response.status}).`
        );
        return;
      }

      const wasEditing = Boolean(editingRecordId);
      resetForm();
      await loadRecords();
      setToast({
        type: "success",
        message: `Equipment ${wasEditing ? "updated" : "added"} successfully.`,
      });
    } catch {
      setFormError("Unable to connect to the equipment service. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function editRecord(record) {
    setFormValues({
      equipment_code: record.equipment_code,
      equipment_name: record.equipment_name,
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
        `${API_BASE_URL}${apiPaths.Equipment}${encodeURIComponent(record.id)}/`,
        {
          method: "GET",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to load equipment details (${response.status}).`);
        return;
      }

      const responseData = await response.json();
      const normalized = normalizeEquipment(responseData?.data ?? responseData);
      if (normalized) setViewRecord(normalized);
    } catch {
      setActionError("Unable to load equipment details. Please try again.");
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
        `${API_BASE_URL}${apiPaths.Equipment}${encodeURIComponent(target.id)}/`,
        {
          method: "DELETE",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to delete equipment (${response.status}).`);
        return;
      }

      setRecords((current) => current.filter((item) => item.id !== target.id));
      if (editingRecordId === target.id) resetForm();
      setDeleteRecordTarget(null);
      setToast({ type: "success", message: "Equipment deleted successfully." });
    } catch {
      setActionError("Unable to delete equipment. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  function exportRecords() {
    downloadCsv(
      "calderys-equipment.csv",
      ["Equipment code", "Equipment name", "Description", "Status"],
      filteredRecords.map((record) => [
        record.equipment_code,
        record.equipment_name,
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
          <strong>Equipment</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> MASTER DATA WORKSPACE</div>
            <h1>Equipment</h1>
            <p className="welcome-copy">Manage equipment and its status.</p>
          </div>
        </section>

        <section className="records-card project-add-card" aria-labelledby="equipment-form-title">
          <div className="section-heading">
            <div>
              <h2 id="equipment-form-title">
                {editingRecordId ? "Edit equipment" : "Add equipment"}
              </h2>
              <p>Fields marked with * are required.</p>
            </div>
          </div>

          <form className="project-page-form" onSubmit={handleSubmit}>
            <div className="project-form-grid master-data-form-grid">
              <label className="project-form-field">
                <span>Equipment code<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.equipment_code)}
                  aria-describedby={fieldErrors.equipment_code ? "equipment_code-error" : undefined}
                  value={formValues.equipment_code}
                  onChange={(event) => setField("equipment_code", event.target.value)}
                  placeholder={isLoadingNextCode ? "Loading equipment code..." : "e.g. EQ-003"}
                />
                <FieldError field="equipment_code" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>Equipment name<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.equipment_name)}
                  aria-describedby={fieldErrors.equipment_name ? "equipment_name-error" : undefined}
                  value={formValues.equipment_name}
                  onChange={(event) => setField("equipment_name", event.target.value)}
                  placeholder="e.g. Ladle Furnace"
                />
                <FieldError field="equipment_name" errors={fieldErrors} />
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
                  placeholder="Describe this equipment"
                />
                <FieldError field="description" errors={fieldErrors} />
              </label>
            </div>

            {formError && <StatusMessage type="error" message={formError} />}
            <FieldErrorSummary
              errors={fieldErrors}
              labels={{
                equipment_code: "Equipment code",
                equipment_name: "Equipment name",
                description: "Description",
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
                {isSubmitting ? "Saving..." : editingRecordId ? "Save changes" : "Add equipment"}
              </button>
            </div>
          </form>
        </section>

        <section className="records-card project-list-card" aria-labelledby="equipment-list-title">
          <div className="section-heading project-list-heading">
            <div>
              <h2 id="equipment-list-title">All equipment</h2>
              <p>{records.length} equipment</p>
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
                {isLoading ? "Loading..." : "Retry loading equipment"}
              </button>
            </>
          )}

          <TableToolbar
            searchValue={query}
            onSearchChange={setQuery}
            searchPlaceholder="Search equipment..."
            onExport={exportRecords}
            exportDisabled={!filteredRecords.length}
          />

          {isLoading && records.length > 0 && (
            <div className="unit-refresh-status" role="status" aria-live="polite">
              <span className="auth-spinner" />
              Refreshing equipment...
            </div>
          )}

          <div className="project-table-scroller" role="region" aria-label="Equipment table">
            <table className="project-table">
              <thead>
                <tr>
                  <th scope="col">Equipment code</th>
                  <th scope="col">Equipment name</th>
                  <th scope="col">Description</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleRecords.length ? (
                  visibleRecords.map((record) => {
                    const numericId = Number(record.id);
                    const hasValidParentId = Number.isSafeInteger(numericId) && numericId > 0;
                    return (
                      <tr key={record.id}>
                        <td>{record.equipment_code || "—"}</td>
                        <td className="project-name-cell">{record.equipment_name || "—"}</td>
                        <td>{record.description || "—"}</td>
                        <td><StatusBadge status={record.status} /></td>
                        <td>
                          <TableRowActions
                            label={record.equipment_name || record.id}
                            onView={() => void viewRecordDetails(record)}
                            onEdit={() => editRecord(record)}
                            onDelete={() => {
                              setActionError("");
                              setDeleteRecordTarget(record);
                            }}
                            extraButton={
                              <button
                                className="master-data-related-button"
                                type="button"
                                disabled={!hasValidParentId}
                                aria-label={`Manage sections for ${record.equipment_name || record.equipment_code || record.id}`}
                                onClick={() => {
                                  if (hasValidParentId) setActiveSectionEquipment(record);
                                }}
                              >
                                Sections
                              </button>
                            }
                          />
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td className="project-table-empty" colSpan={5}>
                      {isLoading ? (
                        <span className="unit-table-loading" role="status" aria-live="polite">
                          <span className="auth-spinner" />
                          Loading equipment...
                        </span>
                      ) : loadError ? (
                        "Equipment could not be loaded."
                      ) : records.length ? (
                        "No equipment match your search."
                      ) : (
                        "No equipment yet. Add the first record above."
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
            itemLabel="equipment"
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
            aria-labelledby="equipment-view-title"
          >
            <span className="force-logout-eyebrow">EQUIPMENT DETAILS</span>
            <h2 id="equipment-view-title">{viewRecord.equipment_name || "—"}</h2>
            {isViewingRecord && (
              <div className="unit-refresh-status" role="status" aria-live="polite">
                <span className="auth-spinner" />
                Loading details...
              </div>
            )}
            {actionError && <StatusMessage type="error" message={actionError} />}
            <dl className="unit-details-list">
              <div><dt>ID</dt><dd>{viewRecord.id}</dd></div>
              <div><dt>Equipment code</dt><dd>{viewRecord.equipment_code || "—"}</dd></div>
              <div><dt>Equipment name</dt><dd>{viewRecord.equipment_name || "—"}</dd></div>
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

      <ConfirmDeleteModal
        isOpen={Boolean(deleteRecordTarget)}
        title="Delete equipment?"
        itemName={deleteRecordTarget?.equipment_name}
        error={actionError}
        isDeleting={isDeleting}
        confirmLabel="Delete equipment"
        onCancel={() => setDeleteRecordTarget(null)}
        onConfirm={() => void confirmDeleteRecord()}
      />

      <DashboardFooter />

      {activeSectionEquipment && (
        <EquipmentSectionsModal
          key={activeSectionEquipment.id}
          equipment={activeSectionEquipment}
          onClose={() => setActiveSectionEquipment(null)}
        />
      )}
    </div>
  );
}

export default Equipment;