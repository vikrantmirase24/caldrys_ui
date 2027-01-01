export const PERMISSION_KEYS = ["view", "add", "edit", "delete", "print", "export"];

export const PERMISSION_LABELS = {
  view: "View",
  add: "Add",
  edit: "Edit",
  delete: "Delete",
  print: "Print",
  export: "Export",
};

export const initialRoleForm = {
  role_name: "",
  role_code: "",
};

export const roleFieldLabels = {
  role_name: "Role name",
  role_code: "Role code",
  permission: "Permissions",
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

  const rawPermissions = Array.isArray(raw.permission)
    ? raw.permission
    : Array.isArray(raw.permissions)
      ? raw.permissions
      : [];

  return {
    id: String(id),
    role_name: String(raw.role_name ?? raw.name ?? ""),
    role_code: String(raw.role_code ?? raw.code ?? ""),
    permission: rawPermissions.map((perm) => ({
      menu_id: Number(perm?.menu_id ?? perm?.menu ?? 0),
      view: Boolean(perm?.view),
      add: Boolean(perm?.add),
      edit: Boolean(perm?.edit),
      delete: Boolean(perm?.delete),
      print: Boolean(perm?.print),
      export: Boolean(perm?.export),
    })),
  };
}

export function parseRoleList(data) {
  const list = extractList(data, ["results", "roles", "items", "records", "data"]);
  if (!list) {
    return { records: [], error: "Invalid role list format received from server." };
  }
  return { records: list.map(normalizeRole).filter(Boolean), error: "" };
}

export function parseMenuItems(data) {
  const list = extractList(data, ["results", "menus", "items", "records", "data"]) || [];
  return list
    .map((item) => {
      const id = item?.id ?? item?.pk ?? item?.menu_id;
      if (id === undefined || id === null) return null;
      return {
        id: Number(id),
        menu_name: String(item?.menu_name ?? item?.name ?? item?.menu_code ?? `Menu ${id}`),
        menu_code: String(item?.menu_code ?? ""),
      };
    })
    .filter(Boolean);
}

export function createEmptyPermissionRow(menuId) {
  return {
    menu_id: Number(menuId),
    view: false,
    add: false,
    edit: false,
    delete: false,
    print: false,
    export: false,
  };
}

export function buildRolePayload(formValues, permissions) {
  return {
    role_name: formValues.role_name.trim(),
    role_code: formValues.role_code.trim(),
    permission: permissions.map((perm) => ({
      menu_id: Number(perm.menu_id),
      view: Boolean(perm.view),
      add: Boolean(perm.add),
      edit: Boolean(perm.edit),
      delete: Boolean(perm.delete),
      print: Boolean(perm.print),
      export: Boolean(perm.export),
    })),
  };
}