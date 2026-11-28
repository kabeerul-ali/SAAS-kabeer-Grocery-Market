import { useState } from 'react';
import { apiRequest } from '../../services/api';

const initialForm = {
  shopName: '', shopAddress: '', latitude: '', longitude: '',
  ownerName: '', ownerEmail: '', ownerPhone: '', gstNumber: '', password: '',
};

function loadRazorpayCheckout() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => reject(new Error('Unable to load secure Razorpay checkout. Check your internet connection.'));
    document.body.appendChild(script);
  });
}

const FLOW_KEYS = {
  registrationId: 'freshlocal_shop_registration_id',
  registrationToken: 'freshlocal_shop_registration_token',
  step: 'freshlocal_shop_registration_step',
  fee: 'freshlocal_shop_registration_fee',
};

export default function ShopRegistrationPage({ onBack }) {
  const [form, setForm] = useState(initialForm);
  const [registrationId, setRegistrationId] = useState(() => sessionStorage.getItem(FLOW_KEYS.registrationId) || '');
  const [registrationToken, setRegistrationToken] = useState(() => sessionStorage.getItem(FLOW_KEYS.registrationToken) || '');
  const [otp, setOtp] = useState('');
  const [registrationFee, setRegistrationFee] = useState(() => Number(sessionStorage.getItem(FLOW_KEYS.fee)) || 2000);
  const [step, setStep] = useState(() => sessionStorage.getItem(FLOW_KEYS.step) || 'details');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(() => sessionStorage.getItem(FLOW_KEYS.step) === 'complete' ? 'Payment verified. Your shop is awaiting administrator approval.' : '');

  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  function useMyLocation() {
    if (!navigator.geolocation) {
      setError('Location is not supported by this browser. Enter latitude and longitude manually.');
      return;
    }
    setError('');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => setForm((current) => ({
        ...current,
        latitude: coords.latitude.toFixed(6),
        longitude: coords.longitude.toFixed(6),
      })),
      () => setError('Location permission was not granted. You can enter coordinates manually.'),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function beginRegistration(event) {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await apiRequest('/shops/registration/register', {
        method: 'POST',
        body: {
          ...form,
          latitude: Number(form.latitude),
          longitude: Number(form.longitude),
          gstNumber: form.gstNumber || undefined,
        },
      });
      setRegistrationId(result.data.registrationId);
      sessionStorage.setItem(FLOW_KEYS.registrationId, result.data.registrationId);
      sessionStorage.setItem(FLOW_KEYS.step, 'verify');
      setStep('verify');
      setNotice(result.data.message);
    } catch (requestError) {
      setError(requestError.message);
    } finally { setBusy(false); }
  }

  async function verifyEmail(event) {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await apiRequest('/shops/registration/verify-email', {
        method: 'POST',
        body: { registrationId, otp },
      });
      setRegistrationToken(result.data.registrationToken);
      setRegistrationFee(result.data.registrationFee);
      sessionStorage.setItem(FLOW_KEYS.registrationToken, result.data.registrationToken);
      sessionStorage.setItem(FLOW_KEYS.fee, String(result.data.registrationFee));
      sessionStorage.setItem(FLOW_KEYS.step, 'payment');
      setStep('payment');
      setNotice(result.data.message);
    } catch (requestError) {
      setError(requestError.message);
    } finally { setBusy(false); }
  }

  async function payRegistrationFee() {
    setBusy(true); setError(''); setNotice('');
    try {
      await loadRazorpayCheckout();
      const orderResult = await apiRequest('/shops/registration/payment/order', {
        method: 'POST',
        token: registrationToken,
      });
      const order = orderResult.data;
      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'FreshLocal',
        description: 'Shop registration fee',
        order_id: order.orderId,
        prefill: { name: form.ownerName, email: form.ownerEmail, contact: form.ownerPhone },
        theme: { color: '#237b52' },
        handler: async (response) => {
          try {
            const verified = await apiRequest('/shops/registration/payment/verify', {
              method: 'POST',
              token: registrationToken,
              body: response,
            });
            sessionStorage.setItem(FLOW_KEYS.step, 'complete');
            sessionStorage.removeItem(FLOW_KEYS.registrationToken);
            setStep('complete');
            setNotice(verified.data.message || 'Payment verified. Your shop is awaiting administrator approval.');
          } catch (requestError) {
            setError(requestError.message);
          }
        },
        modal: { ondismiss: () => setNotice('Checkout was closed. You can retry the payment when ready.') },
      });
      checkout.on('payment.failed', (response) => {
        setError(response.error?.description || 'Payment was not completed. Please try again.');
      });
      checkout.open();
    } catch (requestError) {
      setError(requestError.message);
    } finally { setBusy(false); }
  }

  return (
    <main className="auth-shell">
      <section className="auth-aside">
        <a className="brand" href="/"><span className="brand-mark">f</span><span>freshlocal</span></a>
        <div className="aside-copy">
          <span className="eyebrow">GROW WITH YOUR NEIGHBOURHOOD</span>
          <h1>Your shop.<br />More local love.</h1>
          <p>Bring your independent grocery store online and reach customers in your neighbourhood.</p>
          <div className="aside-note"><span className="note-icon">✳</span><span>Every shop stays independently owned and manages its own products and deliveries.</span></div>
        </div>
        <div className="aside-footer"><span>INDEPENDENT SHOPS, STRONGER COMMUNITIES</span><span>© 2026 FreshLocal</span></div>
      </section>
      <section className="auth-main shop-registration-main">
        <div className="auth-card shop-registration-card">
          <div className="mobile-brand"><span className="brand-mark">f</span><span>freshlocal</span></div>
          <span className="eyebrow">SHOP OWNER REGISTRATION · STEP {step === 'details' ? '1 OF 3' : step === 'verify' ? '2 OF 3' : step === 'payment' ? '3 OF 3' : 'COMPLETE'}</span>
          <h2>{step === 'details' ? 'Register your shop' : step === 'verify' ? 'Verify your email' : step === 'payment' ? 'Complete registration' : 'Application submitted'}</h2>
          <p className="auth-subtitle">{step === 'details' ? 'Tell us about your store and the owner. All fields except GST are required.' : step === 'verify' ? 'Enter the six-digit code sent to your owner email address.' : step === 'payment' ? 'Your email is verified. Complete the one-time registration fee to submit your shop for review.' : 'Your payment is verified. The admin team will review your shop before it becomes visible to customers.'}</p>

          {step === 'details' && <form className="auth-form shop-form" onSubmit={beginRegistration}>
            <div className="shop-form-grid">
              <div><label htmlFor="shopName">Shop name</label><input id="shopName" name="shopName" value={form.shopName} onChange={update} placeholder="e.g. Green Basket Grocery" minLength={2} maxLength={120} required /></div>
              <div><label htmlFor="ownerName">Owner full name</label><input id="ownerName" name="ownerName" value={form.ownerName} onChange={update} placeholder="Your full name" minLength={2} maxLength={100} required /></div>
              <div className="full-width"><label htmlFor="shopAddress">Complete shop address</label><textarea id="shopAddress" name="shopAddress" value={form.shopAddress} onChange={update} placeholder="Shop number, street, area, city, state and PIN code" minLength={8} maxLength={500} rows={2} required /></div>
              <div className="full-width location-heading"><label>Shop location coordinates</label><button type="button" className="text-button" onClick={useMyLocation}>Use my current location</button></div>
              <div><label htmlFor="latitude">Latitude</label><input id="latitude" name="latitude" type="number" step="any" min="-90" max="90" value={form.latitude} onChange={update} placeholder="28.613900" required /></div>
              <div><label htmlFor="longitude">Longitude</label><input id="longitude" name="longitude" type="number" step="any" min="-180" max="180" value={form.longitude} onChange={update} placeholder="77.209000" required /></div>
              <div><label htmlFor="ownerEmail">Owner email</label><input id="ownerEmail" name="ownerEmail" type="email" autoComplete="email" value={form.ownerEmail} onChange={update} placeholder="you@example.com" maxLength={254} required /></div>
              <div><label htmlFor="ownerPhone">Owner phone</label><input id="ownerPhone" name="ownerPhone" type="tel" autoComplete="tel" value={form.ownerPhone} onChange={update} placeholder="+91 9876543210" minLength={7} maxLength={20} required /></div>
              <div><label htmlFor="gstNumber">GST number <span className="optional">Optional</span></label><input id="gstNumber" name="gstNumber" value={form.gstNumber} onChange={update} placeholder="15-character GSTIN" maxLength={15} /></div>
              <div><label htmlFor="password">Create password</label><input id="password" name="password" type="password" autoComplete="new-password" value={form.password} onChange={update} placeholder="At least 8 characters" minLength={8} maxLength={72} required /></div>
            </div>
            {error && <div className="form-message error" role="alert">{error}</div>}
            {notice && <div className="form-message success" role="status">{notice}</div>}
            <button className="submit-button" type="submit" disabled={busy}>{busy ? 'Sending verification code…' : 'Continue to email verification'}<span>→</span></button>
          </form>}

          {step === 'verify' && <form className="auth-form" onSubmit={verifyEmail}>
            <label htmlFor="otp">Six-digit verification code</label>
            <input id="otp" name="otp" inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={(event) => setOtp(event.target.value)} placeholder="000000" pattern="[0-9]{6}" maxLength={6} required />
            {error && <div className="form-message error" role="alert">{error}</div>}
            {notice && <div className="form-message success" role="status">{notice}</div>}
            <button className="submit-button" type="submit" disabled={busy}>{busy ? 'Verifying…' : 'Verify email'}<span>→</span></button>
          </form>}

          {step === 'payment' && <div className="auth-form">
            <div className="registration-fee"><span>ONE-TIME SHOP REGISTRATION</span><strong>₹{registrationFee.toLocaleString('en-IN')}</strong><small>Secure payment powered by Razorpay</small></div>
            {error && <div className="form-message error" role="alert">{error}</div>}
            {notice && <div className="form-message success" role="status">{notice}</div>}
            <button className="submit-button" type="button" onClick={payRegistrationFee} disabled={busy}>{busy ? 'Preparing secure checkout…' : `Pay ₹${registrationFee.toLocaleString('en-IN')} registration fee`}<span>→</span></button>
          </div>}

          {step === 'complete' && <div className="auth-form">
            <div className="form-message success" role="status">{notice}</div>
            <div className="registration-fee"><span>APPLICATION STATUS</span><strong className="pending-status">Pending approval</strong><small>Payment is recorded. Your shop will not be publicly visible until approved by an administrator.</small></div>
          </div>}

          {error && step !== 'details' && step !== 'verify' && step !== 'payment' && <div className="form-message error" role="alert">{error}</div>}
          {step === 'details' && <button className="back-link" type="button" onClick={onBack}>← Back to sign in</button>}
          {step === 'complete' && <button className="back-link" type="button" onClick={() => {
            sessionStorage.removeItem(FLOW_KEYS.registrationId);
            sessionStorage.removeItem(FLOW_KEYS.registrationToken);
            sessionStorage.removeItem(FLOW_KEYS.step);
            sessionStorage.removeItem(FLOW_KEYS.fee);
            onBack();
          }}>Return to sign in</button>}
          <p className="terms">Registration payment is separate from customer grocery orders. All grocery orders are Cash on Delivery.</p>
        </div>
      </section>
    </main>
  );
}
