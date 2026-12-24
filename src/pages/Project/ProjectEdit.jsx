import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { API_BASE_URL, apiPaths } from "../../services/apiservice.js";
import { DashboardFooter } from "../../components/DashboardFooter.jsx";
import { DashboardNavBar } from "../../components/DashboardNavBar.jsx";
import { StatusMessage } from "../../components/StatusMessage.jsx";
import { FieldError, FieldErrorSummary } from "../../components/FieldErrorSummary.jsx";
import { parseApiError } from "../../lib/apiError.js";
import {
  authenticatedFetch,
  getAuthHeaders,
  hasAuthSession,
  subscribeToAuthSession,
} from "../../lib/auth.js";
import {
  formatControlledBy,
  initialFormValues,
  normalizeProject,
  projectFields,
} from "./projectUtils.js";
import "../../styles/workspace.css";

export function ProjectEdit({ isModal = false, projectId = null, onClose, onSuccess }) {
  const { id: routeId } = useParams();
  const id = projectId ?? routeId;
  const navigate = useNavigate();

  const [authorized, setAuthorized] = useState(false);
  const [formValues, setFormValues] = useState(initialFormValues);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadProject = useCallback(async () => {
    if (!id) {
      setLoadError("Invalid project ID.");
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadError("");
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Projects}${encodeURIComponent(id)}/`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );
      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setLoadError(apiErr.message || `Unable to load project (${response.status}).`);
        return;
      }

      const responseData = await response.json();
      const record = normalizeProject(responseData?.data ?? responseData);
      if (!record) {
        setLoadError("Invalid project data received from server.");
        return;
      }

      setFormValues({
        project_code: record.project_code,
        project_name: record.project_name,
        customer: record.customer,
        end_user: record.end_user,
        controlled_by: record.controlled_by || formatControlledBy(record.project_code),
        description: record.description,
        location: record.location,
        status: record.status,
      });
    } catch {
      setLoadError("Unable to load project details. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!isModal) {
      document.title = "Edit Project | Calderys";
    }
    const updateAuthorization = () => setAuthorized(hasAuthSession());
    const unsubscribe = subscribeToAuthSession(updateAuthorization);
    updateAuthorization();
    return unsubscribe;
  }, [isModal]);

  useEffect(() => {
    if (!hasAuthSession()) navigate("/login", { replace: true });
  }, [navigate]);

  useEffect(() => {
    if (!hasAuthSession()) return;
    const timer = window.setTimeout(() => {
      void loadProject();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadProject]);

  function updateField(name, value) {
    setFormValues((current) => {
      const next = { ...current, [name]: value };
      if (name === "project_code") {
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

  function handleCancel() {
    if (isModal) {
      onClose?.();
    } else {
      navigate("/Project/View");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});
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
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Projects}${encodeURIComponent(id)}/`,
        {
          method: "PATCH",
          headers: getAuthHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(projectPayload),
        }
      );

      if (!response.ok) {
        const apiError = parseApiError(await response.text());
        setFieldErrors(apiError.fieldErrors);
        setFormError(apiError.message || `Unable to update project (${response.status}).`);
        return;
      }

      if (isModal) {
        onSuccess?.("Project updated successfully.");
      } else {
        navigate("/Project/View", {
          state: { toast: { type: "success", message: "Project updated successfully." } },
        });
      }
    } catch {
      setFormError("Unable to connect to the project service. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!authorized && !isModal) {
    return (
      <main className="auth-loading" aria-live="polite">
        <span className="auth-spinner" />
        <span>Checking your session...</span>
      </main>
    );
  }

  const formContent = (
    <section className="records-card project-add-card" aria-labelledby="project-details-heading">
      <div className="section-heading">
        <div>
          <h2 id="project-details-heading">Edit project</h2>
          <p>Fields marked with * are required.</p>
        </div>
      </div>

      {isLoading ? (
        <div className="unit-table-loading" role="status" aria-live="polite">
          <span className="auth-spinner" />
          Loading project details...
        </div>
      ) : loadError ? (
        <>
          <StatusMessage type="error" message={loadError} />
          <button className="secondary-button" type="button" onClick={() => void loadProject()}>
            Retry
          </button>
        </>
      ) : (
        <form className="project-page-form" onSubmit={handleSubmit}>
          <div className="project-form-grid">
            {projectFields.map((field) => (
              <label className="project-form-field" key={field.name}>
                <span>
                  {field.label}
                  {field.required && <strong aria-hidden="true"> *</strong>}
                </span>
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
              <span>
                Status<strong aria-hidden="true"> *</strong>
              </span>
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
              onClick={handleCancel}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button className="force-logout-confirm project-form-submit" type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : "Save changes"}
            </button>
          </div>
        </form>
      )}
    </section>
  );

  if (isModal) {
    return formContent;
  }

  return (
    <div className="app-shell">
      <DashboardNavBar />

      <main id="top" className="content-shell project-view">
        <div className="breadcrumb">
          <span>Workspace</span>
          <span className="breadcrumb-slash">/</span>
          <span style={{ cursor: "pointer" }} onClick={() => navigate("/Project/View")}>
            Projects
          </span>
          <span className="breadcrumb-slash">/</span>
          <strong>Edit</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow">
              <span className="eyebrow-dot" /> PROJECT WORKSPACE
            </div>
            <h1>Edit Project</h1>
            <p className="welcome-copy">Update project details.</p>
          </div>
          <button className="project-form-cancel" type="button" onClick={handleCancel}>
            Back to projects
          </button>
        </section>

        {formContent}
      </main>

      <DashboardFooter />
    </div>
  );
}

export default ProjectEdit;