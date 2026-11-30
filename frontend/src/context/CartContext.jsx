import { useCallback, useEffect, useMemo, useState } from 'react';
import CartContext from './cart-context';
import { useAuth } from './useAuth';
import { apiRequest } from '../services/api';

const STORAGE_KEY = 'freshlocal_guest_cart_v1';
const readGuest = () => {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(value)
      ? value.filter((item) => item?.productId && item?.shopId && Number(item.quantity) > 0)
      : [];
  } catch {
    return [];
  }
};
const persistGuest = (items) => localStorage.setItem(
  STORAGE_KEY,
  JSON.stringify(items.map(({ productId, shopId, quantity }) => ({ productId, shopId, quantity }))),
);

export function CartProvider({ children }) {
  const { token, user } = useAuth();
  const [cart, setCart] = useState({ items: [], subtotal: 0, itemCount: 0, issues: [] });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const refresh = useCallback(async () => {
    if (!token || user?.role !== 'customer') return;
    setLoading(true);
    try {
      const result = await apiRequest('/cart', { token });
      setCart(result.data);
      setMessage(result.data.issues?.map((issue) => issue.message).join(' ') || '');
    } finally {
      setLoading(false);
    }
  }, [token, user?.role]);

  useEffect(() => {
    let cancelled = false;
    async function synchronize() {
      if (token && user?.role === 'customer') {
        setLoading(true);
        try {
          const guestItems = readGuest();
          if (guestItems.length) {
            const merged = await apiRequest('/cart/merge', {
              method: 'POST', body: { items: guestItems }, token,
            });
            localStorage.removeItem(STORAGE_KEY);
            if (!cancelled) {
              setCart(merged.data.cart);
              setMessage(merged.data.warnings?.map((issue) => issue.message).join(' ') || '');
            }
          } else {
            const result = await apiRequest('/cart', { token });
            if (!cancelled) setCart(result.data);
          }
        } catch (error) {
          if (!cancelled) setMessage(error.message);
        } finally {
          if (!cancelled) setLoading(false);
        }
      } else {
        const guestItems = readGuest();
        const resolved = await Promise.all(guestItems.map(async (guestItem) => {
          try {
            const result = await apiRequest('/products/' + guestItem.productId);
            return {
              ...result.data,
              productId: guestItem.productId,
              shopId: guestItem.shopId,
              quantity: guestItem.quantity,
              available: true,
              lineTotal: Math.round(result.data.price * 100 * guestItem.quantity) / 100,
            };
          } catch {
            return { ...guestItem, name: 'Unavailable product', available: false, lineTotal: 0 };
          }
        }));
        if (!cancelled) {
          const availableItems = resolved.filter((item) => item.available);
          setCart({
            items: resolved,
            subtotal: availableItems.reduce((sum, item) => sum + item.lineTotal, 0),
            itemCount: availableItems.reduce((sum, item) => sum + item.quantity, 0),
            issues: resolved.filter((item) => !item.available)
              .map(() => ({ message: 'A guest cart item is no longer available.' })),
          });
        }
      }
    }
    synchronize();
    return () => { cancelled = true; };
  }, [token, user?.role]);

  const addItem = useCallback(async (product, quantity = 1) => {
    setMessage('');
    if (token && user?.role === 'customer') {
      const result = await apiRequest('/cart/items', {
        method: 'POST',
        body: { productId: product.id, shopId: product.shopId, quantity },
        token,
      });
      setCart(result.data);
      return;
    }
    const items = readGuest();
    const existing = items.find((item) => item.productId === product.id);
    if (existing) existing.quantity += quantity;
    else items.push({ productId: product.id, shopId: product.shopId, quantity });
    persistGuest(items);
    const nextQuantity = existing?.quantity || quantity;
    const next = [
      ...cart.items.filter((item) => item.productId !== product.id),
      {
        ...product,
        productId: product.id,
        quantity: nextQuantity,
        available: true,
        lineTotal: Math.round(product.price * 100 * nextQuantity) / 100,
      },
    ];
    const availableItems = next.filter((item) => item.available);
    setCart({
      items: next,
      subtotal: availableItems.reduce((sum, item) => sum + item.lineTotal, 0),
      itemCount: availableItems.reduce((sum, item) => sum + item.quantity, 0),
      issues: [],
    });
  }, [token, user?.role, cart.items]);

  const updateItem = useCallback(async (productId, quantity) => {
    if (token && user?.role === 'customer') {
      const result = await apiRequest('/cart/items/' + productId, {
        method: 'PATCH', body: { quantity }, token,
      });
      setCart(result.data);
      return;
    }
    const items = readGuest().map((item) => (
      item.productId === productId ? { ...item, quantity } : item
    ));
    persistGuest(items);
    const next = cart.items.map((item) => (
      item.productId === productId
        ? { ...item, quantity, lineTotal: Math.round(item.price * 100 * quantity) / 100 }
        : item
    ));
    const availableItems = next.filter((item) => item.available);
    setCart({
      ...cart,
      items: next,
      subtotal: availableItems.reduce((sum, item) => sum + item.lineTotal, 0),
      itemCount: availableItems.reduce((sum, item) => sum + item.quantity, 0),
    });
  }, [token, user?.role, cart]);

  const removeItem = useCallback(async (productId) => {
    if (token && user?.role === 'customer') {
      const result = await apiRequest('/cart/items/' + productId, { method: 'DELETE', token });
      setCart(result.data);
      return;
    }
    persistGuest(readGuest().filter((item) => item.productId !== productId));
    const next = cart.items.filter((item) => item.productId !== productId);
    const availableItems = next.filter((item) => item.available);
    setCart({
      ...cart,
      items: next,
      subtotal: availableItems.reduce((sum, item) => sum + item.lineTotal, 0),
      itemCount: availableItems.reduce((sum, item) => sum + item.quantity, 0),
    });
  }, [token, user?.role, cart]);

  const value = useMemo(() => ({
    cart, loading, message, addItem, updateItem, removeItem, refresh,
  }), [cart, loading, message, addItem, updateItem, removeItem, refresh]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
