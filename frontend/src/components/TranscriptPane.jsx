import { useEffect, useRef } from 'react';

const TONE_LABELS = {
  rushed_or_forceful: {
    label: 'Rushed / Forceful',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  neutral: {
    label: 'Neutral',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  patient_and_respectful: {
    label: 'Patient / Respectful',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
};

export default function TranscriptPane({
  messages,
  playingId,
  onReplay,
  onStopAudio,
  isBusy,
}) {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isBusy]);

  return (
    <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-4">
        {messages.map((msg) => {
          const isStudent = msg.role === 'student';
          const isFacilitator = msg.role === 'facilitator';
          const isCurrentlyPlaying = playingId === msg.id;
          const toneMeta = msg.tone ? TONE_LABELS[msg.tone] : null;

          return (
            <div
              key={msg.id}
              className={`flex ${isStudent ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 shadow-xs border ${
                  isStudent
                    ? 'bg-teal-700 text-white border-teal-700 rounded-br-sm'
                    : isFacilitator
                      ? 'bg-amber-50 text-amber-950 border-amber-300 rounded-bl-sm'
                      : 'bg-white text-slate-800 border-slate-200 rounded-bl-sm'
                }`}
              >
                <div className="flex items-center justify-between gap-3 mb-1">
                  <span
                    className={`text-xs font-semibold uppercase tracking-wide ${
                      isStudent
                        ? 'text-teal-100'
                        : isFacilitator
                          ? 'text-amber-800'
                          : 'text-slate-500'
                    }`}
                  >
                    {isStudent ? 'You (Student)' : isFacilitator ? 'Facilitator (Out of Character)' : 'Margaret'}
                  </span>

                  {!isStudent && (
                    <button
                      type="button"
                      onClick={() => (isCurrentlyPlaying ? onStopAudio() : onReplay(msg))}
                      className={`text-xs font-medium px-2 py-0.5 rounded-full border transition cursor-pointer ${
                        isFacilitator
                          ? 'border-amber-300 text-amber-900 hover:bg-amber-100'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {isCurrentlyPlaying ? 'Stop' : 'Replay'}
                    </button>
                  )}
                </div>

                <p className="text-sm sm:text-[15px] leading-relaxed">{msg.text}</p>

                {toneMeta && (
                  <div className="mt-2 flex items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-medium text-teal-50">
                      Detected tone: {toneMeta.label}
                    </span>
                  </div>
                )}

                {!isStudent && !isFacilitator && msg.mood && (
                  <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-500">
                    <span>Mood: <strong className="font-medium capitalize text-slate-700">{msg.mood}</strong></span>
                    {typeof msg.trustDelta === 'number' && msg.trustDelta !== 0 && (
                      <span
                        className={`font-medium ${
                          msg.trustDelta > 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        ({msg.trustDelta > 0 ? `+${msg.trustDelta}` : msg.trustDelta} trust)
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {isBusy && (
          <div className="flex justify-start">
            <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-sm px-4 py-3 text-sm text-slate-500 shadow-xs">
              Thinking…
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}
