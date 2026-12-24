import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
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
  buildGeometryPayload,
  fieldLabels,
  GeometryFormFields,
  initialFormValues,
} from "./geometryUtils.jsx";
import "../../styles/workspace.css";

export function GeometryAdd({ isModal = false, onClose, onSuccess }) {
  const navigate = useNavigate();

  const [authorized, setAuthorized] = useState(false);
  const [formValues, setFormValues] = useState(initialFormValues);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isModal) {
      document.title = "Add Geometry | Calderys";
    }
    const updateAuthorization = () => setAuthorized(hasAuthSession());
    const unsubscribe = subscribeToAuthSession(updateAuthorization);
    updateAuthorization();
    return unsubscribe;
  }, [isModal]);

  useEffect(() => {
    if (!hasAuthSession()) navigate("/login", { replace: true });
  }, [navigate]);

  function setField(key, value) {
    setFormValues((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function handleCancel() {
    if (isModal) {
      onClose?.();
    } else {
      navigate("/Geometry/View");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.Geometries}`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(buildGeometryPayload(formValues)),
      });

      if (!response.ok) {
        const apiError = parseApiError(await response.text());
        setFieldErrors(apiError.fieldErrors);
        setFormError(apiError.message || `Unable to create geometry (${response.status}).`);
        return;
      }

      if (isModal) {
        onSuccess?.("Geometry added successfully.");
      } else {
        navigate("/Geometry/View", {
          state: { toast: { type: "success", message: "Geometry added successfully." } },
        });
      }
    } catch {
      setFormError("Unable to connect to the geometry service. Please try again.");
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
    <section className="records-card project-add-card" aria-labelledby="geometry-form-title">
      <div className="section-heading">
        <div>
          <h2 id="geometry-form-title">Add geometry</h2>
          <p>Fields marked with * are required.</p>
        </div>
      </div>

      <form className="project-page-form" onSubmit={handleSubmit}>
        <div
          className="project-form-grid master-data-form-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: "16px",
          }}
        >
          <label className="project-form-field" style={{ width: "100%" }}>
            <span>Geometry name<strong aria-hidden="true"> *</strong></span>
            <input
              type="text"
              style={{ width: "100%" }}
              autoComplete="off"
              required
              aria-invalid={Boolean(fieldErrors.geometry_name)}
              aria-describedby={fieldErrors.geometry_name ? "geometry_name-error" : undefined}
              value={formValues.geometry_name}
              onChange={(event) => setField("geometry_name", event.target.value)}
              placeholder="e.g. Arch brick formula"
            />
            <FieldError field="geometry_name" errors={fieldErrors} />
          </label>

          <label className="project-form-field" style={{ width: "100%" }}>
            <span>Used for<strong aria-hidden="true"> *</strong></span>
            <select
              style={{ width: "100%" }}
              required
              aria-invalid={Boolean(fieldErrors.used_for)}
              aria-describedby={fieldErrors.used_for ? "used_for-error" : undefined}
              value={formValues.used_for}
              onChange={(event) => setField("used_for", event.target.value)}
            >
              <option value="Calculation">Calculation</option>
              <option value="Material">Material</option>
            </select>
            <FieldError field="used_for" errors={fieldErrors} />
          </label>

          <label className="project-form-field" style={{ gridColumn: "1 / -1", width: "100%" }}>
            <span>Status<strong aria-hidden="true"> *</strong></span>
            <select
              style={{ width: "100%" }}
              required
              aria-invalid={Boolean(fieldErrors.status)}
              aria-describedby={fieldErrors.status ? "status-error" : undefined}
              value={formValues.status}
              onChange={(event) => setField("status", event.target.value)}
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
            <FieldError field="status" errors={fieldErrors} />
          </label>

          <label className="project-form-field" style={{ gridColumn: "1 / -1", width: "100%" }}>
            <span>Description</span>
            <textarea
              rows={3}
              style={{ width: "100%" }}
              aria-invalid={Boolean(fieldErrors.description)}
              aria-describedby={fieldErrors.description ? "description-error" : undefined}
              value={formValues.description}
              onChange={(event) => setField("description", event.target.value)}
              placeholder="Describe this geometry"
            />
            <FieldError field="description" errors={fieldErrors} />
          </label>

          <GeometryFormFields
            values={formValues}
            setField={setField}
            fieldErrors={fieldErrors}
          />
        </div>

        {formError && <StatusMessage type="error" message={formError} />}
        <FieldErrorSummary errors={fieldErrors} labels={fieldLabels} />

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
            {isSubmitting ? "Saving..." : "Add geometry"}
          </button>
        </div>
      </form>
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
          <span style={{ cursor: "pointer" }} onClick={() => navigate("/Geometry/View")}>
            Geometry
          </span>
          <span className="breadcrumb-slash">/</span>
          <strong>Add</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> MASTER DATA WORKSPACE</div>
            <h1>Add Geometry</h1>
            <p className="welcome-copy">Create a new geometry with dimensions and formulas.</p>
          </div>
          <button className="project-form-cancel" type="button" onClick={handleCancel}>
            Back to geometries
          </button>
        </section>

        {formContent}
      </main>

      <DashboardFooter />
    </div>
  );
}

export default GeometryAdd;