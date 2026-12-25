import { useCallback, useEffect, useRef, useState } from 'react';

function pickBrowserVoice(isFacilitator) {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const preferredLang = isFacilitator ? 'en-US' : 'en-GB';
  return (
    voices.find((v) => v.lang === preferredLang && /female|sonia|libby|ava|samantha/i.test(v.name)) ||
    voices.find((v) => v.lang.startsWith(preferredLang)) ||
    voices.find((v) => v.lang.startsWith('en')) ||
    null
  );
}

export function useAudioPlayer() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [playingId, setPlayingId] = useState(null);
  const [usedFallback, setUsedFallback] = useState(false);
  const audioRef = useRef(null);

  const stop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
    setPlayingId(null);
  }, []);

  useEffect(() => stop, [stop]);

  const speakFallback = useCallback(
    (text, voiceProfile, id) => {
      if (typeof window === 'undefined' || !window.speechSynthesis || !text) {
        setIsPlaying(false);
        setPlayingId(null);
        return;
      }

      setUsedFallback(true);
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      const isFacilitator = voiceProfile === 'facilitator';
      const voice = pickBrowserVoice(isFacilitator);
      if (voice) utterance.voice = voice;

      utterance.rate = isFacilitator ? 1.0 : voiceProfile === 'margaret_calm' ? 0.88 : 0.94;
      utterance.pitch = isFacilitator ? 1.0 : 0.94;

      utterance.onstart = () => {
        setIsPlaying(true);
        setPlayingId(id);
      };
      utterance.onend = () => {
        setIsPlaying(false);
        setPlayingId(null);
      };
      utterance.onerror = () => {
        setIsPlaying(false);
        setPlayingId(null);
      };

      window.speechSynthesis.speak(utterance);
    },
    []
  );

  const play = useCallback(
    ({ id = null, text = '', audioBase64 = null, audioMime = 'audio/mpeg', voiceProfile = 'margaret_guarded' }) => {
      stop();

      if (!audioBase64) {
        speakFallback(text, voiceProfile, id);
        return;
      }

      try {
        setUsedFallback(false);
        const audio = new Audio(`data:${audioMime};base64,${audioBase64}`);
        audioRef.current = audio;

        audio.onplay = () => {
          setIsPlaying(true);
          setPlayingId(id);
        };
        audio.onended = () => {
          setIsPlaying(false);
          setPlayingId(null);
          audioRef.current = null;
        };
        audio.onerror = () => {
          audioRef.current = null;
          speakFallback(text, voiceProfile, id);
        };

        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            audioRef.current = null;
            speakFallback(text, voiceProfile, id);
          });
        }
      } catch {
        speakFallback(text, voiceProfile, id);
      }
    },
    [speakFallback, stop]
  );

  return {
    isPlaying,
    playingId,
    usedFallback,
    play,
    stop,
  };
}
