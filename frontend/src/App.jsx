import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ThemeProvider, createTheme, CssBaseline } from '@mui/material';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import PublicRoute from './components/PublicRoute';
import RootRedirect from './components/RootRedirect';
import AuthErrorToast from './components/AuthErrorToast';

// Pages
import Login from './pages/Login';
import Register from './pages/Register';
import StudentDashboard from './pages/StudentDashboard';
import TeacherDashboard from './pages/TeacherDashboard';
import AdminDashboard from './pages/AdminDashboard';
import FocusSession from './pages/FocusSession';
import PendingApproval from './pages/PendingApproval';

import './index.css';

const theme = createTheme({
  palette: {
    primary: { main: '#7B5A3C' },
    secondary: { main: '#A67C52' },
    text: { primary: '#3D2E24', secondary: '#5C483A' },
  },
  components: {
    MuiTabs: {
      styleOverrides: {
        indicator: {
          backgroundColor: '#7B5A3C',
          height: 3,
          borderRadius: 999,
        },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 600,
          color: '#8B7A68',
          '&.Mui-selected': {
            color: '#3D2E24',
          },
          minHeight: 44,
        },
      },
    },
    MuiSelect: {
      styleOverrides: {
        select: {
          paddingTop: 8,
          paddingBottom: 6,
        },
      },
    },
  },
});

function App() {
  return (
    <AuthProvider>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <BrowserRouter>
          {/* Global auth error toast */}
          <AuthErrorToast />
          <Routes>
            {/* Public Routes - redirect to dashboard if already logged in */}
            <Route
              path="/login"
              element={
                <PublicRoute>
                  <Login />
                </PublicRoute>
              }
            />
            <Route
              path="/register"
              element={
                <PublicRoute>
                  <Register />
                </PublicRoute>
              }
            />

            {/* Pending Approval - for teachers awaiting admin approval */}
            <Route
              path="/pending-approval"
              element={
                <ProtectedRoute allowedRoles={['teacher']}>
                  <PendingApproval />
                </ProtectedRoute>
              }
            />

            {/* Student Routes */}
            <Route
              path="/student"
              element={
                <ProtectedRoute allowedRoles={['student']}>
                  <StudentDashboard />
                </ProtectedRoute>
              }
            />

            {/* Teacher Routes */}
            <Route
              path="/teacher"
              element={
                <ProtectedRoute allowedRoles={['teacher']}>
                  <TeacherDashboard />
                </ProtectedRoute>
              }
            />

            {/* Admin Routes */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />

            {/* Focus Session Route - All authenticated users */}
            <Route
              path="/session/:sessionId"
              element={
                <ProtectedRoute allowedRoles={['student', 'teacher', 'admin']}>
                  <FocusSession />
                </ProtectedRoute>
              }
            />

            {/* Root - smart redirect based on auth status */}
            <Route path="/" element={<RootRedirect />} />

            {/* Catch all - smart redirect */}
            <Route path="*" element={<RootRedirect />} />
          </Routes>
        </BrowserRouter>
      </ThemeProvider>
    </AuthProvider>
  );
}

export default App;
