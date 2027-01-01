export const initialEquipmentForm = {
  project: "",
  equipment_code: "",
  equipment_name: "",
  description: "",
  status: "Active",
  equipment_image: "",
};

export const initialSectionForm = {
  section_code: "",
  section_name: "",
  description: "",
  is_active: true,
};

export function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function extractList(value, keys) {
  if (Array.isArray(value)) return value;
  if (!isObject(value)) return null;

  for (const key of keys) {
    const nested = value[key];
    if (Array.isArray(nested)) return nested;
    if (isObject(nested)) {
      const nestedList = extractList(nested, keys);
      if (nestedList) return nestedList;
    }
  }
  return null;
}

export function extractNextCode(data, keys = []) {
  if (typeof data === "string") return data.trim();
  if (!isObject(data)) return "";

  const candidateKeys = [...keys, "next_code", "code"];
  for (const key of candidateKeys) {
    const val = data[key] ?? data.data?.[key];
    if (typeof val === "string" || typeof val === "number") {
      const trimmed = String(val).trim();
      if (trimmed) return trimmed;
    }
  }
  return "";
}

export function normalizeEquipment(raw) {
  if (!isObject(raw)) return null;
  const id = raw.id ?? raw.pk ?? raw.equipment_id;
  if (id === undefined || id === null) return null;

  const projectObj = isObject(raw.project) ? raw.project : null;
  const projectId = projectObj
    ? projectObj.id ?? projectObj.pk ?? projectObj.project_id ?? ""
    : raw.project ?? raw.project_id ?? "";
  const projectName =
    raw.project_name ??
    projectObj?.project_name ??
    projectObj?.name ??
    projectObj?.project_code ??
    "";

  const imageVal =
    raw.equipment_image ??
    raw.equipment_image_url ??
    raw.image_url ??
    raw.image ??
    "";

  return {
    id: String(id),
    project: projectId !== undefined && projectId !== null ? String(projectId) : "",
    project_name: String(projectName || ""),
    equipment_code: String(raw.equipment_code ?? ""),
    equipment_name: String(raw.equipment_name ?? ""),
    description: String(raw.description ?? ""),
    equipment_image: typeof imageVal === "string" ? imageVal : "",
    status: raw.status === "Inactive" || raw.is_active === false ? "Inactive" : "Active",
  };
}

export function parseEquipmentList(data) {
  const list = extractList(data, ["results", "equipment", "equipments", "items", "records", "data"]);
  if (!list) {
    return { records: [], error: "Invalid equipment list format received from server." };
  }
  return { records: list.map(normalizeEquipment).filter(Boolean), error: "" };
}

export function normalizeSection(raw) {
  if (!isObject(raw)) return null;
  const id = raw.id ?? raw.pk ?? raw.section_id;
  if (id === undefined || id === null) return null;

  const rawEquipment = isObject(raw.equipment)
    ? raw.equipment.id ?? raw.equipment.pk
    : raw.equipment ?? raw.equipment_id;

  return {
    id: String(id),
    equipment: rawEquipment !== undefined && rawEquipment !== null ? String(rawEquipment) : "",
    section_code: String(raw.section_code ?? ""),
    section_name: String(raw.section_name ?? ""),
    description: String(raw.description ?? ""),
    is_active: Boolean(raw.is_active ?? (raw.status ? raw.status === "Active" : true)),
  };
}

export function parseSectionList(data) {
  const list = extractList(data, ["results", "sections", "equipment_sections", "items", "records", "data"]);
  if (!list) {
    return { records: [], error: "Invalid sections list format received from server." };
  }
  return { records: list.map(normalizeSection).filter(Boolean), error: "" };
}