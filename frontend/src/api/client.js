const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(
  /\/+$/,
  ''
);

async function parseError(res) {
  try {
    const data = await res.json();
    if (typeof data?.detail === 'string') return data.detail;
  } catch {
    // ignore JSON parse failure
  }
  return `Request failed (HTTP ${res.status})`;
}

export async function checkHealth() {
  const res = await fetch(`${API_BASE_URL}/api/health`);
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function startSession() {
  const res = await fetch(`${API_BASE_URL}/api/session/start`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function submitTurn({ sessionId, text = '', audioBlob = null }) {
  const formData = new FormData();
  formData.append('session_id', sessionId);

  if (audioBlob) {
    const ext = audioBlob.type.includes('ogg') ? 'ogg' : 'webm';
    formData.append('audio', audioBlob, `turn.${ext}`);
  }
  if (text && text.trim()) {
    formData.append('text', text.trim());
  }

  const res = await fetch(`${API_BASE_URL}/api/session/turn`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function resumeSession(sessionId) {
  const res = await fetch(`${API_BASE_URL}/api/session/resume`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id: sessionId }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function endSession(sessionId) {
  const res = await fetch(`${API_BASE_URL}/api/session/end`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id: sessionId }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}
