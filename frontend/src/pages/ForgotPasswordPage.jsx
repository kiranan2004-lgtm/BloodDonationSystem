import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { extractApiError } from '../services/api';
import ErrorMessage from '../components/ErrorMessage';

export default function ForgotPasswordPage() {
  const [step, setStep] = useState('request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const emailId = useId();
  const tokenId = useId();
  const passId = useId();

  const handleRequest = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setLoading(true);
    try {
      const res = await api.post('/auth/password-reset/', { email });
      setStatusMsg(res.data.message);
      setStep('confirm');
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setLoading(true);
    try {
      const res = await api.post('/auth/password-reset/confirm/', {
        token: token.trim(),
        new_password: newPassword,
      });
      setStatusMsg(res.data.message);
      setStep('done');
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
        <h1 className="text-2xl font-extrabold text-slate-900">Reset Your Password</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Request a single-use password reset token, then enter it to set a new password.
        </p>

        {statusMsg && (
          <div role="status" className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-sm text-emerald-900">
            {statusMsg}
          </div>
        )}
        <div className="mt-4">
          <ErrorMessage message={error} />
        </div>

        {step === 'request' && (
          <form onSubmit={handleRequest} className="mt-5 space-y-4">
            <div>
              <label htmlFor={emailId} className="block text-sm font-semibold text-slate-800 mb-1.5">
                Registered Email
              </label>
              <input
                id={emailId}
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl bg-red-700 text-white font-bold text-sm hover:bg-red-800"
            >
              {loading ? 'Sending...' : 'Send Reset Token'}
            </button>
          </form>
        )}

        {step === 'confirm' && (
          <form onSubmit={handleConfirm} className="mt-5 space-y-4">
            <div>
              <label htmlFor={tokenId} className="block text-sm font-semibold text-slate-800 mb-1.5">
                Reset Token (UUID)
              </label>
              <input
                id={tokenId}
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
              />
            </div>
            <div>
              <label htmlFor={passId} className="block text-sm font-semibold text-slate-800 mb-1.5">
                New Password
              </label>
              <input
                id={passId}
                type="password"
                minLength={8}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl bg-red-700 text-white font-bold text-sm hover:bg-red-800"
            >
              {loading ? 'Updating...' : 'Reset Password'}
            </button>
          </form>
        )}

        {step === 'done' && (
          <div className="mt-6">
            <Link
              to="/login"
              className="block w-full text-center min-h-[48px] leading-[48px] rounded-xl bg-red-700 text-white font-bold text-sm hover:bg-red-800"
            >
              Proceed to Sign In
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
