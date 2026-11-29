import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/useAuth';

const money = (paise) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format((paise || 0) / 100);
const count = (value) => new Intl.NumberFormat('en-IN').format(value || 0);
const date = (value) => value ? new Date(value).toLocaleString('en-IN') : '—';

export default function AdminPlatformPanel({ section }) {
  const { token } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState(null);

  const load = useCallback(async () => {
    try {
      let path = '';
      if (section === 'overview') path = '/admin/overview';
      else if (section === 'shops') path = `/admin/shops?status=${['pending_approval', 'active', 'rejected', 'disabled', 'suspended'].includes(status) ? status : 'all'}&page=${page}&limit=20&search=${encodeURIComponent(search)}`;
      else if (section === 'customers' || section === 'owners') path = `/admin/users?role=${section === 'customers' ? 'customer' : 'shop_owner'}&status=${['active', 'inactive'].includes(status) ? status : 'all'}&page=${page}&limit=20&search=${encodeURIComponent(search)}`;
      else if (section === 'products') path = `/admin/products?status=${['active', 'inactive'].includes(status) ? status : 'all'}&page=${page}&limit=20&search=${encodeURIComponent(search)}`;
      else if (section === 'payments') path = `/admin/payments?type=${['shop_registration', 'quota_reset'].includes(status) ? status : 'all'}&status=all&page=${page}&limit=20`;
      else if (section === 'audit') path = `/admin/audit-logs?resourceType=all&page=${page}&limit=20&action=${encodeURIComponent(search)}`;
      else if (section === 'reports') path = '/admin/reports?days=30';
      else if (section === 'settings') path = '/admin/settings';
      else return;
      const result = await apiRequest(path, { token });
      setData(result.data);
    } catch (requestError) { setError(requestError.message); }
    finally { setLoading(false); }
  }, [page, search, section, status, token]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ page: String(page), limit: '20' });
    if (section === 'overview') params.set('view', 'overview');
    if (section === 'shops') {
      params.set('status', ['pending_approval', 'active', 'rejected', 'disabled', 'suspended'].includes(status) ? status : 'all');
      params.set('search', search);
    } else if (section === 'customers' || section === 'owners') {
      params.set('role', section === 'customers' ? 'customer' : 'shop_owner');
      params.set('status', ['active', 'inactive'].includes(status) ? status : 'all');
      params.set('search', search);
    } else if (section === 'products') {
      params.set('status', ['active', 'inactive'].includes(status) ? status : 'all');
      params.set('search', search);
    } else if (section === 'payments') {
      params.set('type', ['shop_registration', 'quota_reset'].includes(status) ? status : 'all');
      params.set('status', 'all');
    } else if (section === 'audit') {
      params.set('resourceType', 'all');
      params.set('action', search);
    } else if (section === 'reports') params.set('days', '30');

    const paths = {
      overview: '/admin/overview',
      shops: `/admin/shops?${params}`,
      customers: `/admin/users?${params}`,
      owners: `/admin/users?${params}`,
      products: `/admin/products?${params}`,
      payments: `/admin/payments?${params}`,
      audit: `/admin/audit-logs?${params}`,
      reports: '/admin/reports?days=30',
      settings: '/admin/settings',
    };
    const path = paths[section];
    if (!path) return () => { active = false; };
    apiRequest(path, { token })
      .then((result) => { if (active) { setData(result.data); setError(''); } })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, search, section, status, token]);

  function refresh() {
    setLoading(true);
    load();
  }

  async function applyAction() {
    if (!confirm) return;
    const action = confirm;
    setBusy(action.id); setError(''); setNotice('');
    try {
      let result;
      if (action.kind === 'user') result = await apiRequest(`/admin/users/${action.id}/status`, { method: 'PATCH', token, body: { isActive: action.next } });
      if (action.kind === 'product') result = await apiRequest(`/admin/products/${action.id}/status`, { method: 'PATCH', token, body: { isActive: action.next } });
      if (action.kind === 'shop') result = await apiRequest(`/admin/shops/${action.id}/status`, { method: 'PATCH', token, body: { status: action.next } });
      setNotice(result?.message || 'Status updated successfully.');
      setConfirm(null); setLoading(true); await load();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(''); }
  }

  function requestAction(kind, id, label, next, description) {
    setConfirm({ kind, id, label, next, description });
  }

  if (section === 'overview') {
    const overview = data || {};
    const tiles = [
      ['Total revenue', money(overview.revenue?.totalPaise)],
      ['Registration revenue', money(overview.revenue?.registrationPaise)],
      ['Quota reset revenue', money(overview.revenue?.quotaResetPaise)],
      ['Total shops', count(overview.shops?.total)],
      ['Active shops', count(overview.shops?.active)],
      ['Pending shops', count(overview.shops?.pending)],
      ['Disabled shops', count(overview.shops?.disabled)],
      ['Customers', count(overview.customers?.total)],
      ['Shop owners', count(overview.owners?.total)],
      ['Total orders', count(overview.orders?.total)],
      ['Delivered shop orders', count(overview.orders?.deliveredShopOrders)],
      ['Products', count(overview.products)],
    ];
    return <section className="admin-platform-section">
      <div className="admin-platform-heading"><div><h2>Platform overview</h2><p>Live operational totals and captured Razorpay revenue. COD order value is not treated as platform revenue.</p></div><button type="button" onClick={refresh} disabled={loading}>Refresh</button></div>
      {error && <div className="admin-alert error" role="alert">{error}</div>}
      {loading ? <div className="admin-empty">Loading platform overview…</div> : <div className="admin-platform-grid">{tiles.map(([label,value]) => <article key={label}><span>{label}</span><strong>{value}</strong></article>)}</div>}
    </section>;
  }

  const rows = data?.users || data?.products || data?.payments || data?.logs || data?.shops || [];
  const pagination = data?.pagination;
  const sectionTitle = ({ shops:'Shop management', customers:'Customer management', owners:'Shop owner management', products:'Product management', payments:'Payment history', audit:'Administrative audit logs', reports:'Platform reports', settings:'Platform settings' })[section];
  return <section className="admin-platform-section">
    <div className="admin-platform-heading"><div><h2>{sectionTitle}</h2><p>{section === 'shops' ? 'Disable, suspend or restore approved shops without bypassing quota restrictions.' : section === 'products' ? 'Review marketplace products and deactivate or restore listings.' : section === 'payments' ? 'Registration and quota reset payments verified by the backend.' : section === 'audit' ? 'Trace administrative actions with actor, resource and timestamp.' : section === 'settings' ? 'Current server-controlled commercial configuration.' : section === 'reports' ? 'Recent 30-day payment and order activity.' : 'Search and manage marketplace accounts.'}</p></div><button type="button" onClick={load} disabled={loading}>Refresh</button></div>
    {error && <div className="admin-alert error" role="alert">{error}</div>}
    {notice && <div className="admin-alert success" role="status">{notice}</div>}
    {['shops','customers','owners','products','payments','audit'].includes(section) && <div className="admin-platform-toolbar">
      {section !== 'payments' && <input aria-label="Search records" placeholder={section === 'audit' ? 'Filter action name' : 'Search by name, email or product'} value={search} onChange={(event) => { setPage(1); setSearch(event.target.value); }} />}
      {section === 'shops' && <select aria-label="Shop status" value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }}><option value="all">All shops</option><option value="active">Active</option><option value="disabled">Disabled</option><option value="suspended">Suspended</option><option value="rejected">Rejected</option><option value="pending_approval">Pending approval</option></select>}
      {['customers','owners'].includes(section) && <select aria-label="Account status" value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }}><option value="all">All accounts</option><option value="active">Active</option><option value="inactive">Inactive</option></select>}
      {section === 'products' && <select aria-label="Product status" value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }}><option value="all">All products</option><option value="active">Active</option><option value="inactive">Inactive</option></select>}
      {section === 'payments' && <select aria-label="Payment type" value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }}><option value="all">All payment types</option><option value="shop_registration">Registration</option><option value="quota_reset">Quota reset</option></select>}
    </div>}
    {loading ? <div className="admin-empty">Loading {sectionTitle.toLowerCase()}…</div> : null}
    {!loading && section === 'shops' && <div className="admin-record-list">{rows.map((shop) => <article key={shop._id}><div><strong>{shop.name}</strong><small>{shop.ownerName} · {shop.ownerEmail}</small><small>{shop.address}</small></div><span className={`admin-record-status ${shop.registrationStatus}`}>{shop.registrationStatus.replace('_',' ')}</span><div className="admin-record-actions">{shop.registrationStatus === 'active' ? <button type="button" onClick={() => requestAction('shop',shop._id,shop.name,'disabled','This shop will stop appearing as an active seller and cannot accept new orders.')}>Disable</button> : ['disabled','suspended'].includes(shop.registrationStatus) ? <button type="button" onClick={() => requestAction('shop',shop._id,shop.name,'active','The shop will be re-enabled only if its owner account is active. Quota-blocked shops remain closed to new orders.')}>Enable</button> : null}{shop.registrationStatus === 'active' && <button type="button" onClick={() => requestAction('shop',shop._id,shop.name,'suspended','This shop will be suspended and stop accepting orders.')}>Suspend</button>}</div></article>)}</div>}
    {!loading && ['customers','owners'].includes(section) && <div className="admin-record-list">{rows.map((user) => <article key={user.id}><div><strong>{user.name}</strong><small>{user.email} · {user.phone || 'No phone'}</small>{user.shop && <small>{user.shop.name} · {user.shop.registrationStatus}</small>}<small>Joined {date(user.createdAt)}</small></div><span className={`admin-record-status ${user.isActive ? 'active' : 'disabled'}`}>{user.isActive ? 'Active' : 'Inactive'}</span><div className="admin-record-actions"><button type="button" onClick={() => requestAction('user',user.id,user.name,!user.isActive,user.isActive ? 'This account will be signed out and lose access until reactivated.' : 'This account will regain access. A disabled shop will be restored only through the administrator.')}>{user.isActive ? 'Deactivate' : 'Activate'}</button></div></article>)}</div>}
    {!loading && section === 'products' && <div className="admin-record-list">{rows.map((product) => <article key={product.id}><div><strong>{product.name || 'Unnamed product'}</strong><small>{product.shop?.name || 'Shop unavailable'} · {product.owner?.email || ''}</small><small>{product.category?.name || 'Uncategorized'} · ₹{Number(product.price ?? 0).toFixed(2)} · Stock {product.stockQuantity ?? 0} {product.unit || ''}</small></div><span className={`admin-record-status ${product.isActive ? 'active' : 'disabled'}`}>{product.isActive ? 'Active' : 'Inactive'}</span><div className="admin-record-actions"><button type="button" onClick={() => requestAction('product',product.id,product.name,!product.isActive,product.isActive ? 'This listing will be hidden from the public marketplace. Historical order records remain unchanged.' : 'This listing can be restored only if its shop and category are active.')}>{product.isActive ? 'Deactivate' : 'Restore'}</button></div></article>)}</div>}
    {!loading && section === 'payments' && <div className="admin-record-list">{rows.map((payment) => <article key={payment.id}><div><strong>{payment.type.replace('_',' ')} · {money(payment.amountPaise)}</strong><small>{payment.shop?.name || payment.registration?.shopName || 'Shop registration'} · {payment.shop?.ownerEmail || payment.registration?.ownerEmail || ''}</small><small>Order: {payment.providerOrderId} · Payment: {payment.providerPaymentId || 'Not captured'}</small><small>{date(payment.capturedAt || payment.createdAt)}</small></div><span className={`admin-record-status ${payment.status}`}>{payment.status}</span></article>)}</div>}
    {!loading && section === 'audit' && <div className="admin-record-list">{rows.map((log) => <article key={log.id}><div><strong>{log.action}</strong><small>{log.actor?.name || 'System'} · {log.actor?.email || '—'} · {log.actor?.role || ''}</small><small>{log.resourceType} · {log.resourceId}</small><small>{date(log.createdAt)}</small></div><details><summary>Details</summary><pre>{JSON.stringify(log.details,null,2)}</pre></details></article>)}</div>}
    {!loading && section === 'reports' && <div className="admin-report-grid"><article><h3>Captured payments</h3>{(data?.payments || []).length ? data.payments.map((item) => <p key={item.date}><strong>{item.date}</strong><span>{money(item.totalPaise)} · {item.count} payment(s)</span></p>) : <div className="admin-empty">No captured payments in this period.</div>}</article><article><h3>Orders created</h3>{(data?.orders || []).length ? data.orders.map((item) => <p key={item.date}><strong>{item.date}</strong><span>{count(item.orders)} orders · {money(item.totalPaise)}</span></p>) : <div className="admin-empty">No orders in this period.</div>}</article></div>}
    {!loading && section === 'settings' && <div className="admin-settings-card"><div><strong>Configuration source</strong><span>Backend environment variables</span></div><div><strong>Shop registration fee</strong><span>₹{data?.settings?.registrationFeeRupees?.toLocaleString('en-IN')}</span></div><div><strong>Initial shop order quota</strong><span>₹{data?.settings?.initialOrderQuotaRupees?.toLocaleString('en-IN')}</span></div><div><strong>Quota reset fee</strong><span>{data?.settings?.quotaResetPercent}% of eligible delivered sales</span></div><div><strong>Shop discovery radius</strong><span>{data?.settings?.shopSearchRadiusKm} km</span></div><p>{data?.note}</p></div>}
    {!loading && rows.length === 0 && ['shops','customers','owners','products','payments','audit'].includes(section) && <div className="admin-empty">No records found.</div>}
    {pagination && <div className="admin-pagination"><span>{count(pagination.total)} records · Page {pagination.page} of {Math.max(1,pagination.pages)}</span><div><button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><button type="button" disabled={page >= pagination.pages} onClick={() => setPage((value) => value + 1)}>Next</button></div></div>}
    {confirm && <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirm(null); }}><section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-confirm-title"><span className="eyebrow">ADMINISTRATOR ACTION</span><h2 id="admin-confirm-title">Confirm {confirm.next === true || confirm.next === 'active' ? 'activation' : confirm.next === false ? 'deactivation' : confirm.next}</h2><p><strong>{confirm.label}</strong></p><p>{confirm.description}</p><div className="admin-modal-actions"><button type="button" onClick={() => setConfirm(null)}>Cancel</button><button className="approve-button" type="button" disabled={busy === confirm.id} onClick={applyAction}>{busy === confirm.id ? 'Please wait…' : 'Confirm'}</button></div></section></div>}
  </section>;
}
