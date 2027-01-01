export const initialUserForm = {
  name: "",
  email: "",
  mobile_number: "",
  dob: "",
  role: "",
  gender: "",
  address: "",
  password: "",
};

export const GENDER_OPTIONS = [
  { value: "Male", label: "Male" },
  { value: "Female", label: "Female" },
  { value: "Other", label: "Other" },
];

export const userFieldLabels = {
  name: "Name",
  email: "Email",
  mobile_number: "Mobile number",
  dob: "Date of birth",
  role: "Role",
  gender: "Gender",
  address: "Address",
  password: "Password",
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

export function normalizeUser(raw) {
  if (!isObject(raw)) return null;
  const id = raw.id ?? raw.pk ?? raw.user_id;
  if (id === undefined || id === null) return null;

  const roleObj = isObject(raw.role) ? raw.role : null;
  const roleId = roleObj
    ? roleObj.id ?? roleObj.pk ?? roleObj.role_id ?? ""
    : raw.role ?? raw.role_id ?? "";
  const roleName =
    raw.role_name ??
    roleObj?.role_name ??
    roleObj?.name ??
    roleObj?.title ??
    "";

  return {
    id: String(id),
    name: String(raw.name ?? raw.full_name ?? ""),
    email: String(raw.email ?? ""),
    mobile_number: String(raw.mobile_number ?? raw.phone ?? raw.mobile ?? ""),
    dob: String(raw.dob ?? raw.date_of_birth ?? ""),
    role: roleId !== undefined && roleId !== null ? String(roleId) : "",
    role_name: String(roleName || ""),
    gender: String(raw.gender ?? ""),
    address: String(raw.address ?? ""),
  };
}

export function parseUserList(data) {
  const list = extractList(data, ["results", "users", "items", "records", "data"]);
  if (!list) {
    return { records: [], error: "Invalid user list format received from server." };
  }
  return { records: list.map(normalizeUser).filter(Boolean), error: "" };
}

export function parseRoleOptions(data) {
  const list = extractList(data, ["results", "roles", "items", "records", "data"]) || [];
  return list
    .map((item) => {
      const id = item?.id ?? item?.pk ?? item?.role_id;
      const label = item?.role_name ?? item?.name ?? item?.title ?? "";
      if (id === undefined || id === null) return null;
      return {
        value: String(id),
        label: String(label || id),
      };
    })
    .filter(Boolean);
}

export function buildUserPayload(formValues, isEdit = false) {
  const payload = {
    name: formValues.name.trim(),
    email: formValues.email.trim(),
    mobile_number: formValues.mobile_number.trim(),
    dob: formValues.dob.trim(),
    role: formValues.role ? String(formValues.role).trim() : "",
    gender: formValues.gender,
    address: formValues.address.trim(),
  };

  if (!isEdit || formValues.password.trim() !== "") {
    payload.password = formValues.password;
  }

  return payload;
}