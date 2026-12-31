export const initialTwoBrickForm = {
  project_id: "",
  equipment_id: "",
  section_id: "",
  brick_1_id: "",
  brick_2_id: "",
  pi: "3.141592653589793",
  total_height_mm: "",
  step_mm: "",
  base_id_mm: "",
  brick_height_source: "a",
};

export const twoBrickFieldLabels = {
  project_id: "Project",
  equipment_id: "Equipment",
  section_id: "Section",
  brick_1_id: "Brick 1",
  brick_2_id: "Brick 2",
  pi: "Pi",
  total_height_mm: "Total Height (mm)",
  step_mm: "Step (mm)",
  base_id_mm: "Base ID (mm)",
  brick_height_source: "Brick Height Source",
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

export function parseSelectOptions(value, idKeys, labelKeys) {
  const list = extractList(value, [
    "results",
    "items",
    "records",
    "data",
    "projects",
    "sections",
    "anchor_bricks",
    "bricks",
  ]);
  if (!list) return [];

  return list
    .map((item) => {
      if (!isObject(item)) return null;
      const id = idKeys
        .map((k) => item[k])
        .find((v) => v !== undefined && v !== null && v !== "");
      if (id === undefined) return null;
      const label =
        labelKeys
          .map((k) => item[k])
          .find((v) => typeof v === "string" && v.trim()) || String(id);
      return { value: String(id), label: String(label).trim(), raw: item };
    })
    .filter(Boolean);
}

export function normalizeTwoBrickRecord(raw) {
  if (!isObject(raw)) return null;
  const id = raw.id ?? raw.pk ?? raw.calculation_id;
  if (id === undefined || id === null) return null;

  const projectName = isObject(raw.project)
    ? raw.project.project_name ?? raw.project.name ?? ""
    : raw.project_name ?? raw.project ?? "";

  return {
    id: String(id),
    calculation_id: String(raw.calculation_id ?? raw.code ?? id),
    project: String(projectName || "—"),
    total_layers: String(raw.total_layers ?? raw.layers ?? "—"),
    saved_date: String(raw.saved_date ?? raw.created_at ?? raw.updated_at ?? "—"),
    raw,
  };
}

export function parseTwoBrickList(data) {
  const list = extractList(data, [
    "results",
    "calculations",
    "items",
    "records",
    "data",
  ]);
  if (!list) {
    return {
      records: [],
      error: "Invalid saved 2-brick calculations list format.",
    };
  }
  return {
    records: list.map(normalizeTwoBrickRecord).filter(Boolean),
    error: "",
  };
}