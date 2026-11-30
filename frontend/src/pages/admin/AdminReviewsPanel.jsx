import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/useAuth';

export default function AdminReviewsPanel() {
  const { token } = useAuth();
  const [reviews, setReviews] = useState([]);
  const [status, setStatus] = useState('visible');
  const [type, setType] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (status) params.set('status', status);
      if (type) params.set('type', type);
      const result = await apiRequest(`/admin/reviews?${params.toString()}`, { token });
      setReviews(result.data.reviews);
    } catch (requestError) { setError(requestError.message); }
    finally { setLoading(false); }
  }, [status, type, token]);

  useEffect(() => {
    let active = true;
    async function fetchReviews() {
      try {
        const params = new URLSearchParams({ limit: '50' });
        if (status) params.set('status', status);
        if (type) params.set('type', type);
        const result = await apiRequest(`/admin/reviews?${params.toString()}`, { token });
        if (active) setReviews(result.data.reviews);
      } catch (requestError) { if (active) setError(requestError.message); }
      finally { if (active) setLoading(false); }
    }
    fetchReviews();
    return () => { active = false; };
  }, [status, type, token]);

  async function moderate(review, nextStatus) {
    const reason = nextStatus === 'visible' ? '' : (window.prompt('Reason for moderation (optional):') || '');
    setBusyId(review.id); setError(''); setNotice('');
    try {
      const result = await apiRequest(`/admin/reviews/${review.id}/moderation`, {
        method: 'PATCH', token, body: { status: nextStatus, reason },
      });
      setNotice(result.message || 'Moderation saved.');
      await load();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusyId(''); }
  }

  return (
    <section className="admin-panel review-admin-panel">
      <div className="admin-panel-head"><div><h2>Ratings & reviews</h2><p>Review verified-purchase feedback and moderate inappropriate content.</p></div>
        <div className="review-admin-filters"><select aria-label="Review status" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option><option value="visible">Visible</option><option value="hidden">Hidden</option><option value="removed">Removed</option></select><select aria-label="Review type" value={type} onChange={(event) => setType(event.target.value)}><option value="">All types</option><option value="product">Product</option><option value="shop">Shop</option></select></div>
      </div>
      {error && <p className="admin-alert error" role="alert">{error}</p>}
      {notice && <p className="admin-alert success" role="status">{notice}</p>}
      {loading ? <div className="admin-empty">Loading reviews…</div> : reviews.length === 0 ? <div className="admin-empty">No reviews match these filters.</div> : <div className="review-admin-list">{reviews.map((review) => <article key={review.id}>
        <div className="review-admin-main"><div className="review-admin-title"><strong>{review.customerName}</strong><span>{review.type} · {review.rating}/5</span><span className={`review-admin-status ${review.status}`}>{review.status}</span></div>
          <p>{review.text || 'Rating only'}</p><small>{review.productName || review.shopName || 'Marketplace'} · {review.customerEmail} · {new Date(review.createdAt).toLocaleString('en-IN')}</small>
          {review.moderationReason && <small>Moderation note: {review.moderationReason}</small>}
        </div>
        <div className="review-admin-actions">{review.status !== 'visible' && <button type="button" disabled={busyId === review.id} onClick={() => moderate(review, 'visible')}>Restore</button>}{review.status !== 'hidden' && <button type="button" disabled={busyId === review.id} onClick={() => moderate(review, 'hidden')}>Hide</button>}{review.status !== 'removed' && <button type="button" className="review-admin-remove" disabled={busyId === review.id} onClick={() => moderate(review, 'removed')}>Remove</button>}</div>
      </article>)}</div>}
    </section>
  );
}
