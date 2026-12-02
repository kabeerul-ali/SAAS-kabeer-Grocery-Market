import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/useAuth';
import './orders.css';

const money = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(value || 0);
const labels = { pending: 'New', confirmed: 'Confirmed', shipped: 'Ready for delivery partner', delivered: 'Delivered', cancelled: 'Cancelled' };
const actions = {
  pending: [['confirmed', 'Accept order'], ['cancelled', 'Cancel']],
  confirmed: [['shipped', 'Ready for delivery'], ['cancelled', 'Cancel']],
  shipped: [],
  delivered: [],
  cancelled: [],
};

export default function OwnerOrdersPanel() {
  const { token } = useAuth();
  const [orders, setOrders] = useState([]);
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmation, setConfirmation] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const query = status === 'all' ? '' : `?status=${status}`;
      const result = await apiRequest(`/owner/orders${query}`, { token });
      setOrders(result.data.orders);
    } catch (requestError) {
      setError(requestError.message);
    } finally { setLoading(false); }
  }, [status, token]);

  useEffect(() => {
    let current = true;
    async function fetchOrders() {
      setLoading(true);
      setError('');
      try {
        const query = status === 'all' ? '' : `?status=${status}`;
        const result = await apiRequest(`/owner/orders${query}`, { token });
        if (current) setOrders(result.data.orders);
      } catch (requestError) {
        if (current) setError(requestError.message);
      } finally {
        if (current) setLoading(false);
      }
    }
    fetchOrders();
    return () => { current = false; };
  }, [status, token]);

  async function performStatusUpdate(order, nextStatus) {
    setBusy(order.id); setError(''); setNotice('');
    try {
      const result = await apiRequest(`/owner/orders/${order.id}/status`, {
        method: 'PATCH', token, body: { status: nextStatus },
      });
      if (nextStatus === 'shipped') {
        const dispatch = result.data?.deliveryDispatch;
        if (dispatch?.reason === 'dispatch_failed') {
          setNotice('Order is ready, but automatic delivery matching had a temporary error. It will retry when a delivery partner refreshes their dashboard.');
        } else if (dispatch?.offered > 0) {
          setNotice(`Order is ready. Delivery offer sent to ${dispatch.offered} nearby partner(s).`);
        } else if (dispatch?.reason === 'no_nearby_partners') {
          setNotice('Order is ready. No eligible delivery partner is nearby right now; matching will retry when one comes online.');
        } else {
          setNotice('Order is ready. Nearby delivery matching is active and will retry automatically.');
        }
      } else {
        setNotice(result.message || 'Order updated.');
      }
      await load();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(''); }
  }

  function updateStatus(order, nextStatus) {
    if (nextStatus === 'cancelled') {
      setConfirmation({
        title: 'Cancel this shop order?',
        message: 'The order will be cancelled and its reserved stock will be returned to your inventory.',
        confirmLabel: 'Cancel shop order',
        action: () => performStatusUpdate(order, nextStatus),
      });
      return;
    }
    performStatusUpdate(order, nextStatus);
  }

  function collectCod(order) {
    setConfirmation({
      title: 'Record COD collection?',
      message: 'Only continue if you physically received the full cash amount from the customer.',
      confirmLabel: 'Confirm cash received',
      action: async () => {
        setBusy(order.id); setError(''); setNotice('');
        try {
          const result = await apiRequest(`/owner/orders/${order.id}/cod-collection`, { method: 'PATCH', token, body: {} });
          setNotice(result.message || 'Cash collection recorded.');
          await load();
        } catch (requestError) { setError(requestError.message); }
        finally { setBusy(''); }
      },
    });
  }

  async function confirmAction() {
    if (!confirmation) return;
    const action = confirmation.action;
    setConfirmation(null);
    await action();
  }

  return (
    <section className="owner-panel owner-orders-panel">
      <div className="owner-panel-heading owner-list-heading">
        <div><h2>Shop orders</h2><p>Manage only orders assigned to your shop and record COD after receiving cash.</p></div>
        <div className="orders-toolbar">
          <select aria-label="Filter orders by status" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All statuses</option>
            {Object.entries(labels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </select>
          <button type="button" onClick={load} disabled={loading}>Refresh</button>
        </div>
      </div>
      {error && <div className="orders-alert error" role="alert">{error}</div>}
      {notice && <div className="orders-alert success" role="status">{notice}</div>}
      {confirmation && <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setConfirmation(null); }}>
        <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="owner-order-confirm-title">
          <span className="eyebrow">ORDER CONFIRMATION</span><h2 id="owner-order-confirm-title">{confirmation.title}</h2><p>{confirmation.message}</p>
          <div className="admin-modal-actions"><button type="button" disabled={Boolean(busy)} onClick={() => setConfirmation(null)}>Go back</button><button type="button" className={confirmation.confirmLabel === 'Cancel shop order' ? 'danger' : 'primary'} disabled={Boolean(busy)} onClick={confirmAction}>{confirmation.confirmLabel}</button></div>
        </section>
      </div>}
      {loading ? <div className="admin-empty">Loading shop orders…</div> : orders.length === 0 ? <div className="admin-empty">No orders match this filter yet.</div> :
        <div className="shop-order-list">{orders.map((order) => (
          <article className="shop-order-card" key={order.id}>
            <div className="shop-order-head">
              <div><span className="eyebrow">{order.orderNumber || 'CUSTOMER ORDER'}</span><h3>{order.customer?.name || 'Customer'}</h3><small>{new Date(order.createdAt).toLocaleString('en-IN')}</small></div>
              <div className="shop-order-badges"><span className={`order-status ${order.status}`}>{labels[order.status] || order.status}</span><span className={`order-payment ${order.paymentStatus}`}>{order.paymentStatus === 'collected' ? 'COD collected' : 'COD pending'}</span></div>
            </div>
            <div className="shop-order-items">{order.items.map((item, index) => <div key={`${item.product}-${index}`}><span>{item.productName} × {item.quantity} {item.unit === 'other' ? item.customUnit : item.unit}</span><strong>{money(item.lineTotalPaise / 100)}</strong></div>)}</div>
            <div className="shop-order-footer">
              <div><strong>{money(order.subtotal)}</strong><small>Customer: {order.customer?.phone || order.customer?.email || 'Contact not available'}</small><small>Deliver to: {[order.deliveryAddress?.line1, order.deliveryAddress?.city, order.deliveryAddress?.postalCode].filter(Boolean).join(', ')}</small>{order.status === 'shipped' && <small>{order.deliveryBoy ? 'Delivery partner accepted: ' + order.deliveryBoy.name : order.deliveryOfferStatus === 'open' ? 'Nearby delivery partners have been notified. First person to accept gets this parcel.' : 'Waiting for a nearby delivery partner. Matching will start automatically when one comes online.'}</small>}</div>
              <div className="shop-order-actions">
                {(actions[order.status] || []).map(([next, label]) => <button key={next} type="button" className={next === 'cancelled' ? 'danger' : 'primary'} disabled={busy === order.id} onClick={() => updateStatus(order, next)}>{busy === order.id ? 'Please wait…' : label}</button>)}
                {order.status === 'delivered' && order.paymentStatus !== 'collected' && <button type="button" className="primary" disabled={busy === order.id} onClick={() => collectCod(order)}>{busy === order.id ? 'Please wait…' : 'Mark COD collected'}</button>}
              </div>
            </div>
          </article>
        ))}</div>}
    </section>
  );
}
