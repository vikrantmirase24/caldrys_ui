import { Routes, Route, Navigate } from "react-router-dom";
import { hasAuthSession } from "./lib/auth.js";

import Login from "./pages/Login/Login.jsx";
import { VerifyOtp } from "./pages/VerifyOtp/VerifyOtp.jsx";
import { Dashboard } from "./pages/Dashboard/Dashboard.jsx";
import { ChangePassword } from "./pages/ChangePassword/ChangePassword.jsx";
import { ForgotPassword } from "./pages/ForgotPassword/ForgotPassword.jsx";
import { ResetPassword } from "./pages/ResetPassword/ResetPassword.jsx";

import Project from "./pages/Project/Project.jsx";
import ProjectAdd from "./pages/Project/ProjectAdd.jsx";
import ProjectEdit from "./pages/Project/ProjectEdit.jsx";

import Unit from "./pages/Unit/Unit.jsx";
import UnitAdd from "./pages/Unit/UnitAdd.jsx";
import UnitEdit from "./pages/Unit/UnitEdit.jsx";

import Category from "./pages/Category/Category.jsx";
import CategoryAdd from "./pages/Category/CategoryAdd.jsx";
import CategoryEdit from "./pages/Category/CategoryEdit.jsx";

import AnchorBrick from "./pages/AnchorBrick/AnchorBrick.jsx";
import AnchorBrickAdd from "./pages/AnchorBrick/AnchorBrickAdd.jsx";
import AnchorBrickEdit from "./pages/AnchorBrick/AnchorBrickEdit.jsx";

import Equipment from "./pages/Equipment/Equipment.jsx";
import EquipmentAdd from "./pages/Equipment/EquipmentAdd.jsx";
import EquipmentEdit from "./pages/Equipment/EquipmentEdit.jsx";

import Geometry from "./pages/Geometry/Geometry.jsx";
import GeometryAdd from "./pages/Geometry/GeometryAdd.jsx";
import GeometryEdit from "./pages/Geometry/GeometryEdit.jsx";

import MaterialMaster from "./pages/MaterialMaster/MaterialMaster.jsx";
import MaterialMasterAdd from "./pages/MaterialMaster/MaterialMasterAdd.jsx";
import MaterialMasterEdit from "./pages/MaterialMaster/MaterialMasterEdit.jsx";

import { TwoBrick } from "./pages/2Brick/TwoBrick.jsx";
import TwoBrickAdd from "./pages/2Brick/TwoBrickAdd.jsx";

import User from "./pages/User/User.jsx";
import UserAdd from "./pages/User/UserAdd.jsx";
import UserEdit from "./pages/User/UserEdit.jsx";

import IpWhitelist from "./pages/IpWhitelist/IpWhitelist.jsx";
import IpWhitelistAdd from "./pages/IpWhitelist/IpWhitelistAdd.jsx";
import IpWhitelistEdit from "./pages/IpWhitelist/IpWhitelistEdit.jsx";

import Role from "./pages/Role/Role.jsx";
import RoleAdd from "./pages/Role/RoleAdd.jsx";
import RoleEdit from "./pages/Role/RoleEdit.jsx";

import Menu from "./pages/Menus/Menu.jsx";
import MenuAdd from "./pages/Menus/MenuAdd.jsx";
import MenuEdit from "./pages/Menus/MenuEdit.jsx";


function ProtectedRoute({ children }) {
  return hasAuthSession() ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/verify-otp" element={<VerifyOtp />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
      <Route path="/change-password" element={<ProtectedRoute><ChangePassword /></ProtectedRoute>} />

      <Route path="/Project/View" element={<ProtectedRoute><Project /></ProtectedRoute>} />
      <Route path="/Project/Add" element={<ProjectAdd />} />
      <Route path="/Project/Edit/:id" element={<ProjectEdit />} />

      <Route path="/Unit/View" element={<ProtectedRoute><Unit /></ProtectedRoute>} />
      <Route path="/Unit/Add" element={<UnitAdd />} />
      <Route path="/Unit/Edit/:id" element={<UnitEdit />} />

      <Route path="/Category/View" element={<ProtectedRoute><Category /></ProtectedRoute>} />
      <Route path="/Category/Add" element={<CategoryAdd />} />
      <Route path="/Category/Edit/:id" element={<CategoryEdit />} />

      <Route path="/AnchorBrick/View" element={<ProtectedRoute><AnchorBrick /></ProtectedRoute>} />
      <Route path="/AnchorBrick/Add" element={<AnchorBrickAdd />} />
      <Route path="/AnchorBrick/Edit/:id" element={<AnchorBrickEdit />} />

      <Route path="/Equipment/View" element={<ProtectedRoute><Equipment /></ProtectedRoute>} />
      <Route path="/Equipment/Add" element={<EquipmentAdd />} />
      <Route path="/Equipment/Edit/:id" element={<EquipmentEdit />} />

      <Route path="/Geometry/View" element={<ProtectedRoute><Geometry /></ProtectedRoute>} />
      <Route path="/Geometry/Add" element={<GeometryAdd />} />
      <Route path="/Geometry/Edit/:id" element={<GeometryEdit />} />

      <Route path="/Material/View" element={<ProtectedRoute><MaterialMaster /></ProtectedRoute>} />
      <Route path="/MaterialMaster/Add" element={<MaterialMasterAdd />} />
      <Route path="/MaterialMaster/Edit/:id" element={<MaterialMasterEdit />} />

      <Route path="/Combination/TwoBrick/View" element={<ProtectedRoute><TwoBrick /></ProtectedRoute>} />
      <Route path="/Combination/TwoBrick/Add" element={<ProtectedRoute><TwoBrickAdd /></ProtectedRoute>} />

      <Route path="/User/View" element={<ProtectedRoute><User /></ProtectedRoute>} />
      <Route path="/User/Add" element={<ProtectedRoute><UserAdd /></ProtectedRoute>} />
      <Route path="/User/Edit/:id" element={<ProtectedRoute><UserEdit /></ProtectedRoute>} />

      <Route path="/IpWhitelist/View" element={<ProtectedRoute><IpWhitelist /></ProtectedRoute>} />
      <Route path="/IpWhitelist/Add" element={<ProtectedRoute><IpWhitelistAdd /></ProtectedRoute>} />
      <Route path="/IpWhitelist/Edit/:id" element={<ProtectedRoute><IpWhitelistEdit /></ProtectedRoute>} />

      <Route path="/Role/View" element={<ProtectedRoute><Role /></ProtectedRoute>} />
      <Route path="/Role/Add" element={<ProtectedRoute><RoleAdd /></ProtectedRoute>} />
      <Route path="/Role/Edit/:id" element={<ProtectedRoute><RoleEdit /></ProtectedRoute>} />

      <Route path="/Menu/View" element={<ProtectedRoute><Menu /></ProtectedRoute>} />
      <Route path="/Menu/Add" element={<ProtectedRoute><MenuAdd /></ProtectedRoute>} />
      <Route path="/Menu/Edit/:id" element={<ProtectedRoute><MenuEdit /></ProtectedRoute>} />

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}