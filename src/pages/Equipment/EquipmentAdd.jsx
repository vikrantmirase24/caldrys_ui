import { useCallback, useEffect, useRef, useState } from "react";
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
import { extractList, extractNextCode, initialEquipmentForm } from "./equipmentUtils.js";
import "../../styles/workspace.css";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_IMAGE_SIZE_MB = 5;

export function EquipmentAdd({ isModal = false, onClose, onSuccess }) {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [authorized, setAuthorized] = useState(false);
  const [formValues, setFormValues] = useState({
    ...initialEquipmentForm,
    project: "",
  });
  const [projectOptions, setProjectOptions] = useState([]);
  const [isLoadingProjects, setIsLoadingProjects] = useState(true);
  const [equipmentImage, setEquipmentImage] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [isLoadingNextCode, setIsLoadingNextCode] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchNextEquipmentCode = useCallback(async () => {
    setIsLoadingNextCode(true);
    try {
      const response = await authenticatedFetch(
        `${API_BASE_URL}${apiPaths.NextEquipmentCode || "/api/next-equipment-code/"}`,
        {
          method: "GET",
          headers: getAuthHeaders(),
          cache: "no-store",
        }
      );

      if (!response.ok) return "";

      const data = await response.json();
      const nextCode = extractNextCode(data, ["next_equipment_code", "equipment_code"]);
      if (nextCode) {
        setFormValues((current) => ({ ...current, equipment_code: nextCode }));
      }
      return nextCode;
    } catch {
      return "";
    } finally {
      setIsLoadingNextCode(false);
    }
  }, []);

  const fetchProjects = useCallback(async () => {
    setIsLoadingProjects(true);
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.Projects}`, {
        method: "GET",
        headers: getAuthHeaders(),
        cache: "no-store",
      });

      if (!response.ok) {
        setProjectOptions([]);
        return;
      }

      const data = await response.json();
      const list = extractList(data, ["results", "projects", "items", "records", "data"]) || [];
      const options = list
        .map((item) => {
          const id = item?.id ?? item?.pk ?? item?.project_id;
          const label = item?.project_name ?? item?.name ?? item?.project_code ?? "";
          if (id === undefined || id === null) return null;
          return {
            value: String(id),
            label: String(label || id),
          };
        })
        .filter(Boolean);

      setProjectOptions(options);
    } catch {
      setProjectOptions([]);
    } finally {
      setIsLoadingProjects(false);
    }
  }, []);

  useEffect(() => {
    if (!isModal) {
      document.title = "Add Equipment | Calderys";
    }
    const updateAuthorization = () => setAuthorized(hasAuthSession());
    const unsubscribe = subscribeToAuthSession(updateAuthorization);
    updateAuthorization();
    return unsubscribe;
  }, [isModal]);

  useEffect(() => {
    if (!hasAuthSession()) {
      navigate("/login", { replace: true });
      return;
    }
    const timer = window.setTimeout(() => {
      void fetchNextEquipmentCode();
      void fetchProjects();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchNextEquipmentCode, fetchProjects, navigate]);

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  function setField(key, value) {
    setFormValues((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function handleImageChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setFieldErrors((current) => ({
        ...current,
        equipment_image: "Please upload a valid image (JPG, PNG, WEBP, or GIF).",
      }));
      event.target.value = "";
      return;
    }

    if (file.size > MAX_IMAGE_SIZE_MB * 1024 * 1024) {
      setFieldErrors((current) => ({
        ...current,
        equipment_image: `Image size must be less than ${MAX_IMAGE_SIZE_MB} MB.`,
      }));
      event.target.value = "";
      return;
    }

    if (imagePreview) URL.revokeObjectURL(imagePreview);

    setEquipmentImage(file);
    setImagePreview(URL.createObjectURL(file));
    setFieldErrors((current) => {
      if (!("equipment_image" in current)) return current;
      const next = { ...current };
      delete next.equipment_image;
      return next;
    });
  }

  function handleRemoveImage() {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setEquipmentImage(null);
    setImagePreview("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    setFieldErrors((current) => {
      if (!("equipment_image" in current)) return current;
      const next = { ...current };
      delete next.equipment_image;
      return next;
    });
  }

  function handleCancel() {
    if (isModal) {
      onClose?.();
    } else {
      navigate("/Equipment/View");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setFieldErrors({});

    if (!formValues.project) {
      setFieldErrors({ project: "Please select a project." });
      setFormError("Please select a project.");
      return;
    }

    setIsSubmitting(true);

    const formData = new FormData();
    formData.append("project", String(formValues.project));
    formData.append("equipment_code", formValues.equipment_code.trim());
    formData.append("equipment_name", formValues.equipment_name.trim());
    formData.append("description", formValues.description.trim());
    formData.append("status", formValues.status);
    if (equipmentImage) {
      formData.append("equipment_image", equipmentImage);
    }

    try {
      const response = await authenticatedFetch(`${API_BASE_URL}${apiPaths.Equipment}`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: formData,
      });

      if (!response.ok) {
        const apiError = parseApiError(await response.text());
        setFieldErrors(apiError.fieldErrors);
        setFormError(apiError.message || `Unable to create equipment (${response.status}).`);
        return;
      }

      if (isModal) {
        onSuccess?.("Equipment added successfully.");
      } else {
        navigate("/Equipment/View", {
          state: { toast: { type: "success", message: "Equipment added successfully." } },
        });
      }
    } catch {
      setFormError("Unable to connect to the equipment service. Please try again.");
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
    <section className="records-card project-add-card" aria-labelledby="equipment-form-title">
      <div className="section-heading">
        <div>
          <h2 id="equipment-form-title">Add equipment</h2>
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
          <div className="project-form-field" style={{ gridColumn: "1 / -1", width: "100%" }}>
            <span>Project<strong aria-hidden="true"> *</strong></span>
            <SearchableSelect
              options={projectOptions}
              value={formValues.project}
              onChange={(val) => setField("project", val)}
              disabled={isLoadingProjects}
              isLoading={isLoadingProjects}
              required
              placeholder={isLoadingProjects ? "Loading projects..." : "Select project"}
              searchPlaceholder="Search project..."
              ariaInvalid={Boolean(fieldErrors.project)}
              ariaDescribedBy={fieldErrors.project ? "project-error" : undefined}
            />
            <FieldError field="project" errors={fieldErrors} />
          </div>

          <label className="project-form-field" style={{ width: "100%" }}>
            <span>Equipment code<strong aria-hidden="true"> *</strong></span>
            <input
              type="text"
              style={{ width: "100%" }}
              autoComplete="off"
              required
              aria-invalid={Boolean(fieldErrors.equipment_code)}
              aria-describedby={fieldErrors.equipment_code ? "equipment_code-error" : undefined}
              value={formValues.equipment_code}
              onChange={(event) => setField("equipment_code", event.target.value)}
              placeholder={isLoadingNextCode ? "Loading equipment code..." : "e.g. EQ-003"}
            />
            <FieldError field="equipment_code" errors={fieldErrors} />
          </label>

          <label className="project-form-field" style={{ width: "100%" }}>
            <span>Equipment name<strong aria-hidden="true"> *</strong></span>
            <input
              type="text"
              style={{ width: "100%" }}
              autoComplete="off"
              required
              aria-invalid={Boolean(fieldErrors.equipment_name)}
              aria-describedby={fieldErrors.equipment_name ? "equipment_name-error" : undefined}
              value={formValues.equipment_name}
              onChange={(event) => setField("equipment_name", event.target.value)}
              placeholder="e.g. Ladle Furnace"
            />
            <FieldError field="equipment_name" errors={fieldErrors} />
          </label>

          <label className="project-form-field" style={{ gridColumn: "1 / -1", width: "100%" }}>
            <span>Description</span>
            <textarea
              rows={3}
              style={{ width: "100%" }}
              aria-invalid={Boolean(fieldErrors.description)}
              aria-describedby={fieldErrors.description ? "description-error" : undefined}
              value={formValues.description}
              onChange={(event) => setField("description", event.target.value)}
              placeholder="Describe this equipment"
            />
            <FieldError field="description" errors={fieldErrors} />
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

          <div className="project-form-field" style={{ gridColumn: "1 / -1", width: "100%" }}>
            <span>Equipment image</span>
            <input
              ref={fileInputRef}
              id="equipment_image"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="equipment-file-input-hidden"
              aria-invalid={Boolean(fieldErrors.equipment_image)}
              aria-describedby={fieldErrors.equipment_image ? "equipment_image-error" : undefined}
              onChange={handleImageChange}
            />

            <div
              className={`equipment-image-upload-box ${
                fieldErrors.equipment_image ? "has-error" : ""
              }`}
            >
              {imagePreview ? (
                <div className="equipment-image-preview-row">
                  <img
                    src={imagePreview}
                    alt="Equipment preview"
                    className="equipment-image-thumb"
                  />
                  <div className="equipment-image-meta">
                    <strong className="equipment-image-name">{equipmentImage?.name}</strong>
                    <span className="equipment-image-size">
                      {(equipmentImage.size / (1024 * 1024)).toFixed(2)} MB
                    </span>
                    <div className="equipment-image-actions">
                      <button
                        type="button"
                        className="project-form-cancel equipment-image-btn"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        Change image
                      </button>
                      <button
                        type="button"
                        className="equipment-image-remove-btn"
                        onClick={handleRemoveImage}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <label htmlFor="equipment_image" className="equipment-image-dropzone">
                  <span className="equipment-image-dropzone-title">
                    Click to upload equipment image
                  </span>
                  <span className="equipment-image-dropzone-hint">
                    PNG, JPG, WEBP or GIF (max {MAX_IMAGE_SIZE_MB} MB)
                  </span>
                </label>
              )}
            </div>
            <FieldError field="equipment_image" errors={fieldErrors} />
          </div>
        </div>

        {formError && <StatusMessage type="error" message={formError} />}
        <FieldErrorSummary
          errors={fieldErrors}
          labels={{
            project: "Project",
            equipment_code: "Equipment code",
            equipment_name: "Equipment name",
            description: "Description",
            status: "Status",
            equipment_image: "Equipment image",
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
            {isSubmitting ? "Saving..." : "Add equipment"}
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
          <span style={{ cursor: "pointer" }} onClick={() => navigate("/Equipment/View")}>
            Equipment
          </span>
          <span className="breadcrumb-slash">/</span>
          <strong>Add</strong>
        </div>

        <section className="project-view-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> MASTER DATA WORKSPACE</div>
            <h1>Add Equipment</h1>
            <p className="welcome-copy">Create a new equipment record.</p>
          </div>
          <button className="project-form-cancel" type="button" onClick={handleCancel}>
            Back to equipment
          </button>
        </section>

        {formContent}
      </main>

      <DashboardFooter />
    </div>
  );
}

export default EquipmentAdd;