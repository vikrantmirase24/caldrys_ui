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

const CONTROLLED_BY_SUFFIX = "/BOM/02";

function formatControlledBy(projectCode) {
  const code = String(projectCode ?? "").trim();
  return code ? `${code}${CONTROLLED_BY_SUFFIX}` : "";
}

function extractNextProjectCode(data) {
  if (typeof data === "string") return data.trim();
  if (!data || typeof data !== "object") return "";
  const candidate =
    data.project_code ??
    data.next_project_code ??
    data.code ??
    data.data?.project_code ??
    data.data?.next_project_code ??
    data.data?.code ??
    (typeof data.data === "string" ? data.data : "");
  return candidate !== undefined && candidate !== null ? String(candidate).trim() : "";
}

const initialFormValues = {
  project_code: "",
  project_name: "",
  customer: "",
  end_user: "",
  controlled_by: "",
  description: "",
  location: "",
  status: "Active",
};

const projectFields = [
  { name: "project_code", label: "Project code", placeholder: "e.g. 001", required: true },
  { name: "project_name", label: "Project name", placeholder: "e.g. Enter project name", required: true },
  { name: "customer", label: "Customer", placeholder: "e.g. Enter customer name", required: true },
  { name: "end_user", label: "End user", placeholder: "e.g. Enter end user name", required: true },
  { name: "controlled_by", label: "Controlled by", placeholder: "e.g. 014/BOM/02", required: false },
  { name: "location", label: "Location", placeholder: "e.g. Enter location", required: true },
];

function normalizeProject(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = raw.id ?? raw.project_id ?? raw.uuid;
  if (id === undefined || id === null) return null;
  return {
    id: String(id),
    project_code: String(raw.project_code ?? ""),
    project_name: String(raw.project_name ?? ""),
    customer: String(raw.customer ?? ""),
    end_user: String(raw.end_user ?? ""),
    controlled_by: String(raw.controlled_by ?? ""),
    description: String(raw.description ?? ""),
    location: String(raw.location ?? ""),
    status: raw.status === "Inactive" || raw.is_active === false ? "Inactive" : "Active",
  };
}

function parseProjectList(data) {
  const list = Array.isArray(data)
    ? data
    : Array.isArray(data?.results)
      ? data.results
      : Array.isArray(data?.data)
        ? data.data
        : null;

  if (!list) return { projects: [], error: "Invalid project list format received from server." };
  return { projects: list.map(normalizeProject).filter(Boolean), error: "" };
}

export function Project() {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [authorized, setAuthorized] = useState(false);
  const [projects, setProjects] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [storageError, setStorageError] = useState("");
  const [formValues, setFormValues] = useState(initialFormValues);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [formPathname, setFormPathname] = useState(pathname);
  const [toast, setToast] = useState({ type: "success", message: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState(null);
  const [viewProject, setViewProject] = useState(null);
  const [deleteProjectTarget, setDeleteProjectTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionError, setActionError] = useState("");

  if (formPathname !== pathname) {
    setFormPathname(pathname);
    setFormValues(initialFormValues);
    setFormError("");
    setFieldErrors({});
    setEditingProjectId(null);
    setToast({ type: "success", message: "" });
  }

  // Common Search & Pagination Hook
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

  const loadNextProjectCode = useCallback(async () => {
    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.NextProjectCode}`, {
        method: "GET",
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        cache: "no-store",
      });
      if (!response.ok) return "";

      const responseBody = await response.text();
      let responseData = responseBody;
      try {
        responseData = JSON.parse(responseBody);
      } catch {
        // Plain-text response
      }

      const nextCode = extractNextProjectCode(responseData);
      if (nextCode) {
        setFormValues((current) => ({
          ...current,
          project_code: nextCode,
          controlled_by: formatControlledBy(nextCode),
        }));
      }
      return nextCode;
    } catch {
      return "";
    }
  }, []);

  const loadProjects = useCallback(async () => {
    setIsLoading(true);
    setStorageError("");
    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.Projects}`, {
        method: "GET",
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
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
      void loadNextProjectCode();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadProjects, loadNextProjectCode]);

  function resetForm({ fetchNextCode = true } = {}) {
    setFormValues(initialFormValues);
    setFormError("");
    setFieldErrors({});
    setEditingProjectId(null);
    if (fetchNextCode) {
      void loadNextProjectCode();
    }
  }

  function updateField(name, value) {
    setFormValues((current) => {
      const next = { ...current, [name]: value };
      if (name === "project_code") {
        // Keep /BOM/02 constant and update only the leading project code
        next.controlled_by = formatControlledBy(value);
      }
      return next;
    });
    setFieldErrors((current) => {
      if (!(name in current) && !(name === "project_code" && "controlled_by" in current)) {
        return current;
      }
      const next = { ...current };
      delete next[name];
      if (name === "project_code") delete next.controlled_by;
      return next;
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});
    setActionError("");
    setIsSubmitting(true);

    const trimmedProjectCode = formValues.project_code.trim();
    const projectPayload = {
      project_code: trimmedProjectCode,
      project_name: formValues.project_name.trim(),
      customer: formValues.customer.trim(),
      end_user: formValues.end_user.trim(),
      controlled_by: formatControlledBy(trimmedProjectCode),
      description: formValues.description.trim(),
      location: formValues.location.trim(),
      status: formValues.status,
    };

    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Projects}${editingProjectId ? `${encodeURIComponent(editingProjectId)}/` : ""}`,
        {
          method: editingProjectId ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          },
          body: JSON.stringify(projectPayload),
        }
      );

      if (!response.ok) {
        const apiError = parseApiError(await response.text());
        setFieldErrors(apiError.fieldErrors);
        setFormError(
          apiError.message || `Unable to ${editingProjectId ? "update" : "create"} project (${response.status}).`
        );
        return;
      }

      const wasEditing = Boolean(editingProjectId);
      resetForm({ fetchNextCode: true });
      await loadProjects();
      setToast({
        type: "success",
        message: `Project ${wasEditing ? "updated" : "added"} successfully.`,
      });
    } catch {
      setFormError("Unable to connect to the project service. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function editProject(project) {
    setFormValues({
      project_code: project.project_code,
      project_name: project.project_name,
      customer: project.customer,
      end_user: project.end_user,
      controlled_by: project.controlled_by || formatControlledBy(project.project_code),
      description: project.description,
      location: project.location,
      status: project.status,
    });
    setEditingProjectId(project.id);
    setFormError("");
    setFieldErrors({});
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function viewProjectDetails(project) {
    setActionError("");
    try {
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Projects}${encodeURIComponent(project.id)}/`,
        {
          method: "GET",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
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
      const accessToken = getAccessToken();
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Projects}${encodeURIComponent(target.id)}/`,
        {
          method: "DELETE",
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        }
      );
      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setActionError(apiErr.message || `Unable to delete project (${response.status}).`);
        return;
      }

      setProjects((current) => current.filter((project) => project.id !== target.id));
      if (editingProjectId === target.id) resetForm({ fetchNextCode: true });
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
      {/* Common Right-Side Toast */}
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
        </section>

        {/* Add / Edit Form */}
        <section className="records-card project-add-card" aria-labelledby="project-details-heading">
          <div className="section-heading">
            <div>
              <h2 id="project-details-heading">
                {editingProjectId ? "Edit project" : "Add project"}
              </h2>
              <p>Fields marked with * are required.</p>
            </div>
          </div>

          <form className="project-page-form" onSubmit={handleSubmit}>
            <div className="project-form-grid">
              {projectFields.map((field) => (
                <label className="project-form-field" key={field.name}>
                  <span>{field.label}{field.required && <strong aria-hidden="true"> *</strong>}</span>
                  <input
                    autoComplete="off"
                    maxLength={field.name === "project_code" ? 30 : 160}
                    required={field.required}
                    readOnly={field.name === "controlled_by"}
                    aria-invalid={Boolean(fieldErrors[field.name])}
                    aria-describedby={fieldErrors[field.name] ? `${field.name}-error` : undefined}
                    value={formValues[field.name]}
                    onChange={(event) => updateField(field.name, event.target.value)}
                    placeholder={field.placeholder}
                  />
                  <FieldError field={field.name} errors={fieldErrors} />
                </label>
              ))}

              <label className="project-form-field project-form-description">
                <span>Description</span>
                <textarea
                  maxLength={1000}
                  rows={4}
                  aria-invalid={Boolean(fieldErrors.description)}
                  aria-describedby={fieldErrors.description ? "description-error" : undefined}
                  value={formValues.description}
                  onChange={(event) => updateField("description", event.target.value)}
                  placeholder="Describe the project scope or material planning needs"
                />
                <FieldError field="description" errors={fieldErrors} />
              </label>

              <label className="project-form-field">
                <span>Status<strong aria-hidden="true"> *</strong></span>
                <select
                  required
                  aria-invalid={Boolean(fieldErrors.status)}
                  aria-describedby={fieldErrors.status ? "status-error" : undefined}
                  value={formValues.status}
                  onChange={(event) => updateField("status", event.target.value)}
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
                <FieldError field="status" errors={fieldErrors} />
              </label>
            </div>

            {formError && <StatusMessage type="error" message={formError} />}
            <FieldErrorSummary
              errors={fieldErrors}
              labels={Object.fromEntries([
                ...projectFields.map((field) => [field.name, field.label]),
                ["description", "Description"],
                ["status", "Status"],
              ])}
            />

            <div className="project-form-actions">
              <button
                className="project-form-cancel"
                type="button"
                onClick={() => resetForm({ fetchNextCode: true })}
                disabled={isSubmitting}
              >
                {editingProjectId ? "Cancel edit" : "Reset"}
              </button>
              <button className="force-logout-confirm project-form-submit" type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Saving..." : editingProjectId ? "Save changes" : "Add project"}
              </button>
            </div>
          </form>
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

          {/* Common Search + Export Toolbar */}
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
                          onEdit={() => editProject(project)}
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

          {/* Common Pagination Footer */}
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