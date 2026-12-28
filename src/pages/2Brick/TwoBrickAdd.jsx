import { useEffect, useState } from "react";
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
  initialTwoBrickForm,
  parseSelectOptions,
  twoBrickFieldLabels,
} from "./twoBrickUtils.js";
import "../../styles/workspace.css";

export function TwoBrickAdd({ isModal = false, onClose, onSuccess }) {
  const navigate = useNavigate();

  const [authorized, setAuthorized] = useState(false);
  const [formValues, setFormValues] = useState(initialTwoBrickForm);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  const [projectOptions, setProjectOptions] = useState([]);
  const [sectionOptions, setSectionOptions] = useState([]);
  const [brickOptions, setBrickOptions] = useState([]);
  const [isLoadingOptions, setIsLoadingOptions] = useState(true);

  const [isCalculating, setIsCalculating] = useState(false);
  const [calcResult, setCalcResult] = useState(null);
  const [layerMultiplier, setLayerMultiplier] = useState("—");

  useEffect(() => {
    if (!isModal) {
      document.title = "2 Brick Calculation | Calderys";
    }
    const updateAuthorization = () => {
      const hasSession = hasAuthSession();
      setAuthorized(hasSession);
      if (!hasSession) navigate("/login", { replace: true });
    };
    const unsubscribe = subscribeToAuthSession(updateAuthorization);
    updateAuthorization();
    return unsubscribe;
  }, [isModal, navigate]);

  useEffect(() => {
    if (!authorized) return;
    let isCurrent = true;

    async function loadDropdowns() {
      setIsLoadingOptions(true);
      try {
        const [projRes, brickRes] = await Promise.all([
          authenticatedFetch(`${API_BASE_URL}${apiPaths.Projects || "/api/projects/"}`, {
            method: "GET",
            headers: getAuthHeaders(),
            cache: "no-store",
          }),
          authenticatedFetch(`${API_BASE_URL}${apiPaths.AnchorBricks || "/api/anchor-bricks/"}`, {
            method: "GET",
            headers: getAuthHeaders(),
            cache: "no-store",
          }),
        ]);

        if (projRes.ok && isCurrent) {
          const projData = await projRes.json();
          setProjectOptions(parseSelectOptions(projData, ["id", "pk", "project_id"], ["project_name", "name"]));
        }
        if (brickRes.ok && isCurrent) {
          const brickData = await brickRes.json();
          setBrickOptions(parseSelectOptions(brickData, ["id", "pk", "anchor_brick_id"], ["name", "brick_name"]));
        }
      } catch {
        // Ignore dropdown fetch error; user can retry or see empty state
      } finally {
        if (isCurrent) setIsLoadingOptions(false);
      }
    }

    void loadDropdowns();
    return () => {
      isCurrent = false;
    };
  }, [authorized]);

  function setField(key, value) {
    setFormValues((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  async function handleProjectChange(projectId) {
    setField("project_id", projectId);
    setField("section_id", "");
    setSectionOptions([]);
    if (!projectId) return;

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Sections || "/api/sections/"}?project=${encodeURIComponent(projectId)}`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );
      if (response.ok) {
        const data = await response.json();
        setSectionOptions(parseSelectOptions(data, ["id", "pk", "section_id"], ["section_name", "name"]));
      }
    } catch {
      setSectionOptions([]);
    }
  }

  async function handleCalculate(event) {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});
    setCalcResult(null);

    if (!formValues.project_id || !formValues.section_id || !formValues.brick_1_id || !formValues.brick_2_id) {
      setFormError("Please select Project, Section, Brick 1, and Brick 2.");
      return;
    }

    setIsCalculating(true);
    const payload = {
      project_id: Number(formValues.project_id),
      section_id: Number(formValues.section_id),
      brick_1_id: Number(formValues.brick_1_id),
      brick_2_id: Number(formValues.brick_2_id),
      pi: Number(formValues.pi),
      total_height: Number(formValues.total_height),
      ...(formValues.step_dimension.trim() !== ""
        ? { step_dimension: Number(formValues.step_dimension) }
        : {}),
      id: Number(formValues.id_value),
      brick_height_source: formValues.brick_height_source,
    };

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.TwoBrickCalculate || "/api/two-brick-calculation/calculate/"}`,
        {
          method: "POST",
          headers: getAuthHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(payload),
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setFieldErrors(apiErr.fieldErrors);
        setFormError(apiErr.message || `Calculation failed (${response.status}).`);
        return;
      }

      const data = await response.json();
      setCalcResult(data);
      setLayerMultiplier(
        data?.layer_multiplier ?? data?.data?.layer_multiplier ?? data?.total_layers ?? "—"
      );

      if (isModal) {
        onSuccess?.("2 Brick calculation completed successfully.");
      }
    } catch {
      setFormError("Unable to connect to the two-brick calculation service. Please try again.");
    } finally {
      setIsCalculating(false);
    }
  }

  function handleCancel() {
    if (isModal) {
      onClose?.();
    } else {
      navigate("/Combination/TwoBrick/View");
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
    <form className="project-page-form" onSubmit={handleCalculate}>
      {/* Section 1: Project & Section Selection */}
      <section className="records-card project-add-card" style={{ marginBottom: "20px" }}>
        <div className="section-heading">
          <div>
            <h2>Project &amp; Section Selection</h2>
            <p>Fields marked with * are required.</p>
          </div>
        </div>

        <div
          className="project-form-grid master-data-form-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: "16px",
          }}
        >
          <label className="project-form-field" style={{ width: "100%" }}>
            <span>Project<strong aria-hidden="true"> *</strong></span>
            <select
              style={{ width: "100%" }}
              required
              disabled={isLoadingOptions}
              value={formValues.project_id}
              onChange={(event) => void handleProjectChange(event.target.value)}
            >
              <option value="">{isLoadingOptions ? "Loading projects..." : "Select Project"}</option>
              {projectOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            <FieldError field="project_id" errors={fieldErrors} />
          </label>

          <label className="project-form-field" style={{ width: "100%" }}>
            <span>Section<strong aria-hidden="true"> *</strong></span>
            <select
              style={{ width: "100%" }}
              required
              disabled={!formValues.project_id}
              value={formValues.section_id}
              onChange={(event) => setField("section_id", event.target.value)}
            >
              <option value="">Select Section</option>
              {sectionOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            <FieldError field="section_id" errors={fieldErrors} />
          </label>
        </div>
      </section>

      {/* Section 2: Brick & Calculation Inputs */}
      <section className="records-card project-add-card">
        <div className="section-heading">
          <div>
            <h2>Brick &amp; Calculation Inputs</h2>
            <p>Select both bricks, then enter the required dimensions.</p>
          </div>
        </div>

        <div
          className="project-form-grid master-data-form-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: "16px",
            marginBottom: "16px",
          }}
        >
          <label className="project-form-field" style={{ width: "100%" }}>
            <span>Brick 1<strong aria-hidden="true"> *</strong></span>
            <select
              style={{ width: "100%" }}
              required
              disabled={isLoadingOptions}
              value={formValues.brick_1_id}
              onChange={(event) => setField("brick_1_id", event.target.value)}
            >
              <option value="">{isLoadingOptions ? "Loading bricks..." : "Select Brick 1"}</option>
              {brickOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            <FieldError field="brick_1_id" errors={fieldErrors} />
          </label>

          <label className="project-form-field" style={{ width: "100%" }}>
            <span>Brick 2<strong aria-hidden="true"> *</strong></span>
            <select
              style={{ width: "100%" }}
              required
              disabled={isLoadingOptions}
              value={formValues.brick_2_id}
              onChange={(event) => setField("brick_2_id", event.target.value)}
            >
              <option value="">{isLoadingOptions ? "Loading bricks..." : "Select Brick 2"}</option>
              {brickOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            <FieldError field="brick_2_id" errors={fieldErrors} />
          </label>
        </div>

        {/* 4-column input row: Pi, Total Height (m), Step Dimension (mm), ID (m) */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
            gap: "16px",
            marginBottom: "16px",
          }}
        >
          <label className="project-form-field" style={{ width: "100%" }}>
            <span>Pi</span>
            <input
              type="text"
              style={{ width: "100%", backgroundColor: "#f8fafc" }}
              value={formValues.pi}
              readOnly
            />
          </label>

          <label className="project-form-field" style={{ width: "100%" }}>
            <span>Total Height (m)</span>
            <input
              type="text"
              inputMode="decimal"
              style={{ width: "100%" }}
              required
              value={formValues.total_height}
              onChange={(event) => setField("total_height", event.target.value)}
              placeholder="Enter Total Height"
            />
            <FieldError field="total_height" errors={fieldErrors} />
          </label>

          <label className="project-form-field" style={{ width: "100%" }}>
            <span>Step Dimension (mm)</span>
            <input
              type="text"
              inputMode="decimal"
              style={{ width: "100%" }}
              value={formValues.step_dimension}
              onChange={(event) => setField("step_dimension", event.target.value)}
              placeholder="Optional"
            />
            <FieldError field="step_dimension" errors={fieldErrors} />
          </label>

          <label className="project-form-field" style={{ width: "100%" }}>
            <span>ID (m)</span>
            <input
              type="text"
              inputMode="decimal"
              style={{ width: "100%" }}
              required
              value={formValues.id_value}
              onChange={(event) => setField("id_value", event.target.value)}
              placeholder="Enter ID"
            />
            <FieldError field="id_value" errors={fieldErrors} />
          </label>
        </div>

        {/* Bottom row: Brick Height Source, Automatic Layer Multiplier, Calculate Button */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            gap: "16px",
            alignItems: "end",
          }}
        >
          <label className="project-form-field" style={{ width: "100%" }}>
            <span>Brick Height Source</span>
            <select
              style={{ width: "100%" }}
              value={formValues.brick_height_source}
              onChange={(event) => setField("brick_height_source", event.target.value)}
            >
              <option value="a">a</option>
              <option value="b">b</option>
              <option value="c">c</option>
              <option value="d">d</option>
            </select>
          </label>

          <label className="project-form-field" style={{ width: "100%" }}>
            <span>Automatic Layer Multiplier</span>
            <input
              type="text"
              style={{ width: "100%", backgroundColor: "#e2e8f0" }}
              value={layerMultiplier}
              readOnly
            />
          </label>

          <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
            <button
              className="project-form-cancel"
              type="button"
              onClick={handleCancel}
              disabled={isCalculating}
            >
              Cancel
            </button>
            <button
              className="force-logout-confirm project-form-submit"
              type="submit"
              disabled={isCalculating}
              style={{ width: "100%" }}
            >
              {isCalculating ? "Calculating..." : "Calculate"}
            </button>
          </div>
        </div>

        {formError && (
          <div style={{ marginTop: "16px" }}>
            <StatusMessage type="error" message={formError} />
          </div>
        )}
        <FieldErrorSummary errors={fieldErrors} labels={twoBrickFieldLabels} />

        {calcResult && (
          <div
            style={{
              marginTop: "20px",
              padding: "16px",
              background: "#f8fafc",
              borderRadius: "8px",
              border: "1px solid #e2e8f0",
            }}
          >
            <h3 style={{ margin: "0 0 8px 0", fontSize: "15px" }}>Calculation Result</h3>
            <pre style={{ margin: 0, fontSize: "13px", overflowX: "auto" }}>
              {JSON.stringify(calcResult, null, 2)}
            </pre>
          </div>
        )}
      </section>
    </form>
  );

  if (isModal) return formContent;

  return (
    <div className="app-shell">
      <DashboardNavBar />

      <main id="top" className="content-shell project-view">
        <div className="breadcrumb">
          <span>Combination</span>
          <span className="breadcrumb-slash">/</span>
          <span style={{ cursor: "pointer" }} onClick={() => navigate("/Combination/TwoBrick/View")}>
            2 Brick
          </span>
          <span className="breadcrumb-slash">/</span>
          <strong>Calculate</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> COMBINATION WORKSPACE</div>
            <h1>2 Brick Combination Calculation</h1>
            <p className="welcome-copy">Select Project, Section and both bricks, then enter the required dimensions.</p>
          </div>
          <button className="project-form-cancel" type="button" onClick={handleCancel}>
            Back to saved calculations
          </button>
        </section>

        {formContent}
      </main>

      <DashboardFooter />
    </div>
  );
}

export default TwoBrickAdd;