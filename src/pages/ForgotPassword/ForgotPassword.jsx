import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { API_BASE_URL, apiPaths } from "../../services/apiservice.js";
import { hasAuthSession } from "../../lib/auth.js";
import { Icon } from "../../components/Icon.jsx";
import { StatusMessage } from "../../components/StatusMessage.jsx";
import "../Login/login.css";

const ALLOWED_USERNAME_CHARS = /[^a-zA-Z0-9@._+-]/g;
const EMAIL_REGEX = /^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const MOBILE_REGEX = /^(?:\+91)?[6-9]\d{9}$/;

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

export function ForgotPassword() {
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    document.title = "Forgot Password | Calderys";
    if (hasAuthSession()) {
      navigate("/dashboard", { replace: true });
    }
  }, [navigate]);

  function handleUsernameChange(event) {
    const cleaned = event.target.value.replace(ALLOWED_USERNAME_CHARS, "");
    setUsername(cleaned);
    if (error) setError("");
  }

  function handleOtpChange(event) {
    const cleaned = event.target.value.replace(/\D/g, "").slice(0, 6);
    setOtp(cleaned);
    if (error) setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const normalizedUsername = username.trim();

    if (
      !EMAIL_REGEX.test(normalizedUsername) &&
      !MOBILE_REGEX.test(normalizedUsername)
    ) {
      setError("Please enter a valid email ID or 10-digit mobile number.");
      return;
    }

    if (otp.length !== 6) {
      setError("Please enter a valid 6-digit OTP.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch(
        `${API_BASE_URL}${apiPaths.ForgotPassword || "/api/forgot-password/"}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: normalizedUsername,
            otp: otp.trim(),
          }),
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
            `Verification failed (${response.status}).`
          )
        );
        return;
      }

      // Reset password page ke liye sessionStorage mein data save karein
      const resetPayload = {
        username: normalizedUsername,
        otp: otp.trim(),
        ...(responseData?.reset_token
          ? { reset_token: responseData.reset_token }
          : {}),
        ...(responseData?.token ? { token: responseData.token } : {}),
      };

      sessionStorage.setItem(
        "pending_password_reset",
        JSON.stringify(resetPayload)
      );

      navigate("/reset-password");
    } catch {
      setError(
        "Unable to connect to the verification service. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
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
            <span className="login-welcome">ACCOUNT RECOVERY</span>
            <h2>Forgot password?</h2>
            <p>
              Enter your registered email or mobile number and your 6-digit
              authenticator OTP to reset your password.
            </p>
          </div>

          <form className="login-form" onSubmit={handleSubmit}>
            <div className="login-field">
              <label htmlFor="fp-username">Email or Mobile Number</label>
              <input
                autoComplete="username"
                id="fp-username"
                name="username"
                type="text"
                value={username}
                onChange={handleUsernameChange}
                placeholder="Enter email or 10-digit mobile number"
                required
              />
            </div>

            <div className="login-field">
              <label htmlFor="fp-otp">One-time password (OTP)</label>
              <input
                autoComplete="one-time-code"
                id="fp-otp"
                inputMode="numeric"
                maxLength={6}
                name="otp"
                pattern="[0-9]{6}"
                value={otp}
                onChange={handleOtpChange}
                placeholder="Enter 6-digit OTP"
                required
              />
            </div>

            {error && <StatusMessage type="error" message={error} />}

            <button
              className="login-submit"
              type="submit"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <span className="auth-spinner" aria-hidden="true" />
                  Verifying...
                </>
              ) : (
                <>
                  Verify & Continue
                  <Icon name="arrow" size={17} />
                </>
              )}
            </button>

            <p className="login-register-prompt">
              Remember your password? <Link to="/login">Back to login</Link>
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

export default ForgotPassword;