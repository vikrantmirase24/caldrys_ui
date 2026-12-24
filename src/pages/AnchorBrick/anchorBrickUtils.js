export const initialFormValues = {
  name: "",
  item_type: "",
  geometry: "",
  a: "",
  b: "",
  c: "",
  d: "",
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

export function parseGeometryOptions(value) {
  const geometries = extractList(value, ["results", "geometries", "items", "records", "data"]);
  if (!geometries) {
    return { options: [], error: "The geometries API returned an invalid list format." };
  }

  const options = geometries.map((geometry) => {
    if (!isObject(geometry)) return null;
    const id = geometry.id ?? geometry.pk ?? geometry.geometry_id;
    const name = geometry.geometry_name ?? geometry.name;
    if (
      (typeof id !== "string" && typeof id !== "number") ||
      !Number.isSafeInteger(Number(id)) ||
      typeof name !== "string" ||
      !name.trim()
    ) {
      return null;
    }
    const usedFor =
      typeof geometry.used_for === "string" && geometry.used_for.trim()
        ? ` (${geometry.used_for})`
        : "";
    return { value: String(id), label: `${name}${usedFor}` };
  });

  if (options.some((option) => option === null)) {
    return { options: [], error: "The geometries API returned a geometry with invalid fields." };
  }

  return { options, error: "" };
}

export function normalizeAnchorBrick(raw) {
  if (!isObject(raw)) return null;
  const id = raw.id ?? raw.pk ?? raw.anchor_brick_id;
  if (id === undefined || id === null) return null;

  let geometryId = "";
  let geometryDisplay = "";
  if (isObject(raw.geometry)) {
    geometryId = String(raw.geometry.id ?? raw.geometry.pk ?? "");
    const gName = raw.geometry.geometry_name ?? raw.geometry.name ?? "";
    const gUsed = raw.geometry.used_for ? ` (${raw.geometry.used_for})` : "";
    geometryDisplay = gName ? `${gName}${gUsed}` : geometryId;
  } else if (raw.geometry !== undefined && raw.geometry !== null) {
    geometryId = String(raw.geometry);
    geometryDisplay = String(raw.geometry_name ?? raw.geometry);
  }

  return {
    id: String(id),
    name: String(raw.name ?? ""),
    item_type: String(raw.item_type ?? ""),
    geometry: geometryId,
    geometry_display: geometryDisplay,
    a: raw.a !== undefined && raw.a !== null ? String(raw.a) : "",
    b: raw.b !== undefined && raw.b !== null ? String(raw.b) : "",
    c: raw.c !== undefined && raw.c !== null ? String(raw.c) : "",
    d: raw.d !== undefined && raw.d !== null ? String(raw.d) : "",
    status: raw.status === "Inactive" || raw.is_active === false ? "Inactive" : "Active",
  };
}

export function parseAnchorBrickList(data) {
  const list = extractList(data, ["results", "anchor_bricks", "items", "records", "data"]);
  if (!list) {
    return { records: [], error: "Invalid anchor brick list format received from server." };
  }
  return { records: list.map(normalizeAnchorBrick).filter(Boolean), error: "" };
}

export const ANCHOR_BRICK_TYPE = {
  BRICK: "Brick",
  ANCHOR: "Anchor",
};

export const itemTypeOptions = Object.entries(ANCHOR_BRICK_TYPE).map(([value, label]) => ({
  value,
  label,
}));