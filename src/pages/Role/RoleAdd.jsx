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
  buildRolePayload,
  createEmptyPermissionRow,
  initialRoleForm,
  parseMenuItems,
  PERMISSION_KEYS,
  PERMISSION_LABELS,
  roleFieldLabels,
} from "./roleUtils.js";
import "../../styles/workspace.css";

export function RoleAdd({ isModal = false, onClose, onSuccess }) {
  const navigate = useNavigate();

  const [authorized, setAuthorized] = useState(false);
  const [formValues, setFormValues] = useState(initialRoleForm);
  const [menus, setMenus] = useState([]);
  const [permissions, setPermissions] = useState({});
  const [isLoadingMenus, setIsLoadingMenus] = useState(true);
  const [menusError, setMenusError] = useState("");
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchMenus = useCallback(async () => {
    setIsLoadingMenus(true);
    setMenusError("");
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Menus || "/api/auth/menus/"}`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) {
        setMenusError("Unable to load menus for permissions.");
        setMenus([]);
        return;
      }

      const data = await response.json();
      const parsedMenus = parseMenuItems(data);
      setMenus(parsedMenus);

      const initialPerms = {};
      parsedMenus.forEach((menu) => {
        initialPerms[menu.id] = createEmptyPermissionRow(menu.id);
      });
      setPermissions(initialPerms);
    } catch {
      setMenusError("Unable to connect to the menu service.");
      setMenus([]);
    } finally {
      setIsLoadingMenus(false);
    }
  }, []);

  useEffect(() => {
    if (!isModal) {
      document.title = "Add Role | Calderys";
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
      void fetchMenus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchMenus, navigate]);

  function setField(key, value) {
    setFormValues((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function togglePermission(menuId, permKey) {
    setPermissions((current) => {
      const existing = current[menuId] ?? createEmptyPermissionRow(menuId);
      return {
        ...current,
        [menuId]: {
          ...existing,
          [permKey]: !existing[permKey],
        },
      };
    });
  }

  function toggleRowAll(menuId) {
    setPermissions((current) => {
      const existing = current[menuId] ?? createEmptyPermissionRow(menuId);
      const allChecked = PERMISSION_KEYS.every((key) => existing[key]);
      const nextRow = { ...existing };
      PERMISSION_KEYS.forEach((key) => {
        nextRow[key] = !allChecked;
      });
      return {
        ...current,
        [menuId]: nextRow,
      };
    });
  }

  function toggleAllPermissions(checked) {
    setPermissions(() => {
      const next = {};
      menus.forEach((menu) => {
        const row = createEmptyPermissionRow(menu.id);
        PERMISSION_KEYS.forEach((key) => {
          row[key] = checked;
        });
        next[menu.id] = row;
      });
      return next;
    });
  }

  function handleCancel() {
    if (isModal) {
      onClose?.();
    } else {
      navigate("/Role/View");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});
    setIsSubmitting(true);

    const permissionList = menus.map(
      (menu) => permissions[menu.id] ?? createEmptyPermissionRow(menu.id)
    );

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Roles || "/api/auth/roles/"}`,
        {
          method: "POST",
          headers: getAuthHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(buildRolePayload(formValues, permissionList)),
        }
      );

      if (!response.ok) {
        const apiError = parseApiError(await response.text());
        setFieldErrors(apiError.fieldErrors);
        setFormError(apiError.message || `Unable to create role (${response.status}).`);
        return;
      }

      if (isModal) {
        onSuccess?.("Role added successfully.");
      } else {
        navigate("/Role/View", {
          state: { toast: { type: "success", message: "Role added successfully." } },
        });
      }
    } catch {
      setFormError("Unable to connect to the role service. Please try again.");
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

  const allSelected =
    menus.length > 0 &&
    menus.every((menu) => {
      const row = permissions[menu.id];
      return row && PERMISSION_KEYS.every((key) => row[key]);
    });

  const formContent = (
    <section className="records-card project-add-card" aria-labelledby="role-form-title">
      <div className="section-heading">
        <div>
          <h2 id="role-form-title">Add role</h2>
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
            <span>
              Role name<strong aria-hidden="true"> *</strong>
            </span>
            <input
              type="text"
              style={{ width: "100%" }}
              autoComplete="off"
              required
              aria-invalid={Boolean(fieldErrors.role_name)}
              aria-describedby={fieldErrors.role_name ? "role_name-error" : undefined}
              value={formValues.role_name}
              onChange={(event) => setField("role_name", event.target.value)}
              placeholder="e.g. Employee123"
            />
            <FieldError field="role_name" errors={fieldErrors} />
          </label>

          <label className="project-form-field" style={{ width: "100%" }}>
            <span>
              Role code<strong aria-hidden="true"> *</strong>
            </span>
            <input
              type="text"
              style={{ width: "100%" }}
              autoComplete="off"
              required
              aria-invalid={Boolean(fieldErrors.role_code)}
              aria-describedby={fieldErrors.role_code ? "role_code-error" : undefined}
              value={formValues.role_code}
              onChange={(event) => setField("role_code", event.target.value)}
              placeholder="e.g. EW13"
            />
            <FieldError field="role_code" errors={fieldErrors} />
          </label>
        </div>

        {/* Permissions Grid */}
        <div style={{ marginTop: "14px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: "8px",
              gap: "12px",
            }}
          >
            <div>
              <strong style={{ fontSize: "14px" }}>Menu Permissions</strong>
              <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
                Select allowed actions for each menu.
              </p>
            </div>
            {menus.length > 0 && (
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: "pointer",
                  userSelect: "none",
                  padding: "4px 10px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                  background: "#f8fafc",
                }}
              >
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={(event) => toggleAllPermissions(event.target.checked)}
                />
                Select all
              </label>
            )}
          </div>

          {menusError && <StatusMessage type="error" message={menusError} />}

          <div
            style={{
              border: "1px solid #e2e8f0",
              borderRadius: "10px",
              maxHeight: "42vh",
              overflowY: "auto",
              overflowX: "auto",
              background: "#ffffff",
            }}
          >
            <table
              className="project-table"
              style={{
                width: "100%",
                borderCollapse: "collapse",
                tableLayout: "fixed",
              }}
            >
              <thead>
                <tr>
                  <th
                    scope="col"
                    style={{
                      textAlign: "left",
                      width: "34%",
                      padding: "10px 12px",
                      position: "sticky",
                      top: 0,
                      background: "#f8fafc",
                      zIndex: 2,
                      borderBottom: "1px solid #e2e8f0",
                      fontSize: "12px",
                    }}
                  >
                    Menu Name
                  </th>
                  <th
                    scope="col"
                    style={{
                      textAlign: "center",
                      padding: "10px 4px",
                      position: "sticky",
                      top: 0,
                      background: "#f8fafc",
                      zIndex: 2,
                      borderBottom: "1px solid #e2e8f0",
                      fontSize: "12px",
                    }}
                  >
                    All
                  </th>
                  {PERMISSION_KEYS.map((key) => (
                    <th
                      key={key}
                      scope="col"
                      style={{
                        textAlign: "center",
                        padding: "10px 4px",
                        position: "sticky",
                        top: 0,
                        background: "#f8fafc",
                        zIndex: 2,
                        borderBottom: "1px solid #e2e8f0",
                        fontSize: "12px",
                      }}
                    >
                      {PERMISSION_LABELS[key]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {isLoadingMenus ? (
                  <tr>
                    <td colSpan={2 + PERMISSION_KEYS.length} className="project-table-empty">
                      <span className="unit-table-loading" role="status" aria-live="polite">
                        <span className="auth-spinner" />
                        Loading menus...
                      </span>
                    </td>
                  </tr>
                ) : menus.length === 0 ? (
                  <tr>
                    <td colSpan={2 + PERMISSION_KEYS.length} className="project-table-empty">
                      No menus found.
                    </td>
                  </tr>
                ) : (
                  menus.map((menu) => {
                    const row = permissions[menu.id] ?? createEmptyPermissionRow(menu.id);
                    const rowAllChecked = PERMISSION_KEYS.every((key) => row[key]);

                    return (
                      <tr key={menu.id}>
                        <td
                          className="project-name-cell"
                          style={{
                            textAlign: "left",
                            padding: "8px 12px",
                            borderBottom: "1px solid #f1f5f9",
                          }}
                        >
                          <div style={{ fontSize: "13px", fontWeight: 600, color: "#0f172a" }}>
                            {menu.menu_name}
                          </div>
                          {menu.menu_code && (
                            <small style={{ color: "#64748b", fontSize: "11px", fontWeight: 400 }}>
                              {menu.menu_code}
                            </small>
                          )}
                        </td>
                        <td
                          style={{
                            textAlign: "center",
                            padding: "8px 4px",
                            borderBottom: "1px solid #f1f5f9",
                          }}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Select all permissions for ${menu.menu_name}`}
                            checked={rowAllChecked}
                            onChange={() => toggleRowAll(menu.id)}
                            style={{ width: "16px", height: "16px", cursor: "pointer" }}
                          />
                        </td>
                        {PERMISSION_KEYS.map((key) => (
                          <td
                            key={key}
                            style={{
                              textAlign: "center",
                              padding: "8px 4px",
                              borderBottom: "1px solid #f1f5f9",
                            }}
                          >
                            <input
                              type="checkbox"
                              aria-label={`${PERMISSION_LABELS[key]} permission for ${menu.menu_name}`}
                              checked={Boolean(row[key])}
                              onChange={() => togglePermission(menu.id, key)}
                              style={{ width: "16px", height: "16px", cursor: "pointer" }}
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {formError && <StatusMessage type="error" message={formError} />}
        <FieldErrorSummary errors={fieldErrors} labels={roleFieldLabels} />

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
            disabled={isSubmitting || isLoadingMenus}
          >
            {isSubmitting ? "Saving..." : "Add role"}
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
          <span style={{ cursor: "pointer" }} onClick={() => navigate("/Role/View")}>
            Roles
          </span>
          <span className="breadcrumb-slash">/</span>
          <strong>Add</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow">
              <span className="eyebrow-dot" /> MASTER DATA WORKSPACE
            </div>
            <h1>Add Role</h1>
            <p className="welcome-copy">Create a new user role and assign menu permissions.</p>
          </div>
          <button className="project-form-cancel" type="button" onClick={handleCancel}>
            Back to roles
          </button>
        </section>

        {formContent}
      </main>

      <DashboardFooter />
    </div>
  );
}

export default RoleAdd;