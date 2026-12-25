const RATING_STYLES = {
  Strong: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Developing: 'bg-amber-50 text-amber-800 border-amber-200',
  'Needs Focus': 'bg-rose-50 text-rose-700 border-rose-200',
};

const DIMENSIONS = [
  { key: 'communication', title: 'Communication' },
  { key: 'consent', title: 'Consent' },
  { key: 'dignity', title: 'Dignity' },
];

export default function FeedbackModal({ data, onStartNew }) {
  if (!data) return null;

  const { feedback, final_trust_score: finalTrust, trust_history: history = [] } = data;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
    >
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-xl border border-slate-200">
        <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 id="feedback-modal-title" className="text-xl font-bold text-slate-900">
              Session Feedback Summary
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Session data has been cleared from memory.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3.5 py-1.5 text-sm font-medium text-slate-800">
            <span>Final Trust:</span>
            <strong className="text-teal-800">{finalTrust} / 100</strong>
          </div>
        </div>

        <div className="p-6 space-y-6">
          <div className="rounded-xl bg-teal-50/70 border border-teal-200 p-4 space-y-1.5">
            <p className="text-sm text-teal-950 leading-relaxed">{feedback.overall_summary}</p>
            {history.length > 0 && (
              <p className="text-xs text-teal-800">
                Trust progression: <span className="font-mono">{history.join(' → ')}</span>
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {DIMENSIONS.map(({ key, title }) => {
              const card = feedback[key];
              if (!card) return null;
              return (
                <div
                  key={key}
                  className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col gap-3 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{title}</h3>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        RATING_STYLES[card.rating] || RATING_STYLES.Developing
                      }`}
                    >
                      {card.rating}
                    </span>
                  </div>

                  <div className="space-y-2 text-xs text-slate-700 leading-relaxed flex-1">
                    <div>
                      <span className="font-semibold text-slate-900 block">What worked</span>
                      <p>{card.what_worked}</p>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900 block">Next step</span>
                      <p>{card.next_step}</p>
                    </div>
                  </div>

                  <blockquote className="rounded-lg bg-slate-50 border-l-2 border-teal-600 px-3 py-2 text-xs italic text-slate-700">
                    “{card.evidence_quote}”
                  </blockquote>
                </div>
              );
            })}
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onStartNew}
            className="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 transition cursor-pointer"
          >
            Start New Session
          </button>
        </div>
      </div>
    </div>
  );
}
