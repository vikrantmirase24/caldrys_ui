import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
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
    initialFormValues,
    itemTypeOptions,
    normalizeAnchorBrick,
    parseGeometryOptions,
} from "./anchorBrickUtils.js";
import "../../styles/workspace.css";

export function AnchorBrickEdit({ isModal = false, anchorBrickId = null, onClose, onSuccess }) {
    const { id: routeId } = useParams();
    const id = anchorBrickId ?? routeId;
    const navigate = useNavigate();

    const [authorized, setAuthorized] = useState(false);
    const [formValues, setFormValues] = useState(initialFormValues);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [formError, setFormError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});
    const [isSubmitting, setIsSubmitting] = useState(false);

    const [geometryOptions, setGeometryOptions] = useState([]);
    const [isLoadingGeometries, setIsLoadingGeometries] = useState(true);
    const [geometryLoadError, setGeometryLoadError] = useState("");
    const [geometryReloadVersion, setGeometryReloadVersion] = useState(0);

    useEffect(() => {
        if (!isModal) {
            document.title = "Edit Anchor Brick | Calderys";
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

        async function fetchGeometries() {
            try {
                const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.GeometriesMaterialsName}`, {
                    method: "GET",
                    headers: getAuthHeaders(),
                    cache: "no-store",
                });

                if (!response.ok) {
                    const apiErr = parseApiError(await response.text());
                    if (isCurrent) setGeometryLoadError(apiErr.message || `Unable to load geometries (${response.status}).`);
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

                if (isCurrent) setGeometryOptions(result.options);
            } catch {
                if (isCurrent) setGeometryLoadError("Unable to connect to the geometries service. Please try again.");
            } finally {
                if (isCurrent) setIsLoadingGeometries(false);
            }
        }

        void fetchGeometries();
        return () => {
            isCurrent = false;
        };
    }, [authorized, geometryReloadVersion]);

    const loadAnchorBrick = useCallback(async () => {
        if (!id) {
            setLoadError("Invalid anchor brick ID.");
            setIsLoading(false);
            return;
        }
        setIsLoading(true);
        setLoadError("");
        try {
            const response = await authenticatedFetch(
                `${API_BASE_URL}${apiPaths.AnchorBricks}${encodeURIComponent(id)}/`,
                {
                    method: "GET",
                    headers: getAuthHeaders(),
                    cache: "no-store",
                }
            );

            if (!response.ok) {
                const apiErr = parseApiError(await response.text());
                setLoadError(apiErr.message || `Unable to load anchor brick (${response.status}).`);
                return;
            }

            const responseData = await response.json();
            const record = normalizeAnchorBrick(responseData?.data ?? responseData);
            if (!record) {
                setLoadError("Invalid anchor brick data received from server.");
                return;
            }

            setFormValues({
                name: record.name,
                item_type: record.item_type,
                geometry: record.geometry,
                a: record.a,
                b: record.b,
                c: record.c,
                d: record.d,
                status: record.status,
            });
        } catch {
            setLoadError("Unable to load anchor brick details. Please try again.");
        } finally {
            setIsLoading(false);
        }
    }, [id]);

    useEffect(() => {
        if (!authorized) return;
        const timer = window.setTimeout(() => void loadAnchorBrick(), 0);
        return () => window.clearTimeout(timer);
    }, [authorized, loadAnchorBrick]);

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
            navigate("/AnchorBrick/View");
        }
    }

    async function handleSubmit(event) {
        event.preventDefault();
        setFormError("");
        setFieldErrors({});
        setIsSubmitting(true);

        const payload = {
            name: formValues.name.trim(),
            item_type: formValues.item_type.trim(),
            geometry: Number(formValues.geometry),
            a: formValues.a.trim(),
            b: formValues.b.trim(),
            c: formValues.c.trim(),
            d: formValues.d.trim(),
            status: formValues.status,
        };

        try {
            const response = await authenticatedFetch(
                `${API_BASE_URL}${apiPaths.AnchorBricks}${encodeURIComponent(id)}/`,
                {
                    method: "PATCH",
                    headers: getAuthHeaders({ "Content-Type": "application/json" }),
                    body: JSON.stringify(payload),
                }
            );

            if (!response.ok) {
                const apiError = parseApiError(await response.text());
                setFieldErrors(apiError.fieldErrors);
                setFormError(apiError.message || `Unable to update anchor brick (${response.status}).`);
                return;
            }

            if (isModal) {
                onSuccess?.("Anchor brick updated successfully.");
            } else {
                navigate("/AnchorBrick/View", {
                    state: { toast: { type: "success", message: "Anchor brick updated successfully." } },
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

    const formContent = (
        <section className="records-card project-add-card" aria-labelledby="anchor-brick-form-title">
            <div className="section-heading">
                <div>
                    <h2 id="anchor-brick-form-title">Edit anchor brick</h2>
                    <p>Fields marked with * are required.</p>
                </div>
            </div>

            {isLoading ? (
                <div className="unit-table-loading" role="status" aria-live="polite">
                    <span className="auth-spinner" />
                    Loading anchor brick details...
                </div>
            ) : loadError ? (
                <>
                    <StatusMessage type="error" message={loadError} />
                    <button className="secondary-button" type="button" onClick={() => void loadAnchorBrick()}>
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

                        <label className="project-form-field" style={{ width: "100%" }}>
                            <span>Geometry<strong aria-hidden="true"> *</strong></span>
                            <select
                                style={{ width: "100%" }}
                                required
                                disabled={isLoadingGeometries}
                                aria-invalid={Boolean(fieldErrors.geometry)}
                                aria-describedby={fieldErrors.geometry ? "geometry-error" : undefined}
                                value={formValues.geometry}
                                onChange={(event) => setField("geometry", event.target.value)}
                            >
                                <option value="">
                                    {isLoadingGeometries ? "Loading geometries..." : "Select geometry"}
                                </option>
                                {geometryOptions.map((option) => (
                                    <option key={option.value} value={option.value}>
                                        {option.label}
                                    </option>
                                ))}
                            </select>
                            <FieldError field="geometry" errors={fieldErrors} />
                        </label>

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

                        <label className="project-form-field" style={{ width: "100%" }}>
                            <span>A<strong aria-hidden="true"> *</strong></span>
                            <input
                                type="text"
                                style={{ width: "100%" }}
                                inputMode="decimal"
                                autoComplete="off"
                                required
                                aria-invalid={Boolean(fieldErrors.a)}
                                aria-describedby={fieldErrors.a ? "a-error" : undefined}
                                value={formValues.a}
                                onChange={(event) => setField("a", event.target.value)}
                                placeholder="e.g. 177.800"
                            />
                            <FieldError field="a" errors={fieldErrors} />
                        </label>

                        <label className="project-form-field" style={{ width: "100%" }}>
                            <span>B<strong aria-hidden="true"> *</strong></span>
                            <input
                                type="text"
                                style={{ width: "100%" }}
                                inputMode="decimal"
                                autoComplete="off"
                                required
                                aria-invalid={Boolean(fieldErrors.b)}
                                aria-describedby={fieldErrors.b ? "b-error" : undefined}
                                value={formValues.b}
                                onChange={(event) => setField("b", event.target.value)}
                                placeholder="e.g. 100.000"
                            />
                            <FieldError field="b" errors={fieldErrors} />
                        </label>

                        <label className="project-form-field" style={{ width: "100%" }}>
                            <span>C<strong aria-hidden="true"> *</strong></span>
                            <input
                                type="text"
                                style={{ width: "100%" }}
                                inputMode="decimal"
                                autoComplete="off"
                                required
                                aria-invalid={Boolean(fieldErrors.c)}
                                aria-describedby={fieldErrors.c ? "c-error" : undefined}
                                value={formValues.c}
                                onChange={(event) => setField("c", event.target.value)}
                                placeholder="e.g. 165.000"
                            />
                            <FieldError field="c" errors={fieldErrors} />
                        </label>

                        <label className="project-form-field" style={{ width: "100%" }}>
                            <span>D<strong aria-hidden="true"> *</strong></span>
                            <input
                                type="text"
                                style={{ width: "100%" }}
                                inputMode="decimal"
                                autoComplete="off"
                                required
                                aria-invalid={Boolean(fieldErrors.d)}
                                aria-describedby={fieldErrors.d ? "d-error" : undefined}
                                value={formValues.d}
                                onChange={(event) => setField("d", event.target.value)}
                                placeholder="e.g. 135.000"
                            />
                            <FieldError field="d" errors={fieldErrors} />
                        </label>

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
                            a: "A",
                            b: "B",
                            c: "C",
                            d: "D",
                            status: "Status",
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
                        <button className="force-logout-confirm project-form-submit" type="submit" disabled={isSubmitting}>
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
                    <span style={{ cursor: "pointer" }} onClick={() => navigate("/AnchorBrick/View")}>
                        Anchor Brick
                    </span>
                    <span className="breadcrumb-slash">/</span>
                    <strong>Edit</strong>
                </div>

                <section className="project-view-heading">
                    <div>
                        <div className="eyebrow"><span className="eyebrow-dot" /> MASTER DATA WORKSPACE</div>
                        <h1>Edit Anchor Brick</h1>
                        <p className="welcome-copy">Update anchor brick dimensions and geometry.</p>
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

export default AnchorBrickEdit;