import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/useAuth';
import './owner.css';
import OwnerOrdersPanel from './OwnerOrdersPanel';
import OwnerQuotaPanel from './OwnerQuotaPanel';
import OwnerShopSettingsPanel from './OwnerShopSettingsPanel';
import NotificationCenter from '../../components/NotificationCenter';

const initialForm = { name: '', description: '', categoryId: '', price: '', stockQuantity: '', unit: 'piece', customUnit: '', isAvailable: true };
const money = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(value || 0);
const units = [['piece', 'Piece'], ['packet', 'Packet'], ['kg', 'Kilogram'], ['g', 'Gram'], ['litre', 'Litre'], ['ml', 'Millilitre'], ['dozen', 'Dozen'], ['other', 'Other']];

export default function OwnerDashboardPage() {
  const { user, token, logout } = useAuth();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [dashboard, setDashboard] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [image, setImage] = useState(null);
  const [editing, setEditing] = useState(null);
  const [confirmProduct, setConfirmProduct] = useState(null);
  const [adjusting, setAdjusting] = useState(null);
  const [historyProduct, setHistoryProduct] = useState(null);
  const [movements, setMovements] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [adjustment, setAdjustment] = useState({ amount: '', reason: '' });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [analytics, setAnalytics] = useState(null);
  const [analyticsDays, setAnalyticsDays] = useState(30);

  const load = useCallback(async () => {
    setError('');
    try {
      const [productResult, categoryResult, dashboardResult] = await Promise.all([
        apiRequest('/owner/products?limit=40', { token }),
        apiRequest('/products/categories'),
        apiRequest('/owner/shop', { token }),
      ]);
      setDashboard(dashboardResult.data);
      setProducts(productResult.data.products);
      setCategories(categoryResult.data);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    let current = true;
    async function fetchData() {
      try {
        const [productResult, categoryResult, dashboardResult] = await Promise.all([
          apiRequest('/owner/products?limit=40', { token }),
          apiRequest('/products/categories'),
          apiRequest('/owner/shop', { token }),
        ]);
        if (!current) return;
        setProducts(productResult.data.products);
        setCategories(categoryResult.data);
        setDashboard(dashboardResult.data);
      } catch (requestError) {
        if (current) setError(requestError.message);
      } finally {
        if (current) setLoading(false);
      }
    }
    fetchData();
    return () => { current = false; };
  }, [token]);

  useEffect(() => {
    let current = true;
    apiRequest(`/owner/shop/analytics?days=${analyticsDays}`, { token })
      .then((result) => { if (current) setAnalytics(result.data); })
      .catch((requestError) => { if (current) setError(requestError.message); });
    return () => { current = false; };
  }, [token, analyticsDays]);

  function update(event) {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  }

  function startEdit(product) {
    setEditing(product);
    setForm({
      name: product.name, description: product.description || '',
      categoryId: product.category?._id || product.category?.id || '',
      price: String(product.price), stockQuantity: String(product.stockQuantity),
      unit: product.unit, customUnit: product.customUnit || '', isAvailable: product.isAvailable,
    });
    setImage(null);
    setError('');
    setNotice('');
    document.getElementById('product-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function resetEditor() {
    setEditing(null);
    setForm(initialForm);
    setImage(null);
  }

  async function saveProduct(event) {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      const body = new FormData();
      Object.entries(form).forEach(([key, value]) => {
        if (key !== 'stockQuantity' || !editing) body.append(key, String(value));
      });
      if (image) body.append('image', image);
      const result = await apiRequest(editing ? `/owner/products/${editing.id}` : '/owner/products', {
        method: editing ? 'PATCH' : 'POST', token, body,
      });
      setNotice(result.message || 'Product saved.');
      resetEditor();
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally { setBusy(false); }
  }

  async function changeInventory(event) {
    event.preventDefault();
    if (!adjusting) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await apiRequest(`/owner/products/${adjusting.id}/inventory`, {
        method: 'POST', token,
        body: { adjustment: Number(adjustment.amount), reason: adjustment.reason },
      });
      setNotice(result.message || 'Inventory updated.');
      setAdjusting(null);
      setAdjustment({ amount: '', reason: '' });
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally { setBusy(false); }
  }

  async function viewHistory(product) {
    setHistoryProduct(product);
    setMovements([]);
    setHistoryLoading(true);
    setError('');
    try {
      const result = await apiRequest(`/owner/products/${product.id}/inventory`, { token });
      setMovements(result.data);
    } catch (requestError) {
      setError(requestError.message);
      setHistoryProduct(null);
    } finally { setHistoryLoading(false); }
  }

  function deactivate(product) {
    setConfirmProduct(product);
  }

  async function confirmDeactivate() {
    if (!confirmProduct) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await apiRequest(`/owner/products/${confirmProduct.id}`, { method: 'DELETE', token });
      setNotice(result.message || 'Product deactivated.');
      setConfirmProduct(null);
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally { setBusy(false); }
  }

  const visible = products.filter((product) => product.name.toLowerCase().includes(search.toLowerCase()));
  const lowStock = products.filter((product) => product.stockQuantity > 0 && product.stockQuantity <= 5).length;
  const outOfStock = products.filter((product) => product.stockQuantity === 0).length;

  return (
    <main className="owner-shell">
      <header className="owner-topbar">
        <a className="admin-brand" href="/"><span className="brand-mark">f</span><span>freshlocal <small>SHOP OWNER</small></span></a>
        <div className="admin-account"><NotificationCenter token={token} /><span>{user?.name}</span><button type="button" onClick={logout}>Sign out</button></div>
      </header>
      <section className="owner-content">
        <div className="owner-heading"><div><span className="eyebrow">YOUR STORE WORKSPACE</span><h1>Shop owner dashboard</h1><p>Run your store, manage orders and keep your inventory and finances healthy.</p></div><button className="admin-refresh" type="button" onClick={load}>↻ Refresh</button></div>
        <div className="owner-stats owner-overview-stats">
          <article><span>Active products</span><strong>{dashboard?.products?.active ?? products.length}</strong></article>
          <article><span>Low stock · 5 or less</span><strong>{dashboard?.products?.lowStock ?? lowStock}</strong></article>
          <article><span>Out of stock</span><strong>{dashboard?.products?.outOfStock ?? outOfStock}</strong></article>
          <article><span>Total shop orders</span><strong>{dashboard?.orders?.total ?? "—"}</strong></article>
          <article><span>New orders</span><strong>{dashboard?.orders?.pending ?? "—"}</strong></article>
          <article><span>Delivered sales</span><strong>{money((dashboard?.orders?.deliveredSalesPaise || 0) / 100)}</strong></article>
          <article><span>COD to collect</span><strong>{money((dashboard?.orders?.pendingCodPaise || 0) / 100)}</strong></article>
        </div>
        <section className="owner-analytics">
          <div className="owner-analytics-heading"><div><span className="eyebrow">BUSINESS PERFORMANCE</span><h2>Sales & order analytics</h2><p>Delivered sales and order activity for your shop.</p></div>
            <label>Period <select value={analyticsDays} onChange={(event) => setAnalyticsDays(Number(event.target.value))}><option value="7">7 days</option><option value="30">30 days</option><option value="90">90 days</option></select></label>
          </div>
          <div className="owner-analytics-summary">
            <article><span>Delivered sales</span><strong>{money(analytics?.totals?.deliveredSales || 0)}</strong></article>
            <article><span>Delivered orders</span><strong>{analytics?.totals?.deliveredOrders ?? '—'}</strong></article>
            <article><span>COD collected</span><strong>{money(analytics?.totals?.codCollected || 0)}</strong></article>
            <article><span>COD pending</span><strong>{money(analytics?.totals?.codPending || 0)}</strong></article>
          </div>
          <div className="owner-analytics-chart" aria-label="Daily delivered sales chart">
            {analytics?.daily?.length ? analytics.daily.map((day) => {
              const max = Math.max(1, ...analytics.daily.map((entry) => entry.deliveredSales));
              return <div className="owner-analytics-bar" key={day.date} title={`${day.date}: ${money(day.deliveredSales)} · ${day.orders} orders`}>
                <div><span style={{ height: `${Math.max(4, (day.deliveredSales / max) * 100)}%` }} /></div>
                <small>{day.date.slice(5)}</small>
              </div>;
            }) : <p className="owner-analytics-empty">No order activity in this period yet.</p>}
          </div>
        </section>
        <OwnerShopSettingsPanel />
        <OwnerQuotaPanel />
        <OwnerOrdersPanel />
        {error && <div className="admin-alert error" role="alert">{error}</div>}
        {notice && <div className="admin-alert success" role="status">{notice}</div>}
        <section className="owner-panel" id="product-editor">
          <div className="owner-panel-heading"><div><h2>{editing ? 'Edit product' : 'Add a product'}</h2><p>{editing ? 'Update product details or image. Adjust stock separately to keep an inventory trail.' : 'Product photos are securely stored in Cloudinary.'}</p></div>{editing && <button className="owner-cancel" type="button" onClick={resetEditor}>Cancel edit</button>}</div>
          {categories.length === 0 ? <div className="admin-empty">No active product categories yet. Ask an administrator to create categories before adding products.</div> :
            <form className="owner-product-form" onSubmit={saveProduct}>
              <div className="owner-form-grid">
                <div><label htmlFor="product-name">Product name</label><input id="product-name" name="name" value={form.name} onChange={update} minLength={2} maxLength={120} required /></div>
                <div><label htmlFor="product-category">Category</label><select id="product-category" name="categoryId" value={form.categoryId} onChange={update} required><option value="">Choose category</option>{categories.map((category) => <option key={category._id} value={category._id}>{category.name}</option>)}</select></div>
                <div className="owner-full"><label htmlFor="product-description">Description</label><textarea id="product-description" name="description" value={form.description} onChange={update} maxLength={1200} rows={2} /></div>
                <div><label htmlFor="product-price">Selling price (₹)</label><input id="product-price" name="price" type="number" min="0.01" max="1000000" step="0.01" value={form.price} onChange={update} required /></div>
                {!editing && <div><label htmlFor="product-stock">Opening quantity</label><input id="product-stock" name="stockQuantity" type="number" min="0" max="1000000" step="0.001" value={form.stockQuantity} onChange={update} required /></div>}
                <div><label htmlFor="product-unit">Unit</label><select id="product-unit" name="unit" value={form.unit} onChange={update}>{units.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
                {form.unit === 'other' && <div><label htmlFor="product-custom-unit">Custom unit</label><input id="product-custom-unit" name="customUnit" value={form.customUnit} onChange={update} maxLength={24} required /></div>}
                <div className="owner-full"><label htmlFor="product-image">Product image {editing ? '(optional)' : ''}</label><input id="product-image" type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => setImage(event.target.files?.[0] || null)} required={!editing} /><small>JPG, PNG, WEBP or AVIF · Maximum 5 MB</small></div>
                {editing && <label className="owner-availability"><input type="checkbox" name="isAvailable" checked={form.isAvailable} onChange={update} /> Available for purchase</label>}
              </div>
              <div className="owner-form-actions"><button className="approve-button" type="submit" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create product'}</button></div>
            </form>}
        </section>
        <section className="owner-panel">
          <div className="owner-panel-heading owner-list-heading"><div><h2>Your products</h2><p>{visible.length} of {products.length} products</p></div><input aria-label="Search products" placeholder="Search your products" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
          {loading ? <div className="admin-empty">Loading products…</div> : visible.length === 0 ? <div className="admin-empty">No products found. Add your first product above.</div> :
            <div className="owner-product-list">{visible.map((product) => <article className="owner-product" key={product.id}>
              <img src={product.image?.url} alt="" />
              <div className="owner-product-main"><div className="owner-product-title"><h3>{product.name}</h3><span className={product.stockQuantity > 0 && product.isAvailable ? 'owner-stock good' : 'owner-stock empty'}>{product.stockQuantity > 0 && product.isAvailable ? 'Available' : 'Out of stock / unavailable'}</span></div>
                <p>{product.category?.name || 'Uncategorized'} · {money(product.price)} / {product.unit === 'other' ? product.customUnit : product.unit}</p><small>Stock: {product.stockQuantity}</small></div>
              <div className="owner-product-actions"><button type="button" onClick={() => startEdit(product)}>Edit</button><button type="button" onClick={() => { setAdjusting(product); setAdjustment({ amount: '', reason: '' }); }}>Adjust stock</button><button type="button" onClick={() => viewHistory(product)}>History</button><button type="button" className="owner-delete" onClick={() => deactivate(product)} disabled={busy}>Deactivate</button></div>
            </article>)}</div>}
        </section>
        {historyProduct && <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setHistoryProduct(null); }}>
          <section className="admin-modal inventory-history-modal"><span className="eyebrow">INVENTORY AUDIT TRAIL</span><h2>{historyProduct.name}</h2>
            {historyLoading ? <div className="admin-empty">Loading stock movements…</div> : movements.length === 0 ? <div className="admin-empty">No inventory movements recorded yet.</div> :
              <div className="inventory-history-list">{movements.map((movement) => <article key={movement._id}><div><strong>{movement.type.replace('_', ' ')}</strong><small>{movement.reason || 'No reason provided'}</small><small>{new Date(movement.createdAt).toLocaleString('en-IN')}</small></div><span className={movement.quantityChange > 0 ? 'history-increase' : 'history-decrease'}>{movement.quantityChange > 0 ? '+' : ''}{movement.quantityChange}</span><small>{movement.quantityBefore} → {movement.quantityAfter}</small></article>)}</div>}
            <div className="admin-modal-actions"><button type="button" onClick={() => setHistoryProduct(null)}>Close</button></div>
          </section>
        </div>}
        {confirmProduct && <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setConfirmProduct(null); }}>
          <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="deactivate-product-title">
            <span className="eyebrow">CONFIRM PRODUCT ACTION</span><h2 id="deactivate-product-title">Deactivate {confirmProduct.name}?</h2>
            <p>This product will no longer be available for purchase. Historical order records and inventory references will be preserved.</p>
            <div className="admin-modal-actions"><button type="button" disabled={busy} onClick={() => setConfirmProduct(null)}>Keep product</button><button className="approve-button" type="button" disabled={busy} onClick={confirmDeactivate}>{busy ? 'Please wait…' : 'Deactivate product'}</button></div>
          </section>
        </div>}
        {adjusting && <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAdjusting(null); }}>
          <form className="admin-modal" onSubmit={changeInventory}><span className="eyebrow">INVENTORY CONTROL</span><h2>Adjust {adjusting.name}</h2><p>Current stock: <strong>{adjusting.stockQuantity}</strong>. Use a positive number to add stock or a negative number to remove it.</p>
            <label htmlFor="stock-adjustment">Quantity change</label><input id="stock-adjustment" type="number" step="0.001" value={adjustment.amount} onChange={(event) => setAdjustment((current) => ({ ...current, amount: event.target.value }))} required />
            <label htmlFor="stock-reason">Reason</label><textarea id="stock-reason" value={adjustment.reason} onChange={(event) => setAdjustment((current) => ({ ...current, reason: event.target.value }))} minLength={3} maxLength={240} required />
            <div className="admin-modal-actions"><button type="button" onClick={() => setAdjusting(null)}>Cancel</button><button className="approve-button" type="submit" disabled={busy || !adjustment.amount || Number(adjustment.amount) === 0 || adjustment.reason.trim().length < 3}>Save adjustment</button></div>
          </form>
        </div>}
      </section>
    </main>
  );
}
