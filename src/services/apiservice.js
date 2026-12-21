
export const API_BASE_URL = "http://127.0.0.1:8000";

export const apiPaths = {
  Login: "/api/auth/login/",
  VerifyOtp: "/api/auth/verify-otp/",
  ForgotPassword: "/api/auth/forgot-password-verify-otp/",
  ResetPassword: "/api/auth/forgot-password-reset/",
  Logout: "/api/auth/logout/",
  ChangePassword: "/api/auth/change-password/",
  ForceLogout: "/api/auth/force-logout/",
  RefreshToken: "/api/auth/token/refresh/",
  Projects: "/api/projects/",
  NextProjectCode: "/api/next-project-code/",
  Units: "/api/units/",
  NextUnitCode: "/api/next-unit-code/",
  MaterialCategories: "/api/material-categories/",
  NextMaterialCategoryCode: "/api/next-material-category-code/",
  Materials: "/api/materials/",
  NextMaterialCode: "/api/next-material-code/",
  Equipment: "/api/equipment/",
  NextEquipmentCode: "/api/next-equipment-code/",
  NextSectionCode: "/api/next-section-code/",
  EquipmentSections: "/api/equipment-sections/",
  Geometries: "/api/geometries/",
  AnchorBricks: "/api/anchor-bricks/",
  MaterialAccessories: "/api/material-accessories/",
};
