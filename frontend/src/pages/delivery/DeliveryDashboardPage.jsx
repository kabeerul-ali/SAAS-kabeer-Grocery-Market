import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/useAuth';
import NotificationCenter from '../../components/NotificationCenter';
import './delivery.css';

const money = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(value || 0);
const dateTime = (value) => value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

export default function DeliveryDashboardPage() {
  const { user, token, logout, updateUser } = useAuth();
  const [tab, setTab] = useState('active');
  const [summary, setSummary] = useState({ activeDeliveries: 0, todayAssigned: 0, completedToday: 0, completedTotal: 0 });
  const [deliveries, setDeliveries] = useState([]);
  const [otpValues, setOtpValues] = useState({});
  const [profile, setProfile] = useState({ name: user?.name || '', phone: user?.phone || '' });
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async (nextTab) => {
    const selectedTab = nextTab || tab;
    setLoading(true); setError('');
    try {
      const results = await Promise.all([
        apiRequest('/delivery/dashboard', { token }),
        apiRequest('/delivery/orders?status=' + (selectedTab === 'completed' ? 'completed' : 'active'), { token }),
      ]);
      setSummary(results[0].data.summary);
      setDeliveries(results[1].data);
    } catch (requestError) { setError(requestError.message); }
    finally { setLoading(false); }
  }, [tab, token]);

  useEffect(() => {
    if (tab === 'profile') return undefined;
    let active = true;
    Promise.resolve().then(() => { if (active) return load(tab); });
    return () => { active = false; };
  }, [load, tab]);

  async function confirmDelivery(order) {
    const otp = String(otpValues[order.id] || '').trim();
    if (!/^\d{6}$/.test(otp)) { setError('Enter the 6-digit code shared by the customer.'); return; }
    setBusy(order.id); setError(''); setNotice('');
    try {
      const result = await apiRequest('/delivery/orders/' + order.id + '/verify', { method: 'PATCH', token, body: { otp } });
      setNotice(result.message || 'Delivery confirmed successfully.');
      setOtpValues((current) => ({ ...current, [order.id]: '' }));
      await load(tab);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(''); }
  }

  async function saveProfile(event) {
    event.preventDefault(); setBusy('profile'); setError(''); setNotice('');
    try {
      const result = await apiRequest('/delivery/profile', { method: 'PATCH', token, body: profile });
      updateUser(result.data.user);
      setProfile({ name: result.data.user.name, phone: result.data.user.phone || '' });
      setNotice('Your profile has been updated.');
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(''); }
  }

  async function changePassword(event) {
    event.preventDefault(); setBusy('password'); setError(''); setNotice('');
    if (password.newPassword !== password.confirmPassword) {
      setError('New password and confirmation do not match.'); setBusy(''); return;
    }
    try {
      await apiRequest('/delivery/password', { method: 'PATCH', token, body: { currentPassword: password.currentPassword, newPassword: password.newPassword } });
      setNotice('Password changed. Please sign in again.');
      setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' });
      await logout();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(''); }
  }

  return (
    <main className="delivery-shell">
      <header className="delivery-topbar">
        <a className="delivery-brand" href="/"><img className="delivery-brand-logo" src="/logo.png" alt="" /><span>Kabeer Grocery Market<small>DELIVERY PARTNER</small></span></a>
        <div className="delivery-account"><NotificationCenter token={token} /><span>{user?.name}</span><button type="button" onClick={logout}>Sign out</button></div>
      </header>
      <section className="delivery-content">
        <div className="delivery-heading"><div><span className="eyebrow">DELIVERY WORKSPACE</span><h1>Good day, {user?.name?.split(' ')[0] || 'Partner'}!</h1><p>All your assigned deliveries from every marketplace shop, in one place.</p></div><button type="button" className="delivery-refresh" onClick={() => load(tab)} disabled={loading}>↻ Refresh</button></div>
        <div className="delivery-stat-grid">
          <article><span>Active deliveries</span><strong>{summary.activeDeliveries}</strong><small>Assigned and awaiting OTP confirmation</small></article>
          <article><span>Assigned today</span><strong>{summary.todayAssigned}</strong><small>New deliveries for today (IST)</small></article>
          <article><span>Completed today</span><strong>{summary.completedToday}</strong><small>Successfully verified with customer OTP</small></article>
          <article><span>All-time completed</span><strong>{summary.completedTotal}</strong><small>Your completed delivery history</small></article>
        </div>
        <nav className="delivery-tabs" aria-label="Delivery partner sections">
          <button type="button" className={tab === 'active' ? 'active' : ''} onClick={() => setTab('active')}>My deliveries <span>{summary.activeDeliveries}</span></button>
          <button type="button" className={tab === 'completed' ? 'active' : ''} onClick={() => setTab('completed')}>Completed history</button>
          <button type="button" className={tab === 'profile' ? 'active' : ''} onClick={() => setTab('profile')}>Profile & security</button>
        </nav>
        {error && <div className="delivery-alert error" role="alert">{error}</div>}
        {notice && <div className="delivery-alert success" role="status">{notice}</div>}
        {tab === 'profile' ? (
          <div className="delivery-profile-grid">
            <form className="delivery-panel" onSubmit={saveProfile}>
              <span className="eyebrow">PERSONAL DETAILS</span><h2>Your profile</h2><p>Keep your contact details up to date for platform operations.</p>
              <label>Full name<input value={profile.name} onChange={(event) => setProfile((current) => ({ ...current, name: event.target.value }))} minLength={2} maxLength={100} required /></label>
              <label>Email address<input value={user?.email || ''} disabled /></label>
              <label>Phone number<input inputMode="numeric" pattern="[6-9][0-9]{9}" value={profile.phone} onChange={(event) => setProfile((current) => ({ ...current, phone: event.target.value.replace(/\D/g, "").slice(0, 10) }))} minLength={10} maxLength={10} /></label>
              <button type="submit" disabled={busy === 'profile'}>{busy === 'profile' ? 'Saving…' : 'Save profile'}</button>
            </form>
            <form className="delivery-panel" onSubmit={changePassword}>
              <span className="eyebrow">ACCOUNT SECURITY</span><h2>Change password</h2><p>Changing your password signs out all active sessions for this account.</p>
              <label>Current password<input type="password" autoComplete="current-password" value={password.currentPassword} onChange={(event) => setPassword((current) => ({ ...current, currentPassword: event.target.value }))} required /></label>
              <label>New password<input type="password" autoComplete="new-password" minLength={8} maxLength={72} value={password.newPassword} onChange={(event) => setPassword((current) => ({ ...current, newPassword: event.target.value }))} required /></label>
              <label>Confirm new password<input type="password" autoComplete="new-password" minLength={8} maxLength={72} value={password.confirmPassword} onChange={(event) => setPassword((current) => ({ ...current, confirmPassword: event.target.value }))} required /></label>
              <button type="submit" disabled={busy === 'password'}>{busy === 'password' ? 'Updating…' : 'Update password'}</button>
            </form>
          </div>
        ) : (
          <section className="delivery-list-section">
            <div className="delivery-list-heading"><div><span className="eyebrow">{tab === 'completed' ? 'DELIVERY HISTORY' : 'YOUR CURRENT ROUTE'}</span><h2>{tab === 'completed' ? 'Completed deliveries' : 'Assigned deliveries'}</h2><p>{tab === 'completed' ? 'Orders you have successfully delivered after customer OTP verification.' : 'Reach the customer and ask for the OTP only after handing over the complete order.'}</p></div></div>
            {loading ? <div className="delivery-empty">Loading your deliveries…</div> : deliveries.length === 0 ? <div className="delivery-empty"><strong>{tab === 'completed' ? 'No completed deliveries yet' : 'No deliveries assigned right now'}</strong><span>{tab === 'completed' ? 'Your verified delivery history will appear here.' : 'When the administrator assigns an order to you, it will appear here automatically.'}</span></div> :
              <div className="delivery-order-list">{deliveries.map((order) => (
                <article className="delivery-order-card" key={order.id}>
                  <div className="delivery-order-top"><div><span className="eyebrow">{order.orderNumber || 'SHOP ORDER'}</span><h3>{order.shopName}</h3><small>Assigned {dateTime(order.assignedAt)}</small></div><span className={'delivery-status ' + order.status}>{order.status === 'delivered' ? 'Delivered' : 'Out for delivery'}</span></div>
                  <div className="delivery-order-customer"><div><span>DELIVER TO</span><strong>{order.customer?.name || order.deliveryAddress?.recipientName || 'Customer'}</strong><small>{order.customer?.phone || order.deliveryAddress?.phone || 'Phone not available'}</small></div><div><span>ORDER VALUE · COD</span><strong>{money(order.subtotal)}</strong><small>{order.items.length} item type(s)</small></div></div>
                  <div className="delivery-address"><span>DELIVERY ADDRESS</span><p>{[order.deliveryAddress?.line1, order.deliveryAddress?.line2, order.deliveryAddress?.landmark, order.deliveryAddress?.city, order.deliveryAddress?.state, order.deliveryAddress?.postalCode].filter(Boolean).join(', ')}</p></div>
                  <div className="delivery-items"><span>ORDER ITEMS</span>{order.items.map((item, itemIndex) => <div key={item.productName + itemIndex}>{item.productName} × {item.quantity} {item.unit === 'other' ? item.customUnit : item.unit}</div>)}</div>
                  {order.status === 'delivered' ? <div className="delivery-completed-note">OTP verified · Delivered {dateTime(order.deliveredAt)}</div> :
                    <form className="delivery-otp-form" onSubmit={(event) => { event.preventDefault(); confirmDelivery(order); }}>
                      <div><strong>Confirm handover with customer OTP</strong><small>Ask the customer for the code sent to their registered email. Enter it only after the complete order is handed over.</small></div>
                      <div className="delivery-otp-controls"><input aria-label={'Delivery OTP for ' + order.orderNumber} inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" placeholder="6-digit OTP" value={otpValues[order.id] || ''} onChange={(event) => setOtpValues((current) => ({ ...current, [order.id]: event.target.value.replace(/\D/g, '').slice(0, 6) }))} required /><button type="submit" disabled={busy === order.id || (otpValues[order.id] || '').length !== 6}>{busy === order.id ? 'Verifying…' : 'Verify & mark delivered'}</button></div>
                      <small className="delivery-otp-expiry">Code expires {dateTime(order.otpExpiresAt)} · 5 attempts maximum</small>
                    </form>}
                </article>
              ))}</div>}
          </section>
        )}
      </section>
    </main>
  );
}
