import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/useAuth';
import '../owner/orders.css';
import './delivery-assignment.css';

const money = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(value || 0);
const labels = { pending: 'Pending', confirmed: 'Confirmed', shipped: 'Awaiting delivery', delivered: 'Delivered', cancelled: 'Cancelled' };

export default function AdminOrdersPanel() {
  const { token } = useAuth();
  const [orders, setOrders] = useState([]);
  const [deliveryBoys, setDeliveryBoys] = useState([]);
  const [selectedDeliveryBoys, setSelectedDeliveryBoys] = useState({});
  const [status, setStatus] = useState('all');
  const [paymentStatus, setPaymentStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams();
      if (status !== 'all') params.set('status', status);
      if (paymentStatus !== 'all') params.set('paymentStatus', paymentStatus);
      const [result, partners] = await Promise.all([
        apiRequest(`/admin/orders?${params.toString()}`, { token }),
        apiRequest('/admin/delivery-boys?status=active&limit=50', { token }),
      ]);
      setOrders(result.data.orders);
      setDeliveryBoys(partners.data.deliveryBoys);
    } catch (requestError) { setError(requestError.message); }
    finally { setLoading(false); }
  }, [paymentStatus, status, token]);

  useEffect(() => {
    let current = true;
    async function fetchOrders() {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        if (status !== 'all') params.set('status', status);
        if (paymentStatus !== 'all') params.set('paymentStatus', paymentStatus);
        const [result, partners] = await Promise.all([
          apiRequest(`/admin/orders?${params.toString()}`, { token }),
          apiRequest('/admin/delivery-boys?status=active&limit=50', { token }),
        ]);
        if (current) {
          setOrders(result.data.orders);
          setDeliveryBoys(partners.data.deliveryBoys);
        }
      } catch (requestError) {
        if (current) setError(requestError.message);
      } finally {
        if (current) setLoading(false);
      }
    }
    fetchOrders();
    return () => { current = false; };
  }, [paymentStatus, status, token]);

  async function updateStatus(shopOrderId, nextStatus) {
    if (nextStatus === 'cancelled') { setConfirmCancel(shopOrderId); return; }
    await performStatusUpdate(shopOrderId, nextStatus);
  }

  async function performStatusUpdate(shopOrderId, nextStatus) {
    setBusyId(shopOrderId); setError(''); setNotice('');
    try {
      const result = await apiRequest(`/admin/orders/${shopOrderId}/status`, {
        method: 'PATCH', token, body: { status: nextStatus },
      });
      setNotice(result.message || 'Shop order updated.');
      await load();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusyId(''); }
  }

  async function assignDelivery(shopOrderId) {
    const assignedOrder = orders.flatMap((order) => order.shopOrders || []).find((child) => child.id === shopOrderId);
    const deliveryBoyId = selectedDeliveryBoys[shopOrderId] || assignedOrder?.deliveryBoy?.id;
    if (!deliveryBoyId) {
      setError('Choose an active delivery partner first.');
      return;
    }
    setBusyId(shopOrderId); setError(''); setNotice('');
    try {
      const result = await apiRequest('/admin/orders/' + shopOrderId + '/assign-delivery', {
        method: 'POST', token, body: { deliveryBoyId },
      });
      await load();
      if (result.data.customerNotified) setNotice(result.message || 'Delivery partner assigned.');
      else setError(result.message || 'Delivery partner assigned, but the customer OTP email failed.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId('');
    }
  }

  return (
    <section className="admin-panel owner-orders-panel">
      <div className="admin-panel-head"><div><h2>Order & COD monitor</h2><p>Platform-wide parent orders and each independent shop's fulfillment and cash collection.</p></div>
        <div className="orders-toolbar">
          <select aria-label="Filter parent order status" value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All order statuses</option>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
          <select aria-label="Filter COD collection" value={paymentStatus} onChange={(event) => setPaymentStatus(event.target.value)}><option value="all">All COD states</option><option value="pending">Pending collection</option><option value="partially_collected">Partially collected</option><option value="collected">Collected</option></select>
          <button type="button" onClick={load} disabled={loading}>Refresh</button>
        </div>
      </div>
      {error && <div className="orders-alert error" role="alert">{error}</div>}
      {notice && <div className="orders-alert success" role="status">{notice}</div>}
      {loading ? <div className="admin-empty">Loading platform orders…</div> : orders.length === 0 ? <div className="admin-empty">No orders match the selected filters.</div> :
        <div className="shop-order-list">{orders.map((order) => (
          <article className="shop-order-card" key={order.id}>
            <div className="shop-order-head"><div><span className="eyebrow">{order.orderNumber}</span><h3>{order.customer?.name || 'Customer'}</h3><small>{order.customer?.email || ''} · {new Date(order.createdAt).toLocaleString('en-IN')}</small></div>
              <div className="shop-order-badges"><span className={`order-status ${order.status}`}>{labels[order.status]}</span><span className={`order-payment ${order.paymentStatus}`}>{order.paymentStatus.replace('_', ' ')}</span></div>
            </div>
            <div className="shop-order-footer"><strong>{money(order.total)}</strong><span>{order.shopOrders.length} shop order(s)</span></div>
            <div className="admin-order-shops">{order.shopOrders.map((child) => <div key={child.id}><strong>{child.shopName}</strong><span>{child.ownerName} · {child.ownerEmail}</span><span>{labels[child.status]}</span><span>{child.paymentStatus === 'collected' ? 'COD collected' : 'COD pending'}</span><b>{money(child.subtotal)}</b><div className="admin-order-actions">{(child.status === 'pending' ? [['confirmed','Accept'],['cancelled','Cancel']] : child.status === 'confirmed' ? [['shipped','Ready for delivery'],['cancelled','Cancel']] : []).map(([next,label]) => <button type="button" key={next} disabled={busyId === child.id} onClick={() => updateStatus(child.id,next)}>{busyId === child.id ? 'Wait…' : label}</button>)}</div>{child.status === 'shipped' && <div className="admin-delivery-assignment"><span>{child.deliveryBoy ? `Assigned to ${child.deliveryBoy.name}` : 'No delivery partner assigned'}</span><select aria-label={'Delivery partner for ' + child.shopName} value={selectedDeliveryBoys[child.id] ?? child.deliveryBoy?.id ?? ''} onChange={(event) => setSelectedDeliveryBoys((current) => ({ ...current, [child.id]: event.target.value }))}><option value="">Choose delivery partner</option>{deliveryBoys.map((person) => <option value={person.id} key={person.id}>{person.name} · {person.phone || person.email}</option>)}</select><button type="button" disabled={busyId === child.id || !(selectedDeliveryBoys[child.id] ?? child.deliveryBoy?.id)} onClick={() => assignDelivery(child.id)}>{busyId === child.id ? 'Please wait…' : child.deliveryBoy ? 'Reassign & resend OTP' : 'Assign delivery'}</button></div>}</div>)}</div>
          </article>
        ))}</div>}
      {confirmCancel && <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmCancel(null); }}>
        <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-order-cancel-title">
          <span className="eyebrow">ORDER CONTROL</span><h2 id="admin-order-cancel-title">Cancel this shop order?</h2>
          <p>The shop order will be cancelled, eligible inventory will be restored and the shop quota will be reversed using the existing transactional workflow.</p>
          <div className="admin-modal-actions"><button type="button" onClick={() => setConfirmCancel(null)}>Keep order</button><button className="reject-button" type="button" disabled={busyId === confirmCancel} onClick={async () => { const id = confirmCancel; setConfirmCancel(null); await performStatusUpdate(id, 'cancelled'); }}>Confirm cancellation</button></div>
        </section>
      </div>}
    </section>
  );
}
