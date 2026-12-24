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
import { initialFormValues, normalizeUnit } from "./unitUtils.js";
import "../../styles/workspace.css";

export function UnitEdit({ isModal = false, unitId = null, onClose, onSuccess }) {
  const { id: routeId } = useParams();
  const id = unitId ?? routeId;
  const navigate = useNavigate();

  const [authorized, setAuthorized] = useState(false);
  const [formValues, setFormValues] = useState(initialFormValues);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadUnit = useCallback(async () => {
    if (!id) {
      setLoadError("Invalid unit ID.");
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadError("");
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Units}${encodeURIComponent(id)}/`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setLoadError(apiErr.message || `Unable to load unit (${response.status}).`);
        return;
      }

      const responseData = await response.json();
      const record = normalizeUnit(responseData?.data ?? responseData);
      if (!record) {
        setLoadError("Invalid unit data received from server.");
        return;
      }

      setFormValues({
        unit_code: record.unit_code,
        unit_name: record.unit_name,
        status: record.status,
      });
    } catch {
      setLoadError("Unable to load unit details. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!isModal) {
      document.title = "Edit Unit | Calderys";
    }
    const updateAuthorization = () => setAuthorized(hasAuthSession());
    const unsubscribe = subscribeToAuthSession(updateAuthorization);
    updateAuthorization();
    return unsubscribe;
  }, [isModal]);

  useEffect(() => {
    if (!hasAuthSession()) {
      navigate("/login", { replace: true });
      return;
    }
    const timer = window.setTimeout(() => {
      void loadUnit();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadUnit, navigate]);

  function setUnitField(name, value) {
    setFormValues((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => {
      if (!(name in current)) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  }

  function setUnitStatus(value) {
    setFormValues((current) => ({
      ...current,
      status: value === "Inactive" ? "Inactive" : "Active",
    }));
    setFieldErrors((current) => {
      if (!("status" in current)) return current;
      const next = { ...current };
      delete next.status;
      return next;
    });
  }

  function handleCancel() {
    if (isModal) {
      onClose?.();
    } else {
      navigate("/Unit/View");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});
    setIsSubmitting(true);

    const unitPayload = {
      unit_code: formValues.unit_code.trim(),
      unit_name: formValues.unit_name.trim(),
      status: formValues.status,
    };

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Units}${encodeURIComponent(id)}/`,
        {
          method: "PATCH",
          headers: getAuthHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(unitPayload),
        }
      );

      if (!response.ok) {
        const apiError = parseApiError(await response.text());
        setFieldErrors(apiError.fieldErrors);
        setFormError(apiError.message || `Unable to update unit (${response.status}).`);
        return;
      }

      if (isModal) {
        onSuccess?.("Unit updated successfully.");
      } else {
        navigate("/Unit/View", {
          state: { toast: { type: "success", message: "Unit updated successfully." } },
        });
      }
    } catch {
      setFormError("Unable to connect to the units service. Please try again.");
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
    <section className="records-card project-add-card" aria-labelledby="unit-details-heading">
      <div className="section-heading">
        <div>
          <h2 id="unit-details-heading">Edit unit</h2>
          <p>All fields are required.</p>
        </div>
      </div>

      {isLoading ? (
        <div className="unit-table-loading" role="status" aria-live="polite">
          <span className="auth-spinner" />
          Loading unit details...
        </div>
      ) : loadError ? (
        <>
          <StatusMessage type="error" message={loadError} />
          <button className="secondary-button" type="button" onClick={() => void loadUnit()}>
            Retry
          </button>
        </>
      ) : (
        <form className="project-page-form" onSubmit={handleSubmit}>
          <div className="project-form-grid unit-form-grid">
            <label className="project-form-field">
              <span>Unit code<strong aria-hidden="true"> *</strong></span>
              <input
                autoComplete="off"
                maxLength={30}
                required
                aria-invalid={Boolean(fieldErrors.unit_code)}
                aria-describedby={fieldErrors.unit_code ? "unit_code-error" : undefined}
                value={formValues.unit_code}
                onChange={(event) => setUnitField("unit_code", event.target.value)}
                placeholder="e.g. Meter"
              />
              <FieldError field="unit_code" errors={fieldErrors} />
            </label>

            <label className="project-form-field">
              <span>Unit name<strong aria-hidden="true"> *</strong></span>
              <input
                autoComplete="off"
                maxLength={160}
                required
                aria-invalid={Boolean(fieldErrors.unit_name)}
                aria-describedby={fieldErrors.unit_name ? "unit_name-error" : undefined}
                value={formValues.unit_name}
                onChange={(event) => setUnitField("unit_name", event.target.value)}
                placeholder="e.g. meters"
              />
              <FieldError field="unit_name" errors={fieldErrors} />
            </label>

            <label className="project-form-field">
              <span>Status<strong aria-hidden="true"> *</strong></span>
              <select
                required
                aria-invalid={Boolean(fieldErrors.status)}
                aria-describedby={fieldErrors.status ? "status-error" : undefined}
                value={formValues.status}
                onChange={(event) => setUnitStatus(event.target.value)}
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
            labels={{ unit_code: "Unit code", unit_name: "Unit name", status: "Status" }}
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
            <button
              className="force-logout-confirm project-form-submit"
              type="submit"
              disabled={isSubmitting}
            >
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
          <span style={{ cursor: "pointer" }} onClick={() => navigate("/Unit/View")}>
            Unit
          </span>
          <span className="breadcrumb-slash">/</span>
          <strong>Edit</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> UNIT WORKSPACE</div>
            <h1>Edit Unit</h1>
            <p className="welcome-copy">Update measurement unit details.</p>
          </div>
          <button className="project-form-cancel" type="button" onClick={handleCancel}>
            Back to units
          </button>
        </section>

        {formContent}
      </main>

      <DashboardFooter />
    </div>
  );
}

export default UnitEdit;