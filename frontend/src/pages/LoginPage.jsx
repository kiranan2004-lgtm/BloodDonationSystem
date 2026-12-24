import { useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';
import ErrorMessage from '../components/ErrorMessage';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [touched, setTouched] = useState({ email: false, password: false });

  const emailRef = useRef(null);
  const emailId = useId();
  const passwordId = useId();
  const emailErrId = useId();
  const passErrId = useId();

  const emailError = touched.email && !email.includes('@') ? 'Enter a valid email address.' : '';
  const passwordError = touched.password && !password ? 'Password is required.' : '';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched({ email: true, password: true });
    if (!email.includes('@') || !password) {
      emailRef.current?.focus();
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const loggedUser = await login(email.trim(), password);
      const from = location.state?.from?.pathname;
      if (from) {
        navigate(from, { replace: true });
      } else if (loggedUser.role === 'ADMIN') {
        navigate('/dashboard/admin', { replace: true });
      } else if (loggedUser.role === 'BLOOD_BANK') {
        navigate('/dashboard/blood-bank', { replace: true });
      } else if (loggedUser.role === 'DONOR') {
        navigate('/dashboard/donor', { replace: true });
      } else {
        navigate('/dashboard/requester', { replace: true });
      }
    } catch (err) {
      setError(extractApiError(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
        <h1 className="text-2xl font-extrabold text-slate-900">Sign In to LifeLink</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Access your Donor, Requester, Blood Bank, or Administrator workspace.
        </p>

        <div className="mt-4">
          <ErrorMessage message={error} />
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
          <div>
            <label htmlFor={emailId} className="block text-sm font-semibold text-slate-800 mb-1.5">
              Email Address <span aria-hidden="true" className="text-red-600">*</span>
            </label>
            <input
              ref={emailRef}
              id={emailId}
              name="email"
              type="email"
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, email: true }))}
              aria-invalid={Boolean(emailError) || undefined}
              aria-describedby={emailError ? emailErrId : undefined}
              className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3.5 py-2.5 text-base text-slate-900"
            />
            {emailError && (
              <p id={emailErrId} className="mt-1 text-xs font-medium text-red-700">
                {emailError}
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor={passwordId} className="block text-sm font-semibold text-slate-800">
                Password <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <Link to="/forgot-password" className="text-xs font-semibold text-red-600 hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                id={passwordId}
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                aria-invalid={Boolean(passwordError) || undefined}
                aria-describedby={passwordError ? passErrId : undefined}
                className="w-full min-h-[46px] rounded-xl border border-slate-300 px-3.5 py-2.5 pr-12 text-base text-slate-900"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {passwordError && (
              <p id={passErrId} className="mt-1 text-xs font-medium text-red-700">
                {passwordError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 text-white font-bold text-sm hover:bg-red-700 disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          New to LifeLink?{' '}
          <Link to="/register" className="font-bold text-red-600 hover:underline">
            Create an account
          </Link>
        </p>

        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-2">
          <p className="font-bold text-slate-900">Recruiter Demo Accounts (Testing Only)</p>
          <p className="text-slate-600">
            Use the demo password shared with your recruiter evaluation link, or{' '}
            <Link to="/register" className="font-semibold text-red-600 hover:underline">
              register a new account
            </Link>{' '}
            in seconds:
          </p>
          <ul className="space-y-1 font-mono text-[11px] text-slate-700">
            <li>Donor: demo.donor@lifelink-demo.example</li>
            <li>Requester: demo.requester@lifelink-demo.example</li>
            <li>Blood Bank: demo.bloodbank@lifelink-demo.example</li>
          </ul>
          <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
            LifeLink is a portfolio demonstration. Sample records are for testing only. This platform is not an
            emergency medical service.
          </p>
        </div>
      </div>
    </div>
  );
}
