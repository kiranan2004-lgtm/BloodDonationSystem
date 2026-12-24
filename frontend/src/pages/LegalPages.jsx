export function ContactPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-12">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-4">
        <h1 className="text-2xl font-extrabold text-slate-900">Contact LifeLink Support</h1>
        <p className="text-sm text-slate-700 leading-relaxed">
          For account verification queries, blood bank directory onboarding, or safety incident escalation:
        </p>
        <ul className="text-sm text-slate-700 space-y-2 bg-slate-50 p-4 rounded-xl border border-slate-200">
          <li><strong>Support Desk Email:</strong> support@lifelink.org.in</li>
          <li><strong>Trust &amp; Safety Reports:</strong> Use the in-app Report button inside any dashboard.</li>
          <li><strong>Medical Emergencies:</strong> Call <strong>108</strong> or <strong>112</strong> or contact your nearest hospital blood centre directly.</li>
        </ul>
      </div>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-12">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-4">
        <h1 className="text-2xl font-extrabold text-slate-900">Privacy &amp; Consent Policy</h1>
        <p className="text-sm text-slate-700 leading-relaxed">
          LifeLink never exposes donor phone numbers, email addresses, passwords, or exact residential addresses in public searches.
          Contact sharing occurs strictly when an authenticated donor explicitly accepts a request and opts in to sharing their preferred contact method.
        </p>
      </div>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-12">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-4">
        <h1 className="text-2xl font-extrabold text-slate-900">Terms &amp; Medical Safety Guidelines</h1>
        <p className="text-sm text-slate-700 leading-relaxed">
          LifeLink strictly supports voluntary, non-remunerated blood donation in India. Any commercial solicitation or payment demand is grounds for immediate account suspension.
          Blood-group filtering on LifeLink is only a preliminary discovery aid — licensed blood banks and qualified clinicians perform all medical screening, cross-matching, and transfusion procedures.
        </p>
      </div>
    </div>
  );
}
