import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/useAuth';
import './owner.css';
import OwnerProductsPage from './OwnerProductsPage';
import OwnerOrdersPanel from './OwnerOrdersPanel';
import OwnerQuotaPanel from './OwnerQuotaPanel';
import OwnerShopSettingsPanel from './OwnerShopSettingsPanel';
import NotificationCenter from '../../components/NotificationCenter';

const money = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value || 0);
const sections = [
  { id: 'overview', label: 'Overview', icon: '⌂', description: 'Your shop at a glance' },
  { id: 'products', label: 'Products & stock', icon: '▦', description: 'Catalog and inventory' },
  { id: 'orders', label: 'Orders', icon: '▤', description: 'Fulfilment and COD' },
  { id: 'finances', label: 'Finances', icon: '₹', description: 'Quota and payments' },
  { id: 'settings', label: 'Shop settings', icon: '⚙', description: 'Business profile' },
];

export default function OwnerDashboardPage() {
  const { user, token, logout } = useAuth();
  const [activeSection, setActiveSection] = useState('overview');
  const [visitedSections, setVisitedSections] = useState(['overview']);

  function navigate(section) {
    setActiveSection(section);
    setVisitedSections((current) => current.includes(section) ? current : [...current, section]);
  }
  const [dashboard, setDashboard] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsDays, setAnalyticsDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const result = await apiRequest('/owner/shop', { token });
      setDashboard(result.data);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    let current = true;
    async function fetchOverview() {
      try {
        const result = await apiRequest('/owner/shop', { token });
        if (current) setDashboard(result.data);
      } catch (requestError) {
        if (current) setError(requestError.message);
      } finally {
        if (current) setLoading(false);
      }
    }
    fetchOverview();
    return () => { current = false; };
  }, [token]);

  useEffect(() => {
    let current = true;
    apiRequest(`/owner/shop/analytics?days=${analyticsDays}`, { token })
      .then((result) => { if (current) setAnalytics(result.data); })
      .catch((requestError) => { if (current) setError(requestError.message); });
    return () => { current = false; };
  }, [token, analyticsDays]);

  const shopName = dashboard?.shop?.name || dashboard?.name || 'Your shop';
  const pendingOrders = dashboard?.orders?.pending ?? 0;
  const currentSection = sections.find((section) => section.id === activeSection);

  return (
    <main className="owner-shell">
      <header className="owner-topbar">
        <a className="admin-brand" href="/" aria-label="FreshLocal home"><span className="brand-mark">f</span><span>freshlocal <small>SHOP OWNER</small></span></a>
        <div className="admin-account">
          <NotificationCenter token={token} />
          <span className="owner-user-name">{user?.name}</span>
          <button type="button" onClick={logout}>Sign out</button>
        </div>
      </header>

      <div className="owner-workspace">
        <aside className="owner-sidebar" aria-label="Shop management navigation">
          <div className="owner-sidebar-shop">
            <span className="owner-sidebar-avatar">{shopName.charAt(0).toUpperCase()}</span>
            <div><strong>{shopName}</strong><small>Store workspace</small></div>
          </div>
          <nav className="owner-nav">
            {sections.map((section) => (
              <button key={section.id} type="button" className={activeSection === section.id ? 'active' : ''} onClick={() => navigate(section.id)} aria-current={activeSection === section.id ? 'page' : undefined}>
                <span className="owner-nav-icon" aria-hidden="true">{section.icon}</span>
                <span><strong>{section.label}</strong><small>{section.description}</small></span>
                {section.id === 'orders' && pendingOrders > 0 && <b className="owner-nav-count">{pendingOrders}</b>}
              </button>
            ))}
          </nav>
          <div className="owner-sidebar-foot"><span className="owner-online-dot" /> Your store workspace</div>
        </aside>

        <section className="owner-main">
          <div className="owner-page-heading">
            <div><span className="eyebrow">SHOP MANAGEMENT</span><h1>{currentSection?.label}</h1><p>{activeSection === 'overview' ? 'A clear view of your store performance and daily priorities.' : currentSection?.description}</p></div>
            <button className="admin-refresh" type="button" onClick={() => loadOverview(true)} disabled={refreshing}>{refreshing ? 'Refreshing…' : '↻ Refresh'}</button>
          </div>
          {error && <div className="admin-alert error" role="alert">{error}</div>}

          {activeSection === 'overview' && (
            <div className="owner-section-view owner-overview-page" hidden={activeSection !== 'overview'}>
              <section className="owner-welcome-card">
                <div><span>WELCOME BACK</span><h2>{user?.name?.split(' ')[0] || 'Partner'}, let's grow your store.</h2><p>Here is how your shop is performing. Keep products updated and fulfil new orders on time.</p></div>
                <div className="owner-welcome-mark" aria-hidden="true">f</div>
              </section>
              {loading ? <div className="owner-loading-card">Loading your store summary…</div> : (
                <div className="owner-stats owner-overview-stats">
                  <article><span>Active products</span><strong>{dashboard?.products?.active ?? '—'}</strong><small>Listed in marketplace</small></article>
                  <article><span>Low stock</span><strong>{dashboard?.products?.lowStock ?? '—'}</strong><small>5 units or less</small></article>
                  <article><span>Out of stock</span><strong>{dashboard?.products?.outOfStock ?? '—'}</strong><small>Needs replenishment</small></article>
                  <article><span>Total orders</span><strong>{dashboard?.orders?.total ?? '—'}</strong><small>All shop orders</small></article>
                  <article className={pendingOrders ? 'owner-stat-attention' : ''}><span>New orders</span><strong>{pendingOrders || 0}</strong><small>Waiting for your action</small><button type="button" onClick={() => navigate('orders')}>View orders →</button></article>
                  <article><span>Delivered sales</span><strong>{money((dashboard?.orders?.deliveredSalesPaise || 0) / 100)}</strong><small>Successfully delivered</small></article>
                  <article><span>COD to collect</span><strong>{money((dashboard?.orders?.pendingCodPaise || 0) / 100)}</strong><small>Cash not yet recorded</small></article>
                </div>
              )}
              <section className="owner-analytics">
                <div className="owner-analytics-heading"><div><span className="eyebrow">BUSINESS PERFORMANCE</span><h2>Sales & order analytics</h2><p>Delivered sales and order activity for your shop.</p></div>
                  <label>Period <select value={analyticsDays} onChange={(event) => setAnalyticsDays(Number(event.target.value))}><option value="7">7 days</option><option value="30">30 days</option><option value="90">90 days</option></select></label>
                </div>
                <div className="owner-analytics-summary">
                  <article><span>Delivered sales</span><strong>{money(analytics?.totals?.deliveredSales || 0)}</strong></article>
                  <article><span>Delivered orders</span><strong>{analytics?.totals?.deliveredOrders ?? '—'}</strong></article>
                  <article><span>COD collected</span><strong>{money(analytics?.totals?.codCollected || 0)}</strong></article>
                  <article><span>COD pending</span><strong>{money(analytics?.totals?.codPending || 0)}</strong></article>
                </div>
                <div className="owner-analytics-chart" aria-label="Daily delivered sales chart">
                  {analytics?.daily?.length ? analytics.daily.map((day) => {
                    const max = Math.max(1, ...analytics.daily.map((entry) => entry.deliveredSales));
                    return <div className="owner-analytics-bar" key={day.date} title={`${day.date}: ${money(day.deliveredSales)} · ${day.orders} orders`}>
                      <div><span style={{ height: `${Math.max(4, (day.deliveredSales / max) * 100)}%` }} /></div><small>{day.date.slice(5)}</small>
                    </div>;
                  }) : <p className="owner-analytics-empty">No order activity in this period yet.</p>}
                </div>
              </section>
              <section className="owner-quick-actions">
                <div><span className="eyebrow">QUICK ACTIONS</span><h2>What would you like to do?</h2></div>
                <button type="button" onClick={() => navigate('products')}><span>＋</span><strong>Add or update products</strong><small>Manage your catalog and stock</small></button>
                <button type="button" onClick={() => navigate('orders')}><span>↗</span><strong>Manage shop orders</strong><small>Accept, fulfil and collect COD</small></button>
                <button type="button" onClick={() => navigate('settings')}><span>⚙</span><strong>Update shop profile</strong><small>Keep business details current</small></button>
              </section>
            </div>
          )}
          {visitedSections.includes('products') && <div className="owner-section-view" hidden={activeSection !== 'products'}><OwnerProductsPage /></div>}
          {visitedSections.includes('orders') && <div className="owner-section-view" hidden={activeSection !== 'orders'}><OwnerOrdersPanel /></div>}
          {visitedSections.includes('finances') && <div className="owner-section-view" hidden={activeSection !== 'finances'}><OwnerQuotaPanel /></div>}
          {visitedSections.includes('settings') && <div className="owner-section-view" hidden={activeSection !== 'settings'}><OwnerShopSettingsPanel /></div>}
        </section>
      </div>
    </main>
  );
}
