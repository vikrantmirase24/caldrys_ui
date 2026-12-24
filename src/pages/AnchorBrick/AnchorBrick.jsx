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
import { AnchorBrickAdd } from "./AnchorBrickAdd.jsx";
import { AnchorBrickEdit } from "./AnchorBrickEdit.jsx";
import {
  normalizeAnchorBrick,
  parseAnchorBrickList,
  parseGeometryOptions,
} from "./anchorBrickUtils.js";
import "../../styles/workspace.css";

export function AnchorBrick() {
  const navigate = useNavigate();
  const location = useLocation();

  const [authorized, setAuthorized] = useState(false);
  const [records, setRecords] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [toast, setToast] = useState({ type: "success", message: "" });

  const [geometryOptions, setGeometryOptions] = useState([]);

  const [formModal, setFormModal] = useState({
    isOpen: false,
    mode: "add",
    anchorBrickId: null,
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

  const getGeometryLabel = useCallback(
    (record) => {
      const matched = geometryOptions.find((opt) => opt.value === record.geometry);
      if (matched) return matched.label;
      return record.geometry_display || record.geometry || "—";
    },
    [geometryOptions]
  );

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

  // Fetch Geometries for display labels in table & view modal
  useEffect(() => {
    if (!authorized) return;
    let isCurrent = true;

    async function fetchGeometries() {
      try {
        const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.Geometries}`, {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        });
        if (!response.ok) return;
        const responseData = await response.json();
        const result = parseGeometryOptions(responseData);
        if (!result.error && isCurrent) {
          setGeometryOptions(result.options);
        }
      } catch {
        // Fallback to record.geometry_display
      }
    }

    void fetchGeometries();
    return () => {
      isCurrent = false;
    };
  }, [authorized]);

  const loadRecords = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.AnchorBricks}`, {
        method: "GET",
        headers: getAuthHeaders(),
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

  async function viewRecordDetails(record) {
    setActionError("");
    setIsViewingRecord(true);
    setViewRecord(record);

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.AnchorBricks}${encodeURIComponent(record.id)}/`,
        {
          method: "GET",
          headers: getAuthHeaders(),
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
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.AnchorBricks}${encodeURIComponent(target.id)}/`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to delete anchor brick (${response.status}).`);
        return;
      }

      setRecords((current) => current.filter((item) => item.id !== target.id));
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

  function closeFormModal() {
    setFormModal({ isOpen: false, mode: "add", anchorBrickId: null });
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
          <button
            className="force-logout-confirm project-form-submit"
            type="button"
            onClick={() => setFormModal({ isOpen: true, mode: "add", anchorBrickId: null })}
          >
            + Add anchor brick
          </button>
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
                          onEdit={() => setFormModal({ isOpen: true, mode: "edit", anchorBrickId: record.id })}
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
            style={{ maxWidth: "720px", width: "92%", maxHeight: "90vh", overflowY: "auto" }}
          >
            {formModal.mode === "add" ? (
              <AnchorBrickAdd
                isModal
                onClose={closeFormModal}
                onSuccess={(message) => {
                  closeFormModal();
                  void loadRecords();
                  setToast({ type: "success", message });
                }}
              />
            ) : (
              <AnchorBrickEdit
                isModal
                anchorBrickId={formModal.anchorBrickId}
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