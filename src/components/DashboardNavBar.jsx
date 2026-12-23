import { useEffect, useState } from "react";
import { useLocation, Link } from "react-router-dom";
import { API_BASE_URL, apiPaths } from "../services/apiservice.js";
import { clearAuthSession, getAccessToken, getApiKey, getRefreshToken } from "../lib/auth.js";
import { Icon } from "./Icon.jsx";
import { StatusMessage } from "./StatusMessage.jsx";

const dashboardMenus = [
  { id: "top", label: "Overview", href: "/dashboard#top", pathPrefix: "/dashboard" },
  { id: "project", label: "Project", href: "/Project/View", pathPrefix: "/Project/" },
  { id: "unit", label: "Unit", href: "/Unit/View", pathPrefix: "/Unit/" },
  { id: "category", label: "Material Category", href: "/Category/View", pathPrefix: "/Category/" },
  { id: "material", label: "Material Master", href: "/Material/View", pathPrefix: "/Material/" },
  { id: "equipment", label: "Equipment", href: "/Equipment/View", pathPrefix: "/Equipment/" },
  { id: "geometry", label: "Geometry", href: "/Geometry/View", pathPrefix: "/Geometry/" },
  { id: "anchorBrick", label: "Anchor Brick", href: "/AnchorBrick/View", pathPrefix: "/AnchorBrick/" },
];

export function DashboardNavBar() {
  const { pathname } = useLocation();
  const [logoutError, setLogoutError] = useState("");
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [activeMenu, setActiveMenu] = useState("top");
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const selectedMenu =
    dashboardMenus.find((menu) => pathname.startsWith(menu.pathPrefix))?.id ?? activeMenu;

  useEffect(() => {
    const sections = dashboardMenus
      .filter((menu) => menu.id !== "top")
      .map((menu) => document.getElementById(menu.id))
      .filter((section) => section !== null);

    const observer = new IntersectionObserver(
      (entries) => {
        const visibleSections = entries
          .filter((entry) => entry.isIntersecting)
          .sort((first, second) => second.intersectionRatio - first.intersectionRatio);
        if (visibleSections[0]) setActiveMenu(visibleSections[0].target.id);
      },
      { rootMargin: "-15% 0px -65% 0px", threshold: [0, 0.1, 0.3] }
    );
    sections.forEach((section) => observer.observe(section));

    function resetToOverview() {
      if (window.scrollY < 220 && window.location.pathname === "/dashboard") {
        setActiveMenu("top");
      }
    }

    window.addEventListener("scroll", resetToOverview, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", resetToOverview);
    };
  }, []);

  async function signOut() {
    setLogoutError("");
    setIsSigningOut(true);

    try {
      const accessToken = getAccessToken();
      const refreshToken = getRefreshToken()?.trim();
      const apiKey = getApiKey()?.trim(); // API key fetch karo

      if (!refreshToken) {
        clearAuthSession();
        window.location.replace("/login");
        return;
      }

      const response = await fetch(`${API_BASE_URL}${apiPaths.Logout}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          ...(apiKey ? { "api-key": apiKey } : {}), // Agar backend header me le raha hai
        },
        body: JSON.stringify({
          refresh_token: refreshToken,
        }),
      });

      if (!response.ok) {
        const responseBody = await response.text();
        let message = responseBody.trim();
        try {
          const responseData = JSON.parse(responseBody);
          if (typeof responseData === "object" && responseData !== null) {
            if (typeof responseData.error === "string") {
              message = responseData.error;
            } else if (typeof responseData.message === "string") {
              message = responseData.message;
            } else if (typeof responseData.detail === "string") {
              message = responseData.detail;
            }
          }
        } catch {
          // Keep the plain-text response as the displayed message.
        }
        setLogoutError(message || `Logout failed (${response.status}).`);
        clearAuthSession();
        window.location.replace("/login");
        return;
      }

      clearAuthSession();
      window.location.replace("/login");
    } catch {
      setLogoutError("Unable to connect to the logout service. Please try again.");
      clearAuthSession();
      window.location.replace("/login");
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <a className="brand" href="#top" aria-label="Calderys home">
          <img
            className="brand-logo"
            src="/logo-dashboard.webp"
            alt="Calderys"
            width={220}
            height={55}
          />
        </a>
        <nav className="desktop-nav" aria-label="Main navigation">
          <div
            className={`nav-menu-wrap dashboard-nav-menu${menuOpen ? " is-open" : ""}`}
            onMouseEnter={() => setMenuOpen(true)}
            onMouseLeave={() => setMenuOpen(false)}
            onFocus={() => setMenuOpen(true)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                setMenuOpen(false);
              }
            }}
          >
            <button
              className={`nav-link dashboard-menu-trigger${menuOpen ? " selected" : ""}`}
              type="button"
              aria-haspopup="true"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              Workspace menus <Icon name="chevron" size={15} />
            </button>
            <div className="menu-panel dashboard-menu-panel">
              <p className="menu-heading">Workspace</p>
              {dashboardMenus.map((menu) => (
                <Link
                  className={`dashboard-menu-link${selectedMenu === menu.id ? " active" : ""}`}
                  key={menu.id}
                  to={menu.href}
                  aria-current={selectedMenu === menu.id ? "location" : undefined}
                  onClick={() => {
                    setActiveMenu(menu.id);
                    setMenuOpen(false);
                  }}
                >
                  {menu.label}
                </Link>
              ))}
            </div>
          </div>
        </nav>
        {/* <div className="topbar-actions">
          <div
            className={`profile-menu-wrap${profileOpen ? " is-open" : ""}`}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                setProfileOpen(false);
              }
            }}
          >
            <button
              className="profile-menu-trigger"
              type="button"
              aria-label="Open profile menu"
              aria-haspopup="menu"
              aria-expanded={profileOpen}
              onClick={() => setProfileOpen(!profileOpen)}
            >
              <Icon name="user" size={19} />
            </button>
            {profileOpen && (
              <div className="profile-menu-panel" role="menu">
                <p className="menu-heading">Account</p>
                <Link
                  to="/change-password"
                  role="menuitem"
                  onClick={() => setProfileOpen(false)}
                >
                  Change password
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void signOut()}
                  disabled={isSigningOut}
                >
                  {isSigningOut ? "Signing out..." : "Sign out"}
                </button>
              </div>
            )}
          </div>
        </div> */}
        <div className="topbar-actions">
          <div
            className={`profile-menu-wrap${profileOpen ? " is-open" : ""}`}
            onMouseEnter={() => setProfileOpen(true)}
            onMouseLeave={() => setProfileOpen(false)}
            onFocus={() => setProfileOpen(true)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                setProfileOpen(false);
              }
            }}
          >
            <button
              className="profile-menu-trigger"
              type="button"
              aria-label="Open profile menu"
              aria-haspopup="menu"
              aria-expanded={profileOpen}
              onClick={() => setProfileOpen((prev) => !prev)}
            >
              <Icon name="user" size={19} />
            </button>
            {profileOpen && (
              <div className="profile-menu-panel" role="menu">
                <p className="menu-heading">Account</p>
                <Link
                  to="/change-password"
                  role="menuitem"
                  onClick={() => setProfileOpen(false)}
                >
                  Change password
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void signOut()}
                  disabled={isSigningOut}
                >
                  {isSigningOut ? "Signing out..." : "Sign out"}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {dashboardMenus.map((menu) => (
          <Link
            className={selectedMenu === menu.id ? "active" : ""}
            key={menu.id}
            to={menu.href}
            aria-current={selectedMenu === menu.id ? "location" : undefined}
            onClick={() => setActiveMenu(menu.id)}
          >
            {menu.label}
          </Link>
        ))}
      </nav>
      {logoutError && (
        <div className="logout-error">
          <StatusMessage type="error" message={logoutError} onDismiss={() => setLogoutError("")} />
        </div>
      )}
    </header>
  );
}

export default DashboardNavBar;