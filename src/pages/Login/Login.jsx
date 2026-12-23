import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  hasAuthSession,
  startAuthSession,
} from "../../lib/auth";

import { Icon } from "../../components/Icon.jsx";
import { StatusMessage } from "../../components/StatusMessage.jsx";
import { API_BASE_URL, apiPaths } from "../../services/apiservice.js";

import "./login.css";

// Allowed characters while typing: letters, digits, @ . _ - +
const ALLOWED_USERNAME_CHARS = /[^a-zA-Z0-9@._+-]/g;

// Final format validation on submit
const EMAIL_REGEX = /^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const MOBILE_REGEX = /^(?:\+91)?[6-9]\d{9}$/;

export default function Login() {
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [passwordVisible, setPasswordVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [showForceLogout, setShowForceLogout] = useState(false);
  const [isForceLoggingOut, setIsForceLoggingOut] = useState(false);
  const [forceLogoutError, setForceLogoutError] = useState("");

  const cancelForceLogoutRef = useRef(null);

  useEffect(() => {
    document.title = "Sign in | Calderys";

    const description =
      "Sign in to your Calderys calculation workspace.";

    let descriptionMeta = document.querySelector(
      'meta[name="description"]'
    );

    if (!descriptionMeta) {
      descriptionMeta = document.createElement("meta");
      descriptionMeta.name = "description";
      document.head.append(descriptionMeta);
    }

    descriptionMeta.content = description;

    if (hasAuthSession()) {
      navigate("/dashboard", { replace: true });
    }
  }, [navigate]);

  useEffect(() => {
    if (!showForceLogout) return;

    cancelForceLogoutRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === "Escape" && !isForceLoggingOut) {
        setShowForceLogout(false);
        setForceLogoutError("");
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showForceLogout, isForceLoggingOut]);

  function handleUsernameChange(event) {

    const cleaned = event.target.value.replace(
      ALLOWED_USERNAME_CHARS,
      ""
    );
    setUsername(cleaned);
    if (error) setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setNotice("");

    const normalizedUsername = username.trim();

    if (!password || !password.trim()) {
      setError("Please enter your password.");
      return;
    }

    if (password.length > 128) {
      setError("Password is too long.");
      return;
    }

    if (
      !EMAIL_REGEX.test(normalizedUsername) &&
      !MOBILE_REGEX.test(normalizedUsername)
    ) {
      setError(
        "Please enter a valid email ID or 10-digit mobile number."
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch(
        `${API_BASE_URL}${apiPaths.Login}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            username: normalizedUsername,
            password,
          }),
        }
      );

      const responseBody = await response.text();

      let responseData = responseBody;

      try {
        responseData = JSON.parse(responseBody);
      } catch {
        // Plain-text response
      }

      const responseObject =
        typeof responseData === "object" &&
          responseData !== null
          ? responseData
          : null;

      const backendMessage =
        responseObject?.error ||
        responseObject?.message ||
        responseObject?.detail ||
        (typeof responseData === "string"
          ? responseData.trim()
          : "");

      // Already logged-in account
      if (
        /already\s+(?:been\s+)?logged[\s-]?in|already\s+login(?:ed)?/i.test(
          backendMessage
        )
      ) {
        setForceLogoutError("");
        setShowForceLogout(true);
        return;
      }

      // Normal login errors, including blocked-account errors
      if (!response.ok) {
        setError(
          backendMessage || `Login failed (${response.status}).`
        );
        return;
      }

      // OTP verification
      if (responseObject?.requires_otp === true) {
        const pendingOtp = {
          username:
            typeof responseObject.username === "string"
              ? responseObject.username
              : normalizedUsername,

          requiresQrSetup:
            responseObject.requires_qr_setup === true,
        };

        if (typeof responseObject.message === "string") {
          pendingOtp.message = responseObject.message;
        }

        if (typeof responseObject.qr_code_base64 === "string") {
          pendingOtp.qrCodeBase64 =
            responseObject.qr_code_base64;
        }

        if (typeof responseObject.otpauth_url === "string") {
          pendingOtp.otpauthUrl = responseObject.otpauth_url;
        }

        if (typeof responseObject.manual_secret === "string") {
          pendingOtp.manualSecret =
            responseObject.manual_secret;
        }

        sessionStorage.setItem(
          "pending_otp_setup",
          JSON.stringify(pendingOtp)
        );

        navigate("/verify-otp");
        return;
      }

      // Access token
      const accessToken =
        typeof responseObject?.access === "string"
          ? responseObject.access.trim()
          : "";

      // Refresh token
      const refreshToken =
        typeof responseObject?.refresh === "string" &&
          responseObject.refresh.trim()
          ? responseObject.refresh.trim()
          : typeof responseObject?.refresh_token === "string"
            ? responseObject.refresh_token.trim()
            : "";

      // API Key <-- Add this
      const apiKey =
        typeof responseObject?.["api-key"] === "string"
          ? responseObject["api-key"].trim()
          : "";

      if (!accessToken || !refreshToken) {
        setError(
          "Login succeeded, but the server did not return valid access and refresh tokens."
        );
        return;
      }

      startAuthSession({
        access: accessToken,
        refresh: refreshToken,
        "api-key": apiKey,
      });

      navigate("/dashboard", { replace: true });
    } catch {
      setError(
        "Unable to connect to the login service. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleForceLogout() {
    const normalizedUsername = username.trim();

    if (!normalizedUsername) {
      setForceLogoutError(
        "Enter your username before ending the previous session."
      );
      return;
    }

    setIsForceLoggingOut(true);
    setForceLogoutError("");

    try {
      const response = await fetch(
        `${API_BASE_URL}${apiPaths.ForceLogout}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            username: normalizedUsername,
          }),
        }
      );

      if (!response.ok) {
        const responseBody = await response.text();

        let message = responseBody.trim();

        try {
          const responseData = JSON.parse(responseBody);

          message =
            responseData.error ||
            responseData.message ||
            responseData.detail ||
            message;
        } catch {
          // Plain-text response
        }

        setForceLogoutError(
          message || `Force logout failed (${response.status}).`
        );

        return;
      }

      setShowForceLogout(false);

      setNotice(
        "Previous session signed out. Select Login to continue."
      );
    } catch {
      setForceLogoutError(
        "Unable to connect to the logout service. Please try again."
      );
    } finally {
      setIsForceLoggingOut(false);
    }
  }

  return (
    <main className="login-page">

      {/* LEFT SHOWCASE */}

      <section
        className="login-showcase"
        aria-label="About Calderys"
      >
        <a
          className="brand login-brand"
          href="/"
          aria-label="Calderys"
        >
          <img
            className="brand-logo"
            src="/logo-login.webp"
            alt="Calderys"
            width="220"
            height="55"
          />
        </a>

        <div className="showcase-copy">
          <span className="showcase-eyebrow">
            <span />
            MATERIALS FOR WHAT'S NEXT
          </span>

          <h1>
            Materials that
            <br />
            keep industry <span>moving.</span>
          </h1>

          <p>
            The right materials and dependable solutions
            for every application.
          </p>
        </div>

        <div className="showcase-card">
          <div className="showcase-card-top">
            <span
              className="material-mark"
              aria-hidden="true"
            >
              <span />
              <span />
              <span />
            </span>

            <span className="showcase-card-caption">
              ENGINEERED MATERIALS
            </span>

            <span className="showcase-card-period">
              CALDERYS
            </span>
          </div>

          <div
            className="material-visual"
            aria-hidden="true"
          >
            <div className="material-glow" />

            <div className="material-stack">
              {Array.from({ length: 9 }, (_, index) => (
                <span
                  className="material-brick"
                  key={index}
                />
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

      {/* RIGHT LOGIN PANEL */}

      <section className="login-panel">
        <div className="login-panel-inner">

          <div className="login-heading">
            <span className="login-welcome">
              WELCOME BACK
            </span>

            <h2>Sign in to Calderys</h2>

            <p>Your workspace is ready when you are.</p>
          </div>

          <form
            className="login-form"
            onSubmit={handleSubmit}
          >
            <div className="login-field">
              <label htmlFor="username">
                Email or Mobile Number
              </label>

              <input
                autoComplete="username"
                id="username"
                name="username"
                type="text"
                value={username}
                onChange={handleUsernameChange}
                placeholder="Enter email or 10-digit mobile number"
                required
              />
            </div>

            <div className="login-field">
              <div className="login-label-row">
                <label htmlFor="password">
                  Password
                </label>

                <Link className="login-forgot-label" to="/forgot-password">
                  Forgot password?
                </Link>
              </div>

              <div className="password-input-wrap">
                <input
                  autoComplete="current-password"
                  id="password"
                  name="password"
                  type={passwordVisible ? "text" : "password"}
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  maxLength={128}
                  required
                />

                <button
                  className="password-visibility"
                  type="button"
                  aria-label={
                    passwordVisible
                      ? "Hide password"
                      : "Show password"
                  }
                  aria-pressed={passwordVisible}
                  onClick={() =>
                    setPasswordVisible(!passwordVisible)
                  }
                >
                  <Icon
                    name={passwordVisible ? "eyeOff" : "eye"}
                    size={18}
                  />
                </button>
              </div>
            </div>

            {error && (
              <StatusMessage
                type="error"
                message={error}
              />
            )}

            {notice && (
              <StatusMessage
                type="success"
                message={notice}
              />
            )}

            <button
              className="login-submit"
              type="submit"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <span
                    className="auth-spinner"
                    aria-hidden="true"
                  />
                  Login...
                </>
              ) : (
                <>
                  Login
                  <Icon name="arrow" size={17} />
                </>
              )}
            </button>

            <p className="login-register-prompt">
              New to Calderys? <span>Register</span>
            </p>
          </form>
        </div>

        <footer className="login-footer">
          <span>© 2026 Calderys</span>
          <span>Built for clearer decisions.</span>
        </footer>
      </section>

      {/* FORCE LOGOUT MODAL */}

      {showForceLogout && (
        <div
          className="force-logout-overlay"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !isForceLoggingOut
            ) {
              setShowForceLogout(false);
              setForceLogoutError("");
            }
          }}
        >
          <section
            className="force-logout-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="force-logout-title"
            aria-describedby="force-logout-description"
          >
            <span className="force-logout-eyebrow">
              ACTIVE SESSION
            </span>

            <h2 id="force-logout-title">
              Already logged in?
            </h2>

            <p id="force-logout-description">
              This account has an active session. End the
              previous session to continue signing in here.
            </p>

            {forceLogoutError && (
              <StatusMessage
                type="error"
                message={forceLogoutError}
              />
            )}

            <div className="force-logout-actions">
              <button
                className="force-logout-cancel"
                type="button"
                ref={cancelForceLogoutRef}
                disabled={isForceLoggingOut}
                onClick={() => {
                  setShowForceLogout(false);
                  setForceLogoutError("");
                }}
              >
                Cancel
              </button>

              <button
                className="force-logout-confirm"
                type="button"
                disabled={isForceLoggingOut}
                onClick={handleForceLogout}
              >
                {isForceLoggingOut ? (
                  <>
                    <span
                      className="auth-spinner"
                      aria-hidden="true"
                    />
                    Ending session...
                  </>
                ) : (
                  "Force logout"
                )}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}