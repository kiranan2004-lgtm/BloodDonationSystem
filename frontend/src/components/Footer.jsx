import { Link } from 'react-router-dom';
import { HeartHandshake, ShieldAlert } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="bg-slate-900 text-slate-300 border-t border-slate-800 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="rounded-xl border border-amber-800/60 bg-amber-950/40 p-3.5 mb-4 text-xs sm:text-sm text-amber-100 leading-relaxed">
          <strong>Portfolio Demo Notice:</strong> LifeLink is a portfolio demonstration. Sample records are for
          testing only. This platform is not an emergency medical service.
        </div>

        <div className="rounded-xl border border-red-900/60 bg-red-950/50 p-4 mb-8 flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs sm:text-sm text-red-100 leading-relaxed">
            <strong>Medical Safety &amp; Emergency Notice:</strong> LifeLink connects voluntary blood donors with
            families in India for preliminary discovery only. It does not determine transfusion compatibility,
            medical eligibility, or blood-stock availability. Always coordinate screening, cross-matching, and
            transfusions through licensed blood banks and qualified healthcare professionals.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2">
            <Link to="/" className="inline-flex items-center gap-2 text-white font-extrabold text-lg">
              <HeartHandshake className="h-5 w-5 text-red-500" aria-hidden="true" />
              <span>LifeLink India</span>
            </Link>
            <p className="mt-3 text-sm text-slate-400 max-w-md leading-relaxed">
              A voluntary, non-commercial blood donor connection network built on privacy, explicit donor
              consent, and verified blood-bank coordination.
            </p>
          </div>

          <div>
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">Platform</h2>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link to="/donors" className="hover:text-white">
                  Find Voluntary Donors
                </Link>
              </li>
              <li>
                <Link to="/blood-banks" className="hover:text-white">
                  Verified Blood Banks
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-white">
                  Become a Donor
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">Trust &amp; Legal</h2>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link to="/contact" className="hover:text-white">
                  Contact Support
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-white">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-white">
                  Terms &amp; Safety Guidelines
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-slate-800 flex flex-col sm:flex-row justify-between gap-2 text-xs text-slate-500">
          <p>&copy; {new Date().getFullYear()} LifeLink India. Voluntary non-remunerated donation only.</p>
          <p>Emergency Ambulance: 108 / 112 | e-RaktKosh / Licensed Hospital Blood Centres</p>
        </div>
      </div>
    </footer>
  );
}
