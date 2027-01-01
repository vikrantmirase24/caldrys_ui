export const initialRoleForm = {
  role_name: "",
  description: "",
  status: "Active",
};

export const roleFieldLabels = {
  role_name: "Role name",
  description: "Description",
  status: "Status",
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

export function normalizeRole(raw) {
  if (!isObject(raw)) return null;
  const id = raw.id ?? raw.pk ?? raw.role_id;
  if (id === undefined || id === null) return null;

  const isInactive =
    raw.status === "Inactive" ||
    raw.status === false ||
    raw.is_active === false;

  return {
    id: String(id),
    role_name: String(raw.role_name ?? raw.name ?? raw.title ?? ""),
    description: String(raw.description ?? ""),
    status: isInactive ? "Inactive" : "Active",
  };
}

export function parseRoleList(data) {
  const list = extractList(data, ["results", "roles", "items", "records", "data"]);
  if (!list) {
    return { records: [], error: "Invalid role list format received from server." };
  }
  return { records: list.map(normalizeRole).filter(Boolean), error: "" };
}

export function buildRolePayload(formValues) {
  return {
    role_name: formValues.role_name.trim(),
    description: formValues.description.trim(),
    status: formValues.status,
  };
}