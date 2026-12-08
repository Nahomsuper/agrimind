import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './lib/auth';
import { Spinner } from './components/ui';
import { AppLayout } from './layouts/AppLayout';

import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Assistant = lazy(() => import('./pages/Assistant'));
const Disease = lazy(() => import('./pages/Disease'));
const PrePrediction = lazy(() => import('./pages/PrePrediction'));
const PrePredictionCrop = lazy(() => import('./pages/PrePredictionCrop'));
const Farms = lazy(() => import('./pages/Farms'));
const FarmDetail = lazy(() => import('./pages/FarmDetail'));
const Weather = lazy(() => import('./pages/Weather'));
const Marketplace = lazy(() => import('./pages/Marketplace'));
const MarketplaceListing = lazy(() => import('./pages/MarketplaceListing'));
const MarketplacePublish = lazy(() => import('./pages/MarketplacePublish'));
const MarketplaceMine = lazy(() => import('./pages/MarketplaceMine'));
const MarketIntelligence = lazy(() => import('./pages/MarketIntelligence'));
const Notifications = lazy(() => import('./pages/Notifications'));
const Content = lazy(() => import('./pages/Content'));
const ContentArticle = lazy(() => import('./pages/ContentArticle'));
const Profile = lazy(() => import('./pages/Profile'));
const NotFound = lazy(() => import('./pages/NotFound'));

const AdminOverview = lazy(() => import('./pages/admin/AdminOverview'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers'));
const AdminFarmers = lazy(() => import('./pages/admin/AdminFarmers'));
const AdminMarketplace = lazy(() => import('./pages/admin/AdminMarketplace'));
const AdminContent = lazy(() => import('./pages/admin/AdminContent'));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'));
const AdminAi = lazy(() => import('./pages/admin/AdminAi'));
const AdminReports = lazy(() => import('./pages/admin/AdminReports'));

function FullPageSpinner() {
  return <div className="flex min-h-screen items-center justify-center bg-[var(--color-ivory)]"><Spinner className="h-7 w-7 text-[var(--color-forest)]" /></div>;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

function Page({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<div className="flex min-h-[50vh] items-center justify-center"><Spinner className="h-6 w-6 text-[var(--color-forest)]" /></div>}>{children}</Suspense>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
        <Route path="/dashboard" element={<Page><Dashboard /></Page>} />
        <Route path="/assistant" element={<Page><Assistant /></Page>} />
        <Route path="/disease" element={<Page><Disease /></Page>} />
        <Route path="/pre-prediction" element={<Page><PrePrediction /></Page>} />
        <Route path="/pre-prediction/:cropId" element={<Page><PrePredictionCrop /></Page>} />
        <Route path="/farms" element={<Page><Farms /></Page>} />
        <Route path="/farms/:farmId" element={<Page><FarmDetail /></Page>} />
        <Route path="/weather" element={<Page><Weather /></Page>} />
        <Route path="/marketplace" element={<Page><Marketplace /></Page>} />
        <Route path="/marketplace/mine" element={<Page><MarketplaceMine /></Page>} />
        <Route path="/marketplace/new" element={<Page><MarketplacePublish /></Page>} />
        <Route path="/marketplace/:listingId" element={<Page><MarketplaceListing /></Page>} />
        <Route path="/market-intelligence" element={<Page><MarketIntelligence /></Page>} />
        <Route path="/notifications" element={<Page><Notifications /></Page>} />
        <Route path="/content" element={<Page><Content /></Page>} />
        <Route path="/content/:contentId" element={<Page><ContentArticle /></Page>} />
        <Route path="/profile" element={<Page><Profile /></Page>} />

        <Route path="/admin" element={<AdminRoute><Page><AdminOverview /></Page></AdminRoute>} />
        <Route path="/admin/users" element={<AdminRoute><Page><AdminUsers /></Page></AdminRoute>} />
        <Route path="/admin/farmers" element={<AdminRoute><Page><AdminFarmers /></Page></AdminRoute>} />
        <Route path="/admin/marketplace" element={<AdminRoute><Page><AdminMarketplace /></Page></AdminRoute>} />
        <Route path="/admin/content" element={<AdminRoute><Page><AdminContent /></Page></AdminRoute>} />
        <Route path="/admin/settings" element={<AdminRoute><Page><AdminSettings /></Page></AdminRoute>} />
        <Route path="/admin/ai" element={<AdminRoute><Page><AdminAi /></Page></AdminRoute>} />
        <Route path="/admin/reports" element={<AdminRoute><Page><AdminReports /></Page></AdminRoute>} />
      </Route>

      <Route path="*" element={<Page><NotFound /></Page>} />
    </Routes>
  );
}
