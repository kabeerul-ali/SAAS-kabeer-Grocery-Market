import { useState } from 'react';
import AuthPage from './pages/customer/AuthPage';
import StaffLoginPage from './pages/staff/StaffLoginPage';
import ShopRegistrationPage from './pages/owner/ShopRegistrationPage';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import OwnerDashboardPage from './pages/owner/OwnerDashboardPage';
import MarketplacePage from './pages/customer/MarketplacePage';
import DeliveryDashboardPage from './pages/delivery/DeliveryDashboardPage';
import { useAuth } from './context/useAuth';
import './App.css';

function SessionView() {
  const { user, logout } = useAuth();
  return (
    <main className="session-shell">
      <header className="session-header">
        <a className="brand" href="/"><span className="brand-mark">f</span><span>freshlocal</span></a>
        <button className="signout-button" type="button" onClick={logout}>Sign out</button>
      </header>
      <section className="session-card">
        <span className="session-check">✓</span>
        <span className="eyebrow">YOU’RE SIGNED IN</span>
        <h1>Welcome, {user?.name || 'there'}.</h1>
        <p>Your account is authenticated. Your {user?.role?.replace('_', ' ')} workspace will appear here as the marketplace modules are delivered.</p>
        <div className="account-summary">
          <span>ACCOUNT EMAIL</span><strong>{user?.email}</strong>
          <span>ACCOUNT TYPE</span><strong>{user?.role?.replace('_', ' ')}</strong>
        </div>
      </section>
    </main>
  );
}

export default function App() {
  const { user, loading, logout } = useAuth();
  const [showShopRegistration, setShowShopRegistration] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  if (loading) return <main className="loading-screen"><span className="brand-mark">f</span><p>Preparing your local marketplace…</p></main>;
  if (user?.role === 'admin') return <AdminDashboardPage />;
  if (user?.role === 'shop_owner') return <OwnerDashboardPage />;
  if (user?.role === 'delivery_boy') return <DeliveryDashboardPage />;
  if (user?.role === 'customer') return <MarketplacePage onSignIn={() => setShowAuth(true)} onSignOut={logout} />;
  if (user) return <SessionView />;
  if (window.location.pathname === '/staff-login') return <StaffLoginPage />;
  if (showShopRegistration) {
    return <ShopRegistrationPage onBack={() => { setShowShopRegistration(false); setShowAuth(true); }} />;
  }
  if (showAuth) {
    return <AuthPage
      onShopRegister={() => setShowShopRegistration(true)}
      onBrowse={() => setShowAuth(false)}
    />;
  }
  return <MarketplacePage onSignIn={() => setShowAuth(true)} />;
}
