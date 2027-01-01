export const initialIpWhitelistForm = {
  user: "",
  ip_address: "",
  status: true,
};

export const ipWhitelistFieldLabels = {
  user: "User",
  ip_address: "IP address",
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

export function normalizeIpWhitelist(raw) {
  if (!isObject(raw)) return null;
  const id = raw.id ?? raw.pk ?? raw.ip_whitelist_id;
  if (id === undefined || id === null) return null;

  const userObj = isObject(raw.user) ? raw.user : null;
  const userId = userObj
    ? userObj.id ?? userObj.pk ?? userObj.user_id ?? ""
    : raw.user ?? raw.user_id ?? "";
  const userName =
    raw.user_name ??
    raw.name ??
    userObj?.name ??
    userObj?.full_name ??
    userObj?.email ??
    "";

  const statusBool =
    typeof raw.status === "boolean"
      ? raw.status
      : typeof raw.is_active === "boolean"
        ? raw.is_active
        : String(raw.status ?? "true").toLowerCase() === "active" ||
          String(raw.status ?? "true").toLowerCase() === "true";

  return {
    id: String(id),
    user: userId !== undefined && userId !== null ? String(userId) : "",
    user_name: String(userName || ""),
    ip_address: String(raw.ip_address ?? ""),
    status: statusBool,
    status_label: statusBool ? "Active" : "Inactive",
  };
}

export function parseIpWhitelistList(data) {
  const list = extractList(data, [
    "results",
    "ip_whitelists",
    "ip_whitelist",
    "items",
    "records",
    "data",
  ]);
  if (!list) {
    return { records: [], error: "Invalid IP whitelist format received from server." };
  }
  return { records: list.map(normalizeIpWhitelist).filter(Boolean), error: "" };
}

export function parseUserOptions(data) {
  const list = extractList(data, ["results", "users", "items", "records", "data"]) || [];
  return list
    .map((item) => {
      const id = item?.id ?? item?.pk ?? item?.user_id;
      const name = item?.name ?? item?.full_name ?? "";
      const email = item?.email ?? "";
      if (id === undefined || id === null) return null;
      const label = name && email ? `${name} (${email})` : name || email || String(id);
      return {
        value: String(id),
        label,
      };
    })
    .filter(Boolean);
}

export function buildIpWhitelistPayload(formValues) {
  return {
    user: formValues.user ? Number(formValues.user) : null,
    ip_address: formValues.ip_address.trim(),
    status: Boolean(formValues.status),
  };
}