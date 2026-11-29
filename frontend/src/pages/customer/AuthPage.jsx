import { useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/useAuth';

export default function AuthPage({ onShopRegister, onBrowse }) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [resetSent, setResetSent] = useState(false);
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
      if (mode === 'register') {
        await register({ name: form.name, email: form.email, phone: form.phone || undefined, password: form.password });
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
          <p className="auth-subtitle">{isForgot ? (resetSent ? 'Enter the six-digit code from your email and choose a new password.' : 'We’ll email you a secure code to reset your password.') : mode === 'register' ? 'A better way to shop from the stores around you.' : 'Your neighbourhood essentials are just around the corner.'}</p>

          <form onSubmit={handleSubmit} className="auth-form">
            {mode === 'register' && (
              <>
                <label htmlFor="name">Full name</label>
                <input id="name" name="name" autoComplete="name" placeholder="Your name" value={form.name} onChange={update} minLength={2} maxLength={100} required />
                <label htmlFor="phone">Phone number <span className="optional">Optional</span></label>
                <input id="phone" name="phone" autoComplete="tel" placeholder="e.g. 9876543210" value={form.phone} onChange={update} />
              </>
            )}
            <label htmlFor="email">Email address</label>
            <input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" value={form.email} onChange={update} maxLength={254} required readOnly={isForgot && resetSent} />
            {!isForgot && <>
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
              {busy ? 'Please wait…' : isForgot ? (resetSent ? 'Update password' : 'Send reset code') : mode === 'register' ? 'Create account' : 'Sign in'}
              <span aria-hidden="true">→</span>
            </button>
          </form>

          {isForgot ? (
            <button className="back-link" type="button" onClick={() => { setMode('login'); setResetSent(false); setError(''); setNotice(''); }}>← Back to sign in</button>
          ) : (
            <p className="switch-mode">{mode === 'login' ? 'New to FreshLocal?' : 'Already have an account?'} <button type="button" className="text-button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); setNotice(''); }}> {mode === 'login' ? 'Create an account' : 'Sign in'}</button></p>
          )}
          <p className="owner-entry">Own a grocery shop? <button type="button" className="text-button" onClick={onShopRegister}>Register your shop</button></p>
          {onBrowse && <p className="owner-entry"><button type="button" className="text-button" onClick={onBrowse}>← Continue browsing nearby shops</button></p>}
          <p className="terms">By continuing, you agree to our Terms of Service and Privacy Policy.</p>
        </div>
      </section>
    </main>
  );
}
