import { useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/useAuth';

export default function AuthPage({ onShopRegister, onBrowse }) {
  const { login, requestRegistrationOtp, verifyRegistrationOtp } = useAuth();
  const [mode, setMode] = useState('login');
  const [resetSent, setResetSent] = useState(false);
  const [registrationOtpSent, setRegistrationOtpSent] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', otp: '', newPassword: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (mode === 'register' && !registrationOtpSent) {
        const result = await requestRegistrationOtp({ name: form.name, email: form.email, phone: form.phone || undefined, password: form.password });
        setRegistrationOtpSent(true);
        setNotice(result.message || 'A verification code has been sent to your email.');
      } else if (mode === 'register') {
        await verifyRegistrationOtp({ email: form.email, otp: form.otp });
      } else if (mode === 'login') {
        await login({ email: form.email, password: form.password });
      } else if (!resetSent) {
        const result = await apiRequest('/auth/forgot-password', { method: 'POST', body: { email: form.email } });
        setResetSent(true);
        setNotice(result.message || 'If an account exists, a reset code has been sent.');
      } else {
        const result = await apiRequest('/auth/reset-password', {
          method: 'POST',
          body: { email: form.email, otp: form.otp, newPassword: form.newPassword },
        });
        setMode('login');
        setResetSent(false);
        setForm((current) => ({ ...current, password: '', otp: '', newPassword: '' }));
        setNotice(result.message || 'Password updated. Please sign in.');
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  const isForgot = mode === 'forgot';

  return (
    <main className="auth-shell">
      <section className="auth-aside" aria-label="Marketplace introduction">
        <a className="brand" href="/" aria-label="FreshLocal home">
          <span className="brand-mark">f</span>
          <span>freshlocal</span>
        </a>
        <div className="aside-copy">
          <span className="eyebrow">YOUR NEIGHBOURHOOD MARKETPLACE</span>
          <h1>Good food.<br />Closer to home.</h1>
          <p>Discover independent grocery shops around you and get the everyday essentials you love, delivered by your local stores.</p>
          <div className="aside-note">
            <span className="note-icon">✳</span>
            <span>Supporting the shops that make every neighbourhood feel like home.</span>
          </div>
        </div>
        <div className="aside-footer"><span>LOCAL SHOPS, EVERYDAY FRESH</span><span>© 2026 FreshLocal</span></div>
      </section>

      <section className="auth-main">
        <div className="auth-card">
          <div className="mobile-brand"><span className="brand-mark">f</span><span>freshlocal</span></div>
          <span className="eyebrow">{isForgot ? 'ACCOUNT RECOVERY' : mode === 'register' ? 'JOIN YOUR LOCAL COMMUNITY' : 'WELCOME BACK'}</span>
          <h2>{isForgot ? (resetSent ? 'Set a new password' : 'Forgot your password?') : mode === 'register' ? 'Create your account' : 'Sign in to FreshLocal'}</h2>
          <p className="auth-subtitle">{isForgot ? (resetSent ? 'Enter the six-digit code from your email and choose a new password.' : 'We’ll email you a secure code to reset your password.') : mode === 'register' ? (registrationOtpSent ? 'Enter the six-digit code sent to your email. Your account is created only after verification.' : 'Verify your email first. Your account will be created after the code is confirmed.') : 'Your neighbourhood essentials are just around the corner.'}</p>

          <form onSubmit={handleSubmit} className="auth-form">
            {mode === 'register' && !registrationOtpSent && (
              <>
                <label htmlFor="name">Full name</label>
                <input id="name" name="name" autoComplete="name" placeholder="Your name" value={form.name} onChange={update} minLength={2} maxLength={100} required />
                <label htmlFor="phone">Phone number <span className="optional">Optional</span></label>
                <input id="phone" name="phone" autoComplete="tel" placeholder="e.g. 9876543210" value={form.phone} onChange={update} />
              </>
            )}
            <label htmlFor="email">Email address</label>
            <input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" value={form.email} onChange={update} maxLength={254} required readOnly={(isForgot && resetSent) || (mode === 'register' && registrationOtpSent)} />
            {mode === 'register' && registrationOtpSent && <>
              <label htmlFor="otp">Email verification code</label>
              <input id="otp" name="otp" inputMode="numeric" autoComplete="one-time-code" placeholder="Enter 6-digit code" value={form.otp} onChange={update} pattern="[0-9]{6}" maxLength={6} required />
            </>}
            {!isForgot && (mode !== 'register' || !registrationOtpSent) && <>
              <div className="password-label">
                <label htmlFor="password">Password</label>
                {mode === 'login' && <button type="button" className="text-button" onClick={() => { setMode('forgot'); setError(''); setNotice(''); }}>Forgot password?</button>}
              </div>
              <input id="password" name="password" type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} placeholder="At least 8 characters" value={form.password} onChange={update} minLength={8} maxLength={72} required />
            </>}
            {isForgot && resetSent && <>
              <label htmlFor="otp">Six-digit email code</label>
              <input id="otp" name="otp" inputMode="numeric" autoComplete="one-time-code" placeholder="000000" value={form.otp} onChange={update} pattern="[0-9]{6}" maxLength={6} required />
              <label htmlFor="newPassword">New password</label>
              <input id="newPassword" name="newPassword" type="password" autoComplete="new-password" placeholder="At least 8 characters" value={form.newPassword} onChange={update} minLength={8} maxLength={72} required />
            </>}
            {error && <div className="form-message error" role="alert">{error}</div>}
            {notice && <div className="form-message success" role="status">{notice}</div>}
            <button className="submit-button" type="submit" disabled={busy}>
              {busy ? 'Please wait…' : isForgot ? (resetSent ? 'Update password' : 'Send reset code') : mode === 'register' ? (registrationOtpSent ? 'Verify email & create account' : 'Send verification code') : 'Sign in'}
              <span aria-hidden="true">→</span>
            </button>
          </form>

          {mode === 'register' && registrationOtpSent && <button className="back-link" type="button" disabled={busy} onClick={async () => { setBusy(true); setError(''); setNotice(''); try { const result = await requestRegistrationOtp({ name: form.name, email: form.email, phone: form.phone || undefined, password: form.password }); setNotice(result.message || 'A new verification code has been sent.'); } catch (requestError) { setError(requestError.message); } finally { setBusy(false); } }}>Resend verification code</button>}
          {isForgot ? (
            <button className="back-link" type="button" onClick={() => { setMode('login'); setResetSent(false); setError(''); setNotice(''); }}>← Back to sign in</button>
          ) : (
            <p className="switch-mode">{mode === 'login' ? 'New to FreshLocal?' : 'Already have an account?'} <button type="button" className="text-button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setRegistrationOtpSent(false); setForm((current) => ({ ...current, otp: '' })); setError(''); setNotice(''); }}> {mode === 'login' ? 'Create an account' : 'Sign in'}</button></p>
          )}
          <p className="owner-entry">Own a grocery shop? <button type="button" className="text-button" onClick={onShopRegister}>Register your shop</button></p>
          {onBrowse && <p className="owner-entry"><button type="button" className="text-button" onClick={onBrowse}>← Continue browsing nearby shops</button></p>}
          <a className="staff-entry-link" href="/staff-login">
            <span>Staff &amp; Admin?</span> Login to this marketplace
          </a>
          <p className="terms">By continuing, you agree to our Terms of Service and Privacy Policy.</p>
        </div>
      </section>
    </main>
  );
}
