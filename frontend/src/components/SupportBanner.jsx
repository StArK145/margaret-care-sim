export default function SupportBanner({
  message,
  distressSource,
  distressReason,
  isBusy,
  onResume,
  onEnd,
}) {
  return (
    <div className="bg-amber-50 border-y border-amber-300 px-4 py-4 sm:px-6">
      <div className="max-w-4xl mx-auto flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-950">
              Simulation Paused — Support Check-In
            </span>
            {distressSource && (
              <span className="text-[11px] font-medium text-amber-800 uppercase tracking-wide">
                Safety gate: {distressSource}
              </span>
            )}
          </div>

          <p className="text-sm text-amber-950 leading-relaxed max-w-2xl">
            {message}
          </p>

          <div className="mt-2 inline-flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-amber-200 bg-white/80 px-3 py-2 text-xs text-slate-700">
            <span className="font-semibold text-slate-900">Trainer Contact (Demo Card):</span>
            <span>Clinical Supervisor Office · Room 204</span>
            <span>ext. 0000 · support@demo-care-sim.example</span>
          </div>

          {distressReason && (
            <p className="text-[11px] text-amber-800/80">{distressReason}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onResume}
            disabled={isBusy}
            className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 transition cursor-pointer disabled:opacity-50"
          >
            Resume Simulation
          </button>
          <button
            type="button"
            onClick={onEnd}
            disabled={isBusy}
            className="rounded-lg border border-amber-400 bg-white px-4 py-2 text-sm font-semibold text-amber-950 hover:bg-amber-100 transition cursor-pointer disabled:opacity-50"
          >
            End &amp; Get Feedback
          </button>
        </div>
      </div>
    </div>
  );
}
