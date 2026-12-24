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
  categoryFields,
  initialFormValues,
  normalizeCategory,
} from "./categoryUtils.js";
import "../../styles/workspace.css";

export function CategoryEdit({ isModal = false, categoryId = null, onClose, onSuccess }) {
  const { id: routeId } = useParams();
  const id = categoryId ?? routeId;
  const navigate = useNavigate();

  const [authorized, setAuthorized] = useState(false);
  const [formValues, setFormValues] = useState(initialFormValues);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadCategory = useCallback(async () => {
    if (!id) {
      setLoadError("Invalid category ID.");
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadError("");
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.MaterialCategories}${encodeURIComponent(id)}/`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setLoadError(apiErr.message || `Unable to load category (${response.status}).`);
        return;
      }

      const responseData = await response.json();
      const record = normalizeCategory(responseData?.data ?? responseData);
      if (!record) {
        setLoadError("Invalid category data received from server.");
        return;
      }

      setFormValues({
        category_code: record.category_code,
        category_name: record.category_name,
        description: record.description,
        status: record.status,
      });
    } catch {
      setLoadError("Unable to load category details. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!isModal) {
      document.title = "Edit Material Category | Calderys";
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
      void loadCategory();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadCategory, navigate]);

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
      navigate("/Category/View");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});
    setIsSubmitting(true);

    const payload = {
      category_code: formValues.category_code.trim(),
      category_name: formValues.category_name.trim(),
      description: formValues.description.trim(),
      status: formValues.status,
    };

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.MaterialCategories}${encodeURIComponent(id)}/`,
        {
          method: "PATCH",
          headers: getAuthHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(payload),
        }
      );

      if (!response.ok) {
        const apiError = parseApiError(await response.text());
        setFieldErrors(apiError.fieldErrors);
        setFormError(apiError.message || `Unable to update category (${response.status}).`);
        return;
      }

      if (isModal) {
        onSuccess?.("Category updated successfully.");
      } else {
        navigate("/Category/View", {
          state: { toast: { type: "success", message: "Category updated successfully." } },
        });
      }
    } catch {
      setFormError("Unable to connect to the category service. Please try again.");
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
    <section className="records-card project-add-card" aria-labelledby="category-form-title">
      <div className="section-heading">
        <div>
          <h2 id="category-form-title">Edit category</h2>
          <p>Fields marked with * are required.</p>
        </div>
      </div>

      {isLoading ? (
        <div className="unit-table-loading" role="status" aria-live="polite">
          <span className="auth-spinner" />
          Loading category details...
        </div>
      ) : loadError ? (
        <>
          <StatusMessage type="error" message={loadError} />
          <button className="secondary-button" type="button" onClick={() => void loadCategory()}>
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
            {categoryFields.map((field) => (
              <label
                className="project-form-field"
                key={field.key}
                style={
                  field.key === "description" || field.key === "status"
                    ? { gridColumn: "1 / -1", width: "100%" }
                    : { width: "100%" }
                }
              >
                <span>
                  {field.label}
                  {field.required && <strong aria-hidden="true"> *</strong>}
                </span>
                {field.kind === "textarea" ? (
                  <textarea
                    rows={3}
                    style={{ width: "100%" }}
                    required={field.required}
                    aria-invalid={Boolean(fieldErrors[field.key])}
                    aria-describedby={fieldErrors[field.key] ? `${field.key}-error` : undefined}
                    value={formValues[field.key]}
                    onChange={(event) => setField(field.key, event.target.value)}
                    placeholder={field.placeholder}
                  />
                ) : field.kind === "select" ? (
                  <select
                    style={{ width: "100%" }}
                    required={field.required}
                    aria-invalid={Boolean(fieldErrors[field.key])}
                    aria-describedby={fieldErrors[field.key] ? `${field.key}-error` : undefined}
                    value={formValues[field.key]}
                    onChange={(event) => setField(field.key, event.target.value)}
                  >
                    {field.options.map((option) => (
                      <option key={option} value={option}>{option}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    style={{ width: "100%" }}
                    autoComplete="off"
                    required={field.required}
                    aria-invalid={Boolean(fieldErrors[field.key])}
                    aria-describedby={fieldErrors[field.key] ? `${field.key}-error` : undefined}
                    value={formValues[field.key]}
                    onChange={(event) => setField(field.key, event.target.value)}
                    placeholder={field.placeholder}
                  />
                )}
                <FieldError field={field.key} errors={fieldErrors} />
              </label>
            ))}
          </div>

          {formError && <StatusMessage type="error" message={formError} />}
          <FieldErrorSummary
            errors={fieldErrors}
            labels={Object.fromEntries(categoryFields.map((field) => [field.key, field.label]))}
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
          <span style={{ cursor: "pointer" }} onClick={() => navigate("/Category/View")}>
            Material Category
          </span>
          <span className="breadcrumb-slash">/</span>
          <strong>Edit</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> MASTER DATA WORKSPACE</div>
            <h1>Edit Material Category</h1>
            <p className="welcome-copy">Update material category details.</p>
          </div>
          <button className="project-form-cancel" type="button" onClick={handleCancel}>
            Back to categories
          </button>
        </section>

        {formContent}
      </main>

      <DashboardFooter />
    </div>
  );
}

export default CategoryEdit;