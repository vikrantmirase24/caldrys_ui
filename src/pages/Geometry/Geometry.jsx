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
import { GeometryAdd } from "./GeometryAdd.jsx";
import { GeometryEdit } from "./GeometryEdit.jsx";
import {
  calculationDimensions,
  materialDimensions,
  normalizeGeometry,
  parseGeometryList,
} from "./geometryUtils.jsx";
import "../../styles/workspace.css";

export function Geometry() {
  const navigate = useNavigate();
  const location = useLocation();

  const [authorized, setAuthorized] = useState(false);
  const [records, setRecords] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [toast, setToast] = useState({ type: "success", message: "" });

  const [formModal, setFormModal] = useState({
    isOpen: false,
    mode: "add",
    geometryId: null,
  });

  const [viewRecord, setViewRecord] = useState(null);
  const [isViewingRecord, setIsViewingRecord] = useState(false);
  const [deleteRecordTarget, setDeleteRecordTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Show toast if redirected from standalone Add/Edit route
  useEffect(() => {
    if (location.state?.toast) {
      setToast(location.state.toast);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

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
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.Geometries}`, {
        method: "GET",
        headers: getAuthHeaders(),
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

  async function viewRecordDetails(record) {
    setActionError("");
    setIsViewingRecord(true);
    setViewRecord(record);

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Geometries}${encodeURIComponent(record.id)}/`,
        {
          method: "GET",
          headers: getAuthHeaders(),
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
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Geometries}${encodeURIComponent(target.id)}/`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to delete geometry (${response.status}).`);
        return;
      }

      setRecords((current) => current.filter((item) => item.id !== target.id));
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

  function closeFormModal() {
    setFormModal({ isOpen: false, mode: "add", geometryId: null });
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
          <button
            className="force-logout-confirm project-form-submit"
            type="button"
            onClick={() => setFormModal({ isOpen: true, mode: "add", geometryId: null })}
          >
            + Add geometry
          </button>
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
                          onEdit={() => setFormModal({ isOpen: true, mode: "edit", geometryId: record.id })}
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
            style={{ maxWidth: "960px", width: "95%", maxHeight: "90vh", overflowY: "auto" }}
          >
            {formModal.mode === "add" ? (
              <GeometryAdd
                isModal
                onClose={closeFormModal}
                onSuccess={(message) => {
                  closeFormModal();
                  void loadRecords();
                  setToast({ type: "success", message });
                }}
              />
            ) : (
              <GeometryEdit
                isModal
                geometryId={formModal.geometryId}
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
                  <div><dt>VOL formula</dt><dd>{viewRecord.volume || "—"}</dd></div>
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