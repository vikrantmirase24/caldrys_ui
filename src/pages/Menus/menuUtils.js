export const initialMenuForm = {
  menu_name: "",
  menu_code: "",
  menu_order_no: "",
  icon: "",
  parent_id: "0",
  is_active: true,
};

export const menuFieldLabels = {
  menu_name: "Menu name",
  menu_code: "Menu code",
  menu_order_no: "Menu order no",
  icon: "Icon",
  parent_id: "Parent menu",
  is_active: "Status",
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

export function normalizeMenu(raw) {
  if (!isObject(raw)) return null;
  const id = raw.id ?? raw.pk ?? raw.menu_id;
  if (id === undefined || id === null) return null;

  const parentObj = isObject(raw.parent) ? raw.parent : null;
  const rawParentId = parentObj
    ? parentObj.id ?? parentObj.pk ?? parentObj.menu_id ?? 0
    : raw.parent_id ?? raw.parent ?? 0;

  const isActive =
    typeof raw.is_active === "boolean"
      ? raw.is_active
      : String(raw.status ?? "Active").toLowerCase() !== "inactive";

  return {
    id: String(id),
    menu_name: String(raw.menu_name ?? raw.name ?? ""),
    menu_code: String(raw.menu_code ?? raw.code ?? ""),
    menu_order_no:
      raw.menu_order_no !== undefined && raw.menu_order_no !== null
        ? String(raw.menu_order_no)
        : "",
    icon: String(raw.icon ?? ""),
    parent_id:
      rawParentId !== undefined && rawParentId !== null && rawParentId !== ""
        ? String(rawParentId)
        : "0",
    parent_name: String(
      raw.parent_name ?? parentObj?.menu_name ?? parentObj?.name ?? ""
    ),
    is_active: isActive,
    status_label: isActive ? "Active" : "Inactive",
  };
}

export function parseMenuList(data) {
  const list = extractList(data, ["results", "menus", "items", "records", "data"]);
  if (!list) {
    return { records: [], error: "Invalid menu list format received from server." };
  }
  return { records: list.map(normalizeMenu).filter(Boolean), error: "" };
}

export function parseParentMenuOptions(data, excludeId = null) {
  const list = extractList(data, ["results", "menus", "items", "records", "data"]) || [];
  const options = [{ value: "0", label: "Root Menu (None)" }];

  list.forEach((item) => {
    const id = item?.id ?? item?.pk ?? item?.menu_id;
    if (id === undefined || id === null) return;
    if (excludeId !== null && String(id) === String(excludeId)) return;
    const label = item?.menu_name ?? item?.name ?? item?.menu_code ?? String(id);
    options.push({
      value: String(id),
      label: String(label),
    });
  });

  return options;
}

export function buildMenuPayload(formValues) {
  return {
    menu_name: formValues.menu_name.trim(),
    menu_code: formValues.menu_code.trim(),
    menu_order_no:
      formValues.menu_order_no !== "" ? Number(formValues.menu_order_no) : 0,
    icon: formValues.icon.trim(),
    is_active: Boolean(formValues.is_active),
    parent_id: formValues.parent_id !== "" ? Number(formValues.parent_id) : 0,
  };
}