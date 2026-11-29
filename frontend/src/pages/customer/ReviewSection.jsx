import { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/useAuth';

const emptyForm = { shopOrderId: '', rating: '5', text: '' };

export default function ReviewSection({ type, targetId }) {
  const { token, user } = useAuth();
  const [summary, setSummary] = useState({ averageRating: 0, reviewCount: 0 });
  const [reviews, setReviews] = useState([]);
  const [orders, setOrders] = useState([]);
  const [mine, setMine] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const publicPath = type === 'product' ? `/reviews/products/${targetId}` : `/reviews/shops/${targetId}`;
        const tasks = [apiRequest(publicPath)];
        if (user?.role === 'customer' && token) {
          tasks.push(apiRequest('/orders', { token }), apiRequest('/reviews/mine', { token }));
        }
        const [publicResult, orderResult, mineResult] = await Promise.all(tasks);
        if (!active) return;
        setSummary(publicResult.data.summary);
        setReviews(publicResult.data.reviews);
        setOrders(orderResult?.data || []);
        setMine(mineResult?.data || []);
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [targetId, type, token, user?.role]);

  const eligibleOrders = useMemo(() => orders.flatMap((order) => (order.shopOrders || [])
    .filter((shopOrder) => shopOrder.status === 'delivered'
      && (type === 'product'
        ? shopOrder.items?.some((item) => item.productId === targetId)
        : shopOrder.shopId === targetId))
    .map((shopOrder) => ({ ...shopOrder, orderNumber: order.orderNumber, orderId: order.id }))), [orders, targetId, type]);

  const selectedExisting = mine.find((review) => review.type === type
    && (type === 'product' ? review.productId === targetId : review.shopId === targetId)
    && review.shopOrderId === form.shopOrderId && review.status !== 'removed');

  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      const body = { shopOrderId: form.shopOrderId, type, rating: Number(form.rating), text: form.text };
      if (type === 'product') body.productId = targetId;
      const result = await apiRequest(editingId ? `/reviews/${editingId}` : '/reviews', {
        method: editingId ? 'PATCH' : 'POST', token, body: editingId
          ? { rating: body.rating, text: body.text } : body,
      });
      setNotice(result.message || 'Review saved.');
      setEditingId('');
      setForm(emptyForm);
      const publicPath = type === 'product' ? `/reviews/products/${targetId}` : `/reviews/shops/${targetId}`;
      const [publicResult, mineResult] = await Promise.all([
        apiRequest(publicPath), apiRequest('/reviews/mine', { token }),
      ]);
      setSummary(publicResult.data.summary);
      setReviews(publicResult.data.reviews);
      setMine(mineResult.data);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  function edit(review) {
    setEditingId(review.id);
    setForm({ shopOrderId: review.shopOrderId, rating: String(review.rating), text: review.text || '' });
    setNotice('');
  }

  async function remove(review) {
    if (!window.confirm('Remove this review?')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await apiRequest(`/reviews/${review.id}`, { method: 'DELETE', token });
      const publicPath = type === 'product' ? `/reviews/products/${targetId}` : `/reviews/shops/${targetId}`;
      const [publicResult, mineResult] = await Promise.all([
        apiRequest(publicPath), apiRequest('/reviews/mine', { token }),
      ]);
      setSummary(publicResult.data.summary);
      setReviews(publicResult.data.reviews);
      setMine(mineResult.data);
      setNotice('Review removed.');
      if (editingId === review.id) { setEditingId(''); setForm(emptyForm); }
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  return (
    <section className="review-section" aria-label={type === 'product' ? 'Product reviews' : 'Shop reviews'}>
      <div className="review-heading"><div><h3>{type === 'product' ? 'Customer reviews' : 'Shop experience'}</h3><p>{summary.averageRating ? `★ ${summary.averageRating.toFixed(1)} · ${summary.reviewCount} verified reviews` : 'No reviews yet'}</p></div></div>
      {error && <p className="review-error" role="alert">{error}</p>}
      {notice && <p className="review-notice" role="status">{notice}</p>}
      {loading ? <p className="review-muted">Loading reviews…</p> : reviews.length === 0 ? <p className="review-muted">Be the first to share a verified purchase experience.</p> : (
        <div className="review-list">{reviews.map((review) => <article className="review-item" key={review.id}><div className="review-item-top"><strong>{review.customerName}</strong><span aria-label={`${review.rating} out of 5 stars`}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span></div><p>{review.text || 'Rated this purchase.'}</p><small>Verified purchase · {new Date(review.createdAt).toLocaleDateString('en-IN')}</small></article>)}</div>
      )}
      {user?.role === 'customer' && token && (
        <form className="review-form" onSubmit={submit}>
          <h4>{editingId ? 'Edit your review' : 'Leave a review'}</h4>
          {eligibleOrders.length === 0 ? <p className="review-muted">A delivered purchase is required before you can review.</p> : <>
            <label>Delivered purchase<select value={form.shopOrderId} onChange={(event) => { setForm((current) => ({ ...current, shopOrderId: event.target.value })); setEditingId(''); }} required><option value="">Choose a delivered order</option>{eligibleOrders.map((order) => <option key={order.id} value={order.id}>{order.orderNumber} · {new Date(order.createdAt).toLocaleDateString('en-IN')}</option>)}</select></label>
            {selectedExisting && !editingId && <p className="review-muted">You have already reviewed this purchase. <button type="button" className="review-text-button" onClick={() => edit(selectedExisting)}>Edit existing review</button></p>}
            <label>Rating<select value={form.rating} onChange={(event) => setForm((current) => ({ ...current, rating: event.target.value }))}><option value="5">5 — Excellent</option><option value="4">4 — Good</option><option value="3">3 — Average</option><option value="2">2 — Poor</option><option value="1">1 — Very poor</option></select></label>
            <label>Review (optional)<textarea value={form.text} onChange={(event) => setForm((current) => ({ ...current, text: event.target.value }))} maxLength={1200} rows={3} placeholder="Share useful details about your experience" /></label>
            <div className="review-form-actions"><button type="submit" disabled={busy || !form.shopOrderId || Boolean(selectedExisting && !editingId)}>{busy ? 'Saving…' : editingId ? 'Save changes' : 'Publish review'}</button>{editingId && <button type="button" onClick={() => { setEditingId(''); setForm(emptyForm); }}>Cancel</button>}</div>
          </>}
        </form>
      )}
      {token && mine.filter((review) => review.type === type
        && (type === 'product' ? review.productId === targetId : review.shopId === targetId)
        && review.status !== 'removed').map((review) => <div className="review-own-actions" key={review.id}><span>Your review: {review.rating}/5</span><button type="button" disabled={busy} onClick={() => edit(review)}>Edit</button><button type="button" disabled={busy} onClick={() => remove(review)}>Remove</button></div>)}
    </section>
  );
}
