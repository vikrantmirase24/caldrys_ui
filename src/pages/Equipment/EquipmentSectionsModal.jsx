import { useCallback, useEffect, useState } from "react";
import { API_BASE_URL, apiPaths } from "../../services/apiservice.js";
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
import { authenticatedFetch, getAuthHeaders } from "../../lib/auth.js";
import {
  extractNextCode,
  initialSectionForm,
  normalizeSection,
  parseSectionList,
} from "./equipmentUtils.js";

export function EquipmentSectionsModal({ equipment, onClose }) {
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

  const fetchNextSectionCode = useCallback(async () => {
    setIsLoadingNextCode(true);
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.NextSectionCode || "/api/next-section-code/"}`,
        {
          method: "GET",
          headers: getAuthHeaders(),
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
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.EquipmentSections}`, {
        method: "GET",
        headers: getAuthHeaders(),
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
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.EquipmentSections}${editingRecordId ? `${encodeURIComponent(editingRecordId)}/` : ""}`,
        {
          method: editingRecordId ? "PATCH" : "POST",
          headers: getAuthHeaders({ "Content-Type": "application/json" }),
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
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.EquipmentSections}${encodeURIComponent(record.id)}/`,
        {
          method: "GET",
          headers: getAuthHeaders(),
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
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.EquipmentSections}${encodeURIComponent(target.id)}/`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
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
            <div
              className="project-form-grid master-data-form-grid"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: "16px",
              }}
            >
              <label className="project-form-field" style={{ width: "100%" }}>
                <span>Section code<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  style={{ width: "100%" }}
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

              <label className="project-form-field" style={{ width: "100%" }}>
                <span>Section name<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  style={{ width: "100%" }}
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

              <label className="project-form-field" style={{ gridColumn: "1 / -1", width: "100%" }}>
                <span>Description</span>
                <textarea
                  rows={3}
                  style={{ width: "100%" }}
                  aria-invalid={Boolean(fieldErrors.description)}
                  aria-describedby={fieldErrors.description ? "description-error" : undefined}
                  value={formValues.description}
                  onChange={(event) => setField("description", event.target.value)}
                  placeholder="Describe this section"
                />
                <FieldError field="description" errors={fieldErrors} />
              </label>

              <label className="project-form-field master-data-boolean-field" style={{ gridColumn: "1 / -1" }}>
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

export default EquipmentSectionsModal;