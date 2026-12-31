import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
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
    initialFormValues,
    itemTypeOptions,
    parseGeometryOptions,
} from "./anchorBrickUtils.js";
import "../../styles/workspace.css";

const DIMENSION_KEYS = [
    { key: "a", label: "A" },
    { key: "b", label: "B" },
    { key: "c", label: "C" },
    { key: "d", label: "D" },
    { key: "e1", label: "E1" },
    { key: "e2", label: "E2" },
    { key: "f1", label: "F1" },
    { key: "f2", label: "F2" },
    { key: "g1", label: "G1" },
    { key: "g2", label: "G2" },
];

const initialCalcResults = {
    avg: "",
    area: "",
    vol: "",
    dia: "",
};

function extractCalcValue(source, keys) {
    if (!source || typeof source !== "object") return "";
    for (const key of keys) {
        const val = source[key];
        if (val !== undefined && val !== null && val !== "") {
            return String(val);
        }
    }
    return "";
}

const DECIMAL_REQUIRED_REGEX = /^\d+\.\d{1,3}$/;

function isValidMmDecimal(value) {
    return DECIMAL_REQUIRED_REGEX.test(String(value ?? "").trim());
}

export function AnchorBrickAdd({ isModal = false, onClose, onSuccess }) {
    const navigate = useNavigate();

    const [authorized, setAuthorized] = useState(false);
    const [formValues, setFormValues] = useState({
        ...initialFormValues,
        e1: "",
        e2: "",
        f1: "",
        f2: "",
        g1: "",
        g2: "",
    });
    const [formError, setFormError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});
    const [isSubmitting, setIsSubmitting] = useState(false);

    const [geometryOptions, setGeometryOptions] = useState([]);
    const [isLoadingGeometries, setIsLoadingGeometries] = useState(true);
    const [geometryLoadError, setGeometryLoadError] = useState("");
    const [geometryReloadVersion, setGeometryReloadVersion] = useState(0);
    const [geometrySearch, setGeometrySearch] = useState("");

    const [selectedGeometryDetail, setSelectedGeometryDetail] = useState(null);
    const [isLoadingGeometryDetail, setIsLoadingGeometryDetail] = useState(false);

    // Calculation state
    const [calcResults, setCalcResults] = useState(initialCalcResults);
    const [isCalculating, setIsCalculating] = useState(false);
    const [calcError, setCalcError] = useState("");

    function setDimensionField(key, value) {
        // Sirf numbers aur decimal ke baad max 3 digits allow karein
        if (value === "" || /^\d*(\.\d{0,3})?$/.test(value)) {
            setField(key, value);
        }
    }

    useEffect(() => {
        if (!isModal) {
            document.title = "Add Anchor Brick | Calderys";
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

        const timer = window.setTimeout(async () => {
            setIsLoadingGeometries(true);
            try {
                const trimmedSearch = geometrySearch.trim();
                const queryString = trimmedSearch
                    ? `?search=${encodeURIComponent(trimmedSearch)}`
                    : "";

                const response = await authenticatedFetch(
                    `${API_BASE_URL}${apiPaths.GeometriesMaterialsName}${queryString}`,
                    {
                        method: "GET",
                        headers: getAuthHeaders(),
                        cache: "no-store",
                    }
                );

                if (!response.ok) {
                    const apiErr = parseApiError(await response.text());
                    if (isCurrent) {
                        setGeometryLoadError(
                            apiErr.message || `Unable to load geometries (${response.status}).`
                        );
                    }
                    return;
                }

                let responseData;
                try {
                    responseData = await response.json();
                } catch {
                    if (isCurrent) setGeometryLoadError("The geometries API returned invalid JSON.");
                    return;
                }

                const result = parseGeometryOptions(responseData);
                if (result.error) {
                    if (isCurrent) setGeometryLoadError(result.error);
                    return;
                }

                if (isCurrent) {
                    setGeometryLoadError("");
                    setGeometryOptions(result.options);
                }
            } catch {
                if (isCurrent) {
                    setGeometryLoadError(
                        "Unable to connect to the geometries service. Please try again."
                    );
                }
            } finally {
                if (isCurrent) setIsLoadingGeometries(false);
            }
        }, 300);

        return () => {
            isCurrent = false;
            window.clearTimeout(timer);
        };
    }, [authorized, geometryReloadVersion, geometrySearch]);

    function setField(key, value) {
        setFormValues((current) => ({ ...current, [key]: value }));
        setFieldErrors((current) => {
            if (!(key in current)) return current;
            const next = { ...current };
            delete next[key];
            return next;
        });
    }

    async function handleGeometryChange(geometryId) {
        setField("geometry", geometryId);
        setCalcResults(initialCalcResults);
        setCalcError("");

        if (!geometryId) {
            setSelectedGeometryDetail(null);
            return;
        }

        setIsLoadingGeometryDetail(true);
        try {
            const response = await authenticatedFetch(
                `${API_BASE_URL}${apiPaths.Geometries}${encodeURIComponent(geometryId)}/`,
                {
                    method: "GET",
                    headers: getAuthHeaders(),
                    cache: "no-store",
                }
            );

            if (!response.ok) {
                setSelectedGeometryDetail(null);
                return;
            }

            const responseData = await response.json();
            const detail = responseData?.data ?? responseData;
            setSelectedGeometryDetail(detail);

            setFormValues((current) => {
                const next = { ...current, geometry: geometryId };
                DIMENSION_KEYS.forEach(({ key }) => {
                    if (!detail?.[key]) {
                        next[key] = "";
                    }
                });
                return next;
            });
        } catch {
            setSelectedGeometryDetail(null);
        } finally {
            setIsLoadingGeometryDetail(false);
        }
    }

    async function handleCalculate() {
        setCalcError("");
        if (!formValues.geometry) {
            setCalcError("Please select a geometry first.");
            return;
        }

        const inputs = {};
        const activeDims = selectedGeometryDetail
            ? DIMENSION_KEYS.filter(({ key }) => Boolean(selectedGeometryDetail[key]))
            : [];

        for (const { key, label } of activeDims) {
            const rawVal = String(formValues[key] ?? "").trim();
            if (rawVal === "") {
                setCalcError(`Please enter value for ${label} before calculating.`);
                return;
            }
            if (!isValidMmDecimal(rawVal)) {
                setCalcError(`${label} must be a decimal value with 1 to 3 digits after decimal (e.g. 230.000).`);
                return;
            }
            const numVal = Number(rawVal);
            if (Number.isNaN(numVal)) {
                setCalcError(`Please enter a valid number for ${label}.`);
                return;
            }
            inputs[key] = numVal;
        }

        setIsCalculating(true);
        try {
            const response = await authenticatedFetch(
                `${API_BASE_URL}${apiPaths.EvaluateCalculation || "/api/calculations/evaluate/"}`,
                {
                    method: "POST",
                    headers: getAuthHeaders({ "Content-Type": "application/json" }),
                    body: JSON.stringify({
                        geometry_id: Number(formValues.geometry),
                        inputs,
                    }),
                }
            );

            if (!response.ok) {
                const apiErr = parseApiError(await response.text());
                setCalcError(apiErr.message || `Calculation failed (${response.status}).`);
                return;
            }

            const responseData = await response.json();
            const resultObj =
                responseData?.results ??
                responseData?.outputs ??
                responseData?.data?.results ??
                responseData?.data?.outputs ??
                responseData?.data ??
                responseData;

            setCalcResults({
                avg: extractCalcValue(resultObj, ["avg", "AVG"]),
                area: extractCalcValue(resultObj, ["area", "AREA"]),
                vol: extractCalcValue(resultObj, ["vol", "VOL", "volume", "VOLUME"]),
                dia: extractCalcValue(resultObj, ["dia", "DIA"]),
            });
        } catch {
            setCalcError("Unable to connect to the calculation service. Please try again.");
        } finally {
            setIsCalculating(false);
        }
    }

    function handleCancel() {
        if (isModal) {
            onClose?.();
        } else {
            navigate("/AnchorBrick/View");
        }
    }

    async function handleSubmit(event) {
        event.preventDefault();
        setFormError("");
        setFieldErrors({});
        const activeDims = selectedGeometryDetail
            ? DIMENSION_KEYS.filter(({ key }) => Boolean(selectedGeometryDetail[key]))
            : [];

        const dimErrors = {};
        for (const { key, label } of activeDims) {
            const rawVal = String(formValues[key] ?? "").trim();
            if (!isValidMmDecimal(rawVal)) {
                dimErrors[key] = `${label} must include a decimal value (e.g. 230.000).`;
            }
        }

        if (Object.keys(dimErrors).length > 0) {
            setFieldErrors(dimErrors);
            setFormError("Please enter valid decimal values (1 to 3 decimal places) for all mm dimensions.");
            return;
        }
        const filledCalcCount = [
            calcResults.avg,
            calcResults.area,
            calcResults.vol,
            calcResults.dia,
        ].filter((val) => String(val ?? "").trim() !== "").length;

        if (filledCalcCount < 2) {
            setFormError(
                "Please calculate first. At least 2 values among AVG, AREA, VOL, and DIA are required before saving."
            );
            return;
        }
        setIsSubmitting(true);

        const payload = {
            name: formValues.name.trim(),
            item_type: formValues.item_type.trim(),
            geometry: Number(formValues.geometry),
            status: formValues.status,
        };

        DIMENSION_KEYS.forEach(({ key }) => {
            if (selectedGeometryDetail?.[key]) {
                payload[key] = String(formValues[key] ?? "").trim();
            }
        });

        try {
            const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.AnchorBricks}`, {
                method: "POST",
                headers: getAuthHeaders({ "Content-Type": "application/json" }),
                body: JSON.stringify(payload),
            });

            if (!response.ok) {
                const apiError = parseApiError(await response.text());
                setFieldErrors(apiError.fieldErrors);
                setFormError(
                    apiError.message || `Unable to create anchor brick (${response.status}).`
                );
                return;
            }

            if (isModal) {
                onSuccess?.("Anchor brick added successfully.");
            } else {
                navigate("/AnchorBrick/View", {
                    state: { toast: { type: "success", message: "Anchor brick added successfully." } },
                });
            }
        } catch {
            setFormError("Unable to connect to the anchor brick service. Please try again.");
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

    function formatFormula(value) {
        const text = String(value ?? "").trim();
        return text !== "" ? text : "Not configured";
    }

    const activeDimensions = selectedGeometryDetail
        ? DIMENSION_KEYS.filter(({ key }) => Boolean(selectedGeometryDetail[key]))
        : [];

    const formContent = (
        <section className="records-card project-add-card" aria-labelledby="anchor-brick-form-title">
            <div className="section-heading">
                <div>
                    <h2 id="anchor-brick-form-title">Add anchor brick</h2>
                    <p>Fields marked with * are required.</p>
                </div>
            </div>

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
                        <span>Name<strong aria-hidden="true"> *</strong></span>
                        <input
                            type="text"
                            style={{ width: "100%" }}
                            autoComplete="off"
                            required
                            aria-invalid={Boolean(fieldErrors.name)}
                            aria-describedby={fieldErrors.name ? "name-error" : undefined}
                            value={formValues.name}
                            onChange={(event) => setField("name", event.target.value)}
                            placeholder="e.g. kj"
                        />
                        <FieldError field="name" errors={fieldErrors} />
                    </label>

                    <label className="project-form-field" style={{ width: "100%" }}>
                        <span>Item type<strong aria-hidden="true"> *</strong></span>
                        <select
                            style={{ width: "100%" }}
                            required
                            aria-invalid={Boolean(fieldErrors.item_type)}
                            aria-describedby={fieldErrors.item_type ? "item_type-error" : undefined}
                            value={formValues.item_type}
                            onChange={(event) => setField("item_type", event.target.value)}
                        >
                            <option value="">Select item type</option>
                            {itemTypeOptions.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                        <FieldError field="item_type" errors={fieldErrors} />
                    </label>

                    <div className="project-form-field" style={{ width: "100%" }}>
                        <span>Geometry<strong aria-hidden="true"> *</strong></span>
                        <SearchableSelect
                            options={geometryOptions}
                            value={formValues.geometry}
                            onChange={(val) => void handleGeometryChange(val)}
                            onSearchChange={(q) => setGeometrySearch(q)}
                            isLoading={isLoadingGeometries}
                            required
                            placeholder="Select geometry"
                            searchPlaceholder="Search geometry..."
                            ariaInvalid={Boolean(fieldErrors.geometry)}
                            ariaDescribedBy={fieldErrors.geometry ? "geometry-error" : undefined}
                        />
                        <FieldError field="geometry" errors={fieldErrors} />
                    </div>

                    <label className="project-form-field" style={{ width: "100%" }}>
                        <span>Status<strong aria-hidden="true"> *</strong></span>
                        <select
                            style={{ width: "100%" }}
                            required
                            aria-invalid={Boolean(fieldErrors.status)}
                            aria-describedby={fieldErrors.status ? "status-error" : undefined}
                            value={formValues.status}
                            onChange={(event) => setField("status", event.target.value)}
                        >
                            <option value="Active">Active</option>
                            <option value="Inactive">Inactive</option>
                        </select>
                        <FieldError field="status" errors={fieldErrors} />
                    </label>

                    {isLoadingGeometryDetail && (
                        <div style={{ gridColumn: "1 / -1", fontSize: "14px" }}>
                            Loading geometry fields...
                        </div>
                    )}

                    {!isLoadingGeometryDetail && selectedGeometryDetail && (
                        <div
                            style={{
                                gridColumn: "1 / -1",
                                backgroundColor: "#f8fafc",
                                border: "1px solid #e2e8f0",
                                borderRadius: "8px",
                                padding: "12px 16px",
                                display: "grid",
                                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                                gap: "8px 24px",
                                fontSize: "13px",
                                color: "#334155",
                            }}
                        >
                            <div>
                                <strong>AREA:</strong>{" "}
                                <span style={{ fontFamily: "monospace", color: selectedGeometryDetail.area ? "#0f172a" : "#64748b" }}>
                                    {formatFormula(selectedGeometryDetail.area)}
                                </span>
                            </div>
                            <div>
                                <strong>DIA:</strong>{" "}
                                <span style={{ fontFamily: "monospace", color: selectedGeometryDetail.dia ? "#0f172a" : "#64748b" }}>
                                    {formatFormula(selectedGeometryDetail.dia)}
                                </span>
                            </div>
                            <div>
                                <strong>AVG:</strong>{" "}
                                <span style={{ fontFamily: "monospace", color: selectedGeometryDetail.avg ? "#0f172a" : "#64748b" }}>
                                    {formatFormula(selectedGeometryDetail.avg)}
                                </span>
                            </div>
                            <div>
                                <strong>VOL:</strong>{" "}
                                <span style={{ fontFamily: "monospace", color: selectedGeometryDetail.volume ? "#0f172a" : "#64748b" }}>
                                    {formatFormula(selectedGeometryDetail.volume)}
                                </span>
                            </div>
                        </div>
                    )}

                    {/* Dynamic Dimensions: 3 inputs per row + Calculate button + Outputs */}
                    {!isLoadingGeometryDetail && activeDimensions.length > 0 && (
                        <>
                            <div
                                style={{
                                    gridColumn: "1 / -1",
                                    display: "grid",
                                    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                                    gap: "16px",
                                }}
                            >
                                {activeDimensions.map(({ key, label }) => (
                                    <label className="project-form-field" key={key} style={{ width: "100%" }}>
                                        <span>
                                            {label}
                                            <strong aria-hidden="true"> *</strong>
                                        </span>
                                        <input
                                            type="text"
                                            style={{ width: "100%" }}
                                            inputMode="decimal"
                                            autoComplete="off"
                                            required
                                            aria-invalid={Boolean(fieldErrors[key])}
                                            aria-describedby={fieldErrors[key] ? `${key}-error` : undefined}
                                            value={formValues[key] ?? ""}
                                            onChange={(event) => setDimensionField(key, event.target.value)}
                                            placeholder={`Enter ${label}`}
                                        />
                                        <FieldError field={key} errors={fieldErrors} />
                                    </label>
                                ))}
                            </div>

                            {/* Small Calculate Button */}
                            <div
                                style={{
                                    gridColumn: "1 / -1",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    gap: "12px",
                                    flexWrap: "wrap",
                                }}
                            >
                                <div style={{ flex: 1 }}>
                                    {calcError && <StatusMessage type="error" message={calcError} />}
                                </div>
                                <button
                                    type="button"
                                    className="force-logout-confirm project-form-submit"
                                    onClick={() => void handleCalculate()}
                                    disabled={isCalculating}
                                    style={{
                                        padding: "0 16px",
                                        fontSize: "13px",
                                        height: "34px",
                                        minHeight: "34px",
                                        lineHeight: "34px",
                                        whiteSpace: "nowrap",
                                        cursor: isCalculating ? "not-allowed" : "pointer",
                                    }}
                                >
                                    {isCalculating ? "Calculating..." : "Calculate"}
                                </button>
                            </div>

                            {/* Calculated Output Fields: AVG, AREA, VOL, DIA */}
                            <div
                                style={{
                                    gridColumn: "1 / -1",
                                    display: "grid",
                                    gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                                    gap: "16px",
                                }}
                            >
                                <label className="project-form-field" style={{ width: "100%" }}>
                                    <span>AVG</span>
                                    <input
                                        type="text"
                                        style={{ width: "100%", backgroundColor: "#f8fafc" }}
                                        value={calcResults.avg}
                                        readOnly
                                        placeholder="—"
                                    />
                                </label>

                                <label className="project-form-field" style={{ width: "100%" }}>
                                    <span>AREA</span>
                                    <input
                                        type="text"
                                        style={{ width: "100%", backgroundColor: "#f8fafc" }}
                                        value={calcResults.area}
                                        readOnly
                                        placeholder="—"
                                    />
                                </label>

                                <label className="project-form-field" style={{ width: "100%" }}>
                                    <span>VOL</span>
                                    <input
                                        type="text"
                                        style={{ width: "100%", backgroundColor: "#f8fafc" }}
                                        value={calcResults.vol}
                                        readOnly
                                        placeholder="—"
                                    />
                                </label>

                                <label className="project-form-field" style={{ width: "100%" }}>
                                    <span>DIA</span>
                                    <input
                                        type="text"
                                        style={{ width: "100%", backgroundColor: "#f8fafc" }}
                                        value={calcResults.dia}
                                        readOnly
                                        placeholder="—"
                                    />
                                </label>
                            </div>
                        </>
                    )}

                    {geometryLoadError && (
                        <div style={{ display: "grid", gridColumn: "1 / -1", justifyItems: "start", gap: 10 }}>
                            <StatusMessage type="error" message={geometryLoadError} />
                            <button
                                type="button"
                                className="secondary-button"
                                onClick={() => {
                                    setGeometryLoadError("");
                                    setIsLoadingGeometries(true);
                                    setGeometryReloadVersion((version) => version + 1);
                                }}
                                disabled={isLoadingGeometries}
                            >
                                {isLoadingGeometries ? "Loading geometries..." : "Retry loading geometries"}
                            </button>
                        </div>
                    )}
                </div>

                {formError && <StatusMessage type="error" message={formError} />}
                <FieldErrorSummary
                    errors={fieldErrors}
                    labels={{
                        name: "Name",
                        item_type: "Item type",
                        geometry: "Geometry",
                        status: "Status",
                        ...Object.fromEntries(DIMENSION_KEYS.map(({ key, label }) => [key, label])),
                    }}
                />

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
                        disabled={isSubmitting || isLoadingGeometryDetail}
                    >
                        {isSubmitting ? "Saving..." : "Add anchor brick"}
                    </button>
                </div>
            </form>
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
                    <span style={{ cursor: "pointer" }} onClick={() => navigate("/AnchorBrick/View")}>
                        Anchor Brick
                    </span>
                    <span className="breadcrumb-slash">/</span>
                    <strong>Add</strong>
                </div>

                <section className="project-view-heading">
                    <div>
                        <div className="eyebrow">
                            <span className="eyebrow-dot" /> MASTER DATA WORKSPACE
                        </div>
                        <h1>Add Anchor Brick</h1>
                        <p className="welcome-copy">Create a new anchor brick record.</p>
                    </div>
                    <button className="project-form-cancel" type="button" onClick={handleCancel}>
                        Back to anchor bricks
                    </button>
                </section>

                {formContent}
            </main>

            <DashboardFooter />
        </div>
    );
}

export default AnchorBrickAdd;