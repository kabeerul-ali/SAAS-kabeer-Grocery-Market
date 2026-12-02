import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/useAuth';
import './delivery-admin.css';

export default function AdminDeliveryPanel() {
  const { token } = useAuth();
  const [deliveryBoys, setDeliveryBoys] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', phone: '' });
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const query = new URLSearchParams({ status, limit: '50', search });
      const result = await apiRequest('/admin/delivery-boys?' + query.toString(), { token });
      setDeliveryBoys(result.data.deliveryBoys);
    } catch (requestError) { setError(requestError.message); }
    finally { setLoading(false); }
  }, [search, status, token]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => { if (active) return load(); });
    return () => { active = false; };
  }, [load]);

  async function create(event) {
    event.preventDefault(); setBusy('create'); setError(''); setNotice('');
    try {
      const result = await apiRequest('/admin/delivery-boys', { method: 'POST', token, body: form });
      setForm({ name: '', email: '', phone: '' });
      await load();
      if (result.data.inviteEmailSent) setNotice(result.message || 'Delivery partner account created.');
      else setError(result.message || 'Account created, but the invitation email failed.');
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(''); }
  }

  async function applyStatusChange() {
    if (!confirm) return;
    const person = confirm;
    setBusy(person.id); setError(''); setNotice(''); setConfirm(null);
    try {
      const result = await apiRequest('/admin/users/' + person.id + '/status', {
        method: 'PATCH', token, body: { isActive: !person.isActive },
      });
      setNotice(result.message || 'Delivery partner account updated.');
      await load();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(''); }
  }

  return (
    <section className="admin-delivery-section">
      <div className="admin-platform-heading"><div><h2>Delivery partner management</h2><p>Create delivery partner accounts and manage access. Nearby parcel matching and first-accept assignment run automatically.</p></div><button type="button" onClick={load} disabled={loading}>Refresh</button></div>
      {error && <div className="admin-alert error" role="alert">{error}</div>}
      {notice && <div className="admin-alert success" role="status">{notice}</div>}
      <form className="admin-delivery-create" onSubmit={create}>
        <div><span className="eyebrow">NEW DELIVERY PARTNER</span><h3>Create an account</h3><p>The partner receives an email and sets their own password using Forgot password. No public delivery-boy signup is exposed.</p></div>
        <label>Full name<input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} minLength={2} maxLength={100} required /></label>
        <label>Email address<input type="email" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} maxLength={254} required /></label>
        <label>Phone number<input inputMode="numeric" pattern="[6-9][0-9]{9}" value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value.replace(/\D/g, "").slice(0, 10) }))} minLength={10} maxLength={10} /></label>
        <button type="submit" disabled={busy === 'create'}>{busy === 'create' ? 'Creating…' : 'Create delivery account'}</button>
      </form>
      <section className="admin-panel admin-delivery-list">
        <div className="admin-panel-head"><div><h3>Delivery partners</h3><p>{deliveryBoys.length} account(s) in this view</p></div><div className="admin-delivery-filters"><input aria-label="Search delivery partners" placeholder="Search name, email or phone" value={search} onChange={(event) => setSearch(event.target.value)} /><select aria-label="Filter delivery partner status" value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All accounts</option><option value="active">Active</option><option value="inactive">Inactive</option></select></div></div>
        {loading ? <div className="admin-empty">Loading delivery partners…</div> : deliveryBoys.length === 0 ? <div className="admin-empty">No delivery partners found. Create the first account above.</div> :
          <div className="admin-record-list">{deliveryBoys.map((person) => <article key={person.id}>
            <div><strong>{person.name}</strong><small>{person.email} · {person.phone || 'No phone number'}</small><small>Joined {new Date(person.createdAt).toLocaleDateString('en-IN')}</small></div>
            <div className="admin-delivery-presence"><span className={'admin-record-status ' + (person.isActive ? 'active' : 'disabled')}>{person.isActive ? 'Active' : 'Inactive'}</span><small className={'delivery-presence-state ' + person.availability}>{person.availability === 'available' ? 'Online · available' : person.availability === 'busy' ? 'On delivery' : 'Offline'}</small></div>
            <div className="admin-record-actions"><button type="button" disabled={busy === person.id} onClick={() => setConfirm(person)}>{person.isActive ? 'Deactivate' : 'Activate'}</button></div>
          </article>)}</div>}
      </section>
      {confirm && <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setConfirm(null); }}>
        <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="delivery-account-confirm-title">
          <span className="eyebrow">DELIVERY PARTNER ACCESS</span>
          <h2 id="delivery-account-confirm-title">{confirm.isActive ? 'Deactivate ' : 'Reactivate '}{confirm.name}?</h2>
          <p>{confirm.isActive ? 'This partner will be signed out and will no longer be able to access assigned deliveries. Reassign any active orders to another partner.' : 'This partner will be able to sign in and access deliveries assigned to their account again.'}</p>
          <div className="admin-modal-actions">
            <button type="button" disabled={Boolean(busy)} onClick={() => setConfirm(null)}>Cancel</button>
            <button type="button" className={confirm.isActive ? 'reject-button' : 'approve-button'} disabled={Boolean(busy)} onClick={applyStatusChange}>{busy ? 'Please wait…' : confirm.isActive ? 'Deactivate account' : 'Reactivate account'}</button>
          </div>
        </section>
      </div>}
    </section>
  );
}
