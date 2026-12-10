import { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { apiRequest, ApiError } from '../../lib/api';
import { ASSETS } from '../../lib/assets';
import type { AdminUserPublic } from '../../shared/types';

interface AdminAuthScreenProps {
  onAuthenticated: (user: AdminUserPublic, token: string) => void;
  onBackToSite: () => void;
}

export function AdminAuthScreen({ onAuthenticated, onBackToSite }: AdminAuthScreenProps) {
  const [checking, setChecking] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [envOverrideActive, setEnvOverrideActive] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ needsSetup: boolean; envOverrideActive: boolean }>('/api/admin/auth/status')
      .then((res) => {
        setNeedsSetup(res.needsSetup);
        setEnvOverrideActive(res.envOverrideActive);
      })
      .catch(() => {
        setError('Unable to reach server authentication service.');
      })
      .finally(() => setChecking(false));
  }, []);

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ user: AdminUserPublic; token: string }>(
        '/api/admin/auth/setup',
        {
          method: 'POST',
          body: { name, email, password },
        }
      );
      onAuthenticated(res.user, res.token);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create initial admin account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ user: AdminUserPublic; token: string }>(
        '/api/admin/auth/login',
        {
          method: 'POST',
          body: { email, password },
        }
      );
      onAuthenticated(res.user, res.token);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4FAF2] flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <button
          type="button"
          onClick={onBackToSite}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#064E27]/70 hover:text-[#064E27] mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to BazarBondhu Website
        </button>

        <div className="bg-white border border-[#064E27]/15 rounded-xl p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-4">
            <img
              src={ASSETS.brandLogo}
              alt="BazarBondhu logo"
              className="w-11 h-11 object-contain shrink-0"
            />
            <div className="flex items-center gap-1.5 text-[#009A3E]">
              {needsSetup ? <ShieldCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              <span className="text-xs font-semibold">
                {needsSetup ? 'First-Run Admin Claim' : 'BazarBondhu Operations Portal'}
              </span>
            </div>
          </div>

          <h1 className="text-2xl font-bold text-[#064E27]">
            {checking
              ? 'Checking portal status...'
              : needsSetup
                ? 'Create Super Admin Account'
                : 'Sign in to Admin Dashboard'}
          </h1>

          <p className="text-xs text-[#064E27]/70 mt-1.5 leading-relaxed">
            {needsSetup
              ? 'No admin account has been configured yet. Claim the initial Super Admin account below; setup locks automatically once completed.'
              : envOverrideActive
                ? 'Sign in with your configured administrator email and password or staff account credentials.'
                : 'Sign in with your BazarBondhu admin, manager, shopper, or delivery rider credentials.'}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {!checking && needsSetup && (
            <form onSubmit={handleSetup} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Operations Lead"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Admin Email *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@bazarbondhu.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Choose Password (min 6 characters) *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Confirm Password *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] disabled:opacity-60 rounded-lg min-h-[44px] cursor-pointer"
              >
                {submitting ? 'Securing Admin Account...' : 'Claim Admin Account & Enter'}
              </button>
            </form>
          )}

          {!checking && !needsSetup && (
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@bazarbondhu.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#064E27]/80 mb-1">
                  Password *
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-4 text-sm font-semibold text-white bg-[#009A3E] hover:bg-[#007B32] disabled:opacity-60 rounded-lg min-h-[44px] cursor-pointer"
              >
                {submitting ? 'Signing In...' : 'Sign In'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
