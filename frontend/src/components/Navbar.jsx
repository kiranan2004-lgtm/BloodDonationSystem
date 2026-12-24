import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Bell, Globe, HeartHandshake, LogOut, Menu, MessageSquare, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

export default function Navbar() {
  const { user, logout, unreadCount, unreadMessagesCount } = useAuth();
  const { language, setLanguage, languages, t } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const dashboardPath =
    user?.role === 'ADMIN'
      ? '/dashboard/admin'
      : user?.role === 'BLOOD_BANK'
      ? '/dashboard/blood-bank'
      : user?.role === 'DONOR'
      ? '/dashboard/donor'
      : '/dashboard/requester';

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  const navLinkClass = ({ isActive }) =>
    `inline-flex items-center min-h-[40px] px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
      isActive
        ? 'bg-red-50 text-red-800 border border-red-200'
        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-xs">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <div className="bg-red-800 text-white text-xs py-1.5 px-4 text-center font-medium">
        {t('bannerNotice')}
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 text-red-600 font-extrabold text-xl tracking-tight shrink-0"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-600 text-white shadow-xs">
              <HeartHandshake className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>{t('brand')}</span>
          </Link>

          <nav aria-label="Primary" className="hidden lg:flex items-center gap-1">
            <NavLink to="/" end className={navLinkClass}>
              {t('navHome')}
            </NavLink>
            <NavLink to="/donors" className={navLinkClass}>
              {t('navDonors')}
            </NavLink>
            <NavLink to="/blood-banks" className={navLinkClass}>
              {t('navBloodBanks')}
            </NavLink>
            {user && user.role !== 'ADMIN' && (
              <NavLink to="/messages" className={navLinkClass}>
                <MessageSquare className="h-4 w-4 mr-1.5" aria-hidden="true" />
                {t('navMessages')}
                {unreadMessagesCount > 0 && (
                  <span className="ml-1.5 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {unreadMessagesCount}
                  </span>
                )}
              </NavLink>
            )}
            {user && (
              <NavLink to={dashboardPath} className={navLinkClass}>
                {t('navDashboard')}
              </NavLink>
            )}
          </nav>

          <div className="hidden lg:flex items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 bg-slate-50">
              <Globe className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <select
                aria-label="Select language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
              >
                {languages.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.native}
                  </option>
                ))}
              </select>
            </div>

            {user ? (
              <>
                <Link
                  to={dashboardPath}
                  aria-label={`Notifications, ${unreadCount} unread`}
                  className="relative inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
                >
                  <Bell className="h-5 w-5" aria-hidden="true" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </Link>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                  {user.full_name} ({user.role.replace('_', ' ')})
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  {t('navLogout')}
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex items-center min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {t('navSignIn')}
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center min-h-[40px] px-4 py-2 rounded-lg bg-red-600 text-sm font-semibold text-white hover:bg-red-700 shadow-xs"
                >
                  {t('navRegister')}
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-primary-nav"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100"
          >
            {mobileOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          id="mobile-primary-nav"
          aria-label="Mobile"
          className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-2"
        >
          <div className="flex items-center justify-between px-2 py-1 bg-slate-50 rounded-lg border border-slate-200">
            <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
              <Globe className="h-4 w-4" aria-hidden="true" /> Language
            </span>
            <select
              aria-label="Select mobile language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="text-xs font-semibold text-slate-800 bg-transparent"
            >
              {languages.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.native}
                </option>
              ))}
            </select>
          </div>

          <NavLink to="/" end className={navLinkClass} onClick={() => setMobileOpen(false)}>
            {t('navHome')}
          </NavLink>
          <NavLink to="/donors" className={navLinkClass} onClick={() => setMobileOpen(false)}>
            {t('navDonors')}
          </NavLink>
          <NavLink to="/blood-banks" className={navLinkClass} onClick={() => setMobileOpen(false)}>
            {t('navBloodBanks')}
          </NavLink>
          {user && user.role !== 'ADMIN' && (
            <NavLink to="/messages" className={navLinkClass} onClick={() => setMobileOpen(false)}>
              {t('navMessages')} {unreadMessagesCount > 0 ? `(${unreadMessagesCount})` : ''}
            </NavLink>
          )}
          {user ? (
            <>
              <NavLink to={dashboardPath} className={navLinkClass} onClick={() => setMobileOpen(false)}>
                {t('navDashboard')} ({unreadCount > 0 ? `${unreadCount} alerts` : user.role.replace('_', ' ')})
              </NavLink>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full text-left inline-flex items-center gap-2 min-h-[44px] px-3 py-2 rounded-lg text-sm font-semibold text-red-700 hover:bg-red-50"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                {t('navLogout')}
              </button>
            </>
          ) : (
            <div className="pt-2 flex gap-2">
              <Link
                to="/login"
                onClick={() => setMobileOpen(false)}
                className="flex-1 text-center min-h-[44px] leading-[44px] rounded-lg border border-slate-300 text-sm font-semibold text-slate-800"
              >
                {t('navSignIn')}
              </Link>
              <Link
                to="/register"
                onClick={() => setMobileOpen(false)}
                className="flex-1 text-center min-h-[44px] leading-[44px] rounded-lg bg-red-600 text-sm font-semibold text-white"
              >
                {t('navRegister')}
              </Link>
            </div>
          )}
        </nav>
      )}
    </header>
  );
}
