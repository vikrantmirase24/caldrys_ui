import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE_URL, apiPaths } from "../../services/apiservice.js";
import { DashboardFooter } from "../../components/DashboardFooter.jsx";
import { DashboardNavBar } from "../../components/DashboardNavBar.jsx";
import { Icon } from "../../components/Icon.jsx";
import { StatusMessage } from "../../components/StatusMessage.jsx";
import { authenticatedFetch, hasAuthSession } from "../../lib/auth.js";
import "./changePassword.css";

function getResponseMessage(data, fallback) {
  if (typeof data === "object" && data !== null) {
    for (const key of ["error", "message", "detail"]) {
      if (typeof data[key] === "string" && data[key].trim()) {
        return data[key];
      }
    }
  }
  return fallback;
}

export function ChangePassword() {
  const navigate = useNavigate();
  const [authorized, setAuthorized] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    document.title = "Change password | Calderys";
    const timer = window.setTimeout(() => {
      if (!hasAuthSession()) {
        navigate("/login", { replace: true });
        return;
      }
      setAuthorized(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [navigate]);

  useEffect(() => {
    if (!success) return;
    const timer = window.setTimeout(() => setSuccess(""), 3000);
    return () => window.clearTimeout(timer);
  }, [success]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (oldPassword === newPassword) {
      setError("New password must be different from your current password.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.ChangePassword}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          old_password: oldPassword,
          new_password: newPassword,
        }),
      });

      const responseBody = await response.text();
      let responseData = responseBody;
      try {
        responseData = JSON.parse(responseBody);
      } catch {
        // Keep plain-text API responses available for display.
      }

      if (!response.ok) {
        setError(getResponseMessage(responseData, `Unable to change password (${response.status}).`));
        return;
      }

      setOldPassword("");
      setNewPassword("");
      setSuccess(getResponseMessage(responseData, "Password changed successfully."));
    } catch {
      setError("Unable to connect to the password service. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!authorized) {
    return (
      <main className="auth-loading" aria-live="polite">
        <span className="auth-spinner" />
        <span>Checking your session...</span>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <DashboardNavBar />
      {success && (
        <div className="unit-success-toast" role="status" aria-live="polite">
          <StatusMessage
            type="success"
            message={success}
            onDismiss={() => setSuccess("")}
          />
        </div>
      )}
      <main className="content-shell project-view change-password-page">
        <div className="change-password-layout">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-slash">/</span>
            <strong>Change password</strong>
          </div>
          <section className="project-view-heading">
            <div className="eyebrow">
              <span className="eyebrow-dot" /> ACCOUNT SECURITY
            </div>
            <h1>Change password</h1>
            <p className="welcome-copy">
              Update your password to keep your account secure.
            </p>
          </section>

          <section
            className="records-card change-password-card"
            aria-labelledby="change-password-title"
          >
            <div className="change-password-card-heading">
              <span className="change-password-lock">
                <Icon name="lock" size={20} />
              </span>
              <div>
                <h2 id="change-password-title">Set a new password</h2>
                <p>Choose a password you haven&apos;t used before.</p>
              </div>
            </div>
            <form className="change-password-form" onSubmit={handleSubmit}>
              <label className="project-form-field change-password-field">
                <span>Current password</span>
                <span className="change-password-input-wrap">
                  <input
                    autoComplete="current-password"
                    name="old_password"
                    type={showOldPassword ? "text" : "password"}
                    value={oldPassword}
                    onChange={(event) => setOldPassword(event.target.value)}
                    required
                  />
                  <button
                    className="change-password-visibility"
                    type="button"
                    aria-label={
                      showOldPassword
                        ? "Hide current password"
                        : "Show current password"
                    }
                    aria-pressed={showOldPassword}
                    onClick={() => setShowOldPassword(!showOldPassword)}
                  >
                    <Icon name={showOldPassword ? "eyeOff" : "eye"} size={17} />
                  </button>
                </span>
              </label>
              <label className="project-form-field change-password-field">
                <span>New password</span>
                <span className="change-password-input-wrap">
                  <input
                    autoComplete="new-password"
                    name="new_password"
                    type={showNewPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    required
                  />
                  <button
                    className="change-password-visibility"
                    type="button"
                    aria-label={
                      showNewPassword ? "Hide new password" : "Show new password"
                    }
                    aria-pressed={showNewPassword}
                    onClick={() => setShowNewPassword(!showNewPassword)}
                  >
                    <Icon name={showNewPassword ? "eyeOff" : "eye"} size={17} />
                  </button>
                </span>
              </label>
              {error && <StatusMessage type="error" message={error} />}
              <div className="change-password-actions">
                <button
                  className="change-password-cancel"
                  type="button"
                  onClick={() => navigate("/dashboard")}
                  disabled={isSubmitting}
                >
                  Cancel
                </button>
                <button
                  className="force-logout-confirm project-form-submit"
                  type="submit"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? "Updating..." : "Update password"}
                </button>
              </div>
            </form>
          </section>

          <aside className="password-security-note">
            <span className="password-security-note-icon">
              <Icon name="lock" size={16} />
            </span>
            <div>
              <strong>Your account, protected</strong>
              <p>
                Your new password will be used the next time you sign in. Keep it
                private and don&apos;t share it with anyone.
              </p>
            </div>
          </aside>
        </div>
      </main>
      <DashboardFooter />
    </div>
  );
}

export default ChangePassword;