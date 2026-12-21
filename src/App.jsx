import { Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/Login/Login.jsx";
import { VerifyOtp } from "./pages/VerifyOtp/VerifyOtp.jsx";
import { Dashboard } from "./pages/Dashboard/Dashboard.jsx";
import { ChangePassword } from "./pages/ChangePassword/ChangePassword.jsx";
import { Project } from "./pages/Project/Project.jsx";
import { Unit } from "./pages/Unit/Unit.jsx";
import { Category } from "./pages/Category/Category.jsx";
import { AnchorBrick } from "./pages/AnchorBrick/AnchorBrick.jsx";
import { Equipment } from "./pages/Equipment/Equipment.jsx";
import { Geometry } from "./pages/Geometry/Geometry.jsx";
import { MaterialMaster } from "./pages/MaterialMaster/MaterialMaster.jsx";
import { hasAuthSession } from "./lib/auth.js";
import { ForgotPassword } from "./pages/ForgotPassword/ForgotPassword.jsx";
import { ResetPassword } from "./pages/ResetPassword/ResetPassword.jsx";



function ProtectedRoute({ children }) {
  return hasAuthSession() ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/verify-otp" element={<VerifyOtp />} />
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/change-password"
        element={
          <ProtectedRoute>
            <ChangePassword />
          </ProtectedRoute>
        }
      />

      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      
      <Route
        path="/Project/View"
        element={
          <ProtectedRoute>
            <Project />
          </ProtectedRoute>
        }
      />
      <Route
        path="/Unit/View"
        element={
          <ProtectedRoute>
            <Unit />
          </ProtectedRoute>
        }
      />
      <Route
        path="/Category/View"
        element={
          <ProtectedRoute>
            <Category />
          </ProtectedRoute>
        }
      />
      <Route
        path="/AnchorBrick/View"
        element={
          <ProtectedRoute>
            <AnchorBrick />
          </ProtectedRoute>
        }
      />
      <Route
        path="/Equipment/View"
        element={
          <ProtectedRoute>
            <Equipment />
          </ProtectedRoute>
        }
      />
      <Route
        path="/Geometry/View"
        element={
          <ProtectedRoute>
            <Geometry />
          </ProtectedRoute>
        }
      />
      <Route
        path="/Material/View"
        element={
          <ProtectedRoute>
            <MaterialMaster />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}