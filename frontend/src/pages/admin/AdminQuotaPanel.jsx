import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/useAuth';

const money = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value || 0);
export default function AdminQuotaPanel() {
  const { token } = useAuth();
  const [shops, setShops] = useState([]);
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try {
      const result = await apiRequest(`/admin/quotas?limit=100&status=${status}`, { token });
      setShops(result.data.shops);
    } catch (requestError) { setError(requestError.message); }
    finally { setLoading(false); }
  }, [token, status]);
  useEffect(() => {
    let current = true;
    apiRequest(`/admin/quotas?limit=100&status=${status}`, { token })
      .then((result) => { if (current) setShops(result.data.shops); })
      .catch((requestError) => { if (current) setError(requestError.message); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [token, status]);
  return (
    <section className="admin-panel quota-admin-panel">
      <div className="admin-panel-head"><div><h2>Shop quota & financial monitor</h2><p>Monitor independent quota usage and eligible delivered sales.</p></div>
        <select aria-label="Filter shops by quota status" value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All shops</option><option value="exhausted">Quota exhausted</option><option value="available">Quota available</option></select>
        <button type="button" onClick={load}>Refresh</button>
      </div>
      {error && <div className="admin-alert error" role="alert">{error}</div>}
      {loading ? <div className="admin-empty">Loading shop financials…</div> : shops.length === 0 ? <div className="admin-empty">No shops found for this filter.</div> :
        <div className="quota-admin-table-wrap"><table className="quota-admin-table"><thead><tr><th>Shop / owner</th><th>Quota used</th><th>Eligible sales</th><th>Reset fee</th><th>Registration / reset payments</th><th>Order acceptance</th></tr></thead><tbody>
          {shops.map((shop) => <tr key={shop.shopId}><td><strong>{shop.shopName}</strong><small>{shop.owner?.name || 'Owner unavailable'} · {shop.owner?.email || ''}</small></td><td>{money(shop.quotaConsumed)} / {money(shop.quotaLimit)}<div className="quota-admin-progress"><span style={{ width: `${shop.usagePercent}%` }} /></div></td><td>{money(shop.eligibleSales)}<small>{shop.deliveredOrderCount} delivered orders</small></td><td>{money(shop.resetFee)} ({shop.resetPercent}%)</td><td>{shop.registrationPayment ? `${money(shop.registrationPayment.amount)} · ${shop.registrationPayment.status}` : 'N/A'}<small>{money(shop.quotaResetPaymentsTotal)} from ${shop.quotaResetPaymentCount} reset(s)</small></td><td><span className={shop.isAcceptingOrders ? 'category-active' : 'category-inactive'}>{shop.isAcceptingOrders ? 'Accepting' : shop.isExhausted ? 'Quota exhausted' : 'Not accepting'}</span></td></tr>)}
        </tbody></table></div>}
    </section>
  );
}
