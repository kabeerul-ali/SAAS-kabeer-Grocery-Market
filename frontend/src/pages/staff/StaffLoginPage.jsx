import { useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/useAuth';
import './staff-login.css';

export default function StaffLoginPage() {
  const { loginStaff } = useAuth();
  const [mode, setMode] = useState('login');
  const [resetSent, setResetSent] = useState(false);
  const [form, setForm] = useState({ email: '', password: '', otp: '', newPassword: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (mode === 'login') {
        await loginStaff({ email: form.email, password: form.password });
      } else if (!resetSent) {
        const result = await apiRequest('/auth/forgot-password', {
          method: 'POST',
          body: { email: form.email },
        });
        setResetSent(true);
        setNotice(result.message || 'If an active account exists, a reset code has been sent.');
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
    <main className="auth-shell staff-auth-shell">
      <section className="auth-aside staff-auth-aside" aria-label="Team portal introduction">
        <a className="brand" href="/" aria-label="Kabeer Grocery Market home">
          <span className="brand-mark">f</span>
          <span>freshlocal</span>
        </a>
        <div className="aside-copy">
          <span className="eyebrow">MARKETPLACE OPERATIONS PORTAL</span>
          <h1>One team.<br />One local market.</h1>
          <p>Secure access for shop owners, delivery partners and administrators who keep the neighbourhood marketplace moving.</p>
          <div className="aside-note">
            <span className="note-icon">✳</span>
            <span>Use the account provided to you. Team accounts are created by the platform administrator.</span>
          </div>
        </div>
        <div className="aside-footer"><span>TEAM &amp; ADMIN ACCESS</span><span>© 2026 FreshLocal</span></div>
      </section>

      <section className="auth-main staff-auth-main">
        <div className="auth-card staff-auth-card">
          <div className="mobile-brand"><span className="brand-mark">f</span><span>freshlocal</span></div>
          <span className="eyebrow">{isForgot ? 'ACCOUNT RECOVERY' : 'STAFF & ADMIN PORTAL'}</span>
          <h2>{isForgot ? (resetSent ? 'Set a new password' : 'Forgot your password?') : 'Team sign in'}</h2>
          <p className="auth-subtitle">{isForgot
            ? (resetSent ? 'Enter the six-digit code sent to your registered email and choose a new password.' : 'We’ll email a secure reset code if an active account exists.')
            : 'Sign in with your administrator, shop owner or delivery partner account.'}</p>

          <form onSubmit={handleSubmit} className="auth-form">
            <label htmlFor="staff-email">Work email address</label>
            <input id="staff-email" name="email" type="email" autoComplete="username" placeholder="you@example.com" value={form.email} onChange={update} maxLength={254} required readOnly={isForgot && resetSent} />
            {!isForgot && <>
              <div className="password-label">
                <label htmlFor="staff-password">Password</label>
                <button type="button" className="text-button" onClick={() => { setMode('forgot'); setError(''); setNotice(''); }}>Forgot password?</button>
              </div>
              <input id="staff-password" name="password" type="password" autoComplete="current-password" placeholder="Enter your password" value={form.password} onChange={update} maxLength={72} required />
            </>}
            {isForgot && resetSent && <>
              <label htmlFor="staff-otp">Six-digit email code</label>
              <input id="staff-otp" name="otp" inputMode="numeric" autoComplete="one-time-code" placeholder="000000" value={form.otp} onChange={update} pattern="[0-9]{6}" maxLength={6} required />
              <label htmlFor="staff-new-password">New password</label>
              <input id="staff-new-password" name="newPassword" type="password" autoComplete="new-password" placeholder="At least 8 characters" value={form.newPassword} onChange={update} minLength={8} maxLength={72} required />
            </>}
            {error && <div className="form-message error" role="alert">{error}</div>}
            {notice && <div className="form-message success" role="status">{notice}</div>}
            <button className="submit-button" type="submit" disabled={busy}>
              {busy ? 'Please wait…' : isForgot ? (resetSent ? 'Update password' : 'Send reset code') : 'Sign in to workspace'}
              <span aria-hidden="true">→</span>
            </button>
          </form>

          {isForgot
            ? <button className="back-link" type="button" onClick={() => { setMode('login'); setResetSent(false); setError(''); setNotice(''); }}>← Back to staff sign in</button>
            : <p className="staff-account-note">No public staff signup. Contact your platform administrator if you need access.</p>}
          <a className="staff-market-link" href="/">← Back to customer marketplace</a>
          <p className="terms">Access is role-restricted and protected by the marketplace authentication service.</p>
        </div>
      </section>
    </main>
  );
}
