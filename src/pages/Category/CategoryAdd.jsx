import { useCallback, useEffect, useState } from "react";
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
  categoryFields,
  extractNextCategoryCode,
  initialFormValues,
} from "./categoryUtils.js";
import "../../styles/workspace.css";

export function CategoryAdd({ isModal = false, onClose, onSuccess }) {
  const navigate = useNavigate();

  const [authorized, setAuthorized] = useState(false);
  const [formValues, setFormValues] = useState(initialFormValues);
  const [isLoadingNextCode, setIsLoadingNextCode] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchNextCategoryCode = useCallback(async () => {
    setIsLoadingNextCode(true);
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.NextMaterialCategoryCode || "/api/next-material-category-code/"}`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) return "";

      const data = await response.json();
      const nextCode = extractNextCategoryCode(data);
      if (nextCode) {
        setFormValues((current) => ({ ...current, category_code: nextCode }));
      }
      return nextCode;
    } catch {
      return "";
    } finally {
      setIsLoadingNextCode(false);
    }
  }, []);

  useEffect(() => {
    if (!isModal) {
      document.title = "Add Material Category | Calderys";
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
      void fetchNextCategoryCode();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchNextCategoryCode, navigate]);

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
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.MaterialCategories}`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const apiError = parseApiError(await response.text());
        setFieldErrors(apiError.fieldErrors);
        setFormError(apiError.message || `Unable to create category (${response.status}).`);
        return;
      }

      if (isModal) {
        onSuccess?.("Category added successfully.");
      } else {
        navigate("/Category/View", {
          state: { toast: { type: "success", message: "Category added successfully." } },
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
          <h2 id="category-form-title">Add category</h2>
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
                  placeholder={
                    field.key === "category_code" && isLoadingNextCode
                      ? "Loading category code..."
                      : field.placeholder
                  }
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
            {isSubmitting ? "Saving..." : "Add category"}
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
          <span style={{ cursor: "pointer" }} onClick={() => navigate("/Category/View")}>
            Material Category
          </span>
          <span className="breadcrumb-slash">/</span>
          <strong>Add</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> MASTER DATA WORKSPACE</div>
            <h1>Add Material Category</h1>
            <p className="welcome-copy">Create a new material category.</p>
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

export default CategoryAdd;