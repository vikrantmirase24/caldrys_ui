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
  buildMaterialPayload,
  initialMaterialForm,
  materialFieldLabels,
  normalizeMaterial,
  parseCategoryOptions,
  parseUnitOptions,
} from "./materialMasterUtils.js";
import "../../styles/workspace.css";

export function MaterialMasterEdit({ isModal = false, materialId = null, onClose, onSuccess }) {
  const { id: routeId } = useParams();
  const id = materialId ?? routeId;
  const navigate = useNavigate();

  const [authorized, setAuthorized] = useState(false);
  const [formValues, setFormValues] = useState(initialMaterialForm);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [unitOptions, setUnitOptions] = useState([]);
  const [isLoadingUnits, setIsLoadingUnits] = useState(true);
  const [unitLoadError, setUnitLoadError] = useState("");
  const [unitReloadVersion, setUnitReloadVersion] = useState(0);

  const [categoryOptions, setCategoryOptions] = useState([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [categoryLoadError, setCategoryLoadError] = useState("");
  const [categoryReloadVersion, setCategoryReloadVersion] = useState(0);

  useEffect(() => {
    if (!isModal) {
      document.title = "Edit Material | Calderys";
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

    async function fetchUnits() {
      try {
        const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.Units}`, {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        });
        if (!response.ok) {
          const apiErr = parseApiError(await response.text());
          if (isCurrent) setUnitLoadError(apiErr.message || `Unable to load units (${response.status}).`);
          return;
        }
        const responseData = await response.json();
        const result = parseUnitOptions(responseData);
        if (result.error) {
          if (isCurrent) setUnitLoadError(result.error);
          return;
        }
        if (isCurrent) setUnitOptions(result.options);
      } catch {
        if (isCurrent) setUnitLoadError("Unable to connect to the units service. Please try again.");
      } finally {
        if (isCurrent) setIsLoadingUnits(false);
      }
    }

    void fetchUnits();
    return () => {
      isCurrent = false;
    };
  }, [authorized, unitReloadVersion]);

  useEffect(() => {
    if (!authorized) return;
    let isCurrent = true;

    async function fetchCategories() {
      try {
        const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.MaterialCategories}`, {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        });
        if (!response.ok) {
          const apiErr = parseApiError(await response.text());
          if (isCurrent) setCategoryLoadError(apiErr.message || `Unable to load categories (${response.status}).`);
          return;
        }
        const responseData = await response.json();
        const result = parseCategoryOptions(responseData);
        if (result.error) {
          if (isCurrent) setCategoryLoadError(result.error);
          return;
        }
        if (isCurrent) setCategoryOptions(result.options);
      } catch {
        if (isCurrent) setCategoryLoadError("Unable to connect to the categories service. Please try again.");
      } finally {
        if (isCurrent) setIsLoadingCategories(false);
      }
    }

    void fetchCategories();
    return () => {
      isCurrent = false;
    };
  }, [authorized, categoryReloadVersion]);

  const loadMaterial = useCallback(async () => {
    if (!id) {
      setLoadError("Invalid material ID.");
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadError("");
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Materials}${encodeURIComponent(id)}/`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const apiErr = parseApiError(await response.text());
        setLoadError(apiErr.message || `Unable to load material (${response.status}).`);
        return;
      }

      const responseData = await response.json();
      const record = normalizeMaterial(responseData?.data ?? responseData);
      if (!record) {
        setLoadError("Invalid material data received from server.");
        return;
      }

      setFormValues({
        category_id: record.category_id,
        material_code: record.material_code,
        material_name: record.material_name,
        same_as_material_quality: record.same_as_material_quality,
        material_quality: record.material_quality,
        unit: record.unit,
        bd_density: record.bd_density,
        density_unit: record.density_unit,
        anchor_brick_id: record.anchor_brick_id,
        unit_price: record.unit_price,
        spare_percent: record.spare_percent,
        margin_percent: record.margin_percent,
        description: record.description,
        status: record.status,
      });
    } catch {
      setLoadError("Unable to load material details. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!authorized) return;
    const timer = window.setTimeout(() => void loadMaterial(), 0);
    return () => window.clearTimeout(timer);
  }, [authorized, loadMaterial]);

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
      navigate("/MaterialMaster/View");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.Materials}${encodeURIComponent(id)}/`,
        {
          method: "PATCH",
          headers: getAuthHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(buildMaterialPayload(formValues)),
        }
      );

      if (!response.ok) {
        const apiError = parseApiError(await response.text());
        setFieldErrors(apiError.fieldErrors);
        setFormError(apiError.message || `Unable to update material (${response.status}).`);
        return;
      }

      if (isModal) {
        onSuccess?.("Material updated successfully.");
      } else {
        navigate("/MaterialMaster/View", {
          state: { toast: { type: "success", message: "Material updated successfully." } },
        });
      }
    } catch {
      setFormError("Unable to connect to the material service. Please try again.");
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

  const relatedDataErrors = [
    unitLoadError && `Units: ${unitLoadError}`,
    categoryLoadError && `Categories: ${categoryLoadError}`,
  ].filter(Boolean);
  const isLoadingRelatedData = isLoadingUnits || isLoadingCategories;

  const formContent = (
    <section className="records-card project-add-card" aria-labelledby="material-form-title">
      <div className="section-heading">
        <div>
          <h2 id="material-form-title">Edit material</h2>
          <p>Fields marked with * are required.</p>
        </div>
      </div>

      {isLoading ? (
        <div className="unit-table-loading" role="status" aria-live="polite">
          <span className="auth-spinner" />
          Loading material details...
        </div>
      ) : loadError ? (
        <>
          <StatusMessage type="error" message={loadError} />
          <button className="secondary-button" type="button" onClick={() => void loadMaterial()}>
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
              <span>Category<strong aria-hidden="true"> *</strong></span>
              <select
                style={{ width: "100%" }}
                required
                disabled={isLoadingCategories}
                aria-invalid={Boolean(fieldErrors.category_id)}
                aria-describedby={fieldErrors.category_id ? "category_id-error" : undefined}
                value={formValues.category_id}
                onChange={(event) => setField("category_id", event.target.value)}
              >
                <option value="">
                  {isLoadingCategories ? "Loading categories..." : "Select category"}
                </option>
                {categoryOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              <FieldError field="category_id" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>Material code<strong aria-hidden="true"> *</strong></span>
              <input
                type="text"
                style={{ width: "100%" }}
                autoComplete="off"
                required
                aria-invalid={Boolean(fieldErrors.material_code)}
                aria-describedby={fieldErrors.material_code ? "material_code-error" : undefined}
                value={formValues.material_code}
                onChange={(event) => setField("material_code", event.target.value)}
                placeholder="e.g. MAT-0066"
              />
              <FieldError field="material_code" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>Material name<strong aria-hidden="true"> *</strong></span>
              <input
                type="text"
                style={{ width: "100%" }}
                autoComplete="off"
                required
                aria-invalid={Boolean(fieldErrors.material_name)}
                aria-describedby={fieldErrors.material_name ? "material_name-error" : undefined}
                value={formValues.material_name}
                onChange={(event) => setField("material_name", event.target.value)}
                placeholder="Enter material name"
              />
              <FieldError field="material_name" errors={fieldErrors} />
            </label>

            <label className="project-form-field master-data-boolean-field" style={{ width: "100%" }}>
              <input
                type="checkbox"
                aria-invalid={Boolean(fieldErrors.same_as_material_quality)}
                aria-describedby={
                  fieldErrors.same_as_material_quality ? "same_as_material_quality-error" : undefined
                }
                checked={Boolean(formValues.same_as_material_quality)}
                onChange={(event) => setField("same_as_material_quality", event.target.checked)}
              />
              <span>Same as material quality</span>
              <FieldError field="same_as_material_quality" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>Material quality</span>
              <input
                type="text"
                style={{ width: "100%" }}
                autoComplete="off"
                aria-invalid={Boolean(fieldErrors.material_quality)}
                aria-describedby={fieldErrors.material_quality ? "material_quality-error" : undefined}
                value={formValues.material_quality}
                onChange={(event) => setField("material_quality", event.target.value)}
                placeholder="Enter material quality"
              />
              <FieldError field="material_quality" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>Unit<strong aria-hidden="true"> *</strong></span>
              <select
                style={{ width: "100%" }}
                required
                disabled={isLoadingUnits}
                aria-invalid={Boolean(fieldErrors.unit)}
                aria-describedby={fieldErrors.unit ? "unit-error" : undefined}
                value={formValues.unit}
                onChange={(event) => setField("unit", event.target.value)}
              >
                <option value="">
                  {isLoadingUnits ? "Loading units..." : "Select unit"}
                </option>
                {unitOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              <FieldError field="unit" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>BD density<strong aria-hidden="true"> *</strong></span>
              <input
                type="text"
                style={{ width: "100%" }}
                inputMode="decimal"
                autoComplete="off"
                required
                aria-invalid={Boolean(fieldErrors.bd_density)}
                aria-describedby={fieldErrors.bd_density ? "bd_density-error" : undefined}
                value={formValues.bd_density}
                onChange={(event) => setField("bd_density", event.target.value)}
                placeholder="e.g. 3.100"
              />
              <FieldError field="bd_density" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>Density unit<strong aria-hidden="true"> *</strong></span>
              <select
                style={{ width: "100%" }}
                required
                disabled={isLoadingUnits}
                aria-invalid={Boolean(fieldErrors.density_unit)}
                aria-describedby={fieldErrors.density_unit ? "density_unit-error" : undefined}
                value={formValues.density_unit}
                onChange={(event) => setField("density_unit", event.target.value)}
              >
                <option value="">
                  {isLoadingUnits ? "Loading units..." : "Select density unit"}
                </option>
                {unitOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              <FieldError field="density_unit" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>Anchor brick ID</span>
              <input
                type="number"
                style={{ width: "100%" }}
                step="1"
                min="1"
                autoComplete="off"
                aria-invalid={Boolean(fieldErrors.anchor_brick_id)}
                aria-describedby={fieldErrors.anchor_brick_id ? "anchor_brick_id-error" : undefined}
                value={formValues.anchor_brick_id}
                onChange={(event) => setField("anchor_brick_id", event.target.value)}
                placeholder="Optional anchor brick ID"
              />
              <FieldError field="anchor_brick_id" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>Unit price<strong aria-hidden="true"> *</strong></span>
              <input
                type="text"
                style={{ width: "100%" }}
                inputMode="decimal"
                autoComplete="off"
                required
                aria-invalid={Boolean(fieldErrors.unit_price)}
                aria-describedby={fieldErrors.unit_price ? "unit_price-error" : undefined}
                value={formValues.unit_price}
                onChange={(event) => setField("unit_price", event.target.value)}
                placeholder="e.g. 150.000"
              />
              <FieldError field="unit_price" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>Spare percent<strong aria-hidden="true"> *</strong></span>
              <input
                type="text"
                style={{ width: "100%" }}
                inputMode="decimal"
                autoComplete="off"
                required
                aria-invalid={Boolean(fieldErrors.spare_percent)}
                aria-describedby={fieldErrors.spare_percent ? "spare_percent-error" : undefined}
                value={formValues.spare_percent}
                onChange={(event) => setField("spare_percent", event.target.value)}
                placeholder="e.g. 5.000"
              />
              <FieldError field="spare_percent" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ width: "100%" }}>
              <span>Margin percent<strong aria-hidden="true"> *</strong></span>
              <input
                type="text"
                style={{ width: "100%" }}
                inputMode="decimal"
                autoComplete="off"
                required
                aria-invalid={Boolean(fieldErrors.margin_percent)}
                aria-describedby={fieldErrors.margin_percent ? "margin_percent-error" : undefined}
                value={formValues.margin_percent}
                onChange={(event) => setField("margin_percent", event.target.value)}
                placeholder="e.g. 10.000"
              />
              <FieldError field="margin_percent" errors={fieldErrors} />
            </label>

            <label className="project-form-field" style={{ gridColumn: "1 / -1", width: "100%" }}>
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

            <label className="project-form-field project-form-description" style={{ gridColumn: "1 / -1", width: "100%" }}>
              <span>Description</span>
              <textarea
                rows={3}
                style={{ width: "100%" }}
                aria-invalid={Boolean(fieldErrors.description)}
                aria-describedby={fieldErrors.description ? "description-error" : undefined}
                value={formValues.description}
                onChange={(event) => setField("description", event.target.value)}
                placeholder="Describe this material"
              />
              <FieldError field="description" errors={fieldErrors} />
            </label>

            {relatedDataErrors.length > 0 && (
              <div style={{ display: "grid", gridColumn: "1 / -1", justifyItems: "start", gap: 10 }}>
                {relatedDataErrors.map((err) => (
                  <StatusMessage key={err} type="error" message={err} />
                ))}
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    if (unitLoadError) {
                      setUnitLoadError("");
                      setIsLoadingUnits(true);
                      setUnitReloadVersion((v) => v + 1);
                    }
                    if (categoryLoadError) {
                      setCategoryLoadError("");
                      setIsLoadingCategories(true);
                      setCategoryReloadVersion((v) => v + 1);
                    }
                  }}
                  disabled={isLoadingRelatedData}
                >
                  {isLoadingRelatedData ? "Loading..." : "Retry"}
                </button>
              </div>
            )}
          </div>

          {formError && <StatusMessage type="error" message={formError} />}
          <FieldErrorSummary errors={fieldErrors} labels={materialFieldLabels} />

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
          <span style={{ cursor: "pointer" }} onClick={() => navigate("/MaterialMaster/View")}>
            Material Master
          </span>
          <span className="breadcrumb-slash">/</span>
          <strong>Edit</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> MASTER DATA WORKSPACE</div>
            <h1>Edit Material</h1>
            <p className="welcome-copy">Update material specifications, pricing, and status.</p>
          </div>
          <button className="project-form-cancel" type="button" onClick={handleCancel}>
            Back to materials
          </button>
        </section>

        {formContent}
      </main>

      <DashboardFooter />
    </div>
  );
}

export default MaterialMasterEdit;