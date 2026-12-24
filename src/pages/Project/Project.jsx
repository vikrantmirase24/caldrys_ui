import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ProjectAdd } from "./ProjectAdd.jsx";
import { ProjectEdit } from "./ProjectEdit.jsx";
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
import { normalizeProject, parseProjectList } from "./projectUtils.js";
import "../../styles/workspace.css";

export function Project() {
  const navigate = useNavigate();
  const location = useLocation();

  const [authorized, setAuthorized] = useState(false);
  const [projects, setProjects] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [storageError, setStorageError] = useState("");
  const [toast, setToast] = useState({ type: "success", message: "" });
  const [viewProject, setViewProject] = useState(null);
  const [deleteProjectTarget, setDeleteProjectTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionError, setActionError] = useState("");

  const [formModal, setFormModal] = useState({
  isOpen: false,
  mode: "add", // "add" | "edit"
  projectId: null,
});

  // Show toast if redirected from Add / Edit page
  useEffect(() => {
    if (location.state?.toast) {
      setToast(location.state.toast);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

  const getSearchValues = useCallback(
    (p) => [
      p.project_code,
      p.project_name,
      p.customer,
      p.end_user,
      p.controlled_by,
      p.description,
      p.location,
      p.status,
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
    filteredRecords: filteredProjects,
    visibleRecords: visibleProjects,
  } = useTableData(projects, getSearchValues, 50);

  const loadProjects = useCallback(async () => {
    setIsLoading(true);
    setStorageError("");
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.Projects}`, {
        method: "GET",
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setStorageError(apiErr.message || `Unable to load projects (${response.status}).`);
        return false;
      }

      let responseData;
      try {
        responseData = await response.json();
      } catch {
        setStorageError("The projects API returned invalid JSON.");
        return false;
      }
      const result = parseProjectList(responseData);
      if (result.error) {
        setStorageError(result.error);
        return false;
      }
      setProjects(result.projects);
      return true;
    } catch {
      setStorageError("Unable to connect to the projects service. Please try again.");
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Projects | Calderys";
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
      void loadProjects();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadProjects]);

  async function viewProjectDetails(project) {
    setActionError("");
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Projects}${encodeURIComponent(project.id)}/`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );
      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setToast({ type: "error", message: apiErr.message || "Unable to load project details." });
        return;
      }

      const responseData = await response.json();
      const record = normalizeProject(responseData?.data ?? responseData);
      if (record) setViewProject(record);
    } catch {
      setToast({ type: "error", message: "Unable to load project details. Please try again." });
    }
  }

  async function confirmDeleteProject() {
    if (!deleteProjectTarget || isDeleting) return;
    const target = deleteProjectTarget;
    setActionError("");
    setIsDeleting(true);
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Projects}${encodeURIComponent(target.id)}/`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );
      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to delete project (${response.status}).`);
        return;
      }

      setProjects((current) => current.filter((project) => project.id !== target.id));
      setDeleteProjectTarget(null);
      setToast({ type: "success", message: "Project deleted successfully." });
    } catch {
      setActionError("Unable to delete project. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  function exportProjects() {
    downloadCsv(
      "calderys-projects.csv",
      ["Project code", "Project name", "Customer", "End user", "Controlled by", "Description", "Location", "Status"],
      filteredProjects.map((project) => [
        project.project_code,
        project.project_name,
        project.customer,
        project.end_user,
        project.controlled_by,
        project.description,
        project.location,
        project.status,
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
          <strong>Projects</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> PROJECT WORKSPACE</div>
            <h1>Projects</h1>
            <p className="welcome-copy">View project names and their site locations.</p>
          </div>
          <button
            className="force-logout-confirm project-form-submit"
            type="button"
            onClick={() => setFormModal({ isOpen: true, mode: "add", projectId: null })}
          >
            + Add project
          </button>
        </section>

        {/* Projects List Card */}
        <section className="records-card project-list-card" aria-labelledby="project-list-title">
          <div className="section-heading project-list-heading">
            <div>
              <h2 id="project-list-title">All projects</h2>
              <p>{projects.length} {projects.length === 1 ? "project" : "projects"}</p>
            </div>
          </div>

          {storageError && (
            <>
              <StatusMessage type="error" message={storageError} />
              <button
                className="secondary-button"
                type="button"
                onClick={() => void loadProjects()}
                disabled={isLoading}
              >
                {isLoading ? "Loading..." : "Retry loading projects"}
              </button>
            </>
          )}

          <TableToolbar
            searchValue={query}
            onSearchChange={setQuery}
            searchPlaceholder="Search projects..."
            onExport={exportProjects}
            exportDisabled={!filteredProjects.length}
          />

          {isLoading && projects.length > 0 && (
            <div className="unit-refresh-status" role="status" aria-live="polite">
              <span className="auth-spinner" />
              Refreshing projects...
            </div>
          )}

          <div className="project-table-scroller" role="region" aria-label="Projects table">
            <table className="project-table">
              <thead>
                <tr>
                  <th scope="col">Project code</th>
                  <th scope="col">Project name</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Description</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleProjects.length ? (
                  visibleProjects.map((project) => (
                    <tr key={project.id}>
                      <td>{project.project_code || "—"}</td>
                      <td className="project-name-cell">{project.project_name}</td>
                      <td>{project.customer || "—"}</td>
                      <td>{project.description || "—"}</td>
                      <td>
                        <StatusBadge status={project.status} />
                      </td>
                      <td>
                        <TableRowActions
                          label={project.project_code || project.project_name}
                          onView={() => void viewProjectDetails(project)}
                          onEdit={() => setFormModal({ isOpen: true, mode: "edit", projectId: project.id })}
                          onDelete={() => {
                            setActionError("");
                            setDeleteProjectTarget(project);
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
                          Loading projects...
                        </span>
                      ) : storageError ? (
                        "Projects could not be loaded."
                      ) : projects.length ? (
                        "No projects match your search."
                      ) : (
                        "No projects yet. Add your first project to get started."
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <TablePagination
            totalItems={filteredProjects.length}
            pageSize={pageSize}
            currentPage={page}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="projects"
            pageSizeOptions={[5, 10, 20, 50]}
          />
        </section>
      </main>

      {/* View Details Modal */}
      {viewProject && (
        <div
          className="force-logout-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setViewProject(null);
          }}
        >
          <section
            className="force-logout-modal unit-details-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-view-title"
          >
            <span className="force-logout-eyebrow">PROJECT DETAILS</span>
            <h2 id="project-view-title">{viewProject.project_name}</h2>
            <dl className="unit-details-list">
              <div><dt>Project code</dt><dd>{viewProject.project_code}</dd></div>
              <div><dt>Project name</dt><dd>{viewProject.project_name}</dd></div>
              <div><dt>Customer</dt><dd>{viewProject.customer || "—"}</dd></div>
              <div><dt>End user</dt><dd>{viewProject.end_user || "—"}</dd></div>
              <div><dt>Controlled by</dt><dd>{viewProject.controlled_by || "—"}</dd></div>
              <div><dt>Description</dt><dd>{viewProject.description || "—"}</dd></div>
              <div><dt>Location</dt><dd>{viewProject.location}</dd></div>
              <div><dt>Status</dt><dd><StatusBadge status={viewProject.status} /></dd></div>
            </dl>
            <div className="force-logout-actions">
              <button className="force-logout-cancel" type="button" onClick={() => setViewProject(null)}>
                Close
              </button>
            </div>
          </section>
        </div>
      )}

{/* Add / Edit Page as Modal */}
{formModal.isOpen && (
  <div
    className="force-logout-overlay"
    onMouseDown={(event) => {
      if (event.target === event.currentTarget) {
        setFormModal({ isOpen: false, mode: "add", projectId: null });
      }
    }}
  >
    <div
      className="force-logout-modal project-form-modal"
      role="dialog"
      aria-modal="true"
      style={{ maxWidth: "780px", width: "92%", maxHeight: "90vh", overflowY: "auto" }}
    >
      {formModal.mode === "add" ? (
        <ProjectAdd
          isModal
          onClose={() => setFormModal({ isOpen: false, mode: "add", projectId: null })}
          onSuccess={(message) => {
            setFormModal({ isOpen: false, mode: "add", projectId: null });
            void loadProjects();
            setToast({ type: "success", message });
          }}
        />
      ) : (
        <ProjectEdit
          isModal
          projectId={formModal.projectId}
          onClose={() => setFormModal({ isOpen: false, mode: "add", projectId: null })}
          onSuccess={(message) => {
            setFormModal({ isOpen: false, mode: "add", projectId: null });
            void loadProjects();
            setToast({ type: "success", message });
          }}
        />
      )}
    </div>
  </div>
)}

      {/* Common Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(deleteProjectTarget)}
        title="Delete project?"
        itemName={deleteProjectTarget?.project_name}
        error={actionError}
        isDeleting={isDeleting}
        confirmLabel="Delete project"
        onCancel={() => setDeleteProjectTarget(null)}
        onConfirm={() => void confirmDeleteProject()}
      />

      <DashboardFooter />
    </div>
  );
}

export default Project;