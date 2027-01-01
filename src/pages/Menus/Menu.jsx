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
import { MenuAdd } from "./MenuAdd.jsx";
import { MenuEdit } from "./MenuEdit.jsx";
import { normalizeMenu, parseMenuList } from "./menuUtils.js";
import "../../styles/workspace.css";

export function Menu() {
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
    menuId: null,
  });

  const [viewRecord, setViewRecord] = useState(null);
  const [isViewingRecord, setIsViewingRecord] = useState(false);
  const [deleteRecordTarget, setDeleteRecordTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (location.state?.toast) {
      setToast(location.state.toast);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

  const getSearchValues = useCallback(
    (rec) => [
      rec.menu_name,
      rec.menu_code,
      rec.menu_order_no,
      rec.icon,
      rec.parent_name,
      rec.parent_id,
      rec.status_label,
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
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Menus || "/api/auth/menus/"}`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setLoadError(apiErr.message || `Unable to load menus (${response.status}).`);
        return false;
      }

      let responseData;
      try {
        responseData = await response.json();
      } catch {
        setLoadError("The menu API returned invalid JSON.");
        return false;
      }

      const result = parseMenuList(responseData);
      if (result.error) {
        setLoadError(result.error);
        return false;
      }

      setRecords(result.records);
      return true;
    } catch {
      setLoadError("Unable to connect to the menu service. Please try again.");
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Menus | Calderys";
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
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadRecords]);

  async function viewRecordDetails(record) {
    setActionError("");
    setIsViewingRecord(true);
    setViewRecord(record);

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Menus || "/api/auth/menus/"}${encodeURIComponent(record.id)}/`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to load menu details (${response.status}).`);
        return;
      }

      const responseData = await response.json();
      const normalized = normalizeMenu(responseData?.data ?? responseData);
      if (normalized) setViewRecord(normalized);
    } catch {
      setActionError("Unable to load menu details. Please try again.");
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
        `${API_BASE_URL}${apiPaths.Menus || "/api/auth/menus/"}${encodeURIComponent(target.id)}/`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to delete menu (${response.status}).`);
        return;
      }

      setRecords((current) => current.filter((item) => item.id !== target.id));
      setDeleteRecordTarget(null);
      setToast({ type: "success", message: "Menu deleted successfully." });
    } catch {
      setActionError("Unable to delete menu. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  function exportRecords() {
    downloadCsv(
      "calderys-menus.csv",
      ["Menu Name", "Menu Code", "Order No", "Icon", "Parent ID", "Status"],
      filteredRecords.map((record) => [
        record.menu_name,
        record.menu_code,
        record.menu_order_no,
        record.icon,
        record.parent_name || record.parent_id,
        record.status_label,
      ])
    );
  }

  function closeFormModal() {
    setFormModal({ isOpen: false, mode: "add", menuId: null });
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
          <strong>Menus</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow">
              <span className="eyebrow-dot" /> MASTER DATA WORKSPACE
            </div>
            <h1>Menus</h1>
            <p className="welcome-copy">Manage navigation menus and hierarchy.</p>
          </div>
          <button
            className="force-logout-confirm project-form-submit"
            type="button"
            onClick={() => setFormModal({ isOpen: true, mode: "add", menuId: null })}
          >
            + Add menu
          </button>
        </section>

        <section className="records-card project-list-card" aria-labelledby="menu-list-title">
          <div className="section-heading project-list-heading">
            <div>
              <h2 id="menu-list-title">All menus</h2>
              <p>{records.length} menus</p>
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
                {isLoading ? "Loading..." : "Retry loading menus"}
              </button>
            </>
          )}

          <TableToolbar
            searchValue={query}
            onSearchChange={setQuery}
            searchPlaceholder="Search menus..."
            onExport={exportRecords}
            exportDisabled={!filteredRecords.length}
          />

          {isLoading && records.length > 0 && (
            <div className="unit-refresh-status" role="status" aria-live="polite">
              <span className="auth-spinner" />
              Refreshing menus...
            </div>
          )}

          <div className="project-table-scroller" role="region" aria-label="Menus table">
            <table className="project-table">
              <thead>
                <tr>
                  <th scope="col">Menu Name</th>
                  <th scope="col">Menu Code</th>
                  <th scope="col">Order No</th>
                  <th scope="col">Icon</th>
                  <th scope="col">Parent</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleRecords.length ? (
                  visibleRecords.map((record) => (
                    <tr key={record.id}>
                      <td className="project-name-cell">{record.menu_name || "—"}</td>
                      <td>{record.menu_code || "—"}</td>
                      <td>{record.menu_order_no || "0"}</td>
                      <td>{record.icon || "—"}</td>
                      <td>
                        {record.parent_name ||
                          (record.parent_id === "0" ? "Root Menu" : record.parent_id)}
                      </td>
                      <td>
                        <StatusBadge status={record.status_label} />
                      </td>
                      <td>
                        <TableRowActions
                          label={record.menu_name || record.id}
                          onView={() => void viewRecordDetails(record)}
                          onEdit={() =>
                            setFormModal({ isOpen: true, mode: "edit", menuId: record.id })
                          }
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
                    <td className="project-table-empty" colSpan={7}>
                      {isLoading ? (
                        <span className="unit-table-loading" role="status" aria-live="polite">
                          <span className="auth-spinner" />
                          Loading menus...
                        </span>
                      ) : loadError ? (
                        "Menus could not be loaded."
                      ) : records.length ? (
                        "No menus match your search."
                      ) : (
                        "No menus yet. Add the first record above."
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
            itemLabel="menus"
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
            style={{
              maxWidth: "680px",
              width: "92%",
              overflow: "visible",
            }}
          >
            {formModal.mode === "add" ? (
              <MenuAdd
                isModal
                onClose={closeFormModal}
                onSuccess={(message) => {
                  closeFormModal();
                  void loadRecords();
                  setToast({ type: "success", message });
                }}
              />
            ) : (
              <MenuEdit
                isModal
                menuId={formModal.menuId}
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
            aria-labelledby="menu-view-title"
          >
            <span className="force-logout-eyebrow">MENU DETAILS</span>
            <h2 id="menu-view-title">{viewRecord.menu_name || "—"}</h2>
            {isViewingRecord && (
              <div className="unit-refresh-status" role="status" aria-live="polite">
                <span className="auth-spinner" />
                Loading details...
              </div>
            )}
            {actionError && <StatusMessage type="error" message={actionError} />}

            <dl className="unit-details-list">
              <div>
                <dt>Menu Name</dt>
                <dd>{viewRecord.menu_name || "—"}</dd>
              </div>
              <div>
                <dt>Menu Code</dt>
                <dd>{viewRecord.menu_code || "—"}</dd>
              </div>
              <div>
                <dt>Menu Order No</dt>
                <dd>{viewRecord.menu_order_no || "0"}</dd>
              </div>
              <div>
                <dt>Icon</dt>
                <dd>{viewRecord.icon || "—"}</dd>
              </div>
              <div>
                <dt>Parent</dt>
                <dd>
                  {viewRecord.parent_name ||
                    (viewRecord.parent_id === "0" ? "Root Menu" : viewRecord.parent_id)}
                </dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>
                  <StatusBadge status={viewRecord.status_label} />
                </dd>
              </div>
            </dl>
            <div className="force-logout-actions">
              <button
                className="force-logout-cancel"
                type="button"
                onClick={() => setViewRecord(null)}
              >
                Close
              </button>
            </div>
          </section>
        </div>
      )}

      <ConfirmDeleteModal
        isOpen={Boolean(deleteRecordTarget)}
        title="Delete menu?"
        itemName={deleteRecordTarget?.menu_name}
        error={actionError}
        isDeleting={isDeleting}
        confirmLabel="Delete menu"
        onCancel={() => setDeleteRecordTarget(null)}
        onConfirm={() => void confirmDeleteRecord()}
      />

      <DashboardFooter />
    </div>
  );
}

export default Menu;