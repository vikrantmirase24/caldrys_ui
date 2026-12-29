import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE_URL, apiPaths } from "../../services/apiservice.js";
import { DashboardFooter } from "../../components/DashboardFooter.jsx";
import { DashboardNavBar } from "../../components/DashboardNavBar.jsx";
import { StatusMessage } from "../../components/StatusMessage.jsx";
import { FieldError, FieldErrorSummary } from "../../components/FieldErrorSummary.jsx";
import { SearchableSelect } from "../../components/SearchableSelect.jsx";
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

const BRICK_HEIGHT_SOURCE_OPTIONS = [
  { value: "a", label: "a" },
  { value: "b", label: "b" },
  { value: "c", label: "c" },
  { value: "d", label: "d" },
];

export function TwoBrickAdd({ isModal = false, onClose, onSuccess }) {
  const navigate = useNavigate();

  const [authorized, setAuthorized] = useState(false);
  const [formValues, setFormValues] = useState(initialTwoBrickForm);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  const [projectOptions, setProjectOptions] = useState([]);
  const [equipmentOptions, setEquipmentOptions] = useState([]);
  const [sectionOptions, setSectionOptions] = useState([]);
  const [brickOptions, setBrickOptions] = useState([]);
  const [isLoadingOptions, setIsLoadingOptions] = useState(true);
  const [isLoadingSections, setIsLoadingSections] = useState(false);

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
        const [projRes, equipRes, brickRes] = await Promise.all([
          authenticatedFetch(`${API_BASE_URL}${apiPaths.Projects}`, {
            method: "GET",
            headers: getAuthHeaders(),
            cache: "no-store",
          }),
          authenticatedFetch(`${API_BASE_URL}${apiPaths.EquipmentsAll}`, {
            method: "GET",
            headers: getAuthHeaders(),
            cache: "no-store",
          }),
          authenticatedFetch(`${API_BASE_URL}${apiPaths.AnchorBricks}`, {
            method: "GET",
            headers: getAuthHeaders(),
            cache: "no-store",
          }),
        ]);

        if (projRes.ok && isCurrent) {
          const projData = await projRes.json();
          setProjectOptions(
            parseSelectOptions(projData, ["id", "pk", "project_id"], ["project_name", "name"])
          );
        }
        if (equipRes.ok && isCurrent) {
          const equipData = await equipRes.json();
          setEquipmentOptions(
            parseSelectOptions(
              equipData,
              ["id", "pk", "equipment_id"],
              ["equipment_name", "name", "title"]
            )
          );
        }
        if (brickRes.ok && isCurrent) {
          const brickData = await brickRes.json();
          setBrickOptions(
            parseSelectOptions(brickData, ["id", "pk", "anchor_brick_id"], ["name", "brick_name"])
          );
        }
      } catch {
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

  async function handleEquipmentChange(equipmentId) {
    setField("equipment_id", equipmentId);
    setField("section_id", "");
    setSectionOptions([]);

    if (!equipmentId) return;

    setIsLoadingSections(true);
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.EquipmentSectionsList}${encodeURIComponent(equipmentId)}/`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) {
        setSectionOptions([]);
        return;
      }

      const data = await response.json();
      setSectionOptions(
        parseSelectOptions(
          data,
          ["id", "pk", "section_id"],
          ["section_name", "name", "title"]
        )
      );
    } catch {
      setSectionOptions([]);
    } finally {
      setIsLoadingSections(false);
    }
  }

  async function handleCalculate(event) {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});
    setCalcResult(null);

    if (
      !formValues.project_id ||
      !formValues.equipment_id ||
      !formValues.section_id ||
      !formValues.brick_1_id ||
      !formValues.brick_2_id
    ) {
      setFormError("Please select Project, Equipment, Section, Brick 1, and Brick 2.");
      return;
    }

    setIsCalculating(true);
    const payload = {
      project_id: Number(formValues.project_id),
      equipment_id: Number(formValues.equipment_id),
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
        `${API_BASE_URL}${apiPaths.TwoBrickCalculate}`,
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
      {/* Section 1: Project, Equipment & Section Selection */}
      <section
        className="records-card project-add-card"
        style={{
          marginBottom: "20px",
          overflow: "visible",
          position: "relative",
          zIndex: 20,
        }}
      >
        <div className="section-heading">
          <div>
            <h2>Project, Equipment &amp; Section Selection</h2>
            <p>Fields marked with * are required.</p>
          </div>
        </div>

        <div
          className="project-form-grid master-data-form-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            gap: "16px",
          }}
        >
          <div className="project-form-field" style={{ width: "100%" }}>
            <span>Project<strong aria-hidden="true"> *</strong></span>
            <SearchableSelect
              options={projectOptions}
              value={formValues.project_id}
              onChange={(val) => setField("project_id", val)}
              disabled={isLoadingOptions}
              required
              placeholder={isLoadingOptions ? "Loading projects..." : "Select Project"}
              searchPlaceholder="Search project..."
              ariaInvalid={Boolean(fieldErrors.project_id)}
              ariaDescribedBy={fieldErrors.project_id ? "project_id-error" : undefined}
            />
            <FieldError field="project_id" errors={fieldErrors} />
          </div>

          <div className="project-form-field" style={{ width: "100%" }}>
            <span>Equipment<strong aria-hidden="true"> *</strong></span>
            <SearchableSelect
              options={equipmentOptions}
              value={formValues.equipment_id}
              onChange={(val) => void handleEquipmentChange(val)}
              disabled={isLoadingOptions}
              required
              placeholder={isLoadingOptions ? "Loading equipments..." : "Select Equipment"}
              searchPlaceholder="Search equipment..."
              ariaInvalid={Boolean(fieldErrors.equipment_id)}
              ariaDescribedBy={fieldErrors.equipment_id ? "equipment_id-error" : undefined}
            />
            <FieldError field="equipment_id" errors={fieldErrors} />
          </div>

          <div className="project-form-field" style={{ width: "100%" }}>
            <span>Section<strong aria-hidden="true"> *</strong></span>
            <SearchableSelect
              options={sectionOptions}
              value={formValues.section_id}
              onChange={(val) => setField("section_id", val)}
              disabled={!formValues.equipment_id || isLoadingSections}
              isLoading={isLoadingSections}
              required
              placeholder={isLoadingSections ? "Loading sections..." : "Select Section"}
              searchPlaceholder="Search section..."
              ariaInvalid={Boolean(fieldErrors.section_id)}
              ariaDescribedBy={fieldErrors.section_id ? "section_id-error" : undefined}
            />
            <FieldError field="section_id" errors={fieldErrors} />
          </div>
        </div>
      </section>

      {/* Section 2: Brick & Calculation Inputs */}
      <section
        className="records-card project-add-card"
        style={{
          overflow: "visible",
          position: "relative",
          zIndex: 10,
        }}
      >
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
          <div className="project-form-field" style={{ width: "100%" }}>
            <span>Brick 1<strong aria-hidden="true"> *</strong></span>
            <SearchableSelect
              options={brickOptions}
              value={formValues.brick_1_id}
              onChange={(val) => setField("brick_1_id", val)}
              disabled={isLoadingOptions}
              required
              placeholder={isLoadingOptions ? "Loading bricks..." : "Select Brick 1"}
              searchPlaceholder="Search brick 1..."
              ariaInvalid={Boolean(fieldErrors.brick_1_id)}
              ariaDescribedBy={fieldErrors.brick_1_id ? "brick_1_id-error" : undefined}
            />
            <FieldError field="brick_1_id" errors={fieldErrors} />
          </div>

          <div className="project-form-field" style={{ width: "100%" }}>
            <span>Brick 2<strong aria-hidden="true"> *</strong></span>
            <SearchableSelect
              options={brickOptions}
              value={formValues.brick_2_id}
              onChange={(val) => setField("brick_2_id", val)}
              disabled={isLoadingOptions}
              required
              placeholder={isLoadingOptions ? "Loading bricks..." : "Select Brick 2"}
              searchPlaceholder="Search brick 2..."
              ariaInvalid={Boolean(fieldErrors.brick_2_id)}
              ariaDescribedBy={fieldErrors.brick_2_id ? "brick_2_id-error" : undefined}
            />
            <FieldError field="brick_2_id" errors={fieldErrors} />
          </div>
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
          <div className="project-form-field" style={{ width: "100%" }}>
            <span>Brick Height Source</span>
            <SearchableSelect
              options={BRICK_HEIGHT_SOURCE_OPTIONS}
              value={formValues.brick_height_source}
              onChange={(val) => setField("brick_height_source", val)}
              placeholder="Select source"
              searchPlaceholder="Search source..."
            />
          </div>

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
            <p className="welcome-copy">Select Project, Equipment, Section and both bricks, then enter the required dimensions.</p>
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