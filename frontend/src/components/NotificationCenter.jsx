import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import './notification-center.css';

function timeAgo(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export default function NotificationCenter({ token }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setBusy(true);
    setError('');
    try {
      const [listResult, countResult] = await Promise.all([
        apiRequest('/notifications?limit=10', { token }),
        apiRequest('/notifications/unread-count', { token }),
      ]);
      setItems(listResult.data.notifications || []);
      setUnread(countResult.data.unreadCount || 0);
    } catch (requestError) {
      setError(requestError.message || 'Could not load notifications.');
    } finally {
      setBusy(false);
    }
  }, [token]);

  useEffect(() => {
    let active = true;
    if (!token) return () => { active = false; };

    const refreshNotifications = async () => {
      try {
        const result = await apiRequest('/notifications/unread-count', { token });
        if (active) setUnread(result.data.unreadCount || 0);
        if (active && open) await load();
      } catch {
        // Keep the notification badge non-blocking when the API is unavailable.
      }
    };

    refreshNotifications();
    const interval = window.setInterval(refreshNotifications, 15000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [token, open, load]);

  async function markRead(item) {
    if (item.readAt) return;
    try {
      await apiRequest(`/notifications/${item.id}/read`, { method: 'PATCH', token });
      setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, readAt: new Date().toISOString() } : entry));
      setUnread((current) => Math.max(0, current - 1));
    } catch (requestError) {
      setError(requestError.message || 'Could not update notification.');
    }
  }

  async function markAllRead() {
    try {
      await apiRequest('/notifications/read-all', { method: 'PATCH', token });
      setItems((current) => current.map((item) => ({ ...item, readAt: item.readAt || new Date().toISOString() })));
      setUnread(0);
    } catch (requestError) {
      setError(requestError.message || 'Could not update notifications.');
    }
  }

  if (!token) return null;
  return (
    <div className="notification-center">
      <button className="notification-trigger" type="button" aria-label={`Notifications, ${unread} unread`} aria-expanded={open} onClick={() => {
        const next = !open;
        setOpen(next);
        if (next) load();
      }}>
        <span aria-hidden="true">♢</span><span>Notifications</span>
        {unread > 0 && <b>{unread > 99 ? '99+' : unread}</b>}
      </button>
      {open && <section className="notification-popover" aria-label="Notifications">
        <header><div><strong>Notifications</strong><small>{unread} unread</small></div><div><button type="button" onClick={load} disabled={busy}>Refresh</button>{unread > 0 && <button type="button" onClick={markAllRead}>Mark all read</button>}</div></header>
        {error && <p className="notification-error" role="alert">{error}</p>}
        {busy && <p className="notification-state">Loading notifications…</p>}
        {!busy && items.length === 0 && <p className="notification-state">You're all caught up.</p>}
        <div className="notification-list">
          {items.map((item) => <button type="button" key={item.id} className={`notification-item ${item.readAt ? 'is-read' : 'is-unread'}`} onClick={() => markRead(item)}>
            <span className="notification-dot" aria-hidden="true" />
            <span><strong>{item.title}</strong><span>{item.message}</span><small>{timeAgo(item.createdAt)}</small></span>
          </button>)}
        </div>
      </section>}
    </div>
  );
}
