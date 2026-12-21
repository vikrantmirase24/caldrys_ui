import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { API_BASE_URL, apiPaths } from "../../services/apiservice.js";
import { hasAuthSession, startAuthSession } from "../../lib/auth.js";
import { Icon } from "../../components/Icon.jsx";
import { StatusMessage } from "../../components/StatusMessage.jsx";
import "./verifyOtp.css";

const pendingOtpKey = "pending_otp_setup";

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

export function VerifyOtp() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [setup, setSetup] = useState(null);

  useEffect(() => {
    document.title = "Verify your identity | Calderys";
    const timer = window.setTimeout(() => {
      if (hasAuthSession()) {
        navigate("/dashboard", { replace: true });
        return;
      }

      const pendingData = sessionStorage.getItem(pendingOtpKey);
      if (!pendingData) {
        navigate("/login", { replace: true });
        return;
      }

      try {
        const pendingValue = JSON.parse(pendingData);
        if (
          typeof pendingValue !== "object" ||
          pendingValue === null ||
          typeof pendingValue.username !== "string" ||
          !pendingValue.username.trim()
        ) {
          sessionStorage.removeItem(pendingOtpKey);
          navigate("/login", { replace: true });
          return;
        }

        const pendingUsername = pendingValue.username.trim();
        setUsername(pendingUsername);
        setSetup({
          username: pendingUsername,
          requiresQrSetup: pendingValue.requiresQrSetup === true,
          message: typeof pendingValue.message === "string" ? pendingValue.message : "",
          qrCodeBase64: typeof pendingValue.qrCodeBase64 === "string" ? pendingValue.qrCodeBase64 : "",
          otpauthUrl: typeof pendingValue.otpauthUrl === "string" ? pendingValue.otpauthUrl : "",
          manualSecret: typeof pendingValue.manualSecret === "string" ? pendingValue.manualSecret : "",
        });
        setIsReady(true);
      } catch {
        sessionStorage.removeItem(pendingOtpKey);
        navigate("/login", { replace: true });
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, [navigate]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const response = await fetch(`${API_BASE_URL}${apiPaths.VerifyOtp}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, otp: otp.trim() }),
      });

      const responseBody = await response.text();
      let responseData = responseBody;
      try {
        responseData = JSON.parse(responseBody);
      } catch {
        // Keep plain-text API errors available for display.
      }

      if (!response.ok) {
        setError(getResponseMessage(responseData, `OTP verification failed (${response.status}).`));
        return;
      }

      const responseObject =
        typeof responseData === "object" && responseData !== null
          ? responseData
          : null;

      const access =
        responseObject && typeof responseObject.access === "string"
          ? responseObject.access.trim()
          : responseObject && typeof responseObject.access_token === "string"
            ? responseObject.access_token.trim()
            : "";

      const refresh =
        responseObject && typeof responseObject.refresh === "string"
          ? responseObject.refresh.trim()
          : responseObject && typeof responseObject.refresh_token === "string"
            ? responseObject.refresh_token.trim()
            : "";

      if (!access || !refresh) {
        setError("OTP was accepted, but the server did not return valid access and refresh tokens.");
        return;
      }

      startAuthSession({ access, refresh });
      sessionStorage.removeItem(pendingOtpKey);
      navigate("/dashboard", { replace: true });
    } catch {
      setError("Unable to connect to the verification service. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!isReady) {
    return (
      <main className="auth-loading" aria-live="polite">
        <span className="auth-spinner" />
        <span>Preparing OTP verification...</span>
      </main>
    );
  }

  return (
    <main className="login-page">
      <section className="login-showcase" aria-label="About Calderys">
        <Link className="brand login-brand" to="/login" aria-label="Calderys">
          <img
            className="brand-logo"
            src="/logo-login.webp"
            alt="Calderys"
            width={220}
            height={55}
          />
        </Link>
        <div className="showcase-copy">
          <span className="showcase-eyebrow"><span /> MATERIALS FOR WHAT&apos;S NEXT</span>
          <h1>Materials that<br />keep industry <span>moving.</span></h1>
          <p>The right materials and dependable solutions for every application.</p>
        </div>
        <div className="showcase-card">
          <div className="showcase-card-top">
            <span className="material-mark" aria-hidden="true"><span /><span /><span /></span>
            <span className="showcase-card-caption">ENGINEERED MATERIALS</span>
            <span className="showcase-card-period">CALDERYS</span>
          </div>
          <div className="material-visual" aria-hidden="true">
            <div className="material-glow" />
            <div className="material-stack">
              {Array.from({ length: 9 }, (_, index) => <span className="material-brick" key={index} />)}
            </div>
          </div>
          <div className="material-card-footer">
            <span>BUILT FOR DEMANDING APPLICATIONS</span>
            <span>MATERIALS · SOLUTIONS · SERVICE</span>
          </div>
        </div>
        <div className="showcase-footer"><span>01</span> REFRACTORY SOLUTIONS · MADE FOR INDUSTRY</div>
        <span className="showcase-orbit orbit-one" />
        <span className="showcase-orbit orbit-two" />
      </section>

      <section className="login-panel">
        <div className="login-panel-inner">
          <div className="login-heading">
            <span className="login-welcome">
              {setup?.requiresQrSetup ? "AUTHENTICATOR SETUP" : "TWO-FACTOR AUTHENTICATION"}
            </span>
            <h2>{setup?.requiresQrSetup ? "Set up your authenticator" : "Verify your identity"}</h2>
            <p>
              {setup?.message || `Enter the one-time password for ${username}.`}
            </p>
          </div>
          {setup?.requiresQrSetup && (
            <div className="otp-setup">
              {setup.qrCodeBase64.startsWith("data:image/") && (
                <div className="otp-qr-frame">
                  <img
                    className="otp-qr-image"
                    src={setup.qrCodeBase64}
                    alt="Authenticator setup QR code"
                    width={220}
                    height={220}
                  />
                </div>
              )}
              <p className="otp-setup-instructions">
                Open Google Authenticator, Microsoft Authenticator, or another authenticator app and scan this QR code.
                Then enter the current 6-digit code below.
              </p>
              {!setup.qrCodeBase64 && setup.otpauthUrl && (
                <a className="otp-authenticator-link" href={setup.otpauthUrl}>
                  Open in authenticator app
                </a>
              )}
              {setup.manualSecret && (
                <details className="otp-manual-secret">
                  <summary>Can&apos;t scan the QR code?</summary>
                  <p>Enter this setup key manually in your authenticator app:</p>
                  <code>{setup.manualSecret}</code>
                </details>
              )}
            </div>
          )}
          <form className="login-form" onSubmit={handleSubmit}>
            <div className="login-field">
              <label htmlFor="otp">One-time password</label>
              <input
                autoComplete="one-time-code"
                autoFocus
                id="otp"
                inputMode="numeric"
                maxLength={6}
                name="otp"
                pattern="[0-9]{6}"
                value={otp}
                onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
                required
              />
            </div>
            {error && <StatusMessage type="error" message={error} />}
            <button className="login-submit" type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
              {isSubmitting ? (
                <>
                  <span className="auth-spinner" aria-hidden="true" />
                  Verifying...
                </>
              ) : (
                <>
                  Verify OTP <Icon name="arrow" size={17} />
                </>
              )}
            </button>
            <p className="login-register-prompt">
              Wrong account? <Link to="/login">Back to login</Link>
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

export default VerifyOtp;