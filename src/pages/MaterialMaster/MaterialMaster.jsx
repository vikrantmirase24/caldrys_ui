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

const initialMaterialForm = {
  category_id: "",
  material_code: "",
  material_name: "",
  same_as_material_quality: true,
  material_quality: "",
  unit: "",
  bd_density: "",
  density_unit: "",
  anchor_brick_id: "",
  unit_price: "",
  spare_percent: "",
  margin_percent: "",
  description: "",
  status: "Active",
};

const initialAccessoryForm = {
  type: "",
  operator_type: "",
  fixed_factor: "",
  description: "",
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

function extractNextMaterialCode(data) {
  if (typeof data === "string") return data.trim();
  if (!isObject(data)) return "";

  const rawCode =
    data.next_material_code ??
    data.material_code ??
    data.next_code ??
    data.code ??
    data.data?.next_material_code ??
    data.data?.material_code ??
    data.data?.next_code ??
    data.data?.code ??
    "";

  return typeof rawCode === "string" || typeof rawCode === "number"
    ? String(rawCode).trim()
    : "";
}

function parseUnitOptions(value) {
  const list = extractList(value, ["results", "units", "items", "records", "data"]);
  if (!list) {
    return { options: [], error: "The units API returned an invalid list format." };
  }

  const options = list.map((item) => {
    if (!isObject(item)) return null;
    const id = item.id ?? item.pk ?? item.unit_id;
    const code = item.unit_code ?? item.code;
    const name = item.unit_name ?? item.name;
    if (
      (typeof id !== "string" && typeof id !== "number") ||
      typeof code !== "string" ||
      typeof name !== "string"
    ) {
      return null;
    }
    return { value: String(id), label: `${code} - ${name}` };
  });

  if (options.some((opt) => opt === null)) {
    return { options: [], error: "The units API returned a unit with invalid fields." };
  }
  return { options, error: "" };
}

function parseCategoryOptions(value) {
  const list = extractList(value, ["results", "categories", "items", "records", "data"]);
  if (!list) {
    return { options: [], error: "The categories API returned an invalid list format." };
  }

  const options = list.map((item) => {
    if (!isObject(item)) return null;
    const id = item.id ?? item.pk ?? item.category_id;
    const code = item.category_code;
    const name = item.category_name;
    if (
      (typeof id !== "string" && typeof id !== "number") ||
      !Number.isSafeInteger(Number(id)) ||
      typeof code !== "string" ||
      typeof name !== "string"
    ) {
      return null;
    }
    return { value: String(id), label: `${code} - ${name}` };
  });

  if (options.some((opt) => opt === null)) {
    return { options: [], error: "The categories API returned a category with invalid fields." };
  }
  return { options, error: "" };
}

function extractRelation(rawField, rawDisplay) {
  if (isObject(rawField)) {
    const id = String(rawField.id ?? rawField.pk ?? "");
    const code = rawField.category_code ?? rawField.unit_code ?? "";
    const name = rawField.category_name ?? rawField.unit_name ?? rawField.name ?? "";
    const label = code && name ? `${code} - ${name}` : name || id;
    return { id, label };
  }
  if (rawField !== undefined && rawField !== null && rawField !== "") {
    return { id: String(rawField), label: String(rawDisplay ?? rawField) };
  }
  return { id: "", label: "" };
}

function normalizeMaterial(raw) {
  if (!isObject(raw)) return null;
  const id = raw.id ?? raw.pk ?? raw.material_id;
  if (id === undefined || id === null) return null;

  const cat = extractRelation(raw.category_id ?? raw.category, raw.category_name);
  const unitRel = extractRelation(raw.unit ?? raw.unit_id, raw.unit_name);
  const densityUnitRel = extractRelation(raw.density_unit ?? raw.density_unit_id, raw.density_unit_name);

  return {
    id: String(id),
    category_id: cat.id,
    category_display: cat.label,
    material_code: String(raw.material_code ?? ""),
    material_name: String(raw.material_name ?? ""),
    same_as_material_quality: Boolean(raw.same_as_material_quality ?? true),
    material_quality: String(raw.material_quality ?? ""),
    unit: unitRel.id,
    unit_display: unitRel.label,
    bd_density: raw.bd_density !== undefined && raw.bd_density !== null ? String(raw.bd_density) : "",
    density_unit: densityUnitRel.id,
    density_unit_display: densityUnitRel.label,
    anchor_brick_id:
      raw.anchor_brick_id !== undefined && raw.anchor_brick_id !== null
        ? String(raw.anchor_brick_id)
        : raw.anchor_brick !== undefined && raw.anchor_brick !== null
          ? String(isObject(raw.anchor_brick) ? raw.anchor_brick.id ?? "" : raw.anchor_brick)
          : "",
    unit_price: raw.unit_price !== undefined && raw.unit_price !== null ? String(raw.unit_price) : "",
    spare_percent: raw.spare_percent !== undefined && raw.spare_percent !== null ? String(raw.spare_percent) : "",
    margin_percent: raw.margin_percent !== undefined && raw.margin_percent !== null ? String(raw.margin_percent) : "",
    description: String(raw.description ?? ""),
    status: raw.status === "Inactive" || raw.is_active === false ? "Inactive" : "Active",
  };
}

function parseMaterialList(data) {
  const list = extractList(data, ["results", "materials", "items", "records", "data"]);
  if (!list) {
    return { records: [], error: "Invalid materials list format received from server." };
  }
  return { records: list.map(normalizeMaterial).filter(Boolean), error: "" };
}

function normalizeAccessory(raw) {
  if (!isObject(raw)) return null;
  const id = raw.id ?? raw.pk ?? raw.accessory_id;
  if (id === undefined || id === null) return null;

  const rawMat = isObject(raw.material)
    ? raw.material.id ?? raw.material.pk
    : raw.material ?? raw.material_id;

  return {
    id: String(id),
    material: rawMat !== undefined && rawMat !== null ? String(rawMat) : "",
    type: String(raw.type ?? ""),
    operator_type: String(raw.operator_type ?? ""),
    fixed_factor: raw.fixed_factor !== undefined && raw.fixed_factor !== null ? String(raw.fixed_factor) : "",
    description: String(raw.description ?? ""),
  };
}

function parseAccessoryList(data) {
  const list = extractList(data, ["results", "accessories", "material_accessories", "items", "records", "data"]);
  if (!list) {
    return { records: [], error: "Invalid material accessories list format received from server." };
  }
  return { records: list.map(normalizeAccessory).filter(Boolean), error: "" };
}

// ============================================================================
// EMBEDDED MATERIAL ACCESSORIES MODAL COMPONENT
// ============================================================================
function MaterialAccessoriesModal({ material, onClose }) {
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
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.MaterialAccessories}`, {
        method: "GET",
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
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
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.MaterialAccessories}${editingRecordId ? `${encodeURIComponent(editingRecordId)}/` : ""}`,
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
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.MaterialAccessories}${encodeURIComponent(rec.id)}/`,
        {
          method: "GET",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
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
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.MaterialAccessories}${encodeURIComponent(target.id)}/`,
        {
          method: "DELETE",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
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
            <div className="project-form-grid master-data-form-grid">
              <label className="project-form-field">
                <span>Material ID<strong aria-hidden="true"> *</strong></span>
                <input
                  type="number"
                  readOnly
                  required
                  value={parentId}
                  aria-invalid={Boolean(fieldErrors.material)}
                  aria-describedby={fieldErrors.material ? "material-error" : undefined}
                />
                <FieldError field="material" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>Type<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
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

              <label className="project-form-field">
                <span>Operator type<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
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

              <label className="project-form-field">
                <span>Fixed factor<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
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

              <label className="project-form-field project-form-description">
                <span>Description</span>
                <textarea
                  rows={3}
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

// ============================================================================
// MAIN MATERIAL MASTER PAGE COMPONENT
// ============================================================================
export function MaterialMaster() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [authorized, setAuthorized] = useState(false);
  const [records, setRecords] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");

  // Related Dropdowns (Units & Categories)
  const [unitOptions, setUnitOptions] = useState([]);
  const [isLoadingUnits, setIsLoadingUnits] = useState(true);
  const [unitLoadError, setUnitLoadError] = useState("");
  const [unitReloadVersion, setUnitReloadVersion] = useState(0);

  const [categoryOptions, setCategoryOptions] = useState([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [categoryLoadError, setCategoryLoadError] = useState("");
  const [categoryReloadVersion, setCategoryReloadVersion] = useState(0);

  // Form State
  const [formValues, setFormValues] = useState(initialMaterialForm);
  const [isLoadingNextCode, setIsLoadingNextCode] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [formPathname, setFormPathname] = useState(pathname);
  const [toast, setToast] = useState({ type: "success", message: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingRecordId, setEditingRecordId] = useState(null);

  // Modals State
  const [viewRecord, setViewRecord] = useState(null);
  const [isViewingRecord, setIsViewingRecord] = useState(false);
  const [deleteRecordTarget, setDeleteRecordTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [activeAccessoryMaterial, setActiveAccessoryMaterial] = useState(null);

  if (formPathname !== pathname) {
    setFormPathname(pathname);
    setFormValues(initialMaterialForm);
    setFormError("");
    setFieldErrors({});
    setEditingRecordId(null);
    setToast({ type: "success", message: "" });
    setActiveAccessoryMaterial(null);
  }

  const getCategoryLabel = useCallback(
    (rec) => {
      const matched = categoryOptions.find((c) => c.value === rec.category_id);
      return matched ? matched.label : rec.category_display || rec.category_id || "—";
    },
    [categoryOptions]
  );

  const getUnitLabel = useCallback(
    (rec) => {
      const matched = unitOptions.find((u) => u.value === rec.unit);
      return matched ? matched.label : rec.unit_display || rec.unit || "—";
    },
    [unitOptions]
  );

  const getDensityUnitLabel = useCallback(
    (rec) => {
      const matched = unitOptions.find((u) => u.value === rec.density_unit);
      return matched ? matched.label : rec.density_unit_display || rec.density_unit || "—";
    },
    [unitOptions]
  );

  const getSearchValues = useCallback(
    (rec) => [
      getCategoryLabel(rec),
      rec.material_code,
      rec.material_name,
      rec.material_quality,
      getUnitLabel(rec),
      rec.bd_density,
      getDensityUnitLabel(rec),
      rec.unit_price,
      rec.status,
    ],
    [getCategoryLabel, getUnitLabel, getDensityUnitLabel]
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

  // Fetch Next Material Code from API
  const fetchNextMaterialCode = useCallback(async () => {
    setIsLoadingNextCode(true);
    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.NextMaterialCode || "/api/next-material-code/"}`,
        {
          method: "GET",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          cache: "no-store",
        }
      );

      if (!response.ok) return "";

      const data = await response.json();
      const nextCode = extractNextMaterialCode(data);
      if (nextCode) {
        setFormValues((current) => ({ ...current, material_code: nextCode }));
      }
      return nextCode;
    } catch {
      return "";
    } finally {
      setIsLoadingNextCode(false);
    }
  }, []);

  // Auth Check
  useEffect(() => {
    document.title = "Material Master | Calderys";
    const updateAuthorization = () => {
      const hasSession = hasAuthSession();
      setAuthorized(hasSession);
      if (!hasSession) navigate("/login", { replace: true });
    };
    const unsubscribe = subscribeToAuthSession(updateAuthorization);
    updateAuthorization();
    return unsubscribe;
  }, [navigate]);

  // Fetch Units
  useEffect(() => {
    if (!authorized) return;
    let isCurrent = true;

    async function fetchUnits() {
      try {
        const accessToken = getAccessToken();
        const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.Units}`, {
          method: "GET",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          cache: "no-store",
        });

        if (!response.ok) {
          const apiErr = parseApiError(await response.text());
          if (isCurrent) setUnitLoadError(apiErr.message || `Unable to load units (${response.status}).`);
          return;
        }

        let responseData;
        try {
          responseData = await response.json();
        } catch {
          if (isCurrent) setUnitLoadError("The units API returned invalid JSON.");
          return;
        }

        const result = parseUnitOptions(responseData);
        if (result.error) {
          if (isCurrent) setUnitLoadError(result.error);
          return;
        }
        if (isCurrent) setUnitOptions(result.options);
      } catch {
        if (isCurrent) setUnitLoadError("Unable to connect to the units service. Please try again.");
      } finally {
        if (isCurrent) setIsLoadingUnits(false);
      }
    }

    void fetchUnits();
    return () => {
      isCurrent = false;
    };
  }, [authorized, unitReloadVersion]);

  // Fetch Categories
  useEffect(() => {
    if (!authorized) return;
    let isCurrent = true;

    async function fetchCategories() {
      try {
        const accessToken = getAccessToken();
        const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.MaterialCategories}`, {
          method: "GET",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          cache: "no-store",
        });

        if (!response.ok) {
          const apiErr = parseApiError(await response.text());
          if (isCurrent) setCategoryLoadError(apiErr.message || `Unable to load categories (${response.status}).`);
          return;
        }

        let responseData;
        try {
          responseData = await response.json();
        } catch {
          if (isCurrent) setCategoryLoadError("The categories API returned invalid JSON.");
          return;
        }

        const result = parseCategoryOptions(responseData);
        if (result.error) {
          if (isCurrent) setCategoryLoadError(result.error);
          return;
        }
        if (isCurrent) setCategoryOptions(result.options);
      } catch {
        if (isCurrent) setCategoryLoadError("Unable to connect to the categories service. Please try again.");
      } finally {
        if (isCurrent) setIsLoadingCategories(false);
      }
    }

    void fetchCategories();
    return () => {
      isCurrent = false;
    };
  }, [authorized, categoryReloadVersion]);

  // Load Materials
  const loadRecords = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.Materials}`, {
        method: "GET",
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        cache: "no-store",
      });

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setLoadError(apiErr.message || `Unable to load materials (${response.status}).`);
        return false;
      }

      let responseData;
      try {
        responseData = await response.json();
      } catch {
        setLoadError("The materials API returned invalid JSON.");
        return false;
      }

      const result = parseMaterialList(responseData);
      if (result.error) {
        setLoadError(result.error);
        return false;
      }

      setRecords(result.records);
      return true;
    } catch {
      setLoadError("Unable to connect to the materials service. Please try again.");
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authorized) return;
    const timer = window.setTimeout(() => {
      void loadRecords();
      void fetchNextMaterialCode();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [authorized, loadRecords, fetchNextMaterialCode]);

  function resetForm() {
    setFormValues(initialMaterialForm);
    setFormError("");
    setFieldErrors({});
    setEditingRecordId(null);
    void fetchNextMaterialCode();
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
      category_id: Number(formValues.category_id),
      material_code: formValues.material_code.trim(),
      material_name: formValues.material_name.trim(),
      same_as_material_quality: Boolean(formValues.same_as_material_quality),
      material_quality: formValues.material_quality.trim(),
      unit: formValues.unit,
      bd_density: formValues.bd_density.trim(),
      density_unit: formValues.density_unit,
      ...(formValues.anchor_brick_id.trim()
        ? { anchor_brick_id: Number(formValues.anchor_brick_id.trim()) }
        : { anchor_brick_id: null }),
      unit_price: formValues.unit_price.trim(),
      spare_percent: formValues.spare_percent.trim(),
      margin_percent: formValues.margin_percent.trim(),
      description: formValues.description.trim(),
      status: formValues.status,
    };

    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Materials}${editingRecordId ? `${encodeURIComponent(editingRecordId)}/` : ""}`,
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
          apiError.message || `Unable to ${editingRecordId ? "update" : "create"} material (${response.status}).`
        );
        return;
      }

      const wasEditing = Boolean(editingRecordId);
      resetForm();
      await loadRecords();
      setToast({
        type: "success",
        message: `Material ${wasEditing ? "updated" : "added"} successfully.`,
      });
    } catch {
      setFormError("Unable to connect to the material service. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function editRecord(record) {
    setFormValues({
      category_id: record.category_id,
      material_code: record.material_code,
      material_name: record.material_name,
      same_as_material_quality: record.same_as_material_quality,
      material_quality: record.material_quality,
      unit: record.unit,
      bd_density: record.bd_density,
      density_unit: record.density_unit,
      anchor_brick_id: record.anchor_brick_id,
      unit_price: record.unit_price,
      spare_percent: record.spare_percent,
      margin_percent: record.margin_percent,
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
        `${API_BASE_URL}${apiPaths.Materials}${encodeURIComponent(record.id)}/`,
        {
          method: "GET",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to load material details (${response.status}).`);
        return;
      }

      const responseData = await response.json();
      const normalized = normalizeMaterial(responseData?.data ?? responseData);
      if (normalized) setViewRecord(normalized);
    } catch {
      setActionError("Unable to load material details. Please try again.");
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
        `${API_BASE_URL}${apiPaths.Materials}${encodeURIComponent(target.id)}/`,
        {
          method: "DELETE",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to delete material (${response.status}).`);
        return;
      }

      setRecords((current) => current.filter((item) => item.id !== target.id));
      if (editingRecordId === target.id) resetForm();
      setDeleteRecordTarget(null);
      setToast({ type: "success", message: "Material deleted successfully." });
    } catch {
      setActionError("Unable to delete material. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  function exportRecords() {
    downloadCsv(
      "calderys-material-master.csv",
      [
        "Category",
        "Material code",
        "Material name",
        "Same as material quality",
        "Material quality",
        "Unit",
        "BD density",
        "Density unit",
        "Anchor brick ID",
        "Unit price",
        "Spare percent",
        "Margin percent",
        "Description",
        "Status",
      ],
      filteredRecords.map((rec) => [
        getCategoryLabel(rec),
        rec.material_code,
        rec.material_name,
        rec.same_as_material_quality ? "Yes" : "No",
        rec.material_quality,
        getUnitLabel(rec),
        rec.bd_density,
        getDensityUnitLabel(rec),
        rec.anchor_brick_id,
        rec.unit_price,
        rec.spare_percent,
        rec.margin_percent,
        rec.description,
        rec.status,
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

  const relatedDataErrors = [
    unitLoadError && `Units: ${unitLoadError}`,
    categoryLoadError && `Categories: ${categoryLoadError}`,
  ].filter(Boolean);
  const isLoadingRelatedData = isLoadingUnits || isLoadingCategories;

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
          <strong>Material Master</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> MASTER DATA WORKSPACE</div>
            <h1>Material Master</h1>
            <p className="welcome-copy">Manage material specifications, pricing, and status.</p>
          </div>
        </section>

        <section className="records-card project-add-card" aria-labelledby="material-form-title">
          <div className="section-heading">
            <div>
              <h2 id="material-form-title">
                {editingRecordId ? "Edit material" : "Add material"}
              </h2>
              <p>Fields marked with * are required.</p>
            </div>
          </div>

          <form className="project-page-form" onSubmit={handleSubmit}>
            <div className="project-form-grid master-data-form-grid">
              <label className="project-form-field">
                <span>Category<strong aria-hidden="true"> *</strong></span>
                <select
                  required
                  disabled={isLoadingCategories}
                  aria-invalid={Boolean(fieldErrors.category_id)}
                  aria-describedby={fieldErrors.category_id ? "category_id-error" : undefined}
                  value={formValues.category_id}
                  onChange={(event) => setField("category_id", event.target.value)}
                >
                  <option value="">
                    {isLoadingCategories ? "Loading categories..." : "Select category"}
                  </option>
                  {categoryOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                <FieldError field="category_id" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>Material code<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.material_code)}
                  aria-describedby={fieldErrors.material_code ? "material_code-error" : undefined}
                  value={formValues.material_code}
                  onChange={(event) => setField("material_code", event.target.value)}
                  placeholder={isLoadingNextCode ? "Loading material code..." : "e.g. MAT-0066"}
                />
                <FieldError field="material_code" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>Material name<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.material_name)}
                  aria-describedby={fieldErrors.material_name ? "material_name-error" : undefined}
                  value={formValues.material_name}
                  onChange={(event) => setField("material_name", event.target.value)}
                  placeholder="Enter material name"
                />
                <FieldError field="material_name" errors={fieldErrors} />
              </label>

              <label className="project-form-field master-data-boolean-field">
                <input
                  type="checkbox"
                  aria-invalid={Boolean(fieldErrors.same_as_material_quality)}
                  aria-describedby={
                    fieldErrors.same_as_material_quality ? "same_as_material_quality-error" : undefined
                  }
                  checked={Boolean(formValues.same_as_material_quality)}
                  onChange={(event) => setField("same_as_material_quality", event.target.checked)}
                />
                <span>Same as material quality</span>
                <FieldError field="same_as_material_quality" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>Material quality</span>
                <input
                  type="text"
                  autoComplete="off"
                  aria-invalid={Boolean(fieldErrors.material_quality)}
                  aria-describedby={fieldErrors.material_quality ? "material_quality-error" : undefined}
                  value={formValues.material_quality}
                  onChange={(event) => setField("material_quality", event.target.value)}
                  placeholder="Enter material quality"
                />
                <FieldError field="material_quality" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>Unit<strong aria-hidden="true"> *</strong></span>
                <select
                  required
                  disabled={isLoadingUnits}
                  aria-invalid={Boolean(fieldErrors.unit)}
                  aria-describedby={fieldErrors.unit ? "unit-error" : undefined}
                  value={formValues.unit}
                  onChange={(event) => setField("unit", event.target.value)}
                >
                  <option value="">
                    {isLoadingUnits ? "Loading units..." : "Select unit"}
                  </option>
                  {unitOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                <FieldError field="unit" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>BD density<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.bd_density)}
                  aria-describedby={fieldErrors.bd_density ? "bd_density-error" : undefined}
                  value={formValues.bd_density}
                  onChange={(event) => setField("bd_density", event.target.value)}
                  placeholder="e.g. 3.100"
                />
                <FieldError field="bd_density" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>Density unit<strong aria-hidden="true"> *</strong></span>
                <select
                  required
                  disabled={isLoadingUnits}
                  aria-invalid={Boolean(fieldErrors.density_unit)}
                  aria-describedby={fieldErrors.density_unit ? "density_unit-error" : undefined}
                  value={formValues.density_unit}
                  onChange={(event) => setField("density_unit", event.target.value)}
                >
                  <option value="">
                    {isLoadingUnits ? "Loading units..." : "Select density unit"}
                  </option>
                  {unitOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                <FieldError field="density_unit" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>Anchor brick ID</span>
                <input
                  type="number"
                  step="1"
                  min="1"
                  autoComplete="off"
                  aria-invalid={Boolean(fieldErrors.anchor_brick_id)}
                  aria-describedby={fieldErrors.anchor_brick_id ? "anchor_brick_id-error" : undefined}
                  value={formValues.anchor_brick_id}
                  onChange={(event) => setField("anchor_brick_id", event.target.value)}
                  placeholder="Optional anchor brick ID"
                />
                <FieldError field="anchor_brick_id" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>Unit price<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.unit_price)}
                  aria-describedby={fieldErrors.unit_price ? "unit_price-error" : undefined}
                  value={formValues.unit_price}
                  onChange={(event) => setField("unit_price", event.target.value)}
                  placeholder="e.g. 150.000"
                />
                <FieldError field="unit_price" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>Spare percent<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.spare_percent)}
                  aria-describedby={fieldErrors.spare_percent ? "spare_percent-error" : undefined}
                  value={formValues.spare_percent}
                  onChange={(event) => setField("spare_percent", event.target.value)}
                  placeholder="e.g. 5.000"
                />
                <FieldError field="spare_percent" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>Margin percent<strong aria-hidden="true"> *</strong></span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  required
                  aria-invalid={Boolean(fieldErrors.margin_percent)}
                  aria-describedby={fieldErrors.margin_percent ? "margin_percent-error" : undefined}
                  value={formValues.margin_percent}
                  onChange={(event) => setField("margin_percent", event.target.value)}
                  placeholder="e.g. 10.000"
                />
                <FieldError field="margin_percent" errors={fieldErrors} />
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
                  placeholder="Describe this material"
                />
                <FieldError field="description" errors={fieldErrors} />
              </label>

              {relatedDataErrors.length > 0 && (
                <div style={{ display: "grid", gridColumn: "1 / -1", justifyItems: "start", gap: 10 }}>
                  {relatedDataErrors.map((err) => (
                    <StatusMessage key={err} type="error" message={err} />
                  ))}
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      if (unitLoadError) {
                        setUnitLoadError("");
                        setIsLoadingUnits(true);
                        setUnitReloadVersion((v) => v + 1);
                      }
                      if (categoryLoadError) {
                        setCategoryLoadError("");
                        setIsLoadingCategories(true);
                        setCategoryReloadVersion((v) => v + 1);
                      }
                    }}
                    disabled={isLoadingRelatedData}
                  >
                    {isLoadingRelatedData ? "Loading..." : "Retry"}
                  </button>
                </div>
              )}
            </div>

            {formError && <StatusMessage type="error" message={formError} />}
            <FieldErrorSummary
              errors={fieldErrors}
              labels={{
                category_id: "Category",
                material_code: "Material code",
                material_name: "Material name",
                same_as_material_quality: "Same as material quality",
                material_quality: "Material quality",
                unit: "Unit",
                bd_density: "BD density",
                density_unit: "Density unit",
                anchor_brick_id: "Anchor brick ID",
                unit_price: "Unit price",
                spare_percent: "Spare percent",
                margin_percent: "Margin percent",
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
                {isSubmitting ? "Saving..." : editingRecordId ? "Save changes" : "Add material"}
              </button>
            </div>
          </form>
        </section>

        <section className="records-card project-list-card" aria-labelledby="material-list-title">
          <div className="section-heading project-list-heading">
            <div>
              <h2 id="material-list-title">All materials</h2>
              <p>{records.length} {records.length === 1 ? "material" : "materials"}</p>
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
                {isLoading ? "Loading..." : "Retry loading materials"}
              </button>
            </>
          )}

          <TableToolbar
            searchValue={query}
            onSearchChange={setQuery}
            searchPlaceholder="Search materials..."
            onExport={exportRecords}
            exportDisabled={!filteredRecords.length}
          />

          {isLoading && records.length > 0 && (
            <div className="unit-refresh-status" role="status" aria-live="polite">
              <span className="auth-spinner" />
              Refreshing materials...
            </div>
          )}

          <div className="project-table-scroller" role="region" aria-label="Material Master table">
            <table className="project-table" style={{ minWidth: 1240 }}>
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  <th scope="col">Material code</th>
                  <th scope="col">Material name</th>
                  <th scope="col">Material quality</th>
                  <th scope="col">Unit</th>
                  <th scope="col">BD density</th>
                  <th scope="col">Density unit</th>
                  <th scope="col">Unit price</th>
                  <th scope="col">Spare %</th>
                  <th scope="col">Margin %</th>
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
                        <td>{getCategoryLabel(record)}</td>
                        <td>{record.material_code || "—"}</td>
                        <td className="project-name-cell">{record.material_name || "—"}</td>
                        <td>{record.material_quality || "—"}</td>
                        <td>{getUnitLabel(record)}</td>
                        <td>{record.bd_density || "—"}</td>
                        <td>{getDensityUnitLabel(record)}</td>
                        <td>{record.unit_price || "—"}</td>
                        <td>{record.spare_percent || "—"}</td>
                        <td>{record.margin_percent || "—"}</td>
                        <td><StatusBadge status={record.status} /></td>
                        <td>
                          <TableRowActions
                            label={record.material_name || record.id}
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
                                aria-label={`Manage accessories for ${record.material_name || record.material_code || record.id}`}
                                onClick={() => {
                                  if (hasValidParentId) setActiveAccessoryMaterial(record);
                                }}
                              >
                                Accessories
                              </button>
                            }
                          />
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td className="project-table-empty" colSpan={12}>
                      {isLoading ? (
                        <span className="unit-table-loading" role="status" aria-live="polite">
                          <span className="auth-spinner" />
                          Loading materials...
                        </span>
                      ) : loadError ? (
                        "Materials could not be loaded."
                      ) : records.length ? (
                        "No materials match your search."
                      ) : (
                        "No materials yet. Add the first record above."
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
            itemLabel="materials"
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
            aria-labelledby="material-view-title"
          >
            <span className="force-logout-eyebrow">MATERIAL MASTER DETAILS</span>
            <h2 id="material-view-title">{viewRecord.material_name || "—"}</h2>
            {isViewingRecord && (
              <div className="unit-refresh-status" role="status" aria-live="polite">
                <span className="auth-spinner" />
                Loading details...
              </div>
            )}
            {actionError && <StatusMessage type="error" message={actionError} />}
            <dl className="unit-details-list">
              <div><dt>ID</dt><dd>{viewRecord.id}</dd></div>
              <div><dt>Category</dt><dd>{getCategoryLabel(viewRecord)}</dd></div>
              <div><dt>Material code</dt><dd>{viewRecord.material_code || "—"}</dd></div>
              <div><dt>Material name</dt><dd>{viewRecord.material_name || "—"}</dd></div>
              <div><dt>Same as material quality</dt><dd>{viewRecord.same_as_material_quality ? "Yes" : "No"}</dd></div>
              <div><dt>Material quality</dt><dd>{viewRecord.material_quality || "—"}</dd></div>
              <div><dt>Unit</dt><dd>{getUnitLabel(viewRecord)}</dd></div>
              <div><dt>BD density</dt><dd>{viewRecord.bd_density || "—"}</dd></div>
              <div><dt>Density unit</dt><dd>{getDensityUnitLabel(viewRecord)}</dd></div>
              <div><dt>Anchor brick ID</dt><dd>{viewRecord.anchor_brick_id || "—"}</dd></div>
              <div><dt>Unit price</dt><dd>{viewRecord.unit_price || "—"}</dd></div>
              <div><dt>Spare percent</dt><dd>{viewRecord.spare_percent || "—"}</dd></div>
              <div><dt>Margin percent</dt><dd>{viewRecord.margin_percent || "—"}</dd></div>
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
        title="Delete material?"
        itemName={deleteRecordTarget?.material_name}
        error={actionError}
        isDeleting={isDeleting}
        confirmLabel="Delete material"
        onCancel={() => setDeleteRecordTarget(null)}
        onConfirm={() => void confirmDeleteRecord()}
      />

      <DashboardFooter />

      {activeAccessoryMaterial && (
        <MaterialAccessoriesModal
          key={activeAccessoryMaterial.id}
          material={activeAccessoryMaterial}
          onClose={() => setActiveAccessoryMaterial(null)}
        />
      )}
    </div>
  );
}

export default MaterialMaster;