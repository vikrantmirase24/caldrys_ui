export const initialMaterialForm = {
  category_id: "",
  material_code: "",
  material_name: "",
  same_as_material_quality: true,
  material_quality: "",
  unit: "",
  bd_density: "",
  density_unit: "",
  anchor_brick_id: "",
  unit_price: "",
  spare_percent: "",
  margin_percent: "",
  description: "",
  status: "Active",
};

export const initialAccessoryForm = {
  type: "",
  operator_type: "",
  fixed_factor: "",
  description: "",
};

export const materialFieldLabels = {
  category_id: "Category",
  material_code: "Material code",
  material_name: "Material name",
  same_as_material_quality: "Same as material quality",
  material_quality: "Material quality",
  unit: "Unit",
  bd_density: "BD density",
  density_unit: "Density unit",
  anchor_brick_id: "Anchor brick ID",
  unit_price: "Unit price",
  spare_percent: "Spare percent",
  margin_percent: "Margin percent",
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

export function extractNextMaterialCode(data) {
  if (typeof data === "string") return data.trim();
  if (!isObject(data)) return "";

  const rawCode =
    data.next_material_code ??
    data.material_code ??
    data.next_code ??
    data.code ??
    data.data?.next_material_code ??
    data.data?.material_code ??
    data.data?.next_code ??
    data.data?.code ??
    "";

  return typeof rawCode === "string" || typeof rawCode === "number"
    ? String(rawCode).trim()
    : "";
}

export function parseUnitOptions(value) {
  const list = extractList(value, ["results", "units", "items", "records", "data"]);
  if (!list) {
    return { options: [], error: "The units API returned an invalid list format." };
  }

  const options = list.map((item) => {
    if (!isObject(item)) return null;
    const id = item.id ?? item.pk ?? item.unit_id;
    const code = item.unit_code ?? item.code;
    const name = item.unit_name ?? item.name;
    if (
      (typeof id !== "string" && typeof id !== "number") ||
      typeof code !== "string" ||
      typeof name !== "string"
    ) {
      return null;
    }
    return { value: String(id), label: `${code} - ${name}` };
  });

  if (options.some((opt) => opt === null)) {
    return { options: [], error: "The units API returned a unit with invalid fields." };
  }
  return { options, error: "" };
}

export function parseCategoryOptions(value) {
  const list = extractList(value, ["results", "categories", "items", "records", "data"]);
  if (!list) {
    return { options: [], error: "The categories API returned an invalid list format." };
  }

  const options = list.map((item) => {
    if (!isObject(item)) return null;
    const id = item.id ?? item.pk ?? item.category_id;
    const code = item.category_code;
    const name = item.category_name;
    if (
      (typeof id !== "string" && typeof id !== "number") ||
      !Number.isSafeInteger(Number(id)) ||
      typeof code !== "string" ||
      typeof name !== "string"
    ) {
      return null;
    }
    return { value: String(id), label: `${code} - ${name}` };
  });

  if (options.some((opt) => opt === null)) {
    return { options: [], error: "The categories API returned a category with invalid fields." };
  }
  return { options, error: "" };
}

export function extractRelation(rawField, rawDisplay) {
  if (isObject(rawField)) {
    const id = String(rawField.id ?? rawField.pk ?? "");
    const code = rawField.category_code ?? rawField.unit_code ?? "";
    const name = rawField.category_name ?? rawField.unit_name ?? rawField.name ?? "";
    const label = code && name ? `${code} - ${name}` : name || id;
    return { id, label };
  }
  if (rawField !== undefined && rawField !== null && rawField !== "") {
    return { id: String(rawField), label: String(rawDisplay ?? rawField) };
  }
  return { id: "", label: "" };
}

export function normalizeMaterial(raw) {
  if (!isObject(raw)) return null;
  const id = raw.id ?? raw.pk ?? raw.material_id;
  if (id === undefined || id === null) return null;

  const cat = extractRelation(raw.category_id ?? raw.category, raw.category_name);
  const unitRel = extractRelation(raw.unit ?? raw.unit_id, raw.unit_name);
  const densityUnitRel = extractRelation(raw.density_unit ?? raw.density_unit_id, raw.density_unit_name);

  return {
    id: String(id),
    category_id: cat.id,
    category_display: cat.label,
    material_code: String(raw.material_code ?? ""),
    material_name: String(raw.material_name ?? ""),
    same_as_material_quality: Boolean(raw.same_as_material_quality ?? true),
    material_quality: String(raw.material_quality ?? ""),
    unit: unitRel.id,
    unit_display: unitRel.label,
    bd_density: raw.bd_density !== undefined && raw.bd_density !== null ? String(raw.bd_density) : "",
    density_unit: densityUnitRel.id,
    density_unit_display: densityUnitRel.label,
    anchor_brick_id:
      raw.anchor_brick_id !== undefined && raw.anchor_brick_id !== null
        ? String(raw.anchor_brick_id)
        : raw.anchor_brick !== undefined && raw.anchor_brick !== null
          ? String(isObject(raw.anchor_brick) ? raw.anchor_brick.id ?? "" : raw.anchor_brick)
          : "",
    unit_price: raw.unit_price !== undefined && raw.unit_price !== null ? String(raw.unit_price) : "",
    spare_percent: raw.spare_percent !== undefined && raw.spare_percent !== null ? String(raw.spare_percent) : "",
    margin_percent: raw.margin_percent !== undefined && raw.margin_percent !== null ? String(raw.margin_percent) : "",
    description: String(raw.description ?? ""),
    status: raw.status === "Inactive" || raw.is_active === false ? "Inactive" : "Active",
  };
}

export function parseMaterialList(data) {
  const list = extractList(data, ["results", "materials", "items", "records", "data"]);
  if (!list) {
    return { records: [], error: "Invalid materials list format received from server." };
  }
  return { records: list.map(normalizeMaterial).filter(Boolean), error: "" };
}

export function normalizeAccessory(raw) {
  if (!isObject(raw)) return null;
  const id = raw.id ?? raw.pk ?? raw.accessory_id;
  if (id === undefined || id === null) return null;

  const rawMat = isObject(raw.material)
    ? raw.material.id ?? raw.material.pk
    : raw.material ?? raw.material_id;

  return {
    id: String(id),
    material: rawMat !== undefined && rawMat !== null ? String(rawMat) : "",
    type: String(raw.type ?? ""),
    operator_type: String(raw.operator_type ?? ""),
    fixed_factor: raw.fixed_factor !== undefined && raw.fixed_factor !== null ? String(raw.fixed_factor) : "",
    description: String(raw.description ?? ""),
  };
}

export function parseAccessoryList(data) {
  const list = extractList(data, ["results", "accessories", "material_accessories", "items", "records", "data"]);
  if (!list) {
    return { records: [], error: "Invalid material accessories list format received from server." };
  }
  return { records: list.map(normalizeAccessory).filter(Boolean), error: "" };
}

export function buildMaterialPayload(formValues) {
  return {
    category_id: Number(formValues.category_id),
    material_code: formValues.material_code.trim(),
    material_name: formValues.material_name.trim(),
    same_as_material_quality: Boolean(formValues.same_as_material_quality),
    material_quality: formValues.material_quality.trim(),
    unit: formValues.unit,
    bd_density: formValues.bd_density.trim(),
    density_unit: formValues.density_unit,
    ...(formValues.anchor_brick_id.trim()
      ? { anchor_brick_id: Number(formValues.anchor_brick_id.trim()) }
      : { anchor_brick_id: null }),
    unit_price: formValues.unit_price.trim(),
    spare_percent: formValues.spare_percent.trim(),
    margin_percent: formValues.margin_percent.trim(),
    description: formValues.description.trim(),
    status: formValues.status,
  };
}