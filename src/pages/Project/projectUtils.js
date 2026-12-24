export const CONTROLLED_BY_SUFFIX = "/BOM/02";

export function formatControlledBy(projectCode) {
  const code = String(projectCode ?? "").trim();
  return code ? `${code}${CONTROLLED_BY_SUFFIX}` : "";
}

export function extractNextProjectCode(data) {
  if (typeof data === "string") return data.trim();
  if (!data || typeof data !== "object") return "";
  const candidate =
    data.project_code ??
    data.next_project_code ??
    data.code ??
    data.data?.project_code ??
    data.data?.next_project_code ??
    data.data?.code ??
    (typeof data.data === "string" ? data.data : "");
  return candidate !== undefined && candidate !== null ? String(candidate).trim() : "";
}

export const initialFormValues = {
  project_code: "",
  project_name: "",
  customer: "",
  end_user: "",
  controlled_by: "",
  description: "",
  location: "",
  status: "Active",
};

export const projectFields = [
  { name: "project_code", label: "Project code", placeholder: "e.g. 001", required: true },
  { name: "project_name", label: "Project name", placeholder: "e.g. Enter project name", required: true },
  { name: "customer", label: "Customer", placeholder: "e.g. Enter customer name", required: true },
  { name: "end_user", label: "End user", placeholder: "e.g. Enter end user name", required: true },
  { name: "controlled_by", label: "Controlled by", placeholder: "e.g. 014/BOM/02", required: false },
  { name: "location", label: "Location", placeholder: "e.g. Enter location", required: true },
];

export function normalizeProject(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = raw.id ?? raw.project_id ?? raw.uuid;
  if (id === undefined || id === null) return null;
  return {
    id: String(id),
    project_code: String(raw.project_code ?? ""),
    project_name: String(raw.project_name ?? ""),
    customer: String(raw.customer ?? ""),
    end_user: String(raw.end_user ?? ""),
    controlled_by: String(raw.controlled_by ?? ""),
    description: String(raw.description ?? ""),
    location: String(raw.location ?? ""),
    status: raw.status === "Inactive" || raw.is_active === false ? "Inactive" : "Active",
  };
}

export function parseProjectList(data) {
  const list = Array.isArray(data)
    ? data
    : Array.isArray(data?.results)
      ? data.results
      : Array.isArray(data?.data)
        ? data.data
        : null;

  if (!list) return { projects: [], error: "Invalid project list format received from server." };
  return { projects: list.map(normalizeProject).filter(Boolean), error: "" };
}