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
  buildUserPayload,
  GENDER_OPTIONS,
  initialUserForm,
  normalizeUser,
  parseRoleOptions,
  userFieldLabels,
} from "./userUtils.js";
import "../../styles/workspace.css";

export function UserEdit({ isModal = false, userId = null, onClose, onSuccess }) {
  const { id: routeId } = useParams();
  const id = userId ?? routeId;
  const navigate = useNavigate();

  const [authorized, setAuthorized] = useState(false);
  const [formValues, setFormValues] = useState(initialUserForm);
  const [roleOptions, setRoleOptions] = useState([]);
  const [isLoadingRoles, setIsLoadingRoles] = useState(true);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchRoles = useCallback(async () => {
    setIsLoadingRoles(true);
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Roles || "/api/roles/"}`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) {
        setRoleOptions([]);
        return;
      }

      const data = await response.json();
      setRoleOptions(parseRoleOptions(data));
    } catch {
      setRoleOptions([]);
    } finally {
      setIsLoadingRoles(false);
    }
  }, []);

  const loadUser = useCallback(async () => {
    if (!id) {
      setLoadError("Invalid user ID.");
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadError("");
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Users || "/api/users/"}${encodeURIComponent(id)}/`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setLoadError(apiErr.message || `Unable to load user (${response.status}).`);
        return;
      }

      const responseData = await response.json();
      const rawData = responseData?.data ?? responseData;
      const record = normalizeUser(rawData);
      if (!record) {
        setLoadError("Invalid user data received from server.");
        return;
      }

      setFormValues({
        name: record.name,
        email: record.email,
        mobile_number: record.mobile_number,
        dob: record.dob,
        role: record.role,
        gender: record.gender,
        address: record.address,
        password: "",
      });
    } catch {
      setLoadError("Unable to load user details. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!isModal) {
      document.title = "Edit User | Calderys";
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
      void fetchRoles();
      void loadUser();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchRoles, loadUser, navigate]);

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
      navigate("/User/View");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});

    if (!formValues.role) {
      setFieldErrors({ role: "Please select a role." });
      setFormError("Please select a role.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Users}${encodeURIComponent(id)}/`,
        {
          method: "PATCH",
          headers: getAuthHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(buildUserPayload(formValues, true)),
        }
      );

      if (!response.ok) {
        const apiError = parseApiError(await response.text());
        setFieldErrors(apiError.fieldErrors);
        setFormError(apiError.message || `Unable to update user (${response.status}).`);
        return;
      }

      if (isModal) {
        onSuccess?.("User updated successfully.");
      } else {
        navigate("/User/View", {
          state: { toast: { type: "success", message: "User updated successfully." } },
        });
      }
    } catch {
      setFormError("Unable to connect to the user service. Please try again.");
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
    <section className="records-card project-add-card" aria-labelledby="user-form-title">
      <div className="section-heading">
        <div>
          <h2 id="user-form-title">Edit user</h2>
          <p>Fields marked with * are required. Leave password blank to keep it unchanged.</p>
        </div>
      </div>

      {isLoading ? (
        <div className="unit-table-loading" role="status" aria-live="polite">
          <span className="auth-spinner" />
          Loading user details...
        </div>
      ) : loadError ? (
        <>
          <StatusMessage type="error" message={loadError} />
          <button className="secondary-button" type="button" onClick={() => void loadUser()}>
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
                Name<strong aria-hidden="true"> *</strong>
              </span>
              <input
                type="text"
                style={{ width: "100%" }}
                autoComplete="off"
                required
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? "name-error" : undefined}
                value={formValues.name}
                onChange={(event) => setField("name", event.target.value)}
                placeholder="e.g. Ranii Kumbhare"
              />
              <FieldError field="name" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>
                Email<strong aria-hidden="true"> *</strong>
              </span>
              <input
                type="email"
                style={{ width: "100%" }}
                autoComplete="off"
                required
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? "email-error" : undefined}
                value={formValues.email}
                onChange={(event) => setField("email", event.target.value)}
                placeholder="e.g. rani@gmail.com"
              />
              <FieldError field="email" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>
                Mobile number<strong aria-hidden="true"> *</strong>
              </span>
              <input
                type="tel"
                style={{ width: "100%" }}
                autoComplete="off"
                maxLength={10}
                required
                aria-invalid={Boolean(fieldErrors.mobile_number)}
                aria-describedby={fieldErrors.mobile_number ? "mobile_number-error" : undefined}
                value={formValues.mobile_number}
                onChange={(event) => setField("mobile_number", event.target.value)}
                placeholder="e.g. 9179543916"
              />
              <FieldError field="mobile_number" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>
                Date of birth<strong aria-hidden="true"> *</strong>
              </span>
              <input
                type="date"
                style={{ width: "100%" }}
                required
                aria-invalid={Boolean(fieldErrors.dob)}
                aria-describedby={fieldErrors.dob ? "dob-error" : undefined}
                value={formValues.dob}
                onChange={(event) => setField("dob", event.target.value)}
              />
              <FieldError field="dob" errors={fieldErrors} />
            </label>

            <div className="project-form-field" style={{ width: "100%" }}>
              <span>
                Role<strong aria-hidden="true"> *</strong>
              </span>
              <SearchableSelect
                options={roleOptions}
                value={formValues.role}
                onChange={(val) => setField("role", val)}
                disabled={isLoadingRoles}
                isLoading={isLoadingRoles}
                required
                placeholder={isLoadingRoles ? "Loading roles..." : "Select role"}
                searchPlaceholder="Search role..."
                ariaInvalid={Boolean(fieldErrors.role)}
                ariaDescribedBy={fieldErrors.role ? "role-error" : undefined}
              />
              <FieldError field="role" errors={fieldErrors} />
            </div>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>
                Gender<strong aria-hidden="true"> *</strong>
              </span>
              <select
                style={{ width: "100%" }}
                required
                aria-invalid={Boolean(fieldErrors.gender)}
                aria-describedby={fieldErrors.gender ? "gender-error" : undefined}
                value={formValues.gender}
                onChange={(event) => setField("gender", event.target.value)}
              >
                <option value="">Select gender</option>
                {GENDER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <FieldError field="gender" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ gridColumn: "1 / -1", width: "100%" }}>
              <span>New password (optional)</span>
              <input
                type="password"
                style={{ width: "100%" }}
                autoComplete="new-password"
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? "password-error" : undefined}
                value={formValues.password}
                onChange={(event) => setField("password", event.target.value)}
                placeholder="Leave blank to keep current password"
              />
              <FieldError field="password" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ gridColumn: "1 / -1", width: "100%" }}>
              <span>Address</span>
              <textarea
                rows={3}
                style={{ width: "100%" }}
                aria-invalid={Boolean(fieldErrors.address)}
                aria-describedby={fieldErrors.address ? "address-error" : undefined}
                value={formValues.address}
                onChange={(event) => setField("address", event.target.value)}
                placeholder="e.g. Hyderabad, Maharashtra"
              />
              <FieldError field="address" errors={fieldErrors} />
            </label>
          </div>

          {formError && <StatusMessage type="error" message={formError} />}
          <FieldErrorSummary errors={fieldErrors} labels={userFieldLabels} />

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
          <span style={{ cursor: "pointer" }} onClick={() => navigate("/User/View")}>
            Users
          </span>
          <span className="breadcrumb-slash">/</span>
          <strong>Edit</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow">
              <span className="eyebrow-dot" /> MASTER DATA WORKSPACE
            </div>
            <h1>Edit User</h1>
            <p className="welcome-copy">Update user account details.</p>
          </div>
          <button className="project-form-cancel" type="button" onClick={handleCancel}>
            Back to users
          </button>
        </section>

        {formContent}
      </main>

      <DashboardFooter />
    </div>
  );
}

export default UserEdit;