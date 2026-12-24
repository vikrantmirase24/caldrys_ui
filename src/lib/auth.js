import { API_BASE_URL, apiPaths } from "../services/apiservice.js";

const authSessionKey = "session";
const accessTokenKey = "access_token";
const refreshTokenKey = "refresh_token";
const apiKeyKey = "api-key";
let refreshRequest = null;

export function hasAuthSession() {
  return (
    sessionStorage.getItem(authSessionKey) === "active" &&
    Boolean(sessionStorage.getItem(accessTokenKey)) &&
    Boolean(sessionStorage.getItem(refreshTokenKey))
  );
}

export function subscribeToAuthSession(listener) {
  window.addEventListener("calcflow-auth-session-change", listener);

  return () => {
    window.removeEventListener("calcflow-auth-session-change", listener);
  };
}

export function startAuthSession(tokens) {
  sessionStorage.setItem(accessTokenKey, tokens.access);
  sessionStorage.setItem(refreshTokenKey, tokens.refresh);

  if (tokens["api-key"]) {
    sessionStorage.setItem(apiKeyKey, tokens["api-key"]); // <-- Add this
  }

  sessionStorage.setItem(authSessionKey, "active");
  window.dispatchEvent(new Event("calcflow-auth-session-change"));
}

export function clearAuthSession() {
  sessionStorage.removeItem(accessTokenKey);
  sessionStorage.removeItem(refreshTokenKey);
  sessionStorage.removeItem(authSessionKey);
  window.dispatchEvent(new Event("calcflow-auth-session-change"));
}

export function getAccessToken() {
  return sessionStorage.getItem(accessTokenKey);
}

export function getRefreshToken() {
  const refresh = sessionStorage.getItem(refreshTokenKey)?.trim();
  return refresh || sessionStorage.getItem("refresh")?.trim() || null;
}

export function getAuthHeaders(extraHeaders = {}) {
  const accessToken = getAccessToken();
  const apiKey = getApiKey();
  return {
    ...extraHeaders,
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    ...(apiKey ? { "api-key": apiKey } : {}), // Backend agar "api-key" expect karta hai to yahan change karein
  };
}

function getTokenResponse(data) {
  let current = data;
  for (let depth = 0; depth < 4; depth += 1) {
    if (typeof current !== "object" || current === null || Array.isArray(current)) return null;
    const accessValue = current.access ?? current.access_token ?? current.accessToken;
    if (typeof accessValue === "string" && accessValue.trim()) {
      const refreshValue = current.refresh ?? current.refresh_token ?? current.refreshToken;
      return {
        access: accessValue.trim(),
        ...(typeof refreshValue === "string" && refreshValue.trim()
          ? { refresh: refreshValue.trim() }
          : {}),
      };
    }

    const wrapper = current.data ?? current.tokens ?? current.result;
    if (wrapper === undefined) return null;
    current = wrapper;
  }
  return null;
}

function isAccessTokenExpiringSoon(token) {
  const payload = token.split(".")[1];
  if (!payload) return false;

  try {
    const normalizedPayload = payload.replace(/-/g, "+").replace(/_/g, "/");
    const decodedPayload = atob(normalizedPayload.padEnd(Math.ceil(normalizedPayload.length / 4) * 4, "="));
    const claims = JSON.parse(decodedPayload);
    if (typeof claims !== "object" || claims === null || !("exp" in claims)) return false;
    return typeof claims.exp === "number" && claims.exp * 1000 <= Date.now() + 30_000;
  } catch {
    return false;
  }
}

async function refreshAccessToken() {
  const refresh = getRefreshToken();
  if (!refresh) return null;
  if (refreshRequest) return refreshRequest;

  refreshRequest = (async () => {
    const response = await fetch(`${API_BASE_URL}${apiPaths.RefreshToken}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh }),
    });
    if (!response.ok) return null;

    let responseData;
    try {
      responseData = await response.json();
    } catch {
      return null;
    }

    const tokens = getTokenResponse(responseData);
    if (!tokens) return null;

    startAuthSession({ access: tokens.access, refresh: tokens.refresh ?? refresh });
    return tokens.access;
  })();

  try {
    return await refreshRequest;
  } finally {
    refreshRequest = null;
  }
}

export async function authenticatedFetch(input, init = {}) {
  const headers = new Headers(init.headers);
  let accessToken = getAccessToken();
  if (accessToken && isAccessTokenExpiringSoon(accessToken)) {
    accessToken = (await refreshAccessToken()) ?? accessToken;
  }
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);

  const apiKey = getApiKey();
  if (apiKey && !headers.has("api-key")) {
    headers.set("api-key", apiKey);
  }

  const response = await fetch(input, { ...init, headers });
  if (response.status !== 401) return response;

  const currentAccessToken = getAccessToken();
  const nextAccessToken = currentAccessToken && currentAccessToken !== accessToken
    ? currentAccessToken
    : await refreshAccessToken();
  if (!nextAccessToken) return response;

  headers.set("Authorization", `Bearer ${nextAccessToken}`);
  return fetch(input, { ...init, headers });
}

// src/lib/auth.js
export function getApiKey() {
  return sessionStorage.getItem(apiKeyKey)?.trim() || null;
}