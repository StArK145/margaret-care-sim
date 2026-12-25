const MOOD_STYLES = {
  calm: 'bg-sky-50 text-sky-700 border-sky-200',
  receptive: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  guarded: 'bg-amber-50 text-amber-800 border-amber-200',
  defensive: 'bg-rose-50 text-rose-700 border-rose-200',
};

const TONE_STYLES = {
  patient_and_respectful: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  rushed_or_forceful: 'bg-rose-50 text-rose-700 border-rose-200',
};

function formatTone(tone) {
  if (!tone) return 'None yet';
  return tone.replaceAll('_', ' ');
}

export default function TrainerDrawer({
  isOpen,
  onClose,
  mode,
  trustScore,
  trustHistory,
  mood,
  lastTone,
  memoryAnchors,
  modelUsed,
  usedFallbackTts,
}) {
  if (!isOpen) return null;

  const barColor =
    trustScore >= 65
      ? 'bg-emerald-500'
      : trustScore >= 40
        ? 'bg-amber-500'
        : 'bg-rose-500';

  return (
    <aside className="w-full lg:w-80 shrink-0 bg-white border-l border-slate-200 flex flex-col overflow-y-auto">
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Trainer Debug View</h2>
          <p className="text-[11px] text-slate-500">Live in-memory simulation state</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-xs font-medium text-slate-500 hover:text-slate-800 px-2 py-1 rounded hover:bg-slate-100 cursor-pointer"
        >
          Close
        </button>
      </div>

      <div className="p-4 space-y-5 text-sm">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Trust Score
            </span>
            <span className="text-base font-bold text-slate-900">{trustScore} / 100</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${barColor}`}
              style={{ width: `${Math.max(0, Math.min(100, trustScore))}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>0 (Guarded)</span>
            <span>65+ (Open to bath)</span>
            <span>100</span>
          </div>
          {trustHistory.length > 1 && (
            <p className="text-[11px] text-slate-500 pt-1">
              Trail: <span className="font-mono text-slate-700">{trustHistory.join(' → ')}</span>
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 block">
              Margaret Mood
            </span>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
                MOOD_STYLES[mood] || MOOD_STYLES.guarded
              }`}
            >
              {mood}
            </span>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 block">
              Mode
            </span>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                mode === 'support_pause'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-teal-50 text-teal-800 border-teal-200'
              }`}
            >
              {mode}
            </span>
          </div>
        </div>

        <div className="space-y-1">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 block">
            Last Student Tone
          </span>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
              TONE_STYLES[lastTone] || 'bg-slate-50 text-slate-500 border-slate-200'
            }`}
          >
            {formatTone(lastTone)}
          </span>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Memory Anchors
            </span>
            <span className="text-[11px] text-slate-400">{memoryAnchors.length} / 8</span>
          </div>
          {memoryAnchors.length === 0 ? (
            <p className="text-xs text-slate-400 italic">
              No memory anchors recorded yet.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {memoryAnchors.map((anchor, index) => (
                <li
                  key={`${index}-${anchor}`}
                  className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-2 text-xs text-slate-700 leading-relaxed"
                >
                  {anchor}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 space-y-1 text-[11px] text-slate-500">
          <div className="flex justify-between">
            <span>Last LLM model</span>
            <span className="font-mono text-slate-700">{modelUsed || '—'}</span>
          </div>
          <div className="flex justify-between">
            <span>TTS source</span>
            <span className="text-slate-700">
              {usedFallbackTts ? 'Browser fallback' : 'Edge TTS (in-memory)'}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
