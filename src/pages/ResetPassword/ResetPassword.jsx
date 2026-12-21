import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { API_BASE_URL, apiPaths } from "../../services/apiservice.js";
import { hasAuthSession } from "../../lib/auth.js";
import { Icon } from "../../components/Icon.jsx";
import { StatusMessage } from "../../components/StatusMessage.jsx";
import "../Login/login.css";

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

export function ResetPassword() {
  const navigate = useNavigate();

  const [resetContext, setResetContext] = useState(null);
  const [isReady, setIsReady] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    document.title = "Reset Password | Calderys";

    if (hasAuthSession()) {
      navigate("/dashboard", { replace: true });
      return;
    }

    const raw = sessionStorage.getItem("pending_password_reset");
    if (!raw) {
      navigate("/forgot-password", { replace: true });
      return;
    }

    try {
      const parsed = JSON.parse(raw);
      if (!parsed?.username) {
        sessionStorage.removeItem("pending_password_reset");
        navigate("/forgot-password", { replace: true });
        return;
      }
      setResetContext(parsed);
      setIsReady(true);
    } catch {
      sessionStorage.removeItem("pending_password_reset");
      navigate("/forgot-password", { replace: true });
    }
  }, [navigate]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters long.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("New password and confirm password do not match.");
      return;
    }

    setIsSubmitting(true);

    const payload = {
      username: resetContext.username,
      ...(resetContext.otp ? { otp: resetContext.otp } : {}),
      ...(resetContext.reset_token
        ? { reset_token: resetContext.reset_token }
        : {}),
      ...(resetContext.token ? { token: resetContext.token } : {}),
      new_password: newPassword,
      confirm_password: confirmPassword,
    };

    try {
      const response = await fetch(
        `${API_BASE_URL}${apiPaths.ResetPassword || "/api/reset-password/"}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const responseBody = await response.text();
      let responseData = responseBody;
      try {
        responseData = JSON.parse(responseBody);
      } catch {
        // Plain-text response fallback
      }

      if (!response.ok) {
        setError(
          getResponseMessage(
            responseData,
            `Password reset failed (${response.status}).`
          )
        );
        return;
      }

      sessionStorage.removeItem("pending_password_reset");
      setSuccess("Password reset successfully! Redirecting to login...");

      window.setTimeout(() => {
        navigate("/login", { replace: true });
      }, 1500);
    } catch {
      setError(
        "Unable to connect to the password reset service. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!isReady) {
    return (
      <main className="auth-loading" aria-live="polite">
        <span className="auth-spinner" />
        <span>Preparing password reset...</span>
      </main>
    );
  }

  return (
    <main className="login-page">
      {/* LEFT SHOWCASE */}
      <section className="login-showcase" aria-label="About Calderys">
        <Link className="brand login-brand" to="/login" aria-label="Calderys">
          <img
            className="brand-logo"
            src="/logo-login.webp"
            alt="Calderys"
            width="220"
            height="55"
          />
        </Link>

        <div className="showcase-copy">
          <span className="showcase-eyebrow">
            <span />
            MATERIALS FOR WHAT&apos;S NEXT
          </span>
          <h1>
            Materials that
            <br />
            keep industry <span>moving.</span>
          </h1>
          <p>
            The right materials and dependable solutions for every application.
          </p>
        </div>

        <div className="showcase-card">
          <div className="showcase-card-top">
            <span className="material-mark" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span className="showcase-card-caption">ENGINEERED MATERIALS</span>
            <span className="showcase-card-period">CALDERYS</span>
          </div>

          <div className="material-visual" aria-hidden="true">
            <div className="material-glow" />
            <div className="material-stack">
              {Array.from({ length: 9 }, (_, index) => (
                <span className="material-brick" key={index} />
              ))}
            </div>
          </div>

          <div className="material-card-footer">
            <span>BUILT FOR DEMANDING APPLICATIONS</span>
            <span>MATERIALS · SOLUTIONS · SERVICE</span>
          </div>
        </div>

        <div className="showcase-footer">
          <span>01</span>
          REFRACTORY SOLUTIONS · MADE FOR INDUSTRY
        </div>

        <span className="showcase-orbit orbit-one" />
        <span className="showcase-orbit orbit-two" />
      </section>

      {/* RIGHT PANEL */}
      <section className="login-panel">
        <div className="login-panel-inner">
          <div className="login-heading">
            <span className="login-welcome">CREATE NEW PASSWORD</span>
            <h2>Reset your password</h2>
            <p>
              Set a strong new password for{" "}
              <strong>{resetContext?.username}</strong>.
            </p>
          </div>

          <form className="login-form" onSubmit={handleSubmit}>
            <div className="login-field">
              <label htmlFor="new-password">New password</label>
              <div className="password-input-wrap">
                <input
                  autoComplete="new-password"
                  id="new-password"
                  name="new_password"
                  type={showNewPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(event) => {
                    setNewPassword(event.target.value);
                    if (error) setError("");
                  }}
                  maxLength={128}
                  placeholder="Enter new password (min 8 characters)"
                  required
                />
                <button
                  className="password-visibility"
                  type="button"
                  aria-label={
                    showNewPassword ? "Hide password" : "Show password"
                  }
                  onClick={() => setShowNewPassword(!showNewPassword)}
                >
                  <Icon name={showNewPassword ? "eyeOff" : "eye"} size={18} />
                </button>
              </div>
            </div>

            <div className="login-field">
              <label htmlFor="confirm-password">Confirm password</label>
              <div className="password-input-wrap">
                <input
                  autoComplete="new-password"
                  id="confirm-password"
                  name="confirm_password"
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(event) => {
                    setConfirmPassword(event.target.value);
                    if (error) setError("");
                  }}
                  maxLength={128}
                  placeholder="Re-enter new password"
                  required
                />
                <button
                  className="password-visibility"
                  type="button"
                  aria-label={
                    showConfirmPassword ? "Hide password" : "Show password"
                  }
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                >
                  <Icon
                    name={showConfirmPassword ? "eyeOff" : "eye"}
                    size={18}
                  />
                </button>
              </div>
            </div>

            {error && <StatusMessage type="error" message={error} />}
            {success && <StatusMessage type="success" message={success} />}

            <button
              className="login-submit"
              type="submit"
              disabled={isSubmitting || Boolean(success)}
              aria-busy={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <span className="auth-spinner" aria-hidden="true" />
                  Resetting...
                </>
              ) : (
                <>
                  Reset password
                  <Icon name="arrow" size={17} />
                </>
              )}
            </button>

            <p className="login-register-prompt">
              Back to <Link to="/login">Login</Link>
            </p>
          </form>
        </div>

        <footer className="login-footer">
          <span>© 2026 Calderys</span>
          <span>Built for clearer decisions.</span>
        </footer>
      </section>
    </main>
  );
}

export default ResetPassword;