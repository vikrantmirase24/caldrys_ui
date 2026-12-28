import { useCallback, useEffect, useState } from "react";
import { API_BASE_URL, apiPaths } from "../../services/apiservice.js";
import { StatusMessage } from "../../components/StatusMessage.jsx";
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
  initialAccessoryForm,
  normalizeAccessory,
  parseAccessoryList,
} from "./materialMasterUtils.js";

export function MaterialAccessoriesModal({ material, onClose }) {
  const parentId = Number(material.id);
  const parentLabel = material.material_name || material.material_code || `Material ${material.id}`;

  const [records, setRecords] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");

  const [formValues, setFormValues] = useState(initialAccessoryForm);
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
    (rec) => [rec.material, rec.type, rec.operator_type, rec.fixed_factor, rec.description],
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

  const loadAccessories = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.MaterialAccessories}`, {
        method: "GET",
        headers: getAuthHeaders(),
        cache: "no-store",
      });

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setLoadError(apiErr.message || `Unable to load material accessories (${response.status}).`);
        return;
      }

      let responseData;
      try {
        responseData = await response.json();
      } catch {
        setLoadError("The material accessories API returned invalid JSON.");
        return;
      }

      const result = parseAccessoryList(responseData);
      if (result.error) {
        setLoadError(result.error);
        return;
      }

      const linked = result.records.filter(
        (acc) => !acc.material || acc.material === String(parentId)
      );
      setRecords(linked);
    } catch {
      setLoadError("Unable to connect to the material accessories service. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [parentId]);

  useEffect(() => {
    void loadAccessories();
  }, [loadAccessories]);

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
    setFormValues(initialAccessoryForm);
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
      material: parentId,
      type: formValues.type.trim(),
      operator_type: formValues.operator_type.trim(),
      fixed_factor: formValues.fixed_factor.trim(),
      description: formValues.description.trim(),
    };

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.MaterialAccessories}${editingRecordId ? `${encodeURIComponent(editingRecordId)}/` : ""}`,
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
          apiError.message ||
            `Unable to ${editingRecordId ? "update" : "create"} material accessory (${response.status}).`
        );
        return;
      }

      const wasEditing = Boolean(editingRecordId);
      resetForm();
      await loadAccessories();
      setToast({
        type: "success",
        message: `Material accessory ${wasEditing ? "updated" : "added"} successfully.`,
      });
    } catch {
      setFormError("Unable to connect to the material accessory service. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function editRecord(rec) {
    setFormValues({
      type: rec.type,
      operator_type: rec.operator_type,
      fixed_factor: rec.fixed_factor,
      description: rec.description,
    });
    setEditingRecordId(rec.id);
    setFormError("");
    setFieldErrors({});
  }

  async function viewRecordDetails(rec) {
    setActionError("");
    setIsViewingRecord(true);
    setViewRecord(rec);

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.MaterialAccessories}${encodeURIComponent(rec.id)}/`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to load material accessory details (${response.status}).`);
        return;
      }

      const responseData = await response.json();
      const normalized = normalizeAccessory(responseData?.data ?? responseData);
      if (normalized) setViewRecord(normalized);
    } catch {
      setActionError("Unable to load material accessory details. Please try again.");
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
        `${API_BASE_URL}${apiPaths.MaterialAccessories}${encodeURIComponent(target.id)}/`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to delete material accessory (${response.status}).`);
        return;
      }

      setRecords((current) => current.filter((item) => item.id !== target.id));
      if (editingRecordId === target.id) resetForm();
      setDeleteRecordTarget(null);
      setToast({ type: "success", message: "Material accessory deleted successfully." });
    } catch {
      setActionError("Unable to delete material accessory. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  function exportRecords() {
    downloadCsv(
      `calderys-material-accessories-${material.material_code || material.id}.csv`,
      ["Material ID", "Type", "Operator type", "Fixed factor", "Description"],
      filteredRecords.map((rec) => [
        rec.material || parentId,
        rec.type,
        rec.operator_type,
        rec.fixed_factor,
        rec.description,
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
        className="content-shell project-view master-data-embedded-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="accessory-modal-title"
      >
        <section className="project-view-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> MASTER DATA WORKSPACE</div>
            <h1 id="accessory-modal-title">Accessories for {parentLabel}</h1>
            <p className="welcome-copy">Manage material accessory factors and descriptions.</p>
          </div>
          <button
            className="master-data-modal-close"
            type="button"
            onClick={onClose}
            aria-label="Close material accessories"
          >
            <Icon name="close" size={18} />
          </button>
        </section>

        <section className="records-card project-add-card" aria-labelledby="accessory-form-title">
          <div className="section-heading">
            <div>
              <h2 id="accessory-form-title">
                {editingRecordId ? "Edit material accessory" : "Add material accessory"}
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
                <span>Material ID<strong aria-hidden="true"> *</strong></span>
                <input
                  type="number"
                  style={{ width: "100%" }}
                  readOnly
                  required
                  value={parentId}
                  aria-invalid={Boolean(fieldErrors.material)}
                  aria-describedby={fieldErrors.material ? "material-error" : undefined}
                />
                <FieldError field="material" errors={fieldErrors} />
              </label>

              <label className="project-form-field" style={{ width: "100%" }}>
                <span>Type<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  style={{ width: "100%" }}
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.type)}
                  aria-describedby={fieldErrors.type ? "type-error" : undefined}
                  value={formValues.type}
                  onChange={(event) => setField("type", event.target.value)}
                  placeholder="e.g. Cutting Loss"
                />
                <FieldError field="type" errors={fieldErrors} />
              </label>

              <label className="project-form-field" style={{ width: "100%" }}>
                <span>Operator type<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  style={{ width: "100%" }}
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.operator_type)}
                  aria-describedby={fieldErrors.operator_type ? "operator_type-error" : undefined}
                  value={formValues.operator_type}
                  onChange={(event) => setField("operator_type", event.target.value)}
                  placeholder="e.g. SUBTRACT"
                />
                <FieldError field="operator_type" errors={fieldErrors} />
              </label>

              <label className="project-form-field" style={{ width: "100%" }}>
                <span>Fixed factor<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  style={{ width: "100%" }}
                  inputMode="decimal"
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.fixed_factor)}
                  aria-describedby={fieldErrors.fixed_factor ? "fixed_factor-error" : undefined}
                  value={formValues.fixed_factor}
                  onChange={(event) => setField("fixed_factor", event.target.value)}
                  placeholder="e.g. 1.250"
                />
                <FieldError field="fixed_factor" errors={fieldErrors} />
              </label>

              <label className="project-form-field project-form-description" style={{ gridColumn: "1 / -1", width: "100%" }}>
                <span>Description</span>
                <textarea
                  rows={3}
                  style={{ width: "100%" }}
                  aria-invalid={Boolean(fieldErrors.description)}
                  aria-describedby={fieldErrors.description ? "description-error" : undefined}
                  value={formValues.description}
                  onChange={(event) => setField("description", event.target.value)}
                  placeholder="Describe this accessory"
                />
                <FieldError field="description" errors={fieldErrors} />
              </label>
            </div>

            {formError && <StatusMessage type="error" message={formError} />}
            <FieldErrorSummary
              errors={fieldErrors}
              labels={{
                material: "Material ID",
                type: "Type",
                operator_type: "Operator type",
                fixed_factor: "Fixed factor",
                description: "Description",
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
                {isSubmitting ? "Saving..." : editingRecordId ? "Save changes" : "Add material accessory"}
              </button>
            </div>
          </form>
        </section>

        <section className="records-card project-list-card" aria-labelledby="accessory-list-title">
          <div className="section-heading project-list-heading">
            <div>
              <h2 id="accessory-list-title">All material accessories</h2>
              <p>
                {filteredRecords.length}{" "}
                {filteredRecords.length === 1 ? "material accessory" : "material accessories"}
              </p>
            </div>
          </div>

          {loadError && (
            <>
              <StatusMessage type="error" message={loadError} />
              <button
                className="secondary-button"
                type="button"
                onClick={() => void loadAccessories()}
                disabled={isLoading}
              >
                {isLoading ? "Loading..." : "Retry loading material accessories"}
              </button>
            </>
          )}

          <TableToolbar
            searchValue={query}
            onSearchChange={setQuery}
            searchPlaceholder="Search material accessories..."
            onExport={exportRecords}
            exportDisabled={!filteredRecords.length}
          />

          {isLoading && records.length > 0 && (
            <div className="unit-refresh-status" role="status" aria-live="polite">
              <span className="auth-spinner" />
              Refreshing material accessories...
            </div>
          )}

          <div className="project-table-scroller" role="region" aria-label="Material Accessory table">
            <table className="project-table">
              <thead>
                <tr>
                  <th scope="col">Material ID</th>
                  <th scope="col">Type</th>
                  <th scope="col">Operator type</th>
                  <th scope="col">Fixed factor</th>
                  <th scope="col">Description</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleRecords.length ? (
                  visibleRecords.map((rec) => (
                    <tr key={rec.id}>
                      <td>{rec.material || parentId}</td>
                      <td className="project-name-cell">{rec.type || "—"}</td>
                      <td>{rec.operator_type || "—"}</td>
                      <td>{rec.fixed_factor || "—"}</td>
                      <td>{rec.description || "—"}</td>
                      <td>
                        <TableRowActions
                          label={rec.type || rec.id}
                          onView={() => void viewRecordDetails(rec)}
                          onEdit={() => editRecord(rec)}
                          onDelete={() => {
                            setActionError("");
                            setDeleteRecordTarget(rec);
                          }}
                        />
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="project-table-empty" colSpan={6}>
                      {isLoading ? (
                        <span className="unit-table-loading" role="status" aria-live="polite">
                          <span className="auth-spinner" />
                          Loading material accessories...
                        </span>
                      ) : loadError ? (
                        "Material accessories could not be loaded."
                      ) : records.length ? (
                        "No material accessories match your search."
                      ) : (
                        "No material accessories yet for this record. Add the first record above."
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
            itemLabel="material accessories"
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
            aria-labelledby="accessory-view-title"
          >
            <span className="force-logout-eyebrow">MATERIAL ACCESSORY DETAILS</span>
            <h2 id="accessory-view-title">{viewRecord.type || "—"}</h2>
            {isViewingRecord && (
              <div className="unit-refresh-status" role="status" aria-live="polite">
                <span className="auth-spinner" />
                Loading details...
              </div>
            )}
            {actionError && <StatusMessage type="error" message={actionError} />}
            <dl className="unit-details-list">
              <div><dt>ID</dt><dd>{viewRecord.id}</dd></div>
              <div><dt>Material ID</dt><dd>{viewRecord.material || parentId}</dd></div>
              <div><dt>Type</dt><dd>{viewRecord.type || "—"}</dd></div>
              <div><dt>Operator type</dt><dd>{viewRecord.operator_type || "—"}</dd></div>
              <div><dt>Fixed factor</dt><dd>{viewRecord.fixed_factor || "—"}</dd></div>
              <div><dt>Description</dt><dd>{viewRecord.description || "—"}</dd></div>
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
        title="Delete material accessory?"
        itemName={deleteRecordTarget?.type}
        error={actionError}
        isDeleting={isDeleting}
        confirmLabel="Delete material accessory"
        onCancel={() => setDeleteRecordTarget(null)}
        onConfirm={() => void confirmDeleteRecord()}
      />
    </div>
  );
}