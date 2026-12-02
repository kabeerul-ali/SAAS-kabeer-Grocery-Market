import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/useAuth';
import NotificationCenter from '../../components/NotificationCenter';
import './delivery.css';

const money = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(value || 0);
const dateTime = (value) => value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
const distanceLabel = (meters) => meters == null ? 'Distance unavailable' : meters < 1000 ? meters + ' m from shop' : (meters / 1000).toFixed(1) + ' km from shop';

function getCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Your browser does not support location access.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
      () => reject(new Error('Location permission is required to receive nearby delivery offers.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
    );
  });
}

function distanceBetween(a, b) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const dLat = radians(b.latitude - a.latitude);
  const dLng = radians(b.longitude - a.longitude);
  const value = Math.sin(dLat / 2) ** 2
    + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

export default function DeliveryDashboardPage() {
  const { user, token, logout, updateUser } = useAuth();
  const [tab, setTab] = useState('active');
  const [summary, setSummary] = useState({ activeDeliveries: 0, todayAssigned: 0, completedToday: 0, completedTotal: 0 });
  const [deliveries, setDeliveries] = useState([]);
  const [offers, setOffers] = useState([]);
  const [availability, setAvailability] = useState('offline');
  const [matchingRadius, setMatchingRadius] = useState(5000);
  const [locationStatus, setLocationStatus] = useState('Location is off');
  const [otpValues, setOtpValues] = useState({});
  const [otpPromptOpen, setOtpPromptOpen] = useState({});
  const [profile, setProfile] = useState({ name: user?.name || '', phone: user?.phone || '' });
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const locationWatchRef = useRef(null);
  const lastSentLocationRef = useRef(null);
  const notifiedOfferIdsRef = useRef(new Set());

  const load = useCallback(async (nextTab, silent = false) => {
    const selectedTab = nextTab || tab;
    if (!silent) setLoading(true);
    setError('');
    try {
      if (selectedTab === 'completed') {
        const result = await apiRequest('/delivery/orders?status=completed', { token });
        setDeliveries(result.data || []);
      } else {
        const result = await apiRequest('/delivery/dashboard', { token });
        setSummary(result.data.summary);
        setDeliveries(result.data.deliveries || []);
        setOffers(result.data.offers || []);
        const nextAvailability = result.data.presence?.deliveryAvailability || 'offline';
        setAvailability(nextAvailability);
        setMatchingRadius(result.data.matchingRadiusMeters || 5000);
        if (nextAvailability === 'available') setLocationStatus('Sharing live location securely');
        else if (nextAvailability === 'busy') setLocationStatus('Tap Go online to receive more parcels; your existing deliveries stay assigned.');
        else setLocationStatus('Location is off');
      }
    } catch (requestError) {
      setError(requestError.message || 'Could not load your delivery dashboard.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [tab, token]);

  useEffect(() => {
    if (tab === 'profile') return undefined;
    let active = true;
    Promise.resolve().then(() => { if (active) load(tab); });
    if (tab !== 'completed') {
      const interval = window.setInterval(() => { if (active) load(tab, true); }, 15000);
      return () => { active = false; window.clearInterval(interval); };
    }
    return () => { active = false; };
  }, [load, tab]);

  useEffect(() => () => {
    if (locationWatchRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(locationWatchRef.current);
    }
  }, []);

  useEffect(() => {
    if (availability !== 'available' || !navigator.geolocation) return undefined;
    const sendCoordinates = async (next) => {
      const previous = lastSentLocationRef.current;
      const moved = !previous || distanceBetween(previous, next) >= 100;
      const elapsed = !previous || Date.now() - previous.sentAt >= 60000;
      if (!moved && !elapsed) return;
      lastSentLocationRef.current = { ...next, sentAt: Date.now() };
      try {
        await apiRequest('/delivery/presence', {
          method: 'PATCH', token,
          body: { ...next, availability: 'available' },
        });
        setLocationStatus('Live location updated');
      } catch (requestError) {
        setLocationStatus(requestError.message || 'Could not update your location');
      }
    };
    const onPosition = (position) => sendCoordinates({
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    });
    const watchId = navigator.geolocation.watchPosition(onPosition,
      () => setLocationStatus('Location access paused. Enable location to receive offers.'),
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 });
    const heartbeatId = window.setInterval(async () => {
      try { await sendCoordinates(await getCurrentPosition()); }
      catch { setLocationStatus('Location access paused. Enable location to receive offers.'); }
    }, 60000);
    locationWatchRef.current = watchId;
    return () => {
      navigator.geolocation.clearWatch(watchId);
      window.clearInterval(heartbeatId);
      locationWatchRef.current = null;
    };
  }, [availability, token]);

  useEffect(() => {
    if (availability !== 'available' || !('Notification' in window) || Notification.permission !== 'granted') return;
    offers.forEach((offer) => {
      const offerKey = offer.id + ':' + offer.expiresAt;
      if (notifiedOfferIdsRef.current.has(offerKey)) return;
      notifiedOfferIdsRef.current.add(offerKey);
      new Notification('Nearby delivery available', {
        body: offer.shopName + ' · ' + distanceLabel(offer.distanceMeters) + '. Accept to claim this parcel.',
        tag: 'delivery-offer-' + offer.id,
      });
    });
  }, [availability, offers]);

  async function toggleAvailability() {
    setBusy('presence');
    setError('');
    setNotice('');
    try {
      if (availability === 'available') {
        const coords = lastSentLocationRef.current || await getCurrentPosition();
        await apiRequest('/delivery/presence', {
          method: 'PATCH', token,
          body: { latitude: coords.latitude, longitude: coords.longitude, availability: 'offline' },
        });
        setAvailability('offline');
        setOffers([]);
        setLocationStatus('You are offline');
        setNotice('You will not receive new delivery offers.');
      } else {
        if ('Notification' in window && Notification.permission === 'default') {
          await Notification.requestPermission();
        }
        const coords = await getCurrentPosition();
        await apiRequest('/delivery/presence', {
          method: 'PATCH', token,
          body: { ...coords, availability: 'available' },
        });
        lastSentLocationRef.current = { ...coords, sentAt: Date.now() };
        setAvailability('available');
        setLocationStatus('Sharing live location securely');
        setNotice('You are online. Nearby shops can now send you delivery offers.');
        await load('active');
      }
    } catch (requestError) {
      setError(requestError.message || 'Could not change your availability.');
    } finally {
      setBusy('');
    }
  }

  async function acceptOffer(offer) {
    setBusy(offer.id);
    setError('');
    setNotice('');
    try {
      const result = await apiRequest('/delivery/offers/' + offer.id + '/accept', { method: 'POST', token });
      setNotice(result.message || 'Delivery accepted.');
      setAvailability('available');
      setOffers((current) => current.filter((item) => item.id !== offer.id));
      await load('active');
    } catch (requestError) {
      setError(requestError.message || 'This parcel was already accepted or has expired.');
      await load('active');
    } finally {
      setBusy('');
    }
  }

  async function confirmDelivery(order) {
    const otp = String(otpValues[order.id] || '').trim();
    if (!/^\d{6}$/.test(otp)) { setError('Enter the 6-digit code shared by the customer.'); return; }
    setBusy(order.id); setError(''); setNotice('');
    try {
      const result = await apiRequest('/delivery/orders/' + order.id + '/verify', { method: 'PATCH', token, body: { otp } });
      setNotice(result.message || 'Delivery confirmed successfully.');
      setOtpValues((current) => ({ ...current, [order.id]: '' }));
      setOtpPromptOpen((current) => ({ ...current, [order.id]: false }));
      await load('active');
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(''); }
  }

  async function saveProfile(event) {
    event.preventDefault(); setBusy('profile'); setError(''); setNotice('');
    try {
      const result = await apiRequest('/delivery/profile', { method: 'PATCH', token, body: profile });
      updateUser(result.data.user);
      setProfile({ name: result.data.user.name, phone: result.data.user.phone || '' });
      setNotice('Your profile has been updated.');
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(''); }
  }

  async function changePassword(event) {
    event.preventDefault(); setBusy('password'); setError(''); setNotice('');
    if (password.newPassword !== password.confirmPassword) {
      setError('New password and confirmation do not match.'); setBusy(''); return;
    }
    try {
      await apiRequest('/delivery/password', { method: 'PATCH', token, body: { currentPassword: password.currentPassword, newPassword: password.newPassword } });
      setNotice('Password changed. Please sign in again.');
      setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' });
      await logout();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusy(''); }
  }

  return (
    <main className="delivery-shell">
      <header className="delivery-topbar">
        <a className="delivery-brand" href="/"><img className="delivery-brand-logo" src="/logo.png" alt="" /><span>Kabeer Grocery Market<small>DELIVERY PARTNER</small></span></a>
        <div className="delivery-account"><NotificationCenter token={token} /><span>{user?.name}</span><button type="button" onClick={logout}>Sign out</button></div>
      </header>
      <section className="delivery-content">
        <div className="delivery-heading">
          <div><span className="eyebrow">DELIVERY WORKSPACE</span><h1>Good day, {user?.name?.split(' ')[0] || 'Partner'}!</h1><p>Go online to receive nearby shop parcels. You can accept multiple shop parcels and deliver each one with its customer's OTP.</p></div>
          <div className="delivery-presence-actions">
            <span className={'delivery-presence-state ' + availability}>{availability === 'available' ? '● Online · accepting orders' : '● Offline'}</span>
            <button type="button" className="delivery-refresh" onClick={() => load(tab)} disabled={loading}>↻ Refresh</button>
            <button type="button" className="delivery-online-button" onClick={toggleAvailability} disabled={busy === 'presence'}>{busy === 'presence' ? 'Updating…' : availability === 'available' ? 'Go offline' : 'Go online'}</button>
          </div>
        </div>
        <p className="delivery-location-note">{locationStatus}{availability === 'available' ? ' · Matching radius ' + (matchingRadius / 1000).toFixed(1) + ' km' : ''}</p>
        <div className="delivery-stat-grid">
          <article><span>Active deliveries</span><strong>{summary.activeDeliveries}</strong><small>Assigned and awaiting OTP confirmation</small></article>
          <article><span>Assigned today</span><strong>{summary.todayAssigned}</strong><small>New deliveries for today (IST)</small></article>
          <article><span>Completed today</span><strong>{summary.completedToday}</strong><small>Successfully verified with customer OTP</small></article>
          <article><span>All-time completed</span><strong>{summary.completedTotal}</strong><small>Your completed delivery history</small></article>
        </div>
        <nav className="delivery-tabs" aria-label="Delivery partner sections">
          <button type="button" className={tab === 'active' ? 'active' : ''} onClick={() => setTab('active')}>My deliveries <span>{summary.activeDeliveries}</span></button>
          <button type="button" className={tab === 'completed' ? 'active' : ''} onClick={() => setTab('completed')}>Completed history</button>
          <button type="button" className={tab === 'profile' ? 'active' : ''} onClick={() => setTab('profile')}>Profile & security</button>
        </nav>
        {error && <div className="delivery-alert error" role="alert">{error}</div>}
        {notice && <div className="delivery-alert success" role="status">{notice}</div>}
        {tab === 'profile' ? (
          <div className="delivery-profile-grid">
            <form className="delivery-panel" onSubmit={saveProfile}>
              <span className="eyebrow">PERSONAL DETAILS</span><h2>Your profile</h2><p>Keep your contact details up to date for platform operations.</p>
              <label>Full name<input value={profile.name} onChange={(event) => setProfile((current) => ({ ...current, name: event.target.value }))} minLength={2} maxLength={100} required /></label>
              <label>Email address<input value={user?.email || ''} disabled /></label>
              <label>Phone number<input inputMode="numeric" pattern="[6-9][0-9]{9}" value={profile.phone} onChange={(event) => setProfile((current) => ({ ...current, phone: event.target.value.replace(/\D/g, '').slice(0, 10) }))} minLength={10} maxLength={10} /></label>
              <button type="submit" disabled={busy === 'profile'}>{busy === 'profile' ? 'Saving…' : 'Save profile'}</button>
            </form>
            <form className="delivery-panel" onSubmit={changePassword}>
              <span className="eyebrow">ACCOUNT SECURITY</span><h2>Change password</h2><p>Changing your password signs out all active sessions for this account.</p>
              <label>Current password<input type="password" autoComplete="current-password" value={password.currentPassword} onChange={(event) => setPassword((current) => ({ ...current, currentPassword: event.target.value }))} required /></label>
              <label>New password<input type="password" autoComplete="new-password" minLength={8} maxLength={72} value={password.newPassword} onChange={(event) => setPassword((current) => ({ ...current, newPassword: event.target.value }))} required /></label>
              <label>Confirm new password<input type="password" autoComplete="new-password" minLength={8} maxLength={72} value={password.confirmPassword} onChange={(event) => setPassword((current) => ({ ...current, confirmPassword: event.target.value }))} required /></label>
              <button type="submit" disabled={busy === 'password'}>{busy === 'password' ? 'Updating…' : 'Update password'}</button>
            </form>
          </div>
        ) : (
          <section className="delivery-list-section">
            {tab === 'active' && (
              <div className="delivery-offer-section">
                <div className="delivery-list-heading"><div><span className="eyebrow">LIVE NEARBY REQUESTS</span><h2>Available shop parcels</h2><p>Every nearby online partner gets the offer. The first successful accept claims it; everyone else loses the offer automatically.</p></div><span className="delivery-offer-count">{offers.length} open</span></div>
                {offers.length === 0 ? <div className="delivery-empty compact"><strong>No nearby parcels right now</strong><span>Stay online. New requests appear automatically when a nearby shop marks an order ready for delivery.</span></div> :
                  <div className="delivery-offer-list">{offers.map((offer) => (
                    <article className="delivery-offer-card" key={offer.id}>
                      <div>
                        <span className="eyebrow">{offer.orderNumber || 'NEW SHOP PARCEL'}</span><h3>{offer.shopName}</h3>
                        <p>{distanceLabel(offer.distanceMeters)} from pickup · {offer.itemCount} item type(s)</p>
                        <div className="delivery-address"><span>PICKUP ADDRESS</span><p>{offer.shopAddress || offer.shopName}</p></div>
                        <div className="delivery-address"><span>DELIVERY DESTINATION</span><p>{offer.deliveryAddress || 'Destination address unavailable'}</p></div>
                      </div>
                      <div className="delivery-offer-action"><strong>{money(offer.subtotal)}</strong><small>COD order value</small><button type="button" onClick={() => acceptOffer(offer)} disabled={busy === offer.id || availability !== 'available'}>{busy === offer.id ? 'Claiming…' : 'Accept delivery'}</button><small>Offer closes {dateTime(offer.expiresAt)}</small></div>
                    </article>
                  ))}</div>}
              </div>
            )}
            <div className="delivery-list-heading"><div><span className="eyebrow">{tab === 'completed' ? 'DELIVERY HISTORY' : 'YOUR CURRENT ROUTE'}</span><h2>{tab === 'completed' ? 'Completed deliveries' : 'My assigned deliveries'}</h2><p>{tab === 'completed' ? 'Orders you have successfully delivered after customer OTP verification.' : 'Collect the parcel from the shop, deliver it to the customer and verify the OTP.'}</p></div></div>
            {loading ? <div className="delivery-empty">Loading your deliveries…</div> : deliveries.length === 0 ? <div className="delivery-empty"><strong>{tab === 'completed' ? 'No completed deliveries yet' : 'No deliveries assigned right now'}</strong><span>{tab === 'completed' ? 'Your verified delivery history will appear here.' : 'When you accept a nearby parcel, it will appear here.'}</span></div> :
              <div className="delivery-order-list">{deliveries.map((order) => (
                <article className="delivery-order-card" key={order.id}>
                  <div className="delivery-order-top"><div><span className="eyebrow">{order.orderNumber || 'SHOP ORDER'}</span><h3>{order.shopName}</h3><small>Assigned {dateTime(order.assignedAt)}</small></div><span className={'delivery-status ' + order.status}>{order.status === 'delivered' ? 'Delivered' : 'Out for delivery'}</span></div>
                  <div className="delivery-order-customer"><div><span>DELIVER TO</span><strong>{order.customer?.name || order.deliveryAddress?.recipientName || 'Customer'}</strong><small>{order.customer?.phone || order.deliveryAddress?.phone || 'Phone not available'}</small></div><div><span>ORDER VALUE · COD</span><strong>{money(order.subtotal)}</strong><small>{order.items.length} item type(s)</small></div></div>
                  <div className="delivery-address"><span>PICK UP FROM SHOP</span><p>{order.shopAddress || order.shopName}</p></div>
                  <div className="delivery-address"><span>DELIVERY ADDRESS</span><p>{[order.deliveryAddress?.line1, order.deliveryAddress?.line2, order.deliveryAddress?.landmark, order.deliveryAddress?.city, order.deliveryAddress?.state, order.deliveryAddress?.postalCode].filter(Boolean).join(', ')}</p></div>
                  <div className="delivery-items"><span>ORDER ITEMS</span>{order.items.map((item, itemIndex) => <div key={item.productName + itemIndex}>{item.productName} × {item.quantity} {item.unit === 'other' ? item.customUnit : item.unit}</div>)}</div>
                  {order.status === 'delivered' ? <div className="delivery-completed-note">OTP verified · Delivered {dateTime(order.deliveredAt)}</div> :
                    <div className="delivery-otp-section">
                      {!otpPromptOpen[order.id] ? (
                        <button type="button" className="delivery-ask-otp-button" onClick={() => setOtpPromptOpen((current) => ({ ...current, [order.id]: true }))}>Ask customer for OTP</button>
                      ) : (
                        <form className="delivery-otp-form" onSubmit={(event) => { event.preventDefault(); confirmDelivery(order); }}>
                          <div><strong>Confirm delivery at customer address</strong><small>Collect this order from the shop, reach the customer's home, hand over the complete parcel, then ask for the 6-digit code sent to the customer's registered email.</small></div>
                          <div className="delivery-otp-controls"><input aria-label={'Delivery OTP for ' + order.orderNumber} inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" placeholder="6-digit OTP" value={otpValues[order.id] || ''} onChange={(event) => setOtpValues((current) => ({ ...current, [order.id]: event.target.value.replace(/\D/g, '').slice(0, 6) }))} required /><button type="submit" disabled={busy === order.id || (otpValues[order.id] || '').length !== 6}>{busy === order.id ? 'Verifying…' : 'Verify & mark delivered'}</button><button type="button" className="delivery-otp-cancel" onClick={() => setOtpPromptOpen((current) => ({ ...current, [order.id]: false }))}>Close</button></div>
                          <small className="delivery-otp-expiry">Code expires {dateTime(order.otpExpiresAt)} · 5 attempts maximum</small>
                        </form>
                      )}
                    </div>}
                </article>
              ))}</div>}
          </section>
        )}
      </section>
    </main>
  );
}
