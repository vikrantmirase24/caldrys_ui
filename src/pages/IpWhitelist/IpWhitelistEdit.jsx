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
  buildIpWhitelistPayload,
  initialIpWhitelistForm,
  ipWhitelistFieldLabels,
  normalizeIpWhitelist,
  parseUserOptions,
} from "./ipWhitelistUtils.js";
import "../../styles/workspace.css";

export function IpWhitelistEdit({ isModal = false, ipWhitelistId = null, onClose, onSuccess }) {
  const { id: routeId } = useParams();
  const id = ipWhitelistId ?? routeId;
  const navigate = useNavigate();

  const [authorized, setAuthorized] = useState(false);
  const [formValues, setFormValues] = useState(initialIpWhitelistForm);
  const [userOptions, setUserOptions] = useState([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(true);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchUsers = useCallback(async () => {
    setIsLoadingUsers(true);
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Users || "/api/auth/users/"}`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) {
        setUserOptions([]);
        return;
      }

      const data = await response.json();
      setUserOptions(parseUserOptions(data));
    } catch {
      setUserOptions([]);
    } finally {
      setIsLoadingUsers(false);
    }
  }, []);

  const loadIpWhitelist = useCallback(async () => {
    if (!id) {
      setLoadError("Invalid IP whitelist ID.");
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadError("");
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.IpWhitelists || "/api/auth/ip-whitelist/"}${encodeURIComponent(id)}/`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setLoadError(apiErr.message || `Unable to load IP whitelist (${response.status}).`);
        return;
      }

      const responseData = await response.json();
      const rawData = responseData?.data ?? responseData;
      const record = normalizeIpWhitelist(rawData);
      if (!record) {
        setLoadError("Invalid IP whitelist data received from server.");
        return;
      }

      setFormValues({
        user: record.user,
        ip_address: record.ip_address,
        status: record.status,
      });
    } catch {
      setLoadError("Unable to load IP whitelist details. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!isModal) {
      document.title = "Edit IP Whitelist | Calderys";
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
      void fetchUsers();
      void loadIpWhitelist();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchUsers, loadIpWhitelist, navigate]);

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
      navigate("/IpWhitelist/View");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});

    if (!formValues.user) {
      setFieldErrors({ user: "Please select a user." });
      setFormError("Please select a user.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.IpWhitelists || "/api/auth/ip-whitelist/"}${encodeURIComponent(id)}/`,
        {
          method: "PATCH",
          headers: getAuthHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(buildIpWhitelistPayload(formValues)),
        }
      );

      if (!response.ok) {
        const apiError = parseApiError(await response.text());
        setFieldErrors(apiError.fieldErrors);
        setFormError(apiError.message || `Unable to update IP whitelist (${response.status}).`);
        return;
      }

      if (isModal) {
        onSuccess?.("IP whitelist updated successfully.");
      } else {
        navigate("/IpWhitelist/View", {
          state: { toast: { type: "success", message: "IP whitelist updated successfully." } },
        });
      }
    } catch {
      setFormError("Unable to connect to the IP whitelist service. Please try again.");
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
    <section className="records-card project-add-card" aria-labelledby="ip-whitelist-form-title">
      <div className="section-heading">
        <div>
          <h2 id="ip-whitelist-form-title">Edit IP whitelist</h2>
          <p>Fields marked with * are required.</p>
        </div>
      </div>

      {isLoading ? (
        <div className="unit-table-loading" role="status" aria-live="polite">
          <span className="auth-spinner" />
          Loading IP whitelist details...
        </div>
      ) : loadError ? (
        <>
          <StatusMessage type="error" message={loadError} />
          <button className="secondary-button" type="button" onClick={() => void loadIpWhitelist()}>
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
            <div className="project-form-field" style={{ gridColumn: "1 / -1", width: "100%" }}>
              <span>
                User<strong aria-hidden="true"> *</strong>
              </span>
              <SearchableSelect
                options={userOptions}
                value={formValues.user}
                onChange={(val) => setField("user", val)}
                disabled={isLoadingUsers}
                isLoading={isLoadingUsers}
                required
                placeholder={isLoadingUsers ? "Loading users..." : "Select user"}
                searchPlaceholder="Search user..."
                ariaInvalid={Boolean(fieldErrors.user)}
                ariaDescribedBy={fieldErrors.user ? "user-error" : undefined}
              />
              <FieldError field="user" errors={fieldErrors} />
            </div>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>
                IP address<strong aria-hidden="true"> *</strong>
              </span>
              <input
                type="text"
                style={{ width: "100%" }}
                autoComplete="off"
                required
                aria-invalid={Boolean(fieldErrors.ip_address)}
                aria-describedby={fieldErrors.ip_address ? "ip_address-error" : undefined}
                value={formValues.ip_address}
                onChange={(event) => setField("ip_address", event.target.value)}
                placeholder="e.g. 192.168.1.45"
              />
              <FieldError field="ip_address" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>
                Status<strong aria-hidden="true"> *</strong>
              </span>
              <select
                style={{ width: "100%" }}
                required
                aria-invalid={Boolean(fieldErrors.status)}
                aria-describedby={fieldErrors.status ? "status-error" : undefined}
                value={formValues.status ? "true" : "false"}
                onChange={(event) => setField("status", event.target.value === "true")}
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
              <FieldError field="status" errors={fieldErrors} />
            </label>
          </div>

          {formError && <StatusMessage type="error" message={formError} />}
          <FieldErrorSummary errors={fieldErrors} labels={ipWhitelistFieldLabels} />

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
          <span style={{ cursor: "pointer" }} onClick={() => navigate("/IpWhitelist/View")}>
            IP Whitelist
          </span>
          <span className="breadcrumb-slash">/</span>
          <strong>Edit</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow">
              <span className="eyebrow-dot" /> MASTER DATA WORKSPACE
            </div>
            <h1>Edit IP Whitelist</h1>
            <p className="welcome-copy">Update IP whitelist details.</p>
          </div>
          <button className="project-form-cancel" type="button" onClick={handleCancel}>
            Back to IP whitelist
          </button>
        </section>

        {formContent}
      </main>

      <DashboardFooter />
    </div>
  );
}

export default IpWhitelistEdit;