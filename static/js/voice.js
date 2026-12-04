/* ═══════════════════════════════════════════════════════════
   VOICE.JS — Voice Recording & Playback
   Uses MediaRecorder API (works on Chrome Android + Safari iOS)
═══════════════════════════════════════════════════════════ */

let mediaRecorder = null;
let audioChunks   = [];
let isRecording   = false;
let micStream     = null;

// ── Request microphone permission ─────────────────────────
async function requestMicPermission() {
  try {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    return true;
  } catch (err) {
    console.warn('Mic permission denied:', err);
    showToast('🎙️ Microphone permission needed for voice messages');
    return false;
  }
}

// ── Start Recording ───────────────────────────────────────
async function startRecording(event) {
  if (event) event.preventDefault();
  if (isRecording) return;

  // Request mic if not already granted
  if (!micStream) {
    const granted = await requestMicPermission();
    if (!granted) return;
  }

  try {
    // Determine best supported MIME type
    const mimeType = getSupportedMimeType();

    audioChunks = [];
    mediaRecorder = new MediaRecorder(micStream, mimeType ? { mimeType } : {});

    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        audioChunks.push(e.data);
      }
    };

    mediaRecorder.onstop = () => {
      const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
      sendVoiceMessage(blob);
    };

    mediaRecorder.start(100); // collect data every 100ms
    isRecording = true;

    // Update UI
    const micBtn = document.getElementById('mic-btn');
    const recIndicator = document.getElementById('recording-indicator');
    if (micBtn) micBtn.classList.add('recording');
    if (recIndicator) recIndicator.style.display = 'flex';

  } catch (err) {
    console.error('Recording error:', err);
    showToast('❌ Could not start recording');
  }
}

// ── Stop Recording ────────────────────────────────────────
function stopRecording(event) {
  if (event) event.preventDefault();
  if (!isRecording || !mediaRecorder) return;

  mediaRecorder.stop();
  isRecording = false;

  // Update UI
  const micBtn = document.getElementById('mic-btn');
  const recIndicator = document.getElementById('recording-indicator');
  if (micBtn) micBtn.classList.remove('recording');
  if (recIndicator) recIndicator.style.display = 'none';
}

// ── Convert blob to base64 and send ──────────────────────
function sendVoiceMessage(blob) {
  if (blob.size < 1000) return; // Too short, ignore

  const reader = new FileReader();
  reader.onloadend = () => {
    const base64 = reader.result; // data:audio/webm;base64,...
    if (window.socket && window.socket.connected) {
      window.socket.emit('voice_message', { audio_data: base64 });
    }
    // Also show own message in feed
    addVoiceBubble({
      sender_name: window.myName || 'You',
      sender_color: window.myColor || '#7c6fff',
      sender_emoji: window.myEmoji || '🎙️',
      audio_data: base64,
      is_self: true
    });
  };
  reader.readAsDataURL(blob);
}

// ── Add voice bubble to feed ──────────────────────────────
function addVoiceBubble(data) {
  const feed = document.getElementById('voice-feed');
  if (!feed) return;

  // Remove empty state
  const empty = feed.querySelector('.voice-feed-empty');
  if (empty) empty.remove();

  const bubble = document.createElement('div');
  bubble.className = 'voice-bubble';

  const audioId = 'audio-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5);

  bubble.innerHTML = `
    <div class="bubble-avatar" style="background:${data.sender_color}22">
      ${data.sender_emoji}
    </div>
    <div class="bubble-info">
      <div class="bubble-name" style="color:${data.sender_color}">
        ${escapeHtml(data.sender_name)}${data.is_self ? ' (You)' : ''}
      </div>
      <div style="font-size:0.75rem;color:var(--text2)">Voice message</div>
    </div>
    <button class="bubble-play-btn" onclick="playAudio('${audioId}')" id="btn-${audioId}">
      ▶
    </button>
    <audio id="${audioId}" src="${data.audio_data}" preload="auto" style="display:none"></audio>
  `;

  feed.appendChild(bubble);
  feed.scrollTop = feed.scrollHeight;

  // Auto-play incoming messages (not own)
  if (!data.is_self) {
    setTimeout(() => playAudio(audioId), 300);
  }
}

// ── Play audio ────────────────────────────────────────────
function playAudio(audioId) {
  const audio = document.getElementById(audioId);
  const btn   = document.getElementById('btn-' + audioId);
  if (!audio) return;

  if (!audio.paused) {
    audio.pause();
    audio.currentTime = 0;
    if (btn) btn.textContent = '▶';
    return;
  }

  // Stop all other playing audio
  document.querySelectorAll('audio').forEach(a => {
    if (a.id !== audioId && !a.paused) {
      a.pause();
      a.currentTime = 0;
      const b = document.getElementById('btn-' + a.id);
      if (b) b.textContent = '▶';
    }
  });

  audio.play().catch(err => console.warn('Audio play error:', err));
  if (btn) btn.textContent = '⏹';

  audio.onended = () => {
    if (btn) btn.textContent = '▶';
  };
}

// ── Get best supported MIME type ──────────────────────────
function getSupportedMimeType() {
  const types = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const type of types) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

// ── Clear voice feed ──────────────────────────────────────
function clearVoiceFeed() {
  const feed = document.getElementById('voice-feed');
  if (feed) {
    feed.innerHTML = `
      <div class="voice-feed-empty">
        <span>🎙️</span>
        <p>Hold the mic button to record a voice hint!</p>
      </div>
    `;
  }
}

// ── Escape HTML helper ────────────────────────────────────
function escapeHtml(str) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}