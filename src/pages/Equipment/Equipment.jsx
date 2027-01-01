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
import { EquipmentAdd } from "./EquipmentAdd.jsx";
import { EquipmentEdit } from "./EquipmentEdit.jsx";
import { EquipmentSectionsModal } from "./EquipmentSectionsModal.jsx";
import { normalizeEquipment, parseEquipmentList } from "./equipmentUtils.js";
import "../../styles/workspace.css";

function resolveImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  if (/^(https?:|blob:|data:)/i.test(trimmed)) return trimmed;

  let origin = String(API_BASE_URL || "").replace(/\/+$/, "");
  try {
    origin = new URL(API_BASE_URL).origin;
  } catch {
    // keep stripped base
  }
  const path = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${origin}${path}`;
}

export function Equipment() {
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
    equipmentId: null,
  });

  const [viewRecord, setViewRecord] = useState(null);
  const [isViewingRecord, setIsViewingRecord] = useState(false);
  const [previewImage, setPreviewImage] = useState(null);
  const [deleteRecordTarget, setDeleteRecordTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [activeSectionEquipment, setActiveSectionEquipment] = useState(null);

  useEffect(() => {
    if (location.state?.toast) {
      setToast(location.state.toast);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

  const getSearchValues = useCallback(
    (rec) => [
      rec.project_name,
      rec.project,
      rec.equipment_code,
      rec.equipment_name,
      rec.description,
      rec.status,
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
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.Equipment}`, {
        method: "GET",
        headers: getAuthHeaders(),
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
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadRecords]);

  async function viewRecordDetails(record) {
    setActionError("");
    setIsViewingRecord(true);
    setViewRecord(record);

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Equipment}${encodeURIComponent(record.id)}/`,
        {
          method: "GET",
          headers: getAuthHeaders(),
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
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Equipment}${encodeURIComponent(target.id)}/`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to delete equipment (${response.status}).`);
        return;
      }

      setRecords((current) => current.filter((item) => item.id !== target.id));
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
      ["Project", "Equipment code", "Equipment name", "Description", "Status"],
      filteredRecords.map((record) => [
        record.project_name || record.project || "",
        record.equipment_code,
        record.equipment_name,
        record.description,
        record.status,
      ])
    );
  }

  function closeFormModal() {
    setFormModal({ isOpen: false, mode: "add", equipmentId: null });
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
            <div className="eyebrow">
              <span className="eyebrow-dot" /> MASTER DATA WORKSPACE
            </div>
            <h1>Equipment</h1>
            <p className="welcome-copy">Manage equipment and its status.</p>
          </div>
          <button
            className="force-logout-confirm project-form-submit"
            type="button"
            onClick={() => setFormModal({ isOpen: true, mode: "add", equipmentId: null })}
          >
            + Add equipment
          </button>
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
                  <th scope="col">Project</th>
                  <th scope="col">Equipment code</th>
                  <th scope="col">Equipment name</th>
                  <th scope="col">Description</th>
                  <th scope="col">Status</th>
                  <th scope="col">Image</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleRecords.length ? (
                  visibleRecords.map((record) => {
                    const numericId = Number(record.id);
                    const hasValidParentId = Number.isSafeInteger(numericId) && numericId > 0;
                    const imageUrl = resolveImageUrl(record.equipment_image);
                    return (
                      <tr key={record.id}>
                        <td>{record.project_name || record.project || "—"}</td>
                        <td>{record.equipment_code || "—"}</td>
                        <td className="project-name-cell">{record.equipment_name || "—"}</td>
                        <td>{record.description || "—"}</td>
                        <td>
                          <StatusBadge status={record.status} />
                        </td>
                        <td>
                          {imageUrl ? (
                            <img
                              src={imageUrl}
                              alt={record.equipment_name || "Equipment"}
                              style={{
                                width: "42px",
                                height: "42px",
                                borderRadius: "6px",
                                objectFit: "cover",
                                border: "1px solid #e2e8f0",
                                display: "block",
                                background: "#f8fafc",
                                cursor: "pointer",
                              }}
                              onClick={() =>
                                setPreviewImage({
                                  url: imageUrl,
                                  alt: record.equipment_name || "Equipment image",
                                })
                              }
                              onError={(e) => {
                                e.currentTarget.style.display = "none";
                              }}
                            />
                          ) : (
                            "—"
                          )}
                        </td>
                        <td>
                          <TableRowActions
                            label={record.equipment_name || record.id}
                            onView={() => void viewRecordDetails(record)}
                            onEdit={() =>
                              setFormModal({ isOpen: true, mode: "edit", equipmentId: record.id })
                            }
                            onDelete={() => {
                              setActionError("");
                              setDeleteRecordTarget(record);
                            }}
                            extraButton={
                              <button
                                className="master-data-related-button"
                                type="button"
                                disabled={!hasValidParentId}
                                aria-label={`Manage sections for ${record.equipment_name || record.equipment_code || record.id
                                  }`}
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
                    <td className="project-table-empty" colSpan={7}>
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
              <EquipmentAdd
                isModal
                onClose={closeFormModal}
                onSuccess={(message) => {
                  closeFormModal();
                  void loadRecords();
                  setToast({ type: "success", message });
                }}
              />
            ) : (
              <EquipmentEdit
                isModal
                equipmentId={formModal.equipmentId}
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

      {/* Image Only Preview Modal */}
      {previewImage && (
        <div
          className="force-logout-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPreviewImage(null);
          }}
        >
          <section
            className="force-logout-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Equipment image preview"
            style={{
              maxWidth: "760px",
              width: "92%",
              padding: "16px",
              textAlign: "center",
            }}
          >
            <img
              src={previewImage.url}
              alt={previewImage.alt}
              // style={{
              //   maxWidth: "100%",
              //   maxHeight: "65vh",
              //   borderRadius: "10px",
              //   objectFit: "contain",
              //   background: "#f8fafc",
              //   display: "block",
              //   margin: "0 auto",
              // }}
              style={{
                width: "100%",
                height: "65vh",      
                maxHeight: "75vh",
                borderRadius: "10px",
                objectFit: "contain", 
                background: "#f8fafc",
                display: "block",
                margin: "0 auto",
              }}
            />
            <div className="force-logout-actions" style={{ marginTop: "14px" }}>
              <button
                className="force-logout-cancel"
                type="button"
                onClick={() => setPreviewImage(null)}
              >
                Close
              </button>
            </div>
          </section>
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

            {viewRecord.equipment_image ? (
              <div style={{ marginTop: "14px", marginBottom: "6px", textAlign: "center" }}>
                <img
                  src={resolveImageUrl(viewRecord.equipment_image)}
                  alt={viewRecord.equipment_name || "Equipment"}
                  style={{
                    maxWidth: "100%",
                    maxHeight: "220px",
                    borderRadius: "10px",
                    objectFit: "contain",
                    border: "1px solid #e2e8f0",
                    background: "#f8fafc",
                    cursor: "pointer",
                  }}
                  onClick={() =>
                    setPreviewImage({
                      url: resolveImageUrl(viewRecord.equipment_image),
                      alt: viewRecord.equipment_name || "Equipment image",
                    })
                  }
                />
              </div>
            ) : (
              <div
                style={{
                  marginTop: "14px",
                  marginBottom: "6px",
                  padding: "14px",
                  borderRadius: "10px",
                  border: "1px dashed #cbd5e1",
                  background: "#f8fafc",
                  color: "#64748b",
                  fontSize: "12px",
                  textAlign: "center",
                }}
              >
                No image uploaded
              </div>
            )}

            <dl className="unit-details-list">
              <div>
                <dt>Project</dt>
                <dd>{viewRecord.project_name || viewRecord.project || "—"}</dd>
              </div>
              <div>
                <dt>Equipment code</dt>
                <dd>{viewRecord.equipment_code || "—"}</dd>
              </div>
              <div>
                <dt>Equipment name</dt>
                <dd>{viewRecord.equipment_name || "—"}</dd>
              </div>
              <div>
                <dt>Description</dt>
                <dd>{viewRecord.description || "—"}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>
                  <StatusBadge status={viewRecord.status} />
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