import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { API_BASE_URL, apiPaths } from "../../services/apiservice.js";
import { DashboardFooter } from "../../components/DashboardFooter.jsx";
import { DashboardNavBar } from "../../components/DashboardNavBar.jsx";
import { SearchableSelect } from "../../components/SearchableSelect.jsx";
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
  buildMenuPayload,
  initialMenuForm,
  menuFieldLabels,
  normalizeMenu,
  parseParentMenuOptions,
} from "./menuUtils.js";
import "../../styles/workspace.css";

export function MenuEdit({ isModal = false, menuId = null, onClose, onSuccess }) {
  const { id: routeId } = useParams();
  const id = menuId ?? routeId;
  const navigate = useNavigate();

  const [authorized, setAuthorized] = useState(false);
  const [formValues, setFormValues] = useState(initialMenuForm);
  const [parentOptions, setParentOptions] = useState([
    { value: "0", label: "Root Menu (None)" },
  ]);
  const [isLoadingParents, setIsLoadingParents] = useState(true);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchParentMenus = useCallback(async () => {
    setIsLoadingParents(true);
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Menus || "/api/auth/menus/"}`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) return;

      const data = await response.json();
      setParentOptions(parseParentMenuOptions(data, id));
    } catch {
      // Keep default Root Menu option
    } finally {
      setIsLoadingParents(false);
    }
  }, [id]);

  const loadMenu = useCallback(async () => {
    if (!id) {
      setLoadError("Invalid menu ID.");
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadError("");
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Menus || "/api/auth/menus/"}${encodeURIComponent(id)}/`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setLoadError(apiErr.message || `Unable to load menu (${response.status}).`);
        return;
      }

      const responseData = await response.json();
      const record = normalizeMenu(responseData?.data ?? responseData);
      if (!record) {
        setLoadError("Invalid menu data received from server.");
        return;
      }

      setFormValues({
        menu_name: record.menu_name,
        menu_code: record.menu_code,
        menu_order_no: record.menu_order_no,
        icon: record.icon,
        parent_id: record.parent_id,
        is_active: record.is_active,
      });
    } catch {
      setLoadError("Unable to load menu details. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!isModal) {
      document.title = "Edit Menu | Calderys";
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
      void fetchParentMenus();
      void loadMenu();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchParentMenus, loadMenu, navigate]);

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
      navigate("/Menu/View");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Menus || "/api/auth/menus/"}${encodeURIComponent(id)}/`,
        {
          method: "PATCH",
          headers: getAuthHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(buildMenuPayload(formValues)),
        }
      );

      if (!response.ok) {
        const apiError = parseApiError(await response.text());
        setFieldErrors(apiError.fieldErrors);
        setFormError(apiError.message || `Unable to update menu (${response.status}).`);
        return;
      }

      if (isModal) {
        onSuccess?.("Menu updated successfully.");
      } else {
        navigate("/Menu/View", {
          state: { toast: { type: "success", message: "Menu updated successfully." } },
        });
      }
    } catch {
      setFormError("Unable to connect to the menu service. Please try again.");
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
    <section className="records-card project-add-card" aria-labelledby="menu-form-title">
      <div className="section-heading">
        <div>
          <h2 id="menu-form-title">Edit menu</h2>
          <p>Fields marked with * are required.</p>
        </div>
      </div>

      {isLoading ? (
        <div className="unit-table-loading" role="status" aria-live="polite">
          <span className="auth-spinner" />
          Loading menu details...
        </div>
      ) : loadError ? (
        <>
          <StatusMessage type="error" message={loadError} />
          <button className="secondary-button" type="button" onClick={() => void loadMenu()}>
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
              <span>
                Menu name<strong aria-hidden="true"> *</strong>
              </span>
              <input
                type="text"
                style={{ width: "100%" }}
                autoComplete="off"
                required
                aria-invalid={Boolean(fieldErrors.menu_name)}
                aria-describedby={fieldErrors.menu_name ? "menu_name-error" : undefined}
                value={formValues.menu_name}
                onChange={(event) => setField("menu_name", event.target.value)}
                placeholder="e.g. Sub Reports"
              />
              <FieldError field="menu_name" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>
                Menu code<strong aria-hidden="true"> *</strong>
              </span>
              <input
                type="text"
                style={{ width: "100%" }}
                autoComplete="off"
                required
                aria-invalid={Boolean(fieldErrors.menu_code)}
                aria-describedby={fieldErrors.menu_code ? "menu_code-error" : undefined}
                value={formValues.menu_code}
                onChange={(event) => setField("menu_code", event.target.value)}
                placeholder="e.g. SUB_REPORTS"
              />
              <FieldError field="menu_code" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>
                Menu order no<strong aria-hidden="true"> *</strong>
              </span>
              <input
                type="number"
                min="0"
                style={{ width: "100%" }}
                required
                aria-invalid={Boolean(fieldErrors.menu_order_no)}
                aria-describedby={fieldErrors.menu_order_no ? "menu_order_no-error" : undefined}
                value={formValues.menu_order_no}
                onChange={(event) => setField("menu_order_no", event.target.value)}
                placeholder="e.g. 2"
              />
              <FieldError field="menu_order_no" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>Icon</span>
              <input
                type="text"
                style={{ width: "100%" }}
                autoComplete="off"
                aria-invalid={Boolean(fieldErrors.icon)}
                aria-describedby={fieldErrors.icon ? "icon-error" : undefined}
                value={formValues.icon}
                onChange={(event) => setField("icon", event.target.value)}
                placeholder="e.g. LuLayoutDashboard"
              />
              <FieldError field="icon" errors={fieldErrors} />
            </label>

            <div className="project-form-field" style={{ width: "100%" }}>
              <span>Parent menu</span>
              <SearchableSelect
                options={parentOptions}
                value={formValues.parent_id}
                onChange={(val) => setField("parent_id", val || "0")}
                disabled={isLoadingParents}
                isLoading={isLoadingParents}
                placeholder={isLoadingParents ? "Loading menus..." : "Select parent menu"}
                searchPlaceholder="Search parent menu..."
                ariaInvalid={Boolean(fieldErrors.parent_id)}
                ariaDescribedBy={fieldErrors.parent_id ? "parent_id-error" : undefined}
              />
              <FieldError field="parent_id" errors={fieldErrors} />
            </div>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>
                Status<strong aria-hidden="true"> *</strong>
              </span>
              <select
                style={{ width: "100%" }}
                required
                aria-invalid={Boolean(fieldErrors.is_active)}
                aria-describedby={fieldErrors.is_active ? "is_active-error" : undefined}
                value={formValues.is_active ? "true" : "false"}
                onChange={(event) => setField("is_active", event.target.value === "true")}
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
              <FieldError field="is_active" errors={fieldErrors} />
            </label>
          </div>

          {formError && <StatusMessage type="error" message={formError} />}
          <FieldErrorSummary errors={fieldErrors} labels={menuFieldLabels} />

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
          <span style={{ cursor: "pointer" }} onClick={() => navigate("/Menu/View")}>
            Menus
          </span>
          <span className="breadcrumb-slash">/</span>
          <strong>Edit</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow">
              <span className="eyebrow-dot" /> MASTER DATA WORKSPACE
            </div>
            <h1>Edit Menu</h1>
            <p className="welcome-copy">Update navigation menu details.</p>
          </div>
          <button className="project-form-cancel" type="button" onClick={handleCancel}>
            Back to menus
          </button>
        </section>

        {formContent}
      </main>

      <DashboardFooter />
    </div>
  );
}

export default MenuEdit;