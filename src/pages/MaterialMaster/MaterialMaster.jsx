import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { API_BASE_URL, apiPaths } from "../../services/apiservice.js";
import { DashboardFooter } from "../../components/DashboardFooter.jsx";
import { DashboardNavBar } from "../../components/DashboardNavBar.jsx";
import { StatusMessage } from "../../components/StatusMessage.jsx";
import { StatusBadge } from "../../components/StatusBadge.jsx";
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
  getAuthHeaders,
  hasAuthSession,
  subscribeToAuthSession,
} from "../../lib/auth.js";
import { MaterialMasterAdd } from "./MaterialMasterAdd.jsx";
import { MaterialMasterEdit } from "./MaterialMasterEdit.jsx";
import { MaterialAccessoriesModal } from "./MaterialAccessoriesModal.jsx";
import {
  normalizeMaterial,
  parseCategoryOptions,
  parseMaterialList,
  parseUnitOptions,
} from "./materialMasterUtils.js";
import "../../styles/workspace.css";

export function MaterialMaster() {
  const navigate = useNavigate();
  const location = useLocation();

  const [authorized, setAuthorized] = useState(false);
  const [records, setRecords] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [toast, setToast] = useState({ type: "success", message: "" });

  const [unitOptions, setUnitOptions] = useState([]);
  const [categoryOptions, setCategoryOptions] = useState([]);

  const [formModal, setFormModal] = useState({
    isOpen: false,
    mode: "add",
    materialId: null,
  });

  const [viewRecord, setViewRecord] = useState(null);
  const [isViewingRecord, setIsViewingRecord] = useState(false);
  const [deleteRecordTarget, setDeleteRecordTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [activeAccessoryMaterial, setActiveAccessoryMaterial] = useState(null);

  useEffect(() => {
    if (location.state?.toast) {
      setToast(location.state.toast);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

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

  useEffect(() => {
    if (!authorized) return;
    let isCurrent = true;

    async function fetchLookupData() {
      try {
        const [unitsRes, catsRes] = await Promise.all([
          authenticatedFetch(`${API_BASE_URL}${apiPaths.Units}`, {
            method: "GET",
            headers: getAuthHeaders(),
            cache: "no-store",
          }),
          authenticatedFetch(`${API_BASE_URL}${apiPaths.MaterialCategories}`, {
            method: "GET",
            headers: getAuthHeaders(),
            cache: "no-store",
          }),
        ]);

        if (unitsRes.ok && isCurrent) {
          const parsedUnits = parseUnitOptions(await unitsRes.json());
          if (!parsedUnits.error) setUnitOptions(parsedUnits.options);
        }
        if (catsRes.ok && isCurrent) {
          const parsedCats = parseCategoryOptions(await catsRes.json());
          if (!parsedCats.error) setCategoryOptions(parsedCats.options);
        }
      } catch {
        // Fallback to record display values
      }
    }

    void fetchLookupData();
    return () => {
      isCurrent = false;
    };
  }, [authorized]);

  const loadRecords = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.Materials}`, {
        method: "GET",
        headers: getAuthHeaders(),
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
    const timer = window.setTimeout(() => void loadRecords(), 0);
    return () => window.clearTimeout(timer);
  }, [authorized, loadRecords]);

  async function viewRecordDetails(record) {
    setActionError("");
    setIsViewingRecord(true);
    setViewRecord(record);

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Materials}${encodeURIComponent(record.id)}/`,
        {
          method: "GET",
          headers: getAuthHeaders(),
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
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Materials}${encodeURIComponent(target.id)}/`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to delete material (${response.status}).`);
        return;
      }

      setRecords((current) => current.filter((item) => item.id !== target.id));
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

  function closeFormModal() {
    setFormModal({ isOpen: false, mode: "add", materialId: null });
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
          <strong>Material Master</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> MASTER DATA WORKSPACE</div>
            <h1>Material Master</h1>
            <p className="welcome-copy">Manage material specifications, pricing, and status.</p>
          </div>
          <button
            className="force-logout-confirm project-form-submit"
            type="button"
            onClick={() => setFormModal({ isOpen: true, mode: "add", materialId: null })}
          >
            + Add material
          </button>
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
                            onEdit={() => setFormModal({ isOpen: true, mode: "edit", materialId: record.id })}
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

      {/* Add / Edit Page as Modal */}
      {formModal.isOpen && (
        <div
          className="force-logout-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeFormModal();
          }}
        >
          <div
            className="force-logout-modal project-form-modal"
            role="dialog"
            aria-modal="true"
            style={{ maxWidth: "820px", width: "95%", maxHeight: "90vh", overflowY: "auto" }}
          >
            {formModal.mode === "add" ? (
              <MaterialMasterAdd
                isModal
                onClose={closeFormModal}
                onSuccess={(message) => {
                  closeFormModal();
                  void loadRecords();
                  setToast({ type: "success", message });
                }}
              />
            ) : (
              <MaterialMasterEdit
                isModal
                materialId={formModal.materialId}
                onClose={closeFormModal}
                onSuccess={(message) => {
                  closeFormModal();
                  void loadRecords();
                  setToast({ type: "success", message });
                }}
              />
            )}
          </div>
        </div>
      )}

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