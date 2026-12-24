export const initialFormValues = {
  category_code: "",
  category_name: "",
  description: "",
  status: "Active",
};

export const categoryFields = [
  { key: "category_code", label: "Category code", kind: "text", required: true, placeholder: "e.g. 01" },
  { key: "category_name", label: "Category name", kind: "text", required: true, placeholder: "e.g. Refractory Material" },
  { key: "description", label: "Description", kind: "textarea", required: false, placeholder: "Describe this category" },
  { key: "status", label: "Status", kind: "select", required: true, options: ["Active", "Inactive"] },
];

export function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function extractNextCategoryCode(data) {
  if (typeof data === "string") return data.trim();
  if (!isObject(data)) return "";

  const rawCode =
    data.next_category_code ??
    data.next_material_category_code ??
    data.category_code ??
    data.next_code ??
    data.code ??
    data.data?.next_category_code ??
    data.data?.next_material_category_code ??
    data.data?.category_code ??
    data.data?.next_code ??
    data.data?.code ??
    "";

  return typeof rawCode === "string" || typeof rawCode === "number"
    ? String(rawCode).trim()
    : "";
}

export function normalizeCategory(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = raw.id ?? raw.pk ?? raw.category_id;
  if (id === undefined || id === null) return null;
  return {
    id: String(id),
    category_code: String(raw.category_code ?? ""),
    category_name: String(raw.category_name ?? ""),
    description: String(raw.description ?? ""),
    status: raw.status === "Inactive" || raw.is_active === false ? "Inactive" : "Active",
  };
}

export function parseCategoryList(data) {
  const list = Array.isArray(data)
    ? data
    : Array.isArray(data?.results)
      ? data.results
      : Array.isArray(data?.categories)
        ? data.categories
        : Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data?.records)
            ? data.records
            : Array.isArray(data?.data)
              ? data.data
              : null;

  if (!list) return { records: [], error: "Invalid category list format received from server." };
  return { records: list.map(normalizeCategory).filter(Boolean), error: "" };
}