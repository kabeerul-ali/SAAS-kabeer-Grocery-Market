import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/useAuth';

const initialForm = { name: '', description: '', categoryId: '', price: '', stockQuantity: '', unit: 'piece', customUnit: '', isAvailable: true };
const money = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(value || 0);
const units = [['piece', 'Piece'], ['packet', 'Packet'], ['kg', 'Kilogram'], ['g', 'Gram'], ['litre', 'Litre'], ['ml', 'Millilitre'], ['dozen', 'Dozen'], ['other', 'Other']];

export default function OwnerProductsPage() {
  const { token } = useAuth();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [image, setImage] = useState(null);
  const [editing, setEditing] = useState(null);
  const [modal, setModal] = useState(false);
  const [confirmProduct, setConfirmProduct] = useState(null);
  const [adjusting, setAdjusting] = useState(null);
  const [historyProduct, setHistoryProduct] = useState(null);
  const [movements, setMovements] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [adjustment, setAdjustment] = useState({ amount: '', reason: '' });
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [productResult, categoryResult] = await Promise.all([
        apiRequest('/owner/products?limit=40', { token }),
        apiRequest('/products/categories'),
      ]);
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
    async function fetchProducts() {
      try {
        const [productResult, categoryResult] = await Promise.all([
          apiRequest('/owner/products?limit=40', { token }),
          apiRequest('/products/categories'),
        ]);
        if (!current) return;
        setProducts(productResult.data.products);
        setCategories(categoryResult.data);
      } catch (requestError) {
        if (current) setError(requestError.message);
      } finally {
        if (current) setLoading(false);
      }
    }
    fetchProducts();
    return () => { current = false; };
  }, [token]);

  const visible = useMemo(() => products.filter((product) => {
    const matchesSearch = product.name.toLowerCase().includes(search.trim().toLowerCase());
    const matchesFilter = filter === 'all'
      || (filter === 'available' && product.stockQuantity > 0 && product.isAvailable)
      || (filter === 'low' && product.stockQuantity > 0 && product.stockQuantity <= 5)
      || (filter === 'out' && (product.stockQuantity === 0 || !product.isAvailable));
    return matchesSearch && matchesFilter;
  }), [products, search, filter]);

  useEffect(() => {
    const hasModal = modal || Boolean(adjusting) || Boolean(historyProduct) || Boolean(confirmProduct);
    if (!hasModal) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKeyDown(event) {
      if (event.key === 'Escape' && !busy) {
        setModal(false); setAdjusting(null); setHistoryProduct(null); setConfirmProduct(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [modal, adjusting, historyProduct, confirmProduct, busy]);

  function update(event) {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  }

  function openCreate() {
    setEditing(null);
    setForm(initialForm);
    setImage(null);
    setError('');
    setNotice('');
    setModal(true);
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
    setModal(true);
  }

  function closeEditor() {
    if (busy) return;
    setModal(false);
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
      setNotice(result.message || 'Product saved successfully.');
      setModal(false);
      setEditing(null);
      setForm(initialForm);
      setImage(null);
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

  const counts = {
    all: products.length,
    available: products.filter((product) => product.stockQuantity > 0 && product.isAvailable).length,
    low: products.filter((product) => product.stockQuantity > 0 && product.stockQuantity <= 5).length,
    out: products.filter((product) => product.stockQuantity === 0 || !product.isAvailable).length,
  };

  return (
    <div className="owner-products-page">
      <div className="owner-products-toolbar">
        <div><span className="eyebrow">CATALOGUE MANAGEMENT</span><h2>Your products</h2><p>Add products, update pricing and keep stock accurate.</p></div>
        <button className="approve-button owner-add-product" type="button" onClick={openCreate}>＋ Add product</button>
      </div>
      {error && <div className="admin-alert error" role="alert">{error}</div>}
      {notice && <div className="admin-alert success" role="status">{notice}</div>}

      <div className="owner-product-summary">
        <article><span>Total products</span><strong>{counts.all}</strong></article>
        <article><span>Available</span><strong>{counts.available}</strong></article>
        <article><span>Low stock</span><strong>{counts.low}</strong></article>
        <article><span>Out of stock / hidden</span><strong>{counts.out}</strong></article>
      </div>

      <section className="owner-panel owner-catalog-panel">
        <div className="owner-catalog-tools">
          <label className="owner-product-search"><span aria-hidden="true">⌕</span><input aria-label="Search products" placeholder="Search by product name…" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <div className="owner-product-filters" aria-label="Filter products">
            {[['all', 'All'], ['available', 'Available'], ['low', 'Low stock'], ['out', 'Out of stock']].map(([value, label]) => <button key={value} type="button" className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{label}<span>{counts[value]}</span></button>)}
          </div>
        </div>
        {loading ? <div className="admin-empty">Loading your products…</div> : visible.length === 0 ? (
          <div className="owner-products-empty"><span>▦</span><h3>{products.length ? 'No matching products' : 'Your catalogue is waiting'}</h3><p>{products.length ? 'Try another search or filter.' : 'Add your first product to start selling through the marketplace.'}</p>{!products.length && <button className="approve-button" type="button" onClick={openCreate}>Add your first product</button>}</div>
        ) : (
          <div className="owner-product-grid">
            {visible.map((product) => (
              <article className="owner-product-card" key={product.id}>
                <div className="owner-product-image">{product.image?.url ? <img src={product.image.url} alt={product.name} /> : <span>▦</span>}
                  <span className={product.stockQuantity > 0 && product.isAvailable ? 'owner-stock good' : 'owner-stock empty'}>{product.stockQuantity > 0 && product.isAvailable ? 'Available' : 'Unavailable'}</span>
                </div>
                <div className="owner-product-card-body">
                  <small>{product.category?.name || 'Uncategorized'}</small><h3>{product.name}</h3>
                  <strong className="owner-product-price">{money(product.price)} <small>/ {product.unit === 'other' ? product.customUnit : product.unit}</small></strong>
                  <div className="owner-product-stockline"><span>In stock</span><b>{product.stockQuantity}</b></div>
                  {product.stockQuantity > 0 && product.stockQuantity <= 5 && <p className="owner-low-stock-note">Low stock — consider restocking</p>}
                </div>
                <div className="owner-product-card-actions">
                  <button type="button" onClick={() => startEdit(product)}>Edit details</button>
                  <button type="button" onClick={() => { setAdjusting(product); setAdjustment({ amount: '', reason: '' }); }}>Adjust stock</button>
                  <button type="button" onClick={() => viewHistory(product)}>History</button>
                  <button type="button" className="owner-delete" onClick={() => setConfirmProduct(product)} disabled={busy}>Deactivate</button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {modal && <div className="owner-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeEditor(); }}>
        <section className="owner-modal owner-editor-modal" role="dialog" aria-modal="true" aria-labelledby="owner-product-editor-title">
          <header className="owner-modal-header"><div><span className="eyebrow">{editing ? 'UPDATE CATALOGUE' : 'NEW CATALOGUE ITEM'}</span><h2 id="owner-product-editor-title">{editing ? 'Edit product' : 'Add a product'}</h2><p>Enter clear product details so customers know exactly what they are ordering.</p></div><button type="button" className="owner-modal-close" onClick={closeEditor} aria-label="Close product editor" disabled={busy}>×</button></header>
          {categories.length === 0 ? <div className="admin-empty">No active product categories yet. Ask an administrator to create categories before adding products.</div> : (
            <form className="owner-product-form" onSubmit={saveProduct}>
              <div className="owner-form-grid">
                <div><label htmlFor="product-name">Product name</label><input id="product-name" name="name" value={form.name} onChange={update} minLength={2} maxLength={120} required /></div>
                <div><label htmlFor="product-category">Category</label><select id="product-category" name="categoryId" value={form.categoryId} onChange={update} required><option value="">Choose category</option>{categories.map((category) => <option key={category._id} value={category._id}>{category.name}</option>)}</select></div>
                <div className="owner-full"><label htmlFor="product-description">Description <span className="owner-optional">Optional</span></label><textarea id="product-description" name="description" value={form.description} onChange={update} maxLength={1200} rows={3} /></div>
                <div><label htmlFor="product-price">Selling price (₹)</label><input id="product-price" name="price" type="number" min="0.01" max="1000000" step="0.01" value={form.price} onChange={update} required /></div>
                {!editing && <div><label htmlFor="product-stock">Opening quantity</label><input id="product-stock" name="stockQuantity" type="number" min="0" max="1000000" step="0.001" value={form.stockQuantity} onChange={update} required /></div>}
                <div><label htmlFor="product-unit">Unit</label><select id="product-unit" name="unit" value={form.unit} onChange={update}>{units.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
                {form.unit === 'other' && <div><label htmlFor="product-custom-unit">Custom unit</label><input id="product-custom-unit" name="customUnit" value={form.customUnit} onChange={update} maxLength={24} required /></div>}
                <div className="owner-full"><label htmlFor="product-image">Product image {editing ? '(optional)' : '(required)'}</label><input id="product-image" type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => setImage(event.target.files?.[0] || null)} required={!editing} /><small>JPG, PNG, WEBP or AVIF · Maximum 5 MB</small></div>
                {editing && <label className="owner-availability"><input type="checkbox" name="isAvailable" checked={form.isAvailable} onChange={update} /> Available for purchase</label>}
              </div>
              <footer className="owner-modal-actions"><button type="button" onClick={closeEditor} disabled={busy}>Cancel</button><button className="approve-button" type="submit" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create product'}</button></footer>
            </form>
          )}
        </section>
      </div>}

      {historyProduct && <div className="owner-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setHistoryProduct(null); }}>
        <section className="owner-modal inventory-history-modal" role="dialog" aria-modal="true" aria-labelledby="owner-history-title"><header className="owner-modal-header"><div><span className="eyebrow">INVENTORY AUDIT TRAIL</span><h2 id="owner-history-title">{historyProduct.name}</h2></div><button type="button" className="owner-modal-close" onClick={() => setHistoryProduct(null)} aria-label="Close inventory history">×</button></header>
          {historyLoading ? <div className="admin-empty">Loading stock movements…</div> : movements.length === 0 ? <div className="admin-empty">No inventory movements recorded yet.</div> : <div className="inventory-history-list">{movements.map((movement) => <article key={movement._id}><div><strong>{movement.type.replace('_', ' ')}</strong><small>{movement.reason || 'No reason provided'}</small><small>{new Date(movement.createdAt).toLocaleString('en-IN')}</small></div><span className={movement.quantityChange > 0 ? 'history-increase' : 'history-decrease'}>{movement.quantityChange > 0 ? '+' : ''}{movement.quantityChange}</span><small>{movement.quantityBefore} → {movement.quantityAfter}</small></article>)}</div>}
        </section>
      </div>}

      {confirmProduct && <div className="owner-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setConfirmProduct(null); }}>
        <section className="owner-modal" role="dialog" aria-modal="true" aria-labelledby="deactivate-product-title"><span className="eyebrow">CONFIRM PRODUCT ACTION</span><h2 id="deactivate-product-title">Deactivate {confirmProduct.name}?</h2><p>This product will no longer be available for purchase. Historical order records and inventory references will be preserved.</p><footer className="owner-modal-actions"><button type="button" disabled={busy} onClick={() => setConfirmProduct(null)}>Keep product</button><button className="approve-button" type="button" disabled={busy} onClick={confirmDeactivate}>{busy ? 'Please wait…' : 'Deactivate product'}</button></footer></section>
      </div>}

      {adjusting && <div className="owner-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setAdjusting(null); }}>
        <form className="owner-modal owner-adjust-modal" onSubmit={changeInventory}><header className="owner-modal-header"><div><span className="eyebrow">INVENTORY CONTROL</span><h2>Adjust {adjusting.name}</h2><p>Current stock: <strong>{adjusting.stockQuantity}</strong>. Use a positive number to add stock or a negative number to remove it.</p></div><button type="button" className="owner-modal-close" onClick={() => setAdjusting(null)} aria-label="Close stock adjustment" disabled={busy}>×</button></header>
          <label htmlFor="stock-adjustment">Quantity change</label><input id="stock-adjustment" type="number" step="0.001" value={adjustment.amount} onChange={(event) => setAdjustment((current) => ({ ...current, amount: event.target.value }))} required />
          <label htmlFor="stock-reason">Reason</label><textarea id="stock-reason" value={adjustment.reason} onChange={(event) => setAdjustment((current) => ({ ...current, reason: event.target.value }))} minLength={3} maxLength={240} required />
          <footer className="owner-modal-actions"><button type="button" onClick={() => setAdjusting(null)} disabled={busy}>Cancel</button><button className="approve-button" type="submit" disabled={busy || !adjustment.amount || Number(adjustment.amount) === 0 || adjustment.reason.trim().length < 3}>{busy ? 'Saving…' : 'Save adjustment'}</button></footer>
        </form>
      </div>}
    </div>
  );
}
