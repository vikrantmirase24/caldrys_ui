import { useEffect, useState } from "react";
import { useLocation, Link } from "react-router-dom";
import { API_BASE_URL, apiPaths } from "../services/apiservice.js";
import {
  clearAuthSession,
  getAuthHeaders,
  getRefreshToken,
} from "../lib/auth.js";
import { Icon } from "./Icon.jsx";
import { StatusMessage } from "./StatusMessage.jsx";

const dashboardMenus = [
  { id: "top", label: "Overview", href: "/dashboard#top", pathPrefix: "/dashboard" },
  { id: "project", label: "Project", href: "/Project/View", pathPrefix: "/Project/" },
  { id: "unit", label: "Unit", href: "/Unit/View", pathPrefix: "/Unit/" },
  { id: "anchorBrick", label: "Anchor Brick", href: "/AnchorBrick/View", pathPrefix: "/AnchorBrick/" },
  { id: "category", label: "Material Category", href: "/Category/View", pathPrefix: "/Category/" },
  { id: "material", label: "Material Master", href: "/Material/View", pathPrefix: "/Material/" },
  { id: "equipment", label: "Equipment", href: "/Equipment/View", pathPrefix: "/Equipment/" },
  { id: "geometry", label: "Geometry", href: "/Geometry/View", pathPrefix: "/Geometry/" },
];

const userMenus = [
  { id: "menu", label: "Menu", href: "/Menu/View", pathPrefix: "/Menu/" },
  { id: "employee", label: "Employee", href: "/User/View", pathPrefix: "/User/" },
  { id: "role", label: "Role", href: "/Role/View", pathPrefix: "/User/Role/" },
  { id: "ip_whitelist", label: "IP Whitelist", href: "/IpWhitelist/View", pathPrefix: "/User/IPWhitelist/" },
];

const combinationMenus = [
  { id: "twoBrick", label: "2 Brick", href: "/Combination/TwoBrick/View", pathPrefix: "/Combination/TwoBrick" },
  { id: "threeBrick", label: "3 Brick", href: "/Combination/3Brick", pathPrefix: "/Combination/3Brick" },
  { id: "fourBrick", label: "4 Brick", href: "/Combination/4Brick", pathPrefix: "/Combination/4Brick" },
];

const allMenus = [...dashboardMenus, ...userMenus, ...combinationMenus];

export function DashboardNavBar() {
  const { pathname } = useLocation();
  const [logoutError, setLogoutError] = useState("");
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [activeMenu, setActiveMenu] = useState("top");
  const [menuOpen, setMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [combinationMenuOpen, setCombinationMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const selectedMenu =
    allMenus.find((menu) => pathname.startsWith(menu.pathPrefix))?.id ?? activeMenu;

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
      const refreshToken = getRefreshToken()?.trim();

      if (!refreshToken) {
        clearAuthSession();
        window.location.replace("/login");
        return;
      }

      const response = await fetch(`${API_BASE_URL}${apiPaths.Logout}`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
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
          {/* Workspace Dropdown */}
          <div
            className={`nav-menu-wrap dashboard-nav-menu${menuOpen ? " is-open" : ""}`}
            onMouseEnter={() => {
              setMenuOpen(true);
              setUserMenuOpen(false);
              setCombinationMenuOpen(false);
            }}
            onMouseLeave={() => setMenuOpen(false)}
            onFocus={() => {
              setMenuOpen(true);
              setUserMenuOpen(false);
              setCombinationMenuOpen(false);
            }}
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
              onClick={() => {
                setMenuOpen((prev) => !prev);
                setUserMenuOpen(false);
                setCombinationMenuOpen(false);
              }}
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

          {/* User Dropdown */}
          <div
            className={`nav-menu-wrap dashboard-nav-menu${userMenuOpen ? " is-open" : ""}`}
            onMouseEnter={() => {
              setUserMenuOpen(true);
              setMenuOpen(false);
              setCombinationMenuOpen(false);
            }}
            onMouseLeave={() => setUserMenuOpen(false)}
            onFocus={() => {
              setUserMenuOpen(true);
              setMenuOpen(false);
              setCombinationMenuOpen(false);
            }}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                setUserMenuOpen(false);
              }
            }}
          >
            <button
              className={`nav-link dashboard-menu-trigger${userMenuOpen ? " selected" : ""}`}
              type="button"
              aria-haspopup="true"
              aria-expanded={userMenuOpen}
              onClick={() => {
                setUserMenuOpen((prev) => !prev);
                setMenuOpen(false);
                setCombinationMenuOpen(false);
              }}
            >
              User <Icon name="chevron" size={15} />
            </button>
            <div className="menu-panel dashboard-menu-panel">
              <p className="menu-heading">User</p>
              {userMenus.map((menu) => (
                <Link
                  className={`dashboard-menu-link${selectedMenu === menu.id ? " active" : ""}`}
                  key={menu.id}
                  to={menu.href}
                  aria-current={selectedMenu === menu.id ? "location" : undefined}
                  onClick={() => {
                    setActiveMenu(menu.id);
                    setUserMenuOpen(false);
                  }}
                >
                  {menu.label}
                </Link>
              ))}
            </div>
          </div>

          {/* Combination Dropdown */}
          <div
            className={`nav-menu-wrap dashboard-nav-menu${combinationMenuOpen ? " is-open" : ""}`}
            onMouseEnter={() => {
              setCombinationMenuOpen(true);
              setMenuOpen(false);
              setUserMenuOpen(false);
            }}
            onMouseLeave={() => setCombinationMenuOpen(false)}
            onFocus={() => {
              setCombinationMenuOpen(true);
              setMenuOpen(false);
              setUserMenuOpen(false);
            }}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                setCombinationMenuOpen(false);
              }
            }}
          >
            <button
              className={`nav-link dashboard-menu-trigger${combinationMenuOpen ? " selected" : ""}`}
              type="button"
              aria-haspopup="true"
              aria-expanded={combinationMenuOpen}
              onClick={() => {
                setCombinationMenuOpen((prev) => !prev);
                setMenuOpen(false);
                setUserMenuOpen(false);
              }}
            >
              Combination <Icon name="chevron" size={15} />
            </button>
            <div className="menu-panel dashboard-menu-panel">
              <p className="menu-heading">Combination</p>
              {combinationMenus.map((menu) => (
                <Link
                  className={`dashboard-menu-link${selectedMenu === menu.id ? " active" : ""}`}
                  key={menu.id}
                  to={menu.href}
                  aria-current={selectedMenu === menu.id ? "location" : undefined}
                  onClick={() => {
                    setActiveMenu(menu.id);
                    setCombinationMenuOpen(false);
                  }}
                >
                  {menu.label}
                </Link>
              ))}
            </div>
          </div>
        </nav>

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
        {allMenus.map((menu) => (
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