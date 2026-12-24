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
import { UnitAdd } from "./UnitAdd.jsx";
import { UnitEdit } from "./UnitEdit.jsx";
import { normalizeUnit, parseUnitList } from "./unitUtils.js";
import "../../styles/workspace.css";

export function Unit() {
  const navigate = useNavigate();
  const location = useLocation();

  const [authorized, setAuthorized] = useState(false);
  const [units, setUnits] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [toast, setToast] = useState({ type: "success", message: "" });

  const [formModal, setFormModal] = useState({
    isOpen: false,
    mode: "add",
    unitId: null,
  });

  const [viewUnit, setViewUnit] = useState(null);
  const [actionError, setActionError] = useState("");
  const [deleteUnitTarget, setDeleteUnitTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Show toast if redirected from standalone Add/Edit route
  useEffect(() => {
    if (location.state?.toast) {
      setToast(location.state.toast);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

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

  const loadUnits = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.Units}`, {
        method: "GET",
        headers: getAuthHeaders(),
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
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadUnits, navigate]);

  async function viewUnitDetails(unit) {
    setActionError("");
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Units}${encodeURIComponent(unit.id)}/`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setToast({
          type: "error",
          message: apiErr.message || `Unable to load unit details (${response.status}).`,
        });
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
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Units}${encodeURIComponent(unit.id)}/`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to delete unit (${response.status}).`);
        return;
      }

      setUnits((current) => current.filter((record) => record.id !== unit.id));
      setDeleteUnitTarget(null);
      setToast({ type: "success", message: "Unit deleted successfully." });
    } catch {
      setActionError("Unable to connect to the units service. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  function exportUnits() {
    downloadCsv(
      "calderys-units.csv",
      ["Unit code", "Unit name", "Status"],
      filteredUnits.map((unit) => [unit.unit_code, unit.unit_name, unit.status])
    );
  }

  function closeFormModal() {
    setFormModal({ isOpen: false, mode: "add", unitId: null });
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
          <button
            className="force-logout-confirm project-form-submit"
            type="button"
            onClick={() => setFormModal({ isOpen: true, mode: "add", unitId: null })}
          >
            + Add unit
          </button>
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
                          onEdit={() => setFormModal({ isOpen: true, mode: "edit", unitId: unit.id })}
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
            style={{ maxWidth: "680px", width: "92%", maxHeight: "90vh", overflowY: "auto" }}
          >
            {formModal.mode === "add" ? (
              <UnitAdd
                isModal
                onClose={closeFormModal}
                onSuccess={(message) => {
                  closeFormModal();
                  void loadUnits();
                  setToast({ type: "success", message });
                }}
              />
            ) : (
              <UnitEdit
                isModal
                unitId={formModal.unitId}
                onClose={closeFormModal}
                onSuccess={(message) => {
                  closeFormModal();
                  void loadUnits();
                  setToast({ type: "success", message });
                }}
              />
            )}
          </div>
        </div>
      )}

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