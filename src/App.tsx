import React, { lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Box } from '@mui/material';

import MainLayout from './layouts/MainLayout';
import AuthLayout from './layouts/AuthLayout';

import Login from './pages/Login';

// Cada pantalla en su propio archivo: el primer ingreso solo descarga el
// login y el layout, no las 19 pantallas juntas.
const Dashboard = lazy(() => import('./pages/Dashboard'));
const POS = lazy(() => import('./pages/POS'));
const Orders = lazy(() => import('./pages/Orders'));
const Products = lazy(() => import('./pages/Products'));
const Sales = lazy(() => import('./pages/Sales'));
const Reports = lazy(() => import('./pages/Reports'));
const Settings = lazy(() => import('./pages/Settings'));
const CashRegister = lazy(() => import('./pages/CashRegister'));
const CashRegisterHistory = lazy(() => import('./pages/CashRegisterHistory'));
const Tables = lazy(() => import('./pages/Tables'));
const Customers = lazy(() => import('./pages/Customers'));
const Employees = lazy(() => import('./pages/Employees'));
const Inventory = lazy(() => import('./pages/Inventory'));
const Ingredients = lazy(() => import('./pages/Ingredients'));
const Combos = lazy(() => import('./pages/Combos'));
const Profile = lazy(() => import('./pages/Profile'));
const ProfitReport = lazy(() => import('./pages/ProfitReport'));
const Accounting = lazy(() => import('./pages/Accounting'));
const Permissions = lazy(() => import('./pages/Permissions'));

import { useAuth } from './hooks';

import ProtectedRoute from './components/ProtectedRoute';
import CashRegisterGuard from './components/CashRegisterGuard';
import LoadingScreen from './components/LoadingScreen';

// Mismos roles que el menu lateral (MainLayout): sin esto el cajero entraba
// por URL a Inventario, Ingredientes, Combos y Contabilidad.
const GESTION = ['admin', 'manager'];

const App: React.FC = () => {
  const { isAuthenticated, loading, cashRegisterId } = useAuth();

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <Routes>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={!isAuthenticated ? <Login /> : <Navigate to="/dashboard" />} />
        </Route>

        <Route element={<ProtectedRoute><CashRegisterGuard><MainLayout /></CashRegisterGuard></ProtectedRoute>}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/pos" element={<POS />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/products" element={<ProtectedRoute requiredPermissions={['products.manage']}><Products /></ProtectedRoute>} />
          <Route path="/sales" element={<Sales />} />
          <Route path="/reports" element={<ProtectedRoute requiredPermissions={['reports.view']}><Reports /></ProtectedRoute>} />
          <Route path="/cash-register" element={<CashRegister />} />
          <Route path="/cash-register-history" element={<CashRegisterHistory />} />
          <Route path="/tables" element={<Tables />} />
          <Route path="/customers" element={<Customers />} />
          <Route path="/employees" element={<ProtectedRoute requiredPermissions={['employees.manage']}><Employees /></ProtectedRoute>} />
          <Route path="/inventory" element={<ProtectedRoute requiredRoles={GESTION}><Inventory /></ProtectedRoute>} />
          <Route path="/ingredients" element={<ProtectedRoute requiredRoles={GESTION}><Ingredients /></ProtectedRoute>} />
          <Route path="/combos" element={<ProtectedRoute requiredRoles={GESTION}><Combos /></ProtectedRoute>} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/profit-report" element={<ProtectedRoute requiredPermissions={['reports.profit.view']}><ProfitReport /></ProtectedRoute>} />
          <Route path="/accounting" element={<ProtectedRoute requiredRoles={['admin']}><Accounting /></ProtectedRoute>} />
          <Route path="/settings/*" element={<ProtectedRoute requiredPermissions={['settings.access']}><Settings /></ProtectedRoute>} />
          <Route path="/permissions" element={<ProtectedRoute requiredPermissions={['employees.manage']}><Permissions /></ProtectedRoute>} />
        </Route>

        <Route path="/" element={<Navigate to={isAuthenticated ? (cashRegisterId ? "/dashboard" : "/cash-register") : "/login"} />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Box>
  );
};

export default App;
