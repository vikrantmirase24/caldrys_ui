import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE_URL, apiPaths } from "../../services/apiservice.js";
import { DashboardFooter } from "../../components/DashboardFooter.jsx";
import { DashboardNavBar } from "../../components/DashboardNavBar.jsx";
import { StatusMessage } from "../../components/StatusMessage.jsx";
import {
  FieldError,
  FieldErrorSummary,
} from "../../components/FieldErrorSummary.jsx";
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

  const [brickHeightSource, setBrickHeightSource] = useState("");
  const [layerMultipliers, setLayerMultipliers] = useState(null);
  const [isLoadingMultipliers, setIsLoadingMultipliers] = useState(false);
  const [multiplierError, setMultiplierError] = useState("");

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
            parseSelectOptions(
              projData,
              ["id", "pk", "project_id"],
              ["project_name", "name"]
            )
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
            parseSelectOptions(
              brickData,
              ["id", "pk", "anchor_brick_id"],
              ["name", "brick_name"]
            )
          );
        }
      } catch {
        // Ignore dropdown load errors silently
      } finally {
        if (isCurrent) setIsLoadingOptions(false);
      }
    }

    void loadDropdowns();
    return () => {
      isCurrent = false;
    };
  }, [authorized]);

  useEffect(() => {
    if (
      !authorized ||
      !formValues.brick_1_id ||
      !String(formValues.total_height_mm ?? "").trim() ||
      !brickHeightSource
    ) {
      setLayerMultipliers(null);
      setMultiplierError("");
      return;
    }

    let isCurrent = true;

    async function fetchLayerMultipliers() {
      setIsLoadingMultipliers(true);
      setMultiplierError("");
      try {
        const query = new URLSearchParams({
          brick_1: String(formValues.brick_1_id),
          total_height: String(formValues.total_height_mm).trim(),
          source: brickHeightSource,
        }).toString();

        const response = await authenticatedFetch(
          `${API_BASE_URL}${apiPaths.TwoBricksLayerMultiplier || "/api/two-bricks-layer-multiplier/"}?${query}`,
          {
            method: "GET",
            headers: getAuthHeaders(),
            cache: "no-store",
          }
        );

        if (!response.ok) {
          const apiErr = parseApiError(await response.text());
          if (isCurrent) {
            setMultiplierError(
              apiErr.message || `Unable to load multipliers (${response.status}).`
            );
          }
          return;
        }

        const responseData = await response.json();
        const data = responseData?.data ?? responseData;
        if (isCurrent) {
          setLayerMultipliers(data);
        }
      } catch {
        if (isCurrent) {
          setMultiplierError("Unable to connect to the layer multiplier service.");
        }
      } finally {
        if (isCurrent) setIsLoadingMultipliers(false);
      }
    }

    void fetchLayerMultipliers();
    return () => {
      isCurrent = false;
    };
  }, [authorized, formValues.brick_1_id, formValues.total_height_mm, brickHeightSource]);

  function getAutomaticMultiplier(sourceKey, data) {
    if (!sourceKey || !data) return "";

    const keyLower = sourceKey.toLowerCase();
    const keyUpper = sourceKey.toUpperCase();

    // Case 1: API array return kare
    if (Array.isArray(data)) {
      const match = data.find((item) => {
        const k = String(item?.source ?? item?.brick_height_source ?? item?.key ?? item?.name ?? "").toLowerCase();
        return k === keyLower;
      });
      if (match) {
        return String(match.multiplier ?? match.value ?? match.layer_multiplier ?? "");
      }
      return "";
    }

    // Case 2: API direct object return kare (e.g. { a: 10, b: 20 } ya { multiplier_a: 10 })
    const directVal =
      data[keyLower] ??
      data[keyUpper] ??
      data[`multiplier_${keyLower}`] ??
      data[`${keyLower}_multiplier`];

    return directVal !== undefined && directVal !== null ? String(directVal) : "";
  }

  const automaticLayerMultiplier =
    layerMultipliers?.automatic_layer_multiplier !== undefined &&
      layerMultipliers?.automatic_layer_multiplier !== null
      ? String(layerMultipliers.automatic_layer_multiplier)
      : "";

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
        `${API_BASE_URL}${apiPaths.EquipmentSectionsList}${encodeURIComponent(
          equipmentId
        )}/`,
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
      setFormError(
        "Please select Project, Equipment, Section, Brick 1, and Brick 2."
      );
      return;
    }

    setIsCalculating(true);
    const payload = {
      brick_1_id: Number(formValues.brick_1_id),
      brick_2_id: Number(formValues.brick_2_id),
      pi: Number(formValues.pi),
      total_height_mm: Number(formValues.total_height_mm),
      ...(formValues.step_mm.trim() !== ""
        ? { step_mm: Number(formValues.step_mm) }
        : {}),
      base_id_mm: Number(formValues.base_id_mm),
      // handleCalculate ke payload me:
      brick_height_source: brickHeightSource,
      layer_multiplier: automaticLayerMultiplier,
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
        setFormError(
          apiErr.message || `Calculation failed (${response.status}).`
        );
        return;
      }

      const data = await response.json();
      setCalcResult(data);
      setLayerMultiplier(
        data?.rows?.[0]?.layer_multiplier ?? data?.summary?.layer_count ?? "—"
      );

      if (isModal) {
        onSuccess?.("2 Brick calculation completed successfully.");
      }
    } catch {
      setFormError(
        "Unable to connect to the two-brick calculation service. Please try again."
      );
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

  const selectedSectionLabel =
    sectionOptions.find((opt) => opt.value === String(formValues.section_id))
      ?.label || "—";
  const selectedBrick1Label =
    brickOptions.find((opt) => opt.value === String(formValues.brick_1_id))
      ?.label || "—";
  const selectedBrick2Label =
    brickOptions.find((opt) => opt.value === String(formValues.brick_2_id))
      ?.label || "—";

  const calcRows = Array.isArray(calcResult?.rows) ? calcResult.rows : [];
  const calcSummary = calcResult?.summary || {};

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
            <span>
              Project<strong aria-hidden="true"> *</strong>
            </span>
            <SearchableSelect
              options={projectOptions}
              value={formValues.project_id}
              onChange={(val) => setField("project_id", val)}
              disabled={isLoadingOptions}
              required
              placeholder={
                isLoadingOptions ? "Loading projects..." : "Select Project"
              }
              searchPlaceholder="Search project..."
              ariaInvalid={Boolean(fieldErrors.project_id)}
              ariaDescribedBy={
                fieldErrors.project_id ? "project_id-error" : undefined
              }
            />
            <FieldError field="project_id" errors={fieldErrors} />
          </div>

          <div className="project-form-field" style={{ width: "100%" }}>
            <span>
              Equipment<strong aria-hidden="true"> *</strong>
            </span>
            <SearchableSelect
              options={equipmentOptions}
              value={formValues.equipment_id}
              onChange={(val) => void handleEquipmentChange(val)}
              disabled={isLoadingOptions}
              required
              placeholder={
                isLoadingOptions ? "Loading equipments..." : "Select Equipment"
              }
              searchPlaceholder="Search equipment..."
              ariaInvalid={Boolean(fieldErrors.equipment_id)}
              ariaDescribedBy={
                fieldErrors.equipment_id ? "equipment_id-error" : undefined
              }
            />
            <FieldError field="equipment_id" errors={fieldErrors} />
          </div>

          <div className="project-form-field" style={{ width: "100%" }}>
            <span>
              Section<strong aria-hidden="true"> *</strong>
            </span>
            <SearchableSelect
              options={sectionOptions}
              value={formValues.section_id}
              onChange={(val) => setField("section_id", val)}
              disabled={!formValues.equipment_id || isLoadingSections}
              isLoading={isLoadingSections}
              required
              placeholder={
                isLoadingSections ? "Loading sections..." : "Select Section"
              }
              searchPlaceholder="Search section..."
              ariaInvalid={Boolean(fieldErrors.section_id)}
              ariaDescribedBy={
                fieldErrors.section_id ? "section_id-error" : undefined
              }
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
            <span>
              Brick 1<strong aria-hidden="true"> *</strong>
            </span>
            <SearchableSelect
              options={brickOptions}
              value={formValues.brick_1_id}
              onChange={(val) => setField("brick_1_id", val)}
              disabled={isLoadingOptions}
              required
              placeholder={
                isLoadingOptions ? "Loading bricks..." : "Select Brick 1"
              }
              searchPlaceholder="Search brick 1..."
              ariaInvalid={Boolean(fieldErrors.brick_1_id)}
              ariaDescribedBy={
                fieldErrors.brick_1_id ? "brick_1_id-error" : undefined
              }
            />
            <FieldError field="brick_1_id" errors={fieldErrors} />
          </div>

          <div className="project-form-field" style={{ width: "100%" }}>
            <span>
              Brick 2<strong aria-hidden="true"> *</strong>
            </span>
            <SearchableSelect
              options={brickOptions}
              value={formValues.brick_2_id}
              onChange={(val) => setField("brick_2_id", val)}
              disabled={isLoadingOptions}
              required
              placeholder={
                isLoadingOptions ? "Loading bricks..." : "Select Brick 2"
              }
              searchPlaceholder="Search brick 2..."
              ariaInvalid={Boolean(fieldErrors.brick_2_id)}
              ariaDescribedBy={
                fieldErrors.brick_2_id ? "brick_2_id-error" : undefined
              }
            />
            <FieldError field="brick_2_id" errors={fieldErrors} />
          </div>
        </div>

        {/* 4-column input row: Pi, Total Height (mm), Step (mm), Base ID (mm) */}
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
            <span>Total Height (mm)</span>
            <input
              type="text"
              inputMode="decimal"
              style={{ width: "100%" }}
              required
              value={formValues.total_height_mm}
              onChange={(event) =>
                setField("total_height_mm", event.target.value)
              }
              placeholder="e.g. 3000.0"
            />
            <FieldError field="total_height_mm" errors={fieldErrors} />
          </label>

          <label className="project-form-field" style={{ width: "100%" }}>
            <span>Step (mm)</span>
            <input
              type="text"
              inputMode="decimal"
              style={{ width: "100%" }}
              value={formValues.step_mm}
              onChange={(event) => setField("step_mm", event.target.value)}
              placeholder="e.g. 0.5 (Optional)"
            />
            <FieldError field="step_mm" errors={fieldErrors} />
          </label>

          <label className="project-form-field" style={{ width: "100%" }}>
            <span>Base ID (mm)</span>
            <input
              type="text"
              inputMode="decimal"
              style={{ width: "100%" }}
              required
              value={formValues.base_id_mm}
              onChange={(event) => setField("base_id_mm", event.target.value)}
              placeholder="e.g. 500.0"
            />
            <FieldError field="base_id_mm" errors={fieldErrors} />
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
          <label className="project-form-field" style={{ width: "100%", margin: 0 }}>
            <span>
              Brick Height Source<strong aria-hidden="true"> *</strong>
            </span>
            <select
              style={{ width: "100%" }}
              required
              value={brickHeightSource}
              onChange={(event) => setBrickHeightSource(event.target.value)}
            >
              <option value="">Select source</option>
              {BRICK_HEIGHT_SOURCE_OPTIONS.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="project-form-field" style={{ width: "100%", margin: 0 }}>
            <span>Automatic Layer Multiplier</span>
            <input
              type="text"
              style={{ width: "100%", backgroundColor: "#f8fafc" }}
              value={
                isLoadingMultipliers
                  ? "Loading..."
                  : automaticLayerMultiplier !== ""
                    ? automaticLayerMultiplier
                    : "—"
              }
              readOnly
              placeholder="—"
            />
          </label>

          <div
            style={{
              display: "flex",
              gap: "10px",
              justifyContent: "flex-end",
              alignItems: "center",
            }}
          >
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

        {multiplierError && (
          <div style={{ marginTop: "8px" }}>
            <span style={{ color: "#dc2626", fontSize: "12px" }}>
              {multiplierError}
            </span>
          </div>
        )}

        {formError && (
          <div style={{ marginTop: "16px" }}>
            <StatusMessage type="error" message={formError} />
          </div>
        )}
        <FieldErrorSummary errors={fieldErrors} labels={twoBrickFieldLabels} />
      </section>

      {/* Section 3: Calculated Layer Details Table */}
      {calcResult && (
        <section
          className="records-card project-add-card"
          style={{
            marginTop: "20px",
            padding: "20px",
            borderRadius: "8px",
            border: "1px solid #e2e8f0",
            background: "#ffffff",
          }}
        >
          {/* Header */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              borderBottom: "1px solid #e2e8f0",
              paddingBottom: "12px",
              marginBottom: "16px",
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 600 }}>
                Calculated Layer Details
              </h2>
              <p
                style={{
                  margin: "4px 0 0 0",
                  fontSize: "13px",
                  color: "#64748b",
                }}
              >
                Calculated {calcSummary.layer_count ?? calcRows.length} layer
                row(s). Review the values before saving.
              </p>
            </div>
            {/* <button
              type="button"
              style={{
                backgroundColor: "#22a047",
                color: "#ffffff",
                border: "none",
                borderRadius: "6px",
                padding: "8px 16px",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Save Calculation
            </button> */}
          </div>

          {/* Scrollable Table */}
          <div style={{ overflowX: "auto", width: "100%" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "12.5px",
                whiteSpace: "nowrap",
                textAlign: "center",
              }}
            >
              <thead>
                <tr
                  style={{
                    borderBottom: "2px solid #cbd5e1",
                    backgroundColor: "#f8fafc",
                  }}
                >
                  {[
                    "Sl No",
                    "Section Name",
                    "Layer",
                    "Pi",
                    "Total Height (mm)",
                    "Step (mm)",
                    "ID (mm)",
                    "Brick 1",
                    "Brick 2",
                    "Brick Height (mm)",
                    "Brick Thk (mm)",
                    "OD (mm)",
                    "Cir ID (mm)",
                    "Cir Mean (mm)",
                    "Cir OD (mm)",
                    "Avg Brick (mm)",
                    "No of Brick",
                    "Brick 1 Nos",
                    "Brick 2 Nos",
                    "Layer Multiplier",
                    "Sum Bricks",
                  ].map((header) => (
                    <th
                      key={header}
                      style={{
                        padding: "10px 12px",
                        fontWeight: 600,
                        color: "#1e293b",
                        borderRight: "1px solid #e2e8f0",
                      }}
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {calcRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={21}
                      style={{ padding: "16px", color: "#64748b" }}
                    >
                      No layer rows returned.
                    </td>
                  </tr>
                ) : (
                  calcRows.map((row, index) => (
                    <tr
                      key={row.layer ?? index}
                      style={{
                        borderBottom: "1px solid #e2e8f0",
                        backgroundColor:
                          index % 2 === 0 ? "#ffffff" : "#f8fafc",
                      }}
                    >
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {index + 1}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {selectedSectionLabel}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {row.layer ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {Number(formValues.pi).toFixed(3)}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {row.total_height_mm ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {row.step_mm ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {row.id_mm ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {selectedBrick1Label}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {selectedBrick2Label}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {brickHeightSource} ({row.brick_height_mm ?? "—"})
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {row.brick_thk_mm ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {row.od_mm ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {row.cir_id_mm ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {row.cir_mean_mm ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {row.cir_od_mm ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {row.avg_brick_mm ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {row.no_of_brick ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {row.brick_1_nos ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {row.brick_2_nos ?? "—"}
                      </td>
                      <td
                        style={{
                          padding: "10px 12px",
                          borderRight: "1px solid #e2e8f0",
                        }}
                      >
                        {row.layer_multiplier ?? "—"}
                      </td>
                      <td style={{ padding: "10px 12px", fontWeight: 600 }}>
                        {row.sum_bricks ?? "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Footer Totals */}
          <div
            style={{
              marginTop: "14px",
              paddingTop: "10px",
              borderTop: "1px solid #e2e8f0",
              fontSize: "13px",
              fontWeight: 600,
              color: "#0f172a",
            }}
          >
            Brick 1 Total: {calcSummary.total_brick_1 ?? 0} | Brick 2 Total:{" "}
            {calcSummary.total_brick_2 ?? 0} | Total Bricks:{" "}
            {calcSummary.grand_total ?? 0}
          </div>
        </section>
      )}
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
          <span
            style={{ cursor: "pointer" }}
            onClick={() => navigate("/Combination/TwoBrick/View")}
          >
            2 Brick
          </span>
          <span className="breadcrumb-slash">/</span>
          <strong>Calculate</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow">
              <span className="eyebrow-dot" /> COMBINATION WORKSPACE
            </div>
            <h1>2 Brick Combination Calculation</h1>
            <p className="welcome-copy">
              Select Project, Equipment, Section and both bricks, then enter the
              required dimensions.
            </p>
          </div>
          <button
            className="project-form-cancel"
            type="button"
            onClick={handleCancel}
          >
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