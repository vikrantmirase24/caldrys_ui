import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { API_BASE_URL, apiPaths } from "../../services/apiservice.js";
import { DashboardFooter } from "../../components/DashboardFooter.jsx";
import { DashboardNavBar } from "../../components/DashboardNavBar.jsx";
import { StatusMessage } from "../../components/StatusMessage.jsx";
import { ToastNotification } from "../../components/ToastNotification.jsx";
import { TableToolbar } from "../../components/TableToolbar.jsx";
import { TablePagination } from "../../components/TablePagination.jsx";
import { TableRowActions } from "../../components/TableRowActions.jsx";
import { ConfirmDeleteModal } from "../../components/ConfirmDeleteModal.jsx";
import { useTableData } from "../../hooks/useTableData.js";
import { parseApiError } from "../../lib/apiError.js";
import { downloadCsv } from "../../lib/csv.js";
import {
  authenticatedFetch,
  getAuthHeaders,
  hasAuthSession,
  subscribeToAuthSession,
} from "../../lib/auth.js";
import { parseTwoBrickList } from "./twoBrickUtils.js";
import "../../styles/workspace.css";

export function TwoBrick() {
  const navigate = useNavigate();
  const location = useLocation();

  const [authorized, setAuthorized] = useState(false);
  const [records, setRecords] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [toast, setToast] = useState({ type: "success", message: "" });

  const [viewRecord, setViewRecord] = useState(null);
  const [isViewingRecord, setIsViewingRecord] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Redirect ke baad toast show karne ke liye (Add/Edit se)
  useEffect(() => {
    if (location.state?.toast) {
      setToast(location.state.toast);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

  const getSearchValues = useCallback(
    (rec) => [rec.calculation_id, rec.project, rec.total_layers, rec.saved_date],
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
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.TwoBrickCalculations || "/api/two-bricks/"}`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setLoadError(apiErr.message || `Unable to load saved calculations (${response.status}).`);
        return;
      }

      const result = parseTwoBrickList(await response.json());
      if (result.error) {
        setLoadError(result.error);
        return;
      }
      setRecords(result.records);
    } catch {
      setLoadError("Unable to connect to the two-brick calculation service. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Saved 2 Bricks Calculations | Calderys";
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
    const timer = window.setTimeout(() => void loadRecords(), 0);
    return () => window.clearTimeout(timer);
  }, [authorized, loadRecords]);

  async function viewRecordDetails(record) {
    setActionError("");
    setIsViewingRecord(true);
    setViewRecord(record);

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.TwoBrickCalculations || "/api/two-bricks/"}${encodeURIComponent(record.id)}/`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to load calculation details (${response.status}).`);
        return;
      }

      const responseData = await response.json();
      const detail = responseData?.data ?? responseData;
      if (detail) {
        setViewRecord((prev) => ({ ...prev, ...detail }));
      }
    } catch {
      setActionError("Unable to load calculation details. Please try again.");
    } finally {
      setIsViewingRecord(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || isDeleting) return;
    setActionError("");
    setIsDeleting(true);
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.TwoBrickCalculations || "/api/two-bricks/"}${encodeURIComponent(deleteTarget.id)}/`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );
      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to delete calculation (${response.status}).`);
        return;
      }
      setRecords((current) => current.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
      setToast({ type: "success", message: "Calculation deleted successfully." });
    } catch {
      setActionError("Unable to delete calculation. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  function exportRecords() {
    downloadCsv(
      "calderys-two-brick-calculations.csv",
      ["Calculation ID", "Project", "Total Layers", "Saved Date"],
      filteredRecords.map((rec) => [rec.calculation_id, rec.project, rec.total_layers, rec.saved_date])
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
          <span>Combination</span>
          <span className="breadcrumb-slash">/</span>
          <strong>2 Brick</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> COMBINATION WORKSPACE</div>
            <h1>Saved 2 Bricks Calculations</h1>
          </div>
          <button
            className="force-logout-confirm project-form-submit"
            type="button"
            onClick={() => navigate("/Combination/TwoBrick/Add")}
          >
            + New Calculation
          </button>
        </section>

        <section className="records-card project-list-card">
          {loadError && <StatusMessage type="error" message={loadError} />}

          <TableToolbar
            searchValue={query}
            onSearchChange={setQuery}
            searchPlaceholder="Search calculations..."
            onExport={exportRecords}
            exportDisabled={!filteredRecords.length}
          />

          <div className="project-table-scroller" role="region" aria-label="Saved 2 Bricks Calculations table">
            <table className="project-table">
              <thead>
                <tr>
                  <th scope="col">Sr. No.</th>
                  <th scope="col">Calculation ID</th>
                  <th scope="col">Project</th>
                  <th scope="col">Total Layers</th>
                  <th scope="col">Saved Date</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleRecords.length ? (
                  visibleRecords.map((record, index) => (
                    <tr key={record.id}>
                      <td>{(page - 1) * pageSize + index + 1}</td>
                      <td className="project-name-cell">{record.calculation_id}</td>
                      <td>{record.project}</td>
                      <td>{record.total_layers}</td>
                      <td>{record.saved_date}</td>
                      <td>
                        <TableRowActions
                          label={record.calculation_id || record.id}
                          onView={() => void viewRecordDetails(record)}
                          onEdit={() => navigate(`/Combination/TwoBrick/Edit/${encodeURIComponent(record.id)}`)}
                          onDelete={() => {
                            setActionError("");
                            setDeleteTarget(record);
                          }}
                        />
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="project-table-empty" colSpan={6}>
                      {isLoading ? "Loading saved calculations..." : "No saved 2 Bricks calculations found."}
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
            itemLabel="calculations"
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
            aria-labelledby="two-brick-view-title"
          >
            <span className="force-logout-eyebrow">CALCULATION DETAILS</span>
            <h2 id="two-brick-view-title">{viewRecord.calculation_id || "—"}</h2>
            {isViewingRecord && (
              <div className="unit-refresh-status" role="status" aria-live="polite">
                <span className="auth-spinner" />
                Loading details...
              </div>
            )}
            {actionError && <StatusMessage type="error" message={actionError} />}

            <dl className="unit-details-list">
              <div><dt>Calculation ID</dt><dd>{viewRecord.calculation_id || "—"}</dd></div>
              <div><dt>Project</dt><dd>{viewRecord.project_name || viewRecord.project || "—"}</dd></div>
              <div><dt>Total Layers</dt><dd>{viewRecord.total_layers ?? "—"}</dd></div>
              <div><dt>Saved Date</dt><dd>{viewRecord.saved_date || "—"}</dd></div>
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
        isOpen={Boolean(deleteTarget)}
        title="Delete calculation?"
        itemName={deleteTarget?.calculation_id}
        error={actionError}
        isDeleting={isDeleting}
        confirmLabel="Delete calculation"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />

      <DashboardFooter />
    </div>
  );
}

export default TwoBrick;