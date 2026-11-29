import { useCallback, useEffect, useMemo, useState } from 'react';
import CartContext from './cart-context';
import { useAuth } from './useAuth';
import { apiRequest } from '../services/api';

const STORAGE_KEY = 'freshlocal_guest_cart_v1';
const readGuest = () => {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(value) ? value.filter((x) => x?.productId && x?.shopId && Number(x.quantity) > 0) : [];
  } catch { return []; }
};
const persistGuest = (items) => localStorage.setItem(STORAGE_KEY, JSON.stringify(items.map(({ productId, shopId, quantity }) => ({ productId, shopId, quantity }))));

export function CartProvider({ children }) {
  const { token } = useAuth();
  const [cart, setCart] = useState({ items: [], subtotal: 0, itemCount: 0, issues: [] });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const refresh = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const result = await apiRequest('/cart', { token });
      setCart(result.data);
      setMessage(result.data.issues?.map((x) => x.message).join(' ') || '');
    } finally { setLoading(false); }
  }, [token]);

  useEffect(() => {
    let cancelled = false;
    async function synchronize() {
      if (token) {
        setLoading(true);
        try {
          const guestItems = readGuest();
          if (guestItems.length) {
            const merged = await apiRequest('/cart/merge', { method: 'POST', body: { items: guestItems }, token });
            localStorage.removeItem(STORAGE_KEY);
            if (!cancelled) {
              setCart(merged.data.cart);
              setMessage(merged.data.warnings?.map((x) => x.message).join(' ') || '');
            }
          } else {
            const result = await apiRequest('/cart', { token });
            if (!cancelled) setCart(result.data);
          }
        } catch (error) {
          if (!cancelled) setMessage(error.message);
        } finally { if (!cancelled) setLoading(false); }
      } else {
        const guestItems = readGuest();
        const resolved = await Promise.all(guestItems.map(async (item) => {
          try {
            const result = await apiRequest('/products/' + item.productId);
            return { ...result.data, productId: item.productId, shopId: item.shopId, quantity: item.quantity, available: true, lineTotal: Math.round(result.data.price * 100 * item.quantity) / 100 };
          } catch { return { ...item, name: 'Unavailable product', available: false, lineTotal: 0 }; }
        }));
        if (!cancelled) setCart({ items: resolved, subtotal: resolved.reduce((s, x) => s + x.lineTotal, 0), itemCount: resolved.filter((x) => x.available).reduce((s, x) => s + x.quantity, 0), issues: resolved.filter((x) => !x.available).map((x) => ({ message: 'A guest cart item is no longer available.' })) });
      }
    }
    synchronize();
    return () => { cancelled = true; };
  }, [token]);

  const addItem = useCallback(async (product, quantity = 1) => {
    setMessage('');
    if (token) {
      const result = await apiRequest('/cart/items', { method: 'POST', body: { productId: product.id, shopId: product.shopId, quantity }, token });
      setCart(result.data);
    } else {
      const items = readGuest();
      const existing = items.find((x) => x.productId === product.id);
      if (existing) existing.quantity += quantity;
      else items.push({ productId: product.id, shopId: product.shopId, quantity });
      persistGuest(items);
      const enriched = cart.items.filter((x) => x.productId !== product.id);
      const previous = cart.items.find((x) => x.productId === product.id);
      const q = existing?.quantity || quantity;
      const item = { ...product, productId: product.id, quantity: q, available: true, lineTotal: Math.round(product.price * 100 * q) / 100 };
      const next = [...enriched, item];
      setCart({ items: next, subtotal: next.filter((x) => x.available).reduce((s, x) => s + x.lineTotal, 0), itemCount: next.filter((x) => x.available).reduce((s, x) => s + x.quantity, 0), issues: [] });
      void previous;
    }
  }, [token, cart.items]);

  const updateItem = useCallback(async (productId, quantity) => {
    if (token) {
      const result = await apiRequest('/cart/items/' + productId, { method: 'PATCH', body: { quantity }, token });
      setCart(result.data);
    } else {
      const items = readGuest().map((x) => x.productId === productId ? { ...x, quantity } : x);
      persistGuest(items);
      const next = cart.items.map((x) => x.productId === productId ? { ...x, quantity, lineTotal: Math.round(x.price * 100 * quantity) / 100 } : x);
      setCart({ ...cart, items: next, subtotal: next.reduce((s, x) => s + (x.available ? x.lineTotal : 0), 0), itemCount: next.filter((x) => x.available).reduce((s, x) => s + x.quantity, 0) });
    }
  }, [token, cart]);

  const removeItem = useCallback(async (productId) => {
    if (token) {
      const result = await apiRequest('/cart/items/' + productId, { method: 'DELETE', token });
      setCart(result.data);
    } else {
      const nextIds = readGuest().filter((x) => x.productId !== productId);
      persistGuest(nextIds);
      const next = cart.items.filter((x) => x.productId !== productId);
      setCart({ ...cart, items: next, subtotal: next.reduce((s, x) => s + (x.available ? x.lineTotal : 0), 0), itemCount: next.filter((x) => x.available).reduce((s, x) => s + x.quantity, 0) });
    }
  }, [token, cart]);

  const value = useMemo(() => ({ cart, loading, message, addItem, updateItem, removeItem, refresh }), [cart, loading, message, addItem, updateItem, removeItem, refresh]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
