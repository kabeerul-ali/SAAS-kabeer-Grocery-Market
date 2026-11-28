import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/useAuth';
import './admin.css';

const number = (value) => new Intl.NumberFormat('en-IN').format(value || 0);
const money = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format((value || 0) / 100);

export default function AdminDashboardPage() {
  const { user, token, logout } = useAuth();
  const [summary, setSummary] = useState(null);
  const [shops, setShops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');

  const load = useCallback(async ({ showLoading = true } = {}) => {
    if (showLoading) setLoading(true);
    setError('');
    try {
      const [stats, pending] = await Promise.all([
        apiRequest('/admin/shops/summary', { token }),
        apiRequest('/admin/shops?status=pending_approval&limit=50', { token }),
      ]);
      setSummary(stats.data);
      setShops(pending.data.shops);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    let isCurrent = true;

    async function fetchInitialData() {
      try {
        const [stats, pending] = await Promise.all([
          apiRequest('/admin/shops/summary', { token }),
          apiRequest('/admin/shops?status=pending_approval&limit=50', { token }),
        ]);
        if (!isCurrent) return;
        setSummary(stats.data);
        setShops(pending.data.shops);
      } catch (requestError) {
        if (isCurrent) setError(requestError.message);
      } finally {
        if (isCurrent) setLoading(false);
      }
    }

    fetchInitialData();
    return () => { isCurrent = false; };
  }, [token]);

  async function approve(shop) {
    setBusyId(shop._id);
    setError('');
    setNotice('');
    try {
      const result = await apiRequest(`/admin/shops/${shop._id}/approve`, { method: 'PATCH', token, body: {} });
      setNotice(result.message || `${shop.name} approved.`);
      await load({ showLoading: false });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId('');
    }
  }

  async function reject(event) {
    event.preventDefault();
    if (!rejecting) return;
    setBusyId(rejecting._id);
    setError('');
    setNotice('');
    try {
      const result = await apiRequest(`/admin/shops/${rejecting._id}/reject`, {
        method: 'PATCH', token, body: { reason },
      });
      setNotice(result.message || 'Shop registration rejected.');
      setRejecting(null);
      setReason('');
      await load({ showLoading: false });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId('');
    }
  }

  const visibleShops = shops.filter((shop) => [shop.name, shop.ownerName, shop.ownerEmail, shop.address]
    .some((value) => String(value || '').toLowerCase().includes(search.toLowerCase())));

  return (
    <main className="admin-shell">
      <header className="admin-topbar">
        <a className="admin-brand" href="/"><span className="brand-mark">f</span><span>freshlocal <small>ADMIN</small></span></a>
        <div className="admin-account"><span>{user?.name}</span><button type="button" onClick={logout}>Sign out</button></div>
      </header>
      <section className="admin-content">
        <div className="admin-heading">
          <div><span className="eyebrow">PLATFORM CONTROL CENTRE</span><h1>Shop approvals</h1><p>Review paid shop registrations before they become visible to customers.</p></div>
          <button className="admin-refresh" type="button" onClick={() => load()} disabled={loading}>↻ Refresh</button>
        </div>

        {summary && <div className="admin-stats">
          <article><span>Total shops</span><strong>{number(summary.total)}</strong></article>
          <article className="pending"><span>Awaiting review</span><strong>{number(summary.pending)}</strong></article>
          <article><span>Active shops</span><strong>{number(summary.active)}</strong></article>
          <article><span>Rejected</span><strong>{number(summary.rejected)}</strong></article>
        </div>}

        {error && <div className="admin-alert error" role="alert">{error}</div>}
        {notice && <div className="admin-alert success" role="status">{notice}</div>}

        <section className="admin-panel">
          <div className="admin-panel-head"><div><h2>Pending registrations</h2><p>{shops.length} shop(s) awaiting administrator decision</p></div>
            <input aria-label="Search pending shops" placeholder="Search shop, owner or email" value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
          {loading ? <div className="admin-empty">Loading shop registrations…</div>
            : visibleShops.length === 0 ? <div className="admin-empty">No pending registrations found.</div>
              : <div className="admin-shop-list">{visibleShops.map((shop) => (
                <article className="admin-shop" key={shop._id}>
                  <div className="admin-shop-main">
                    <div className="admin-shop-title"><h3>{shop.name}</h3><span className="admin-status">Pending approval</span></div>
                    <p>{shop.address}</p>
                    <div className="admin-shop-meta"><span><b>Owner</b> {shop.ownerName}</span><span><b>Email</b> {shop.ownerEmail}</span><span><b>Phone</b> {shop.ownerPhone}</span></div>
                    <div className="admin-shop-meta"><span><b>GST</b> {shop.gstNumber || 'Not provided'}</span><span><b>Submitted</b> {new Date(shop.createdAt).toLocaleString('en-IN')}</span>
                      <span><b>Registration payment</b> {shop.registrationPayment?.status === 'captured' ? money(shop.registrationPayment.amount) : 'Not confirmed'}</span></div>
                  </div>
                  <div className="admin-shop-actions">
                    <button type="button" className="approve-button" disabled={busyId === shop._id} onClick={() => approve(shop)}>{busyId === shop._id ? 'Please wait…' : 'Approve shop'}</button>
                    <button type="button" className="reject-button" disabled={busyId === shop._id} onClick={() => { setRejecting(shop); setReason(''); }}>Reject</button>
                  </div>
                </article>
              ))}</div>}
        </section>
        {rejecting && <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setRejecting(null); }}>
          <form className="admin-modal" onSubmit={reject}>
            <span className="eyebrow">REGISTRATION DECISION</span><h2>Reject {rejecting.name}?</h2>
            <p>Provide a clear reason. The owner will receive this reason by email.</p>
            <label htmlFor="reject-reason">Reason for rejection</label>
            <textarea id="reject-reason" value={reason} onChange={(event) => setReason(event.target.value)} minLength={5} maxLength={500} required />
            <div className="admin-modal-actions"><button type="button" onClick={() => setRejecting(null)}>Cancel</button><button className="reject-button" type="submit" disabled={busyId === rejecting._id || reason.trim().length < 5}>Confirm rejection</button></div>
          </form>
        </div>}
      </section>
    </main>
  );
}
