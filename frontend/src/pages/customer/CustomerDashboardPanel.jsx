import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/useAuth';
import './delivery-status.css';

const money = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(value || 0);
const statusLabel = (value) => String(value || '').replaceAll('_', ' ');
const initialAddress = { label: 'Home', recipientName: '', phone: '', line1: '', line2: '', landmark: '', city: '', state: '', postalCode: '', isDefault: false };
const tabs = [
  ['overview', 'Overview'], ['orders', 'My orders'], ['addresses', 'Addresses'],
  ['reviews', 'My reviews'], ['profile', 'Profile'], ['security', 'Security'],
];

export default function CustomerDashboardPanel({ onClose, onSignOut }) {
  const { user, token, updateUser } = useAuth();
  const [tab, setTab] = useState('overview');
  const [orders, setOrders] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [profile, setProfile] = useState({ name: user?.name || '', phone: user?.phone || '' });
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [addressForm, setAddressForm] = useState(initialAddress);
  const [editingAddressId, setEditingAddressId] = useState('');
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmation, setConfirmation] = useState(null);

  const refreshData = useCallback(async () => {
    setError('');
    const [orderResult, addressResult, reviewResult] = await Promise.all([
      apiRequest('/orders', { token }),
      apiRequest('/addresses', { token }),
      apiRequest('/reviews/mine', { token }),
    ]);
    setOrders(orderResult.data || []);
    setAddresses(addressResult.data || []);
    setReviews(reviewResult.data || []);
  }, [token]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        await refreshData();
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [refreshData]);

  const activeOrders = useMemo(() => orders.filter((order) => !['delivered', 'cancelled'].includes(order.status)), [orders]);
  const deliveredOrders = useMemo(() => orders.filter((order) => order.status === 'delivered'), [orders]);

  async function saveProfile(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const result = await apiRequest('/customer/profile', { method: 'PATCH', token, body: profile });
      setProfile({ name: result.data.user.name, phone: result.data.user.phone || '' });
      updateUser(result.data.user);
      setNotice('Your profile has been updated.');
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function handleSignOut() { await onSignOut(); onClose(); }

  async function changePassword(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    if (password.newPassword !== password.confirmPassword) {
      setError('New password and confirmation do not match.'); setBusy(false); return;
    }
    try {
      await apiRequest('/customer/password', { method: 'PATCH', token, body: {
        currentPassword: password.currentPassword, newPassword: password.newPassword,
      } });
      setNotice('Password changed. Please sign in again with your new password.');
      setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' });
      await handleSignOut();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  function startAddressEdit(address) {
    setEditingAddressId(address._id);
    setAddressForm({
      label: address.label || 'Home', recipientName: address.recipientName || '',
      phone: address.phone || '', line1: address.line1 || '', line2: address.line2 || '',
      landmark: address.landmark || '', city: address.city || '', state: address.state || '',
      postalCode: address.postalCode || '', isDefault: Boolean(address.isDefault),
    });
    setShowAddressForm(true);
    setTab('addresses');
  }

  async function saveAddress(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      await apiRequest(editingAddressId ? `/addresses/${editingAddressId}` : '/addresses', {
        method: editingAddressId ? 'PATCH' : 'POST', token, body: { ...addressForm, isDefault: addresses.length === 0 || addressForm.isDefault },
      });
      await refreshData();
      setShowAddressForm(false); setEditingAddressId(''); setAddressForm(initialAddress);
      setNotice(editingAddressId ? 'Address updated.' : 'Address saved.');
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  function deleteAddress(address) {
    setConfirmation({
      title: 'Delete saved address?',
      message: `The ${address.label || 'selected'} address will be removed from your account.`,
      confirmLabel: 'Delete address',
      onConfirm: async () => {
        setBusy(true); setError(''); setNotice('');
        try {
          await apiRequest(`/addresses/${address._id}`, { method: 'DELETE', token });
          await refreshData(); setNotice('Address deleted.');
        } catch (requestError) { setError(requestError.message); }
        finally { setBusy(false); }
      },
    });
  }

  async function setDefaultAddress(address) {
    setBusy(true); setError(''); setNotice('');
    try {
      await apiRequest(`/addresses/${address._id}`, { method: 'PATCH', token, body: { isDefault: true } });
      await refreshData(); setNotice('Default delivery address updated.');
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function openOrder(order) {
    setBusy(true); setError('');
    try {
      const result = await apiRequest(`/orders/${order.id}`, { token });
      setSelectedOrder(result.data);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  function cancelShopOrder(order, shopOrder) {
    setConfirmation({
      title: `Cancel ${shopOrder.shopName} order?`,
      message: 'This can only be done before the shop confirms the order. Reserved stock and quota will be restored.',
      confirmLabel: 'Cancel shop order',
      onConfirm: async () => {
        setBusy(true); setError(''); setNotice('');
        try {
          await apiRequest(`/orders/${order.id}/shops/${shopOrder.id}/cancel`, { method: 'PATCH', token });
          await refreshData();
          if (selectedOrder?.id === order.id) {
            const result = await apiRequest(`/orders/${order.id}`, { token });
            setSelectedOrder(result.data);
          }
          setNotice(`Order from ${shopOrder.shopName} cancelled successfully.`);
        } catch (requestError) { setError(requestError.message); }
        finally { setBusy(false); }
      },
    });
  }

  function renderOrderCard(order) {
    return <article className="customer-order-card" key={order.id}>
      <div className="customer-order-top"><div><strong>{order.orderNumber}</strong><small>{new Date(order.createdAt).toLocaleString('en-IN')}</small></div><span className={`customer-status status-${order.status}`}>{statusLabel(order.status)}</span></div>
      <div className="customer-order-meta"><span>{order.shopOrderCount} shop(s)</span><strong>{money(order.total)}</strong><span>COD · {statusLabel(order.paymentStatus)}</span></div>
      <div className="customer-order-shops">{order.shopOrders?.map((child) => <div key={child.id}><strong>{child.shopName}</strong><span>{statusLabel(child.status)} · {statusLabel(child.paymentStatus)}</span><small>{child.items?.length || 0} item(s) · {money(child.subtotal)}</small></div>)}</div>
      <div className="customer-order-actions"><button type="button" onClick={() => openOrder(order)} disabled={busy}>View details & tracking</button></div>
    </article>;
  }

  return (
    <div className="customer-dashboard-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="customer-dashboard" role="dialog" aria-modal="true" aria-labelledby="customer-dashboard-title">
        <header className="customer-dashboard-header"><div><span className="eyebrow">YOUR FRESHLOCAL ACCOUNT</span><h2 id="customer-dashboard-title">My account</h2></div><button type="button" onClick={onClose} aria-label="Close account">×</button></header>
        <div className="customer-dashboard-layout">
          <nav className="customer-dashboard-nav" aria-label="Account sections">{tabs.map(([key, label]) => <button type="button" key={key} className={tab === key ? 'active' : ''} onClick={() => { setTab(key); setSelectedOrder(null); setError(''); setNotice(''); }}>{label}</button>)}<button type="button" className="customer-logout-link" onClick={handleSignOut}>Sign out</button></nav>
          <main className="customer-dashboard-content">
            <div className="customer-dashboard-welcome"><div><h3>Hello, {user?.name?.split(' ')[0] || 'there'}!</h3><p>Manage your orders, addresses and account details.</p></div><span>{user?.email}</span></div>
            {error && <p className="customer-dashboard-alert error" role="alert">{error}</p>}
            {notice && <p className="customer-dashboard-alert success" role="status">{notice}</p>}
            {loading ? <p className="customer-dashboard-empty">Loading your account…</p> : <>
              {tab === 'overview' && <div className="customer-overview">
                <div className="customer-stat-grid"><article><span>Active orders</span><strong>{activeOrders.length}</strong></article><article><span>Total orders</span><strong>{orders.length}</strong></article><article><span>Delivered</span><strong>{deliveredOrders.length}</strong></article><article><span>Reviews</span><strong>{reviews.length}</strong></article></div>
                <div className="customer-dashboard-section-head"><div><h3>Recent orders</h3><p>Your latest marketplace purchases</p></div><button type="button" onClick={() => setTab('orders')}>View all</button></div>
                {orders.slice(0, 3).length ? orders.slice(0, 3).map(renderOrderCard) : <p className="customer-dashboard-empty">Your orders will appear here after your first purchase.</p>}
                <div className="customer-overview-links"><button type="button" onClick={() => setTab('addresses')}>Manage delivery addresses</button><button type="button" onClick={() => setTab('reviews')}>View your reviews</button></div>
              </div>}
              {tab === 'orders' && <div className="customer-dashboard-section"><div className="customer-dashboard-section-head"><div><h3>Order history</h3><p>Track each shop's part of your COD order</p></div></div>{orders.length ? orders.map(renderOrderCard) : <p className="customer-dashboard-empty">No orders yet. Explore nearby shops and place your first order.</p>}</div>}
              {tab === 'addresses' && <div className="customer-dashboard-section"><div className="customer-dashboard-section-head"><div><h3>Saved addresses</h3><p>Choose where your local shops should deliver</p></div><button type="button" onClick={() => { setEditingAddressId(''); setAddressForm(initialAddress); setShowAddressForm(true); }}>+ Add address</button></div>
                {addresses.map((address) => <article className="customer-address-card" key={address._id}><div><div className="customer-address-title"><strong>{address.label || 'Address'}</strong>{address.isDefault && <span>Default</span>}</div><p>{address.recipientName} · {address.phone}<br />{address.line1}{address.line2 ? `, ${address.line2}` : ''}{address.landmark ? `, ${address.landmark}` : ''}<br />{address.city}, {address.state} – {address.postalCode}</p></div><div className="customer-card-actions">{!address.isDefault && <button type="button" disabled={busy} onClick={() => setDefaultAddress(address)}>Make default</button>}<button type="button" disabled={busy} onClick={() => startAddressEdit(address)}>Edit</button><button type="button" disabled={busy} onClick={() => deleteAddress(address)}>Delete</button></div></article>)}
                {!addresses.length && <p className="customer-dashboard-empty">No saved addresses yet.</p>}
                {showAddressForm && <div className="customer-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowAddressForm(false); }}><form className="customer-address-form customer-address-dialog" role="dialog" aria-modal="true" aria-labelledby="customer-address-dialog-title" onSubmit={saveAddress}><header><div><span className="eyebrow">DELIVERY DETAILS</span><h4 id="customer-address-dialog-title">{editingAddressId ? 'Edit address' : 'Add a delivery address'}</h4></div><button type="button" onClick={() => setShowAddressForm(false)} aria-label="Close address form">×</button></header><div className="customer-address-fields">
                  <label>Label<input value={addressForm.label} onChange={(e) => setAddressForm({ ...addressForm, label: e.target.value })} maxLength={40} required /></label>
                  <label>Recipient name<input value={addressForm.recipientName} onChange={(e) => setAddressForm({ ...addressForm, recipientName: e.target.value })} required minLength={2} /></label>
                  <label>Mobile number<input value={addressForm.phone} onChange={(e) => setAddressForm({ ...addressForm, phone: e.target.value })} inputMode="numeric" maxLength={10} required /></label>
                  <label className="wide">House / street / sector<input value={addressForm.line1} onChange={(e) => setAddressForm({ ...addressForm, line1: e.target.value })} required minLength={5} /></label>
                  <label>Area / apartment<input value={addressForm.line2} onChange={(e) => setAddressForm({ ...addressForm, line2: e.target.value })} /></label>
                  <label>Landmark<input value={addressForm.landmark} onChange={(e) => setAddressForm({ ...addressForm, landmark: e.target.value })} /></label>
                  <label>City<input value={addressForm.city} onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })} required /></label>
                  <label>State<input value={addressForm.state} onChange={(e) => setAddressForm({ ...addressForm, state: e.target.value })} required /></label>
                  <label>PIN code<input value={addressForm.postalCode} onChange={(e) => setAddressForm({ ...addressForm, postalCode: e.target.value })} inputMode="numeric" maxLength={6} required /></label>
                </div><label className="customer-default-check"><input type="checkbox" checked={addressForm.isDefault} onChange={(e) => setAddressForm({ ...addressForm, isDefault: e.target.checked })} /> Set as default address</label><div className="customer-card-actions"><button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save address'}</button><button type="button" onClick={() => setShowAddressForm(false)}>Cancel</button></div></form></div>}
              </div>}
              {tab === 'reviews' && <div className="customer-dashboard-section"><div className="customer-dashboard-section-head"><div><h3>Your reviews</h3><p>Feedback you've shared on delivered purchases</p></div></div>{reviews.length ? reviews.map((review) => <article className="customer-review-card" key={review.id}><div><strong>{review.productName || review.shopName || 'Marketplace'}</strong><span>{'★'.repeat(review.rating)}{'☆'.repeat(5-review.rating)}</span></div><p>{review.text || 'Rating only'}</p><small>{review.type} review · {new Date(review.createdAt).toLocaleDateString('en-IN')}</small></article>) : <p className="customer-dashboard-empty">You haven't submitted any reviews yet.</p>}</div>}
              {tab === 'profile' && <div className="customer-dashboard-section"><div className="customer-profile-hero"><span className="customer-profile-avatar">{(user?.name || 'C').trim().charAt(0).toUpperCase()}</span><div><strong>{user?.name || 'Customer'}</strong><small>{user?.email}</small><p>Personal details and delivery contact information</p></div></div><h3>Profile details</h3><p>Update the name and phone number associated with your account.</p><form className="customer-account-form" onSubmit={saveProfile}><label>Full name<input value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} minLength={2} maxLength={100} required /></label><label>Email address<input value={user?.email || ''} disabled /></label><label>Mobile number<input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} inputMode="numeric" maxLength={10} /></label><button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button></form></div>}
              {tab === 'security' && <div className="customer-dashboard-section"><h3>Account security</h3><p>Change your password. You'll be signed out on all devices after a successful change.</p><form className="customer-account-form" onSubmit={changePassword}><label>Current password<input type="password" autoComplete="current-password" value={password.currentPassword} onChange={(e) => setPassword({ ...password, currentPassword: e.target.value })} required /></label><label>New password<input type="password" autoComplete="new-password" minLength={8} maxLength={72} value={password.newPassword} onChange={(e) => setPassword({ ...password, newPassword: e.target.value })} required /></label><label>Confirm new password<input type="password" autoComplete="new-password" minLength={8} maxLength={72} value={password.confirmPassword} onChange={(e) => setPassword({ ...password, confirmPassword: e.target.value })} required /></label><button type="submit" disabled={busy}>{busy ? 'Updating…' : 'Change password'}</button></form></div>}
            </>}
            {confirmation && <div className="customer-dialog-backdrop customer-confirm-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmation(null); }}><section className="customer-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="customer-confirm-title"><h3 id="customer-confirm-title">{confirmation.title}</h3><p>{confirmation.message}</p><div className="customer-card-actions"><button type="button" disabled={busy} onClick={() => setConfirmation(null)}>Keep it</button><button type="button" disabled={busy} onClick={async () => { const action = confirmation.onConfirm; setConfirmation(null); await action(); }}>{busy ? 'Please wait…' : confirmation.confirmLabel}</button></div></section></div>}
            {selectedOrder && <div className="customer-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedOrder(null); }}><section className="customer-order-detail customer-order-dialog" role="dialog" aria-modal="true" aria-labelledby="customer-order-dialog-title"><header><div><span className="eyebrow">ORDER DETAILS & TRACKING</span><h3 id="customer-order-dialog-title">Order {selectedOrder.orderNumber}</h3><p>Placed {new Date(selectedOrder.createdAt).toLocaleString('en-IN')}</p></div><button type="button" onClick={() => setSelectedOrder(null)} aria-label="Close order details">×</button></header><div className="customer-order-dialog-content"><div className="customer-tracking-steps">{['pending','confirmed','shipped','delivered'].map((step) => <span className={['pending','confirmed','shipped','delivered'].indexOf(selectedOrder.status) >= ['pending','confirmed','shipped','delivered'].indexOf(step) ? 'done' : ''} key={step}>{statusLabel(step)}</span>)}</div><p className="customer-order-address">Deliver to: {selectedOrder.deliveryAddress?.recipientName}, {selectedOrder.deliveryAddress?.line1}, {selectedOrder.deliveryAddress?.city} – {selectedOrder.deliveryAddress?.postalCode}</p>{selectedOrder.shopOrders?.map((child) => <article className="customer-order-card" key={child.id}><div className="customer-order-top"><strong>{child.shopName}</strong><span className={`customer-status status-${child.status}`}>{statusLabel(child.status)}</span></div>{child.items?.map((item, index) => <div className="customer-order-product" key={`${item.productId}-${index}`}><img src={item.image?.url || '/product-placeholder.png'} alt={item.name} loading="lazy" /><span>{item.name} · {item.quantity} {item.unit}</span><strong>{money(item.lineTotal)}</strong></div>)}<div className="customer-order-meta"><span>COD · {statusLabel(child.paymentStatus)}</span><strong>{money(child.subtotal)}</strong></div>{child.status === 'shipped' && <p className="customer-delivery-otp-note">{!child.deliveryAssignedAt ? 'Your shop has dispatched the order. The platform is assigning a delivery partner; your verification code will be emailed once assigned.' : child.deliveryOtpEmailStatus === 'sent' ? 'Your delivery partner is on the way. Your one-time delivery verification code has been sent to ' + user?.email + '. Share it only after receiving the complete order.' : 'Your delivery partner is assigned, but the OTP email could not be delivered. Please contact platform support before handover.'}</p>}{child.status === 'pending' && <button className="customer-cancel-order" type="button" disabled={busy} onClick={() => cancelShopOrder(selectedOrder, child)}>Cancel this shop order</button>}</article>)}</div></section></div>}
          </main>
        </div>
        <footer className="customer-dashboard-footer">© {new Date().getFullYear()} Kabeer Grocery Market · Fresh • Fast • Affordable</footer>
      </section>
    </div>
  );
}
