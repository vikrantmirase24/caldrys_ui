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
import { initialEquipmentForm, normalizeEquipment } from "./equipmentUtils.js";
import "../../styles/workspace.css";

export function EquipmentEdit({ isModal = false, equipmentId = null, onClose, onSuccess }) {
  const { id: routeId } = useParams();
  const id = equipmentId ?? routeId;
  const navigate = useNavigate();

  const [authorized, setAuthorized] = useState(false);
  const [formValues, setFormValues] = useState(initialEquipmentForm);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadEquipment = useCallback(async () => {
    if (!id) {
      setLoadError("Invalid equipment ID.");
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadError("");
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Equipment}${encodeURIComponent(id)}/`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setLoadError(apiErr.message || `Unable to load equipment (${response.status}).`);
        return;
      }

      const responseData = await response.json();
      const record = normalizeEquipment(responseData?.data ?? responseData);
      if (!record) {
        setLoadError("Invalid equipment data received from server.");
        return;
      }

      setFormValues({
        equipment_code: record.equipment_code,
        equipment_name: record.equipment_name,
        description: record.description,
        status: record.status,
      });
    } catch {
      setLoadError("Unable to load equipment details. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!isModal) {
      document.title = "Edit Equipment | Calderys";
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
      void loadEquipment();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadEquipment, navigate]);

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
      navigate("/Equipment/View");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});
    setIsSubmitting(true);

    const payload = {
      equipment_code: formValues.equipment_code.trim(),
      equipment_name: formValues.equipment_name.trim(),
      description: formValues.description.trim(),
      status: formValues.status,
    };

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Equipment}${encodeURIComponent(id)}/`,
        {
          method: "PATCH",
          headers: getAuthHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(payload),
        }
      );

      if (!response.ok) {
        const apiError = parseApiError(await response.text());
        setFieldErrors(apiError.fieldErrors);
        setFormError(apiError.message || `Unable to update equipment (${response.status}).`);
        return;
      }

      if (isModal) {
        onSuccess?.("Equipment updated successfully.");
      } else {
        navigate("/Equipment/View", {
          state: { toast: { type: "success", message: "Equipment updated successfully." } },
        });
      }
    } catch {
      setFormError("Unable to connect to the equipment service. Please try again.");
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
    <section className="records-card project-add-card" aria-labelledby="equipment-form-title">
      <div className="section-heading">
        <div>
          <h2 id="equipment-form-title">Edit equipment</h2>
          <p>Fields marked with * are required.</p>
        </div>
      </div>

      {isLoading ? (
        <div className="unit-table-loading" role="status" aria-live="polite">
          <span className="auth-spinner" />
          Loading equipment details...
        </div>
      ) : loadError ? (
        <>
          <StatusMessage type="error" message={loadError} />
          <button className="secondary-button" type="button" onClick={() => void loadEquipment()}>
            Retry
          </button>
        </>
      ) : (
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
              <span>Equipment code<strong aria-hidden="true"> *</strong></span>
              <input
                type="text"
                style={{ width: "100%" }}
                autoComplete="off"
                required
                aria-invalid={Boolean(fieldErrors.equipment_code)}
                aria-describedby={fieldErrors.equipment_code ? "equipment_code-error" : undefined}
                value={formValues.equipment_code}
                onChange={(event) => setField("equipment_code", event.target.value)}
                placeholder="e.g. EQ-003"
              />
              <FieldError field="equipment_code" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>Equipment name<strong aria-hidden="true"> *</strong></span>
              <input
                type="text"
                style={{ width: "100%" }}
                autoComplete="off"
                required
                aria-invalid={Boolean(fieldErrors.equipment_name)}
                aria-describedby={fieldErrors.equipment_name ? "equipment_name-error" : undefined}
                value={formValues.equipment_name}
                onChange={(event) => setField("equipment_name", event.target.value)}
                placeholder="e.g. Ladle Furnace"
              />
              <FieldError field="equipment_name" errors={fieldErrors} />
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
                placeholder="Describe this equipment"
              />
              <FieldError field="description" errors={fieldErrors} />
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
          </div>

          {formError && <StatusMessage type="error" message={formError} />}
          <FieldErrorSummary
            errors={fieldErrors}
            labels={{
              equipment_code: "Equipment code",
              equipment_name: "Equipment name",
              description: "Description",
              status: "Status",
            }}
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
          <span style={{ cursor: "pointer" }} onClick={() => navigate("/Equipment/View")}>
            Equipment
          </span>
          <span className="breadcrumb-slash">/</span>
          <strong>Edit</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> MASTER DATA WORKSPACE</div>
            <h1>Edit Equipment</h1>
            <p className="welcome-copy">Update equipment details.</p>
          </div>
          <button className="project-form-cancel" type="button" onClick={handleCancel}>
            Back to equipment
          </button>
        </section>

        {formContent}
      </main>

      <DashboardFooter />
    </div>
  );
}

export default EquipmentEdit;