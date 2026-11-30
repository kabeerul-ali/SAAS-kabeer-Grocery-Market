import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/useAuth';
import './quota.css';

const money = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value || 0);
function loadRazorpayCheckout() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => reject(new Error('Unable to load secure Razorpay checkout.'));
    document.body.appendChild(script);
  });
}

export default function OwnerQuotaPanel() {
  const { token } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const result = await apiRequest('/owner/quota', { token });
      setData(result.data);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    let current = true;
    apiRequest('/owner/quota', { token })
      .then((result) => { if (current) setData(result.data); })
      .catch((requestError) => { if (current) setError(requestError.message); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [token]);

  async function payReset() {
    setBusy(true); setError(''); setNotice('');
    try {
      await loadRazorpayCheckout();
      const result = await apiRequest('/owner/quota/reset/order', { method: 'POST', token, body: {} });
      const order = result.data;
      const checkout = new window.Razorpay({
        key: order.keyId, amount: order.amount, currency: order.currency,
        name: 'FreshLocal', description: 'Shop order quota reset fee',
        order_id: order.orderId, theme: { color: '#237b52' },
        handler: async (response) => {
          try {
            const verified = await apiRequest('/owner/quota/reset/verify', { method: 'POST', token, body: response });
            setNotice(verified.message || 'Quota reset payment verified.');
            await load();
          } catch (requestError) { setError(requestError.message); }
        },
        modal: { ondismiss: () => setNotice('Checkout closed. Your quota has not been reset.') },
      });
      checkout.on('payment.failed', (response) => setError(response.error?.description || 'Payment failed. Quota remains unchanged.'));
      checkout.open();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  if (loading) return <section className="owner-panel quota-panel"><p>Loading quota and financial summary…</p></section>;
  if (!data) return <section className="owner-panel quota-panel"><h2>Quota & finances</h2>{error && <div className="admin-alert error">{error}</div>}</section>;
  const { quota, sales, transactions, payments } = data;
  return (
    <section className="owner-panel quota-panel">
      <div className="owner-panel-heading"><div><span className="eyebrow">SHOP FINANCIALS</span><h2>Quota & finances</h2><p>Quota usage and reset fees are calculated securely by the platform.</p></div><button type="button" onClick={load}>Refresh</button></div>
      {error && <div className="admin-alert error" role="alert">{error}</div>}
      {notice && <div className="admin-alert success" role="status">{notice}</div>}
      <div className="quota-metrics">
        <article><span>Quota limit</span><strong>{money(quota.quotaLimit)}</strong></article>
        <article><span>Quota consumed</span><strong>{money(quota.quotaConsumed)}</strong></article>
        <article><span>Remaining quota</span><strong>{money(quota.remainingQuota)}</strong></article>
        <article><span>Eligible delivered sales</span><strong>{money(sales.eligibleSales)}</strong></article>
      </div>
      <div className="quota-progress" aria-label={`Quota used ${quota.usagePercent}%`}><span style={{ width: `${quota.usagePercent}%` }} /></div>
      <div className="quota-reset-row">
        <div><strong>Quota reset fee: {money(quota.resetFee)}</strong><p>{quota.resetPercent}% of delivered sales in the current quota period · reset available at {quota.resetThresholdPercent}% usage · {sales.deliveredOrderCount} delivered order(s)</p></div>
        <button className="approve-button" type="button" onClick={payReset} disabled={busy || !quota.isResetEligible || quota.resetFee <= 0} title={!quota.isResetEligible ? `Available after ${quota.resetThresholdPercent}% quota usage` : quota.resetFee <= 0 ? 'No eligible delivered sales are available for the reset fee' : 'Pay the reset fee securely with Razorpay'}>{busy ? 'Preparing checkout…' : 'Pay & reset quota'}</button>
      </div>
      {!quota.isResetEligible && <p className="quota-note">Quota reset becomes available when at least {quota.resetThresholdPercent}% of your current quota has been consumed.</p>}
      {quota.isResetEligible && quota.resetFee <= 0 && <p className="quota-note">Your quota has reached the reset threshold, but there are no eligible delivered sales in this quota period to calculate a reset fee yet.</p>}
      <div className="quota-history-grid">
        <div><h3>Shop registration payment</h3>{data.registrationPayment ? <div className="quota-history"><article><div><strong>{money(data.registrationPayment.amount)}</strong><small>{data.registrationPayment.capturedAt ? new Date(data.registrationPayment.capturedAt).toLocaleString('en-IN') : 'Not captured'}</small></div><span className={`quota-payment-status ${data.registrationPayment.status}`}>{data.registrationPayment.status}</span></article></div> : <p className="quota-note">Registration payment record unavailable.</p>}</div>
        <div><h3>Quota ledger</h3>{transactions.length ? <div className="quota-history">{transactions.map((item) => <article key={item.id}><div><strong>{item.type.replace('_', ' ')}</strong><small>{item.description || 'Quota activity'}</small><small>{new Date(item.createdAt).toLocaleString('en-IN')}</small></div><strong>{money(item.amount)}</strong></article>)}</div> : <p className="quota-note">No quota transactions yet.</p>}</div>
        <div><h3>Reset payments</h3>{payments.length ? <div className="quota-history">{payments.map((item) => <article key={item.id}><div><strong>{money(item.amount)}</strong><small>{new Date(item.createdAt).toLocaleString('en-IN')}</small></div><span className={`quota-payment-status ${item.status}`}>{item.status}</span></article>)}</div> : <p className="quota-note">No reset payments yet.</p>}</div>
      </div>
    </section>
  );
}
