import { useState } from 'react';

export default function VoiceControls({
  isRecording,
  isBusy,
  disabled,
  onToggleRecord,
  onSendText,
}) {
  const [draft, setDraft] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isBusy || disabled || isRecording) return;
    setDraft('');
    onSendText(trimmed);
  };

  const lockControls = isBusy || disabled;

  return (
    <div className="bg-white border-t border-slate-200 px-4 py-3 sm:px-6">
      <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <button
          type="button"
          onClick={onToggleRecord}
          disabled={lockControls}
          aria-pressed={isRecording}
          className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-offset-2 shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            isRecording
              ? 'bg-rose-600 text-white hover:bg-rose-700 focus:ring-rose-500 animate-pulse'
              : 'bg-teal-700 text-white hover:bg-teal-800 focus:ring-teal-600'
          }`}
        >
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              isRecording ? 'bg-white' : 'bg-teal-200'
            }`}
          />
          {isRecording ? 'Stop & Send' : 'Click to Speak'}
        </button>

        <form onSubmit={handleSubmit} className="flex-1 flex items-center gap-2">
          <input
            type="text"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            disabled={lockControls || isRecording}
            placeholder={
              isRecording
                ? 'Listening… click "Stop & Send" when finished'
                : 'Or type your response to Margaret...'
            }
            className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={lockControls || isRecording || !draft.trim()}
            className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isBusy ? 'Sending…' : 'Send'}
          </button>
        </form>
      </div>
    </div>
  );
}
