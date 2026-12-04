/* ═══════════════════════════════════════════════════════════
   APP.JS — Main Game Logic, UI, Animations & Sound Effects
═══════════════════════════════════════════════════════════ */

// ── Global State ──────────────────────────────────────────
window.myRoomCode       = null;
window.mySid            = null;
window.myName           = null;
window.myColor          = null;
window.myEmoji          = null;
window.isHost           = false;
window.isOrganiser      = false;
window.organiserSid     = null;
window.organiserName    = null;
window.currentWord      = null;
window.currentRound     = 0;
window.totalRounds      = 0;
window.myVote           = null;
window.votingClosed     = false;
window.votingPlayers    = [];
window.wePickablePlayers = [];   // players organiser can pick as imposter
window.weSelectedSid    = null;  // imposter chosen by organiser

// ── Audio Context for sound effects ──────────────────────
let audioCtx = null;

function getAudioCtx() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return audioCtx;
}

function playSound(type) {
  try {
    const ctx = getAudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;

    switch (type) {
      case 'round_start':
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.15);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
        osc.start(now); osc.stop(now + 0.4);
        break;

      case 'word_reveal':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523, now);
        osc.frequency.setValueAtTime(659, now + 0.1);
        osc.frequency.setValueAtTime(784, now + 0.2);
        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
        osc.start(now); osc.stop(now + 0.5);
        break;

      case 'tick':
        osc.type = 'square';
        osc.frequency.setValueAtTime(800, now);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.start(now); osc.stop(now + 0.08);
        break;

      case 'countdown_start':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.exponentialRampToValueAtTime(600, now + 0.3);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
        osc.start(now); osc.stop(now + 0.4);
        break;

      case 'voting_start':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660, now);
        osc.frequency.setValueAtTime(880, now + 0.12);
        osc.frequency.setValueAtTime(1100, now + 0.24);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
        osc.start(now); osc.stop(now + 0.5);
        break;

      case 'vote_cast':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1000, now);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.start(now); osc.stop(now + 0.15);
        break;

      case 'results':
        // Dramatic reveal sound
        osc.type = 'sine';
        osc.frequency.setValueAtTime(200, now);
        osc.frequency.exponentialRampToValueAtTime(800, now + 0.6);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
        osc.start(now); osc.stop(now + 0.8);
        break;

      case 'game_over':
        // Victory fanfare
        const notes = [523, 659, 784, 1047];
        notes.forEach((freq, i) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.connect(g); g.connect(ctx.destination);
          o.type = 'sine';
          o.frequency.setValueAtTime(freq, now + i * 0.12);
          g.gain.setValueAtTime(0.25, now + i * 0.12);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.3);
          o.start(now + i * 0.12);
          o.stop(now + i * 0.12 + 0.3);
        });
        return;

      default:
        return;
    }
  } catch (e) {
    // Audio not supported or blocked — silent fail
  }
}

// ── Screen Navigation ─────────────────────────────────────
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => {
    if (s.id === id) {
      s.classList.remove('slide-out');
      s.classList.add('active');
    } else {
      s.classList.remove('active');
      s.classList.add('slide-out');
      setTimeout(() => s.classList.remove('slide-out'), 400);
    }
  });
}

// ── Toast Notification ────────────────────────────────────
let toastTimer = null;
function showToast(msg, duration = 2500) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.style.display = 'block';
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => { toast.style.display = 'none'; }, 300);
  }, duration);
}

// ── Error Display ─────────────────────────────────────────
function showError(msg) {
  // Try to find the active screen's error element
  const activeScreen = document.querySelector('.screen.active');
  if (!activeScreen) return;

  const errEl = activeScreen.querySelector('.error-msg');
  if (errEl) {
    errEl.textContent = msg;
    errEl.style.display = 'block';
    setTimeout(() => { errEl.style.display = 'none'; }, 4000);
  } else {
    showToast('❌ ' + msg, 3000);
  }
}

// ── Tab Switching (Home) ──────────────────────────────────
function switchTab(tab) {
  document.getElementById('panel-create').style.display = tab === 'create' ? 'block' : 'none';
  document.getElementById('panel-join').style.display   = tab === 'join'   ? 'block' : 'none';
  document.getElementById('tab-create').classList.toggle('active', tab === 'create');
  document.getElementById('tab-join').classList.toggle('active', tab === 'join');
  document.getElementById('home-error').style.display = 'none';
}

// ── Create Room ───────────────────────────────────────────
function createRoom() {
  const name = document.getElementById('player-name').value.trim();
  if (!name) {
    document.getElementById('home-error').textContent = 'Please enter your name first!';
    document.getElementById('home-error').style.display = 'block';
    return;
  }
  socket.emit('create_room', { name });
}

// ── Join Room ─────────────────────────────────────────────
function joinRoom() {
  const name = document.getElementById('player-name').value.trim();
  const code = document.getElementById('room-code-input').value.trim().toUpperCase();
  if (!name) {
    document.getElementById('home-error').textContent = 'Please enter your name first!';
    document.getElementById('home-error').style.display = 'block';
    return;
  }
  if (!code || code.length !== 4) {
    document.getElementById('home-error').textContent = 'Enter a valid 4-letter room code!';
    document.getElementById('home-error').style.display = 'block';
    return;
  }
  socket.emit('join_room_game', { name, code });
}

// ── Copy Room Code ────────────────────────────────────────
function copyRoomCode() {
  const code = window.myRoomCode;
  if (!code) return;
  if (navigator.clipboard) {
    navigator.clipboard.writeText(code).then(() => showToast('📋 Room code copied!'));
  } else {
    showToast('Room code: ' + code);
  }
}

// ── Show Lobby ────────────────────────────────────────────
function showLobby(code, players, isHostPlayer) {
  document.getElementById('lobby-code').textContent = code;
  updateLobbyPlayers(players);

  if (isHostPlayer) {
    document.getElementById('lobby-host-controls').style.display = 'block';
    document.getElementById('lobby-waiting-msg').style.display = 'none';
  } else {
    document.getElementById('lobby-host-controls').style.display = 'none';
    document.getElementById('lobby-waiting-msg').style.display = 'flex';
  }

  showScreen('screen-lobby');
}

// ── Update Lobby Players ──────────────────────────────────
function updateLobbyPlayers(players) {
  const grid = document.getElementById('lobby-players');
  const countEl = document.getElementById('player-count');
  if (!grid) return;

  countEl.textContent = players.length;

  grid.innerHTML = players.map(p => `
    <div class="player-card">
      <div class="player-avatar" style="background:${p.color}22;border:2px solid ${p.color}">
        ${p.emoji}
      </div>
      <div class="player-info">
        <div class="player-name">${escapeHtml(p.name)}${p.sid === window.mySid ? ' <span style="color:var(--primary);font-size:0.75rem">(You)</span>' : ''}</div>
        <div class="player-tag">${p.is_host ? '👑 Host' : '🎮 Player'}</div>
      </div>
      <div class="player-score-badge">${p.score} pts</div>
    </div>
  `).join('');

  // Update start button state
  const startBtn = document.getElementById('start-btn');
  if (startBtn) {
    startBtn.disabled = players.length < 3;
    startBtn.textContent = players.length < 3
      ? `🚀 Need ${3 - players.length} more player${3 - players.length !== 1 ? 's' : ''}`
      : '🚀 Start Game';
  }

  // Update host controls visibility based on current host status
  const me = players.find(p => p.sid === window.mySid);
  if (me) {
    window.isHost = me.is_host;
    document.getElementById('lobby-host-controls').style.display = me.is_host ? 'block' : 'none';
    document.getElementById('lobby-waiting-msg').style.display   = me.is_host ? 'none' : 'flex';
  }
}

// ── Start Game ────────────────────────────────────────────
function startGame() {
  socket.emit('start_game', {});
}

// ── Show Word Entry (Organiser) — Step 1: Pick Imposter ──
function showWordEntry(round, total, pickablePlayers) {
  document.getElementById('we-round').textContent = round;
  document.getElementById('we-total').textContent = total;

  // Reset state
  window.weSelectedSid     = null;
  window.wePickablePlayers = pickablePlayers || [];

  // Reset step visibility
  document.getElementById('we-step1').style.display = 'block';
  document.getElementById('we-step2').style.display = 'none';
  document.getElementById('we-step1-error').style.display = 'none';
  document.getElementById('word-error').style.display = 'none';

  // Build player picker grid (exclude organiser — server already filtered)
  const grid = document.getElementById('we-player-list');
  grid.innerHTML = pickablePlayers.map(p => `
    <div class="we-pick-card" id="we-pick-${p.sid}" onclick="weSelectPlayer('${p.sid}')">
      <div class="we-pick-avatar" style="background:${p.color}22;border:2px solid ${p.color}">
        ${p.emoji}
      </div>
      <div class="we-pick-name" style="color:${p.color}">${escapeHtml(p.name)}</div>
    </div>
  `).join('');

  showScreen('screen-word-entry');
}

// ── Organiser selects a player as imposter ────────────────
function weSelectPlayer(sid) {
  window.weSelectedSid = sid;

  // Highlight selected, deselect others
  document.querySelectorAll('.we-pick-card').forEach(card => {
    card.classList.remove('we-selected');
  });
  const card = document.getElementById('we-pick-' + sid);
  if (card) card.classList.add('we-selected');

  document.getElementById('we-step1-error').style.display = 'none';
}

// ── Step 1 → Step 2 ───────────────────────────────────────
function weStep1Next() {
  if (!window.weSelectedSid) {
    const err = document.getElementById('we-step1-error');
    err.textContent = 'Please tap a player to select the imposter!';
    err.style.display = 'block';
    return;
  }

  // Show selected imposter banner in step 2
  const player = window.wePickablePlayers.find(p => p.sid === window.weSelectedSid);
  const banner = document.getElementById('we-selected-banner');
  if (player && banner) {
    banner.innerHTML = `
      <span class="sib-label">Imposter:</span>
      <span class="sib-avatar" style="background:${player.color}22;border:2px solid ${player.color}">${player.emoji}</span>
      <span class="sib-name" style="color:${player.color}">${escapeHtml(player.name)}</span>
      <span class="sib-secret">🤫 Only you know!</span>
    `;
  }

  // Clear word inputs
  document.getElementById('imposter-word-input').value = '';
  document.getElementById('real-word-input').value = '';
  document.getElementById('word-error').style.display = 'none';

  document.getElementById('we-step1').style.display = 'none';
  document.getElementById('we-step2').style.display = 'block';

  // Focus imposter word input
  setTimeout(() => {
    const input = document.getElementById('imposter-word-input');
    if (input) input.focus();
  }, 200);
}

// ── Step 2 → back to Step 1 ───────────────────────────────
function weGoBack() {
  document.getElementById('we-step2').style.display = 'none';
  document.getElementById('we-step1').style.display = 'block';
}

// ── Submit Words (Organiser) ──────────────────────────────
function submitWords() {
  const imposterWord = document.getElementById('imposter-word-input').value.trim();
  const realWord     = document.getElementById('real-word-input').value.trim();
  const errEl        = document.getElementById('word-error');

  if (!window.weSelectedSid) {
    errEl.textContent = 'No imposter selected — go back and pick one!';
    errEl.style.display = 'block';
    return;
  }
  if (!imposterWord) {
    errEl.textContent = 'Enter the word for the imposter!';
    errEl.style.display = 'block';
    return;
  }
  if (!realWord) {
    errEl.textContent = 'Enter the word for everyone else!';
    errEl.style.display = 'block';
    return;
  }

  errEl.style.display = 'none';
  socket.emit('submit_words', {
    imposter_sid:  window.weSelectedSid,
    imposter_word: imposterWord,
    real_word:     realWord
  });
}

// ── Show Waiting for Word ─────────────────────────────────
function showWaitingForWord(round, total, organiserName) {
  document.getElementById('ww-round').textContent = round;
  document.getElementById('ww-total').textContent = total;
  document.getElementById('ww-organiser-name').textContent = organiserName;
  showScreen('screen-waiting-word');
}

// ── Show Discussion ───────────────────────────────────────
function showDiscussion(word, organiserName, organiserSid, imposterWord) {
  document.getElementById('disc-round').textContent = window.currentRound;
  document.getElementById('disc-total').textContent = window.totalRounds;
  document.getElementById('disc-word').textContent  = word;

  const isOrg = (window.mySid === organiserSid);

  // Show end discussion button only for organiser
  const endWrap = document.getElementById('end-discussion-wrap');
  if (endWrap) endWrap.style.display = isOrg ? 'block' : 'none';

  // Show organiser info bar (both words) only to organiser
  const orgInfo = document.getElementById('disc-organiser-info');
  if (orgInfo) {
    if (isOrg && imposterWord) {
      document.getElementById('doi-real-word').textContent     = word;
      document.getElementById('doi-imposter-word').textContent = imposterWord;
      orgInfo.style.display = 'flex';
    } else {
      orgInfo.style.display = 'none';
    }
  }

  showScreen('screen-discussion');
}

// ── End Discussion (Organiser) ────────────────────────────
function endDiscussion() {
  socket.emit('end_discussion', {});
}

// ── Show Countdown ────────────────────────────────────────
function showCountdown() {
  document.getElementById('countdown-num').textContent = '3';
  showScreen('screen-countdown');
}

// ── Update Countdown ──────────────────────────────────────
function updateCountdown(count) {
  const el = document.getElementById('countdown-num');
  if (!el) return;

  // Re-trigger animation
  el.style.animation = 'none';
  el.offsetHeight; // reflow
  el.style.animation = 'count-pop 0.4s cubic-bezier(0.34,1.56,0.64,1)';
  el.textContent = count;

  if (count === 1) {
    el.style.color = 'var(--danger)';
  }
}

// ── Show Voting ───────────────────────────────────────────
function showVoting(players, organiserSid, duration) {
  window.myVote = null;
  window.votingClosed = false;

  const grid = document.getElementById('voting-players');
  const isOrg = (window.mySid === organiserSid);

  // Reset timer
  const fill = document.getElementById('vote-timer-fill');
  const num  = document.getElementById('vote-timer-num');
  if (fill) { fill.style.width = '100%'; fill.classList.remove('urgent'); }
  if (num)  { num.textContent = duration; num.style.color = 'var(--accent)'; }

  updateVotesProgress(0, players.filter(p => p.sid !== organiserSid).length);

  if (isOrg) {
    grid.innerHTML = '';
    document.getElementById('voted-msg').style.display = 'none';
    document.getElementById('organiser-voting-msg').style.display = 'flex';
  } else {
    document.getElementById('organiser-voting-msg').style.display = 'none';
    document.getElementById('voted-msg').style.display = 'none';

    // Show ALL players as vote targets (including self — self-voting allowed)
    grid.innerHTML = players.map(p => `
      <div class="vote-card" id="vote-card-${p.sid}" onclick="castVote('${p.sid}')">
        <div class="vote-card-emoji" style="background:${p.color}22;border:2px solid ${p.color}">
          ${p.emoji}
        </div>
        <div class="vote-card-name" style="color:${p.color}">${escapeHtml(p.name)}</div>
        ${p.sid === window.mySid ? '<div style="font-size:0.7rem;color:var(--text2)">(You)</div>' : ''}
      </div>
    `).join('');
  }

  showScreen('screen-voting');
}

// ── Cast Vote ─────────────────────────────────────────────
function castVote(votedForSid) {
  if (window.myVote || window.votingClosed) return;
  if (window.mySid === window.organiserSid) return;

  window.myVote = votedForSid;

  // Highlight selected card
  document.querySelectorAll('.vote-card').forEach(card => {
    card.classList.add('disabled');
  });
  const selected = document.getElementById('vote-card-' + votedForSid);
  if (selected) {
    selected.classList.remove('disabled');
    selected.classList.add('selected');
  }

  // Show confirmation
  document.getElementById('voted-msg').style.display = 'flex';

  // Send vote
  socket.emit('submit_vote', { voted_for_sid: votedForSid });
  playSound('vote_cast');
}

// ── Update Vote Timer ─────────────────────────────────────
function updateVoteTimer(secondsLeft) {
  const fill = document.getElementById('vote-timer-fill');
  const num  = document.getElementById('vote-timer-num');
  if (!fill || !num) return;

  const pct = (secondsLeft / 10) * 100;
  fill.style.width = pct + '%';
  num.textContent = secondsLeft;

  if (secondsLeft <= 3) {
    fill.classList.add('urgent');
    num.style.color = 'var(--danger)';
  }
}

// ── Update Votes Progress ─────────────────────────────────
function updateVotesProgress(votesIn, total) {
  const el = document.getElementById('votes-progress');
  if (el) el.textContent = `${votesIn} / ${total} voted`;
}

// ── Show Results ──────────────────────────────────────────
function showResults(data) {
  // Imposter reveal
  document.getElementById('result-imposter-emoji').textContent = data.imposter_emoji;
  document.getElementById('result-imposter-name').textContent  = data.imposter_name;
  document.getElementById('result-word').textContent           = data.word;

  // Style imposter card
  const card = document.getElementById('imposter-reveal-card');
  if (card) {
    card.style.animation = 'none';
    card.offsetHeight;
    card.style.animation = 'reveal-pop 0.6s cubic-bezier(0.34,1.56,0.64,1)';
  }

  // Vote breakdown
  const breakdown = document.getElementById('vote-breakdown');
  if (breakdown) {
    if (data.vote_details.length === 0) {
      breakdown.innerHTML = '<div style="color:var(--text2);font-size:0.9rem;padding:12px">No votes were cast</div>';
    } else {
      breakdown.innerHTML = data.vote_details.map((v, i) => `
        <div class="vote-row ${v.correct ? 'correct' : 'wrong'}" style="animation-delay:${i * 0.08}s">
          <span class="vote-row-emoji">${v.voter_emoji}</span>
          <span class="vote-row-text">
            <strong style="color:${v.voter_color}">${escapeHtml(v.voter_name)}</strong>
            voted for
            <strong style="color:${v.voted_for_color}">${escapeHtml(v.voted_for_name)}</strong>
          </span>
          <span class="vote-row-result">${v.correct ? '✅' : '❌'}</span>
        </div>
      `).join('');
    }
  }

  // Scoreboard
  const sorted = [...data.players].sort((a, b) => b.score - a.score);
  const scoreboard = document.getElementById('results-scoreboard');
  if (scoreboard) {
    scoreboard.innerHTML = sorted.map((p, i) => {
      const change = data.score_changes[p.name] || 0;
      const rankClass = i === 0 ? 'gold' : i === 1 ? 'silver' : i === 2 ? 'bronze' : '';
      const rankIcon  = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}`;
      const changeClass = change > 0 ? 'pos' : change < 0 ? 'neg' : 'zer';
      const changeText  = change > 0 ? `+${change}` : `${change}`;
      return `
        <div class="score-row" style="animation-delay:${i * 0.07}s">
          <span class="score-rank ${rankClass}">${rankIcon}</span>
          <div class="score-avatar" style="background:${p.color}22;border:2px solid ${p.color}">${p.emoji}</div>
          <span class="score-name">${escapeHtml(p.name)}${p.sid === window.mySid ? ' <span style="color:var(--primary);font-size:0.75rem">(You)</span>' : ''}</span>
          <span class="score-change ${changeClass}">${changeText}</span>
          <span class="score-total">${p.score}</span>
        </div>
      `;
    }).join('');
  }

  // Host controls
  const hostBtn  = document.getElementById('results-host-btn');
  const waitMsg  = document.getElementById('results-waiting-msg');
  const nextBtn  = document.getElementById('next-round-btn');

  if (window.isHost) {
    hostBtn.style.display = 'block';
    waitMsg.style.display = 'none';
    if (nextBtn) {
      nextBtn.textContent = data.is_last_round ? '🏆 See Final Results' : '▶️ Next Round';
    }
  } else {
    hostBtn.style.display = 'none';
    waitMsg.style.display = 'flex';
  }

  // Show all_wrong bonus message
  if (data.all_wrong && data.vote_details.length > 0) {
    showToast(`👑 ${data.organiser_name} fooled everyone! Bonus points!`, 3000);
  }

  showScreen('screen-results');
}

// ── Next Round ────────────────────────────────────────────
function nextRound() {
  socket.emit('next_round', {});
}

// ── Show Game Over ────────────────────────────────────────
function showGameOver(data) {
  document.getElementById('go-winner-emoji').textContent = data.winner_emoji;
  document.getElementById('go-winner-name').textContent  = data.winner_name;

  // Final scoreboard
  const sorted = [...data.players].sort((a, b) => b.score - a.score);
  const scoreboard = document.getElementById('final-scoreboard');
  if (scoreboard) {
    scoreboard.innerHTML = sorted.map((p, i) => {
      const rankClass = i === 0 ? 'gold' : i === 1 ? 'silver' : i === 2 ? 'bronze' : '';
      const rankIcon  = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}`;
      return `
        <div class="score-row" style="animation-delay:${i * 0.1}s">
          <span class="score-rank ${rankClass}">${rankIcon}</span>
          <div class="score-avatar" style="background:${p.color}22;border:2px solid ${p.color}">${p.emoji}</div>
          <span class="score-name">${escapeHtml(p.name)}${p.sid === window.mySid ? ' <span style="color:var(--primary);font-size:0.75rem">(You)</span>' : ''}</span>
          <span class="score-total">${p.score} pts</span>
        </div>
      `;
    }).join('');
  }

  // Host controls
  document.getElementById('gameover-host-btns').style.display = window.isHost ? 'block' : 'none';

  // Launch confetti
  launchConfetti();

  showScreen('screen-gameover');
}

// ── Play Again ────────────────────────────────────────────
function playAgain() {
  socket.emit('play_again', {});
}

// ── Confetti Animation ────────────────────────────────────
function launchConfetti() {
  const wrap = document.getElementById('confetti-wrap');
  if (!wrap) return;
  wrap.innerHTML = '';

  const colors = ['#7c6fff', '#ff6b9d', '#43e97b', '#ffa502', '#45B7D1', '#FFD700'];
  const count  = 80;

  for (let i = 0; i < count; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left     = Math.random() * 100 + 'vw';
    piece.style.background = colors[Math.floor(Math.random() * colors.length)];
    piece.style.width    = (Math.random() * 8 + 6) + 'px';
    piece.style.height   = (Math.random() * 8 + 6) + 'px';
    piece.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
    piece.style.animationDuration  = (Math.random() * 2 + 2) + 's';
    piece.style.animationDelay     = (Math.random() * 1.5) + 's';
    wrap.appendChild(piece);
  }

  // Clean up after animation
  setTimeout(() => { wrap.innerHTML = ''; }, 5000);
}

// ── Particle Background (Home Screen) ────────────────────
function initParticles() {
  const container = document.getElementById('particles');
  if (!container) return;

  const colors = ['#7c6fff', '#ff6b9d', '#43e97b', '#45B7D1'];
  const count  = 20;

  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    p.style.left     = Math.random() * 100 + 'vw';
    p.style.width    = (Math.random() * 12 + 4) + 'px';
    p.style.height   = p.style.width;
    p.style.background = colors[Math.floor(Math.random() * colors.length)];
    p.style.animationDuration = (Math.random() * 10 + 8) + 's';
    p.style.animationDelay    = (Math.random() * 8) + 's';
    container.appendChild(p);
  }
}

// ── Enter key support for inputs ──────────────────────────
function setupKeyboardShortcuts() {
  document.getElementById('player-name').addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      const tab = document.getElementById('tab-join').classList.contains('active') ? 'join' : 'create';
      if (tab === 'create') createRoom();
      else document.getElementById('room-code-input').focus();
    }
  });

  document.getElementById('room-code-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') joinRoom();
    // Auto-uppercase
    e.target.value = e.target.value.toUpperCase();
  });

  document.getElementById('room-code-input').addEventListener('input', e => {
    e.target.value = e.target.value.toUpperCase();
  });

  // Word entry inputs — Enter key support
  const imposterInput = document.getElementById('imposter-word-input');
  const realInput     = document.getElementById('real-word-input');
  if (imposterInput) {
    imposterInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') realInput && realInput.focus();
    });
  }
  if (realInput) {
    realInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') submitWords();
    });
  }
}

// ── Prevent context menu on mic button (mobile) ───────────
function setupMicButton() {
  const micBtn = document.getElementById('mic-btn');
  if (micBtn) {
    micBtn.addEventListener('contextmenu', e => e.preventDefault());
  }
}

// ── Init ──────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initSocket();
  initParticles();
  setupKeyboardShortcuts();
  setupMicButton();

  // Unlock audio context on first user interaction (iOS requirement)
  document.addEventListener('touchstart', () => {
    try { getAudioCtx().resume(); } catch (e) {}
  }, { once: true });

  document.addEventListener('click', () => {
    try { getAudioCtx().resume(); } catch (e) {}
  }, { once: true });

  console.log('🕵️ Word Spy loaded!');
});