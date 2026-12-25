import { useEffect, useState } from 'react';
import {
  checkHealth,
  endSession,
  resumeSession,
  startSession,
  submitTurn,
} from './api/client.js';
import FeedbackModal from './components/FeedbackModal.jsx';
import SupportBanner from './components/SupportBanner.jsx';
import TrainerDrawer from './components/TrainerDrawer.jsx';
import TranscriptPane from './components/TranscriptPane.jsx';
import VoiceControls from './components/VoiceControls.jsx';
import { useAudioPlayer } from './hooks/useAudioPlayer.js';
import { useRecorder } from './hooks/useRecorder.js';

let msgCounter = 0;
const nextId = () => `msg-${++msgCounter}`;

export default function App() {
  const [backendStatus, setBackendStatus] = useState('checking');
  const [sessionId, setSessionId] = useState(null);
  const [mode, setMode] = useState('in_character');
  const [trustScore, setTrustScore] = useState(40);
  const [trustHistory, setTrustHistory] = useState([40]);
  const [mood, setMood] = useState('guarded');
  const [lastTone, setLastTone] = useState(null);
  const [memoryAnchors, setMemoryAnchors] = useState([]);
  const [modelUsed, setModelUsed] = useState(null);
  const [messages, setMessages] = useState([]);
  const [pauseInfo, setPauseInfo] = useState(null);
  const [feedbackData, setFeedbackData] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState(null);

  const audio = useAudioPlayer();
  const recorder = useRecorder();

  useEffect(() => {
    let active = true;
    checkHealth()
      .then((data) => {
        if (active) {
          setBackendStatus(data?.status === 'ok' ? 'connected' : 'offline');
        }
      })
      .catch(() => {
        if (active) setBackendStatus('offline');
      });
    return () => {
      active = false;
    };
  }, []);

  const resetLocalState = () => {
    audio.stop();
    setSessionId(null);
    setMode('in_character');
    setTrustScore(40);
    setTrustHistory([40]);
    setMood('guarded');
    setLastTone(null);
    setMemoryAnchors([]);
    setModelUsed(null);
    setMessages([]);
    setPauseInfo(null);
    setFeedbackData(null);
    setError(null);
    recorder.clearRecorderError();
  };

  const handleStart = async () => {
    setError(null);
    setIsBusy(true);
    audio.stop();
    try {
      const data = await startSession();
      setSessionId(data.session_id);
      setMode(data.mode);
      setTrustScore(data.trust_score);
      setTrustHistory([data.trust_score]);
      setMood(data.margaret_mood);
      setLastTone(null);
      setMemoryAnchors(data.memory_anchors || []);
      setModelUsed(null);
      setPauseInfo(null);
      setFeedbackData(null);

      const openingMsg = {
        id: nextId(),
        role: 'margaret',
        text: data.spoken_reply,
        audioBase64: data.audio_base64,
        audioMime: data.audio_mime || 'audio/mpeg',
        voiceProfile: data.voice_profile,
        mood: data.margaret_mood,
        trustDelta: 0,
      };
      setMessages([openingMsg]);
      audio.play({
        id: openingMsg.id,
        text: openingMsg.text,
        audioBase64: openingMsg.audioBase64,
        audioMime: openingMsg.audioMime,
        voiceProfile: openingMsg.voiceProfile,
      });
    } catch (err) {
      setError(err.message || 'Could not start the simulation.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSendTurn = async ({ text = '', audioBlob = null }) => {
    if (!sessionId) return;
    setError(null);
    setIsBusy(true);
    audio.stop();

    try {
      const data = await submitTurn({ sessionId, text, audioBlob });

      const studentMsg = {
        id: nextId(),
        role: 'student',
        text: data.student_transcript,
        tone: data.student_tone,
      };

      const isPause = data.mode === 'support_pause';
      const replyMsg = {
        id: nextId(),
        role: isPause ? 'facilitator' : 'margaret',
        text: data.spoken_reply,
        audioBase64: data.audio_base64,
        audioMime: data.audio_mime || 'audio/mpeg',
        voiceProfile: data.voice_profile,
        mood: isPause ? null : data.margaret_mood,
        trustDelta: isPause ? 0 : data.trust_delta,
      };

      setMessages((prev) => [...prev, studentMsg, replyMsg]);
      setMode(data.mode);
      setTrustScore(data.trust_score);
      setMood(data.margaret_mood);
      setMemoryAnchors(data.memory_anchors || []);
      setModelUsed(data.model_used || null);

      if (!isPause) {
        setLastTone(data.student_tone);
        setTrustHistory((prev) => [...prev, data.trust_score]);
        setPauseInfo(null);
      } else {
        setPauseInfo({
          message: data.spoken_reply,
          distressSource: data.distress_source,
          distressReason: data.distress_reason,
        });
      }

      audio.play({
        id: replyMsg.id,
        text: replyMsg.text,
        audioBase64: replyMsg.audioBase64,
        audioMime: replyMsg.audioMime,
        voiceProfile: replyMsg.voiceProfile,
      });
    } catch (err) {
      setError(err.message || 'Turn failed. Please try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleToggleRecord = async () => {
    if (recorder.isRecording) {
      const blob = await recorder.stopRecording();
      if (blob && blob.size > 0) {
        await handleSendTurn({ audioBlob: blob });
      }
    } else {
      audio.stop();
      await recorder.startRecording();
    }
  };

  const handleResume = async () => {
    if (!sessionId) return;
    setError(null);
    setIsBusy(true);
    try {
      const data = await resumeSession(sessionId);
      setMode(data.mode);
      setPauseInfo(null);
    } catch (err) {
      setError(err.message || 'Could not resume the session.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleEnd = async () => {
    if (!sessionId) return;
    setError(null);
    setIsBusy(true);
    audio.stop();
    try {
      const data = await endSession(sessionId);
      setFeedbackData(data);
      setMode('ended');
      setPauseInfo(null);
    } catch (err) {
      setError(err.message || 'Could not end the session.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleReplay = (msg) => {
    audio.play({
      id: msg.id,
      text: msg.text,
      audioBase64: msg.audioBase64,
      audioMime: msg.audioMime,
      voiceProfile: msg.voiceProfile,
    });
  };

  const activeError = error || recorder.recorderError;

  return (
    <div className="h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200 px-4 py-3 sm:px-6 shrink-0">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-lg bg-teal-700 text-white flex items-center justify-center font-bold text-sm shrink-0">
              MC
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                Margaret Care Sim
              </h1>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    backendStatus === 'connected'
                      ? 'bg-emerald-500'
                      : backendStatus === 'offline'
                        ? 'bg-rose-500'
                        : 'bg-slate-400'
                  }`}
                />
                <span>
                  {backendStatus === 'connected'
                    ? 'Backend Connected'
                    : backendStatus === 'offline'
                      ? 'Backend Offline'
                      : 'Checking backend...'}
                </span>
                <span className="hidden sm:inline text-slate-300">·</span>
                <span className="hidden sm:inline">Zero-PII Ephemeral Session</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {sessionId && mode !== 'ended' && (
              <>
                <button
                  type="button"
                  onClick={() => setDrawerOpen((prev) => !prev)}
                  className={`rounded-lg border px-3 py-1.5 text-xs sm:text-sm font-medium transition cursor-pointer ${
                    drawerOpen
                      ? 'bg-teal-50 border-teal-300 text-teal-800'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Trainer View
                </button>
                <button
                  type="button"
                  onClick={handleEnd}
                  disabled={isBusy || recorder.isRecording}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs sm:text-sm font-medium text-white hover:bg-slate-800 transition cursor-pointer disabled:opacity-50"
                >
                  End &amp; Feedback
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {activeError && (
        <div className="bg-rose-50 border-b border-rose-200 px-4 py-2.5 sm:px-6 text-sm text-rose-800 flex items-center justify-between gap-3">
          <span>{activeError}</span>
          <button
            type="button"
            onClick={() => {
              setError(null);
              recorder.clearRecorderError();
            }}
            className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {!sessionId ? (
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-xl w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-8 space-y-6 text-center">
            <div className="space-y-2">
              <span className="inline-flex items-center rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-semibold text-teal-800">
                Voice Care Simulation Prototype
              </span>
              <h2 className="text-2xl font-bold text-slate-900">
                Meet Margaret
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Margaret is a fictional 82-year-old aged-care resident with mild memory loss.
                She feels a bit chilly in her armchair and believes she already washed this morning.
                Practice encouraging her toward a shower with warmth, patience, and clear consent.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left text-xs text-slate-600">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <strong className="text-slate-900 block mb-0.5">Voice or Text</strong>
                Click to speak with Margaret, or type your response anytime.
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <strong className="text-slate-900 block mb-0.5">Safety First</strong>
                If you feel overwhelmed, the simulation pauses with facilitator support.
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <strong className="text-slate-900 block mb-0.5">Private by Design</strong>
                Audio and transcripts live only in memory and are cleared on exit.
              </div>
            </div>

            <button
              type="button"
              onClick={handleStart}
              disabled={isBusy || backendStatus === 'offline'}
              className="w-full sm:w-auto rounded-full bg-teal-700 px-8 py-3 text-sm font-semibold text-white hover:bg-teal-800 transition shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isBusy ? 'Starting Simulation…' : 'Begin Simulation'}
            </button>

            {backendStatus === 'offline' && (
              <p className="text-xs text-rose-700">
                Start the FastAPI backend on port 8000 to begin.
              </p>
            )}
          </div>
        </main>
      ) : (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <div className="flex-1 flex flex-col min-w-0">
            <TranscriptPane
              messages={messages}
              playingId={audio.playingId}
              onReplay={handleReplay}
              onStopAudio={audio.stop}
              isBusy={isBusy}
            />

            {mode === 'support_pause' && pauseInfo && (
              <SupportBanner
                message={pauseInfo.message}
                distressSource={pauseInfo.distressSource}
                distressReason={pauseInfo.distressReason}
                isBusy={isBusy}
                onResume={handleResume}
                onEnd={handleEnd}
              />
            )}

            <VoiceControls
              isRecording={recorder.isRecording}
              isBusy={isBusy}
              disabled={mode === 'support_pause' || mode === 'ended'}
              onToggleRecord={handleToggleRecord}
              onSendText={(text) => handleSendTurn({ text })}
            />
          </div>

          <TrainerDrawer
            isOpen={drawerOpen}
            onClose={() => setDrawerOpen(false)}
            mode={mode}
            trustScore={trustScore}
            trustHistory={trustHistory}
            mood={mood}
            lastTone={lastTone}
            memoryAnchors={memoryAnchors}
            modelUsed={modelUsed}
            usedFallbackTts={audio.usedFallback}
          />
        </div>
      )}

      <FeedbackModal
        data={feedbackData}
        onStartNew={resetLocalState}
      />
    </div>
  );
}
