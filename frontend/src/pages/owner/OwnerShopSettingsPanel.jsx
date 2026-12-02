import { useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/useAuth';

const empty = { name: '', address: '', ownerName: '', ownerPhone: '', gstNumber: '', latitude: '', longitude: '' };

export default function OwnerShopSettingsPanel() {
  const { token } = useAuth();
  const [shop, setShop] = useState(null);
  const [form, setForm] = useState(empty);
  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function closeOnEscape(event) { if (event.key === 'Escape' && !busy) setEditing(false); }
    window.addEventListener('keydown', closeOnEscape);
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', closeOnEscape); };
  }, [editing, busy]);

  async function load() {
    setError('');
    try {
      const result = await apiRequest('/owner/shop', { token });
      const current = result.data.shop;
      setShop(current);
      setForm({
        name: current.name || '', address: current.address || '',
        ownerName: current.ownerName || '', ownerPhone: current.ownerPhone || '',
        gstNumber: current.gstNumber || '',
        latitude: String(current.location?.coordinates?.[1] ?? ''),
        longitude: String(current.location?.coordinates?.[0] ?? ''),
      });
    } catch (requestError) { setError(requestError.message); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    let current = true;
    apiRequest('/owner/shop', { token })
      .then((result) => {
        if (!current) return;
        const value = result.data.shop;
        setShop(value);
        setForm({
          name: value.name || '', address: value.address || '',
          ownerName: value.ownerName || '', ownerPhone: value.ownerPhone || '',
          gstNumber: value.gstNumber || '',
          latitude: String(value.location?.coordinates?.[1] ?? ''),
          longitude: String(value.location?.coordinates?.[0] ?? ''),
        });
      })
      .catch((requestError) => { if (current) setError(requestError.message); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [token]);

  function update(event) {
    setForm((value) => ({ ...value, [event.target.name]: event.target.value }));
  }

  async function save(event) {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      const body = new FormData();
      Object.entries(form).forEach(([key, value]) => body.append(key, value));
      if (image) body.append('image', image);
      const result = await apiRequest('/owner/shop', { method: 'PATCH', token, body });
      setShop(result.data);
      setImage(null);
      setNotice(result.message || 'Shop profile saved.');
      setEditing(false);
      await load();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  async function toggleAcceptance() {
    if (!shop) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await apiRequest('/owner/shop/order-acceptance', {
        method: 'PATCH', token, body: { isAcceptingOrders: !shop.isAcceptingOrders },
      });
      setShop(result.data);
      setNotice(result.message);
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(false); }
  }

  if (loading) return <section className="owner-panel owner-shop-settings"><div className="admin-empty">Loading shop profile…</div></section>;
  if (!shop) return <section className="owner-panel owner-shop-settings"><div className="admin-alert error">{error || 'Shop profile unavailable.'}</div></section>;

  return (
    <section className="owner-panel owner-shop-settings" id="shop-settings">
      <div className="owner-panel-heading"><div><span className="eyebrow">BUSINESS PROFILE</span><h2>Shop profile & settings</h2><p>Keep your public shop information and order availability up to date.</p></div><span className={shop.isAcceptingOrders ? 'owner-shop-state open' : 'owner-shop-state closed'}>{shop.isAcceptingOrders ? 'Accepting orders' : 'Not accepting orders'}</span></div>
      {error && <div className="admin-alert error" role="alert">{error}</div>}
      {notice && <div className="admin-alert success" role="status">{notice}</div>}
      <div className="owner-shop-summary">
        {shop.image?.url ? <img src={shop.image.url} alt="" /> : <div className="owner-shop-placeholder">f</div>}
        <div><strong>{shop.name}</strong><span>{shop.address}</span><small>Approval: {shop.registrationStatus.replaceAll('_', ' ')} · {shop.isActive ? 'Active' : 'Inactive'}</small></div>
        <button type="button" className="owner-cancel" disabled={busy || !shop.isActive || shop.quotaBlocked} onClick={toggleAcceptance}>{shop.isAcceptingOrders ? 'Temporarily close' : 'Start accepting orders'}</button>
      </div>
      {shop.quotaBlocked && <p className="owner-settings-note">Order acceptance is locked because the shop quota is exhausted. Complete an eligible paid quota reset to reopen ordering.</p>}
      <div className="owner-shop-profile-actions"><button type="button" className="owner-cancel" onClick={() => setEditing(true)}>Edit shop details</button></div>
      {editing && <div className="owner-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setEditing(false); }}>
        <section className="owner-modal owner-shop-modal" role="dialog" aria-modal="true" aria-labelledby="owner-shop-editor-title">
          <header className="owner-modal-header"><div><span className="eyebrow">BUSINESS PROFILE</span><h2 id="owner-shop-editor-title">Edit shop details</h2><p>Keep your public shop information and location accurate.</p></div><button type="button" className="owner-modal-close" onClick={() => setEditing(false)} aria-label="Close shop editor" disabled={busy}>×</button></header>
          {error && <div className="admin-alert error" role="alert" style={{ margin: '16px 24px 0' }}>{error}</div>}
        <form className="owner-product-form owner-shop-edit-form" onSubmit={save}>
        <div className="owner-form-grid">
          <div><label htmlFor="owner-shop-name">Shop name</label><input id="owner-shop-name" name="name" value={form.name} onChange={update} minLength={2} maxLength={120} required /></div>
          <div><label htmlFor="owner-contact-name">Owner name</label><input id="owner-contact-name" name="ownerName" value={form.ownerName} onChange={update} minLength={2} maxLength={100} required /></div>
          <div className="owner-full"><label htmlFor="owner-shop-address">Shop address</label><textarea id="owner-shop-address" name="address" value={form.address} onChange={update} minLength={8} maxLength={500} rows={2} required /></div>
          <div><label htmlFor="owner-shop-phone">Business phone</label><input id="owner-shop-phone" name="ownerPhone" value={form.ownerPhone} onChange={update} maxLength={20} required /></div>
          <div><label htmlFor="owner-shop-gst">GST number (optional)</label><input id="owner-shop-gst" name="gstNumber" value={form.gstNumber} onChange={update} maxLength={15} /></div>
          <div><label htmlFor="owner-shop-lat">Latitude</label><input id="owner-shop-lat" name="latitude" type="number" min="-90" max="90" step="any" value={form.latitude} onChange={update} required /></div>
          <div><label htmlFor="owner-shop-lng">Longitude</label><input id="owner-shop-lng" name="longitude" type="number" min="-180" max="180" step="any" value={form.longitude} onChange={update} required /></div>
          <div className="owner-full"><label htmlFor="owner-shop-image">Shop image (optional)</label><input id="owner-shop-image" type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => setImage(event.target.files?.[0] || null)} /><small>JPG, PNG, WEBP or AVIF · Maximum 5 MB</small></div>
        </div>
        <div className="owner-form-actions"><button className="approve-button" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save shop profile'}</button></div>
      </form>
        </section>
      </div>}
    </section>
  );
}
