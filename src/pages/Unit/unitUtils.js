export const initialFormValues = {
  unit_code: "",
  unit_name: "",
  status: "Active",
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

export function extractNextUnitCode(data) {
  if (typeof data === "string") return data.trim();
  if (!isObject(data)) return "";

  const rawCode =
    data.next_unit_code ??
    data.unit_code ??
    data.next_code ??
    data.code ??
    data.data?.next_unit_code ??
    data.data?.unit_code ??
    data.data?.next_code ??
    data.data?.code ??
    "";

  return typeof rawCode === "string" || typeof rawCode === "number"
    ? String(rawCode).trim()
    : "";
}

export function normalizeUnit(raw) {
  if (!isObject(raw)) return null;
  const id = raw.id ?? raw.pk ?? raw.unit_id;
  if (id === undefined || id === null) return null;

  return {
    id: String(id),
    unit_code: String(raw.unit_code ?? raw.code ?? ""),
    unit_name: String(raw.unit_name ?? raw.name ?? ""),
    status: raw.status === "Inactive" || raw.is_active === false ? "Inactive" : "Active",
  };
}

export function parseUnitList(data) {
  const list = extractList(data, ["results", "units", "items", "records", "data"]);
  if (!list) {
    return { units: [], error: "Invalid units list format received from server." };
  }
  return { units: list.map(normalizeUnit).filter(Boolean), error: "" };
}