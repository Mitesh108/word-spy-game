/* ═══════════════════════════════════════════════════════════
   SOCKET-HANDLER.JS — All Socket.IO event listeners
═══════════════════════════════════════════════════════════ */

// ── Connection ────────────────────────────────────────────
function initSocket() {
  window.socket = io({ transports: ['websocket', 'polling'] });

  socket.on('connect', () => {
    console.log('✅ Connected:', socket.id);
  });

  socket.on('disconnect', () => {
    console.log('❌ Disconnected');
    showToast('⚠️ Connection lost. Reconnecting…');
  });

  socket.on('connect_error', (err) => {
    console.error('Connection error:', err);
  });

  // ── Room Events ─────────────────────────────────────────

  socket.on('room_created', (data) => {
    window.myRoomCode = data.code;
    window.mySid      = data.my_sid;
    setMyPlayerInfo(data.players);
    showLobby(data.code, data.players, true);
  });

  socket.on('joined_room', (data) => {
    window.myRoomCode = data.code;
    window.mySid      = data.my_sid;
    setMyPlayerInfo(data.players);
    showLobby(data.code, data.players, false);
  });

  socket.on('player_joined', (data) => {
    updateLobbyPlayers(data.players);
    showToast(`${data.player_name} joined! 👋`);
  });

  socket.on('player_left', (data) => {
    updateLobbyPlayers(data.players);
    showToast(`${data.player_name} left the game`);
  });

  socket.on('error', (data) => {
    showError(data.message);
  });

  // ── Game Events ─────────────────────────────────────────

  socket.on('round_started', (data) => {
    window.currentRound      = data.round;
    window.totalRounds       = data.total_rounds;
    window.isOrganiser       = data.is_organiser;
    window.organiserName     = data.organiser_name;
    window.organiserSid      = data.organiser_sid;
    window.myVote            = null;
    window.votingClosed      = false;

    playSound('round_start');

    if (data.is_organiser) {
      // Pass pickable_players so organiser can pick the imposter
      showWordEntry(data.round, data.total_rounds, data.pickable_players || []);
    } else {
      showWaitingForWord(data.round, data.total_rounds, data.organiser_name);
    }
  });

  socket.on('word_revealed', (data) => {
    window.currentWord = data.word;
    clearVoiceFeed();
    // Pass imposter_word only if this player is the organiser (server sends it only to organiser)
    showDiscussion(data.word, data.organiser_name, data.organiser_sid, data.imposter_word || null);
    playSound('word_reveal');
    if (data.is_organiser) {
      showToast('👑 Discussion started! You know both words.', 3000);
    } else {
      showToast(`🔐 Your word: "${data.word}" — give hints!`, 3000);
    }
  });

  socket.on('discussion_ended', () => {
    showCountdown();
    playSound('countdown_start');
  });

  socket.on('countdown_tick', (data) => {
    updateCountdown(data.count);
    playSound('tick');
  });

  socket.on('voting_started', (data) => {
    window.votingPlayers = data.players;
    window.organiserSid  = data.organiser_sid;
    showVoting(data.players, data.organiser_sid, data.duration);
    playSound('voting_start');
  });

  socket.on('vote_timer', (data) => {
    updateVoteTimer(data.seconds_left);
    if (data.seconds_left <= 3 && data.seconds_left > 0) {
      playSound('tick');
    }
  });

  socket.on('vote_update', (data) => {
    updateVotesProgress(data.votes_in, data.total_votes);
  });

  socket.on('round_results', (data) => {
    window.votingClosed = true;
    showResults(data);
    playSound('results');
  });

  socket.on('game_over', (data) => {
    showGameOver(data);
    playSound('game_over');
  });

  socket.on('voice_message', (data) => {
    addVoiceBubble(data);
  });
}

// ── Helper: set my player info from players list ──────────
function setMyPlayerInfo(players) {
  const me = players.find(p => p.sid === window.mySid);
  if (me) {
    window.myName  = me.name;
    window.myColor = me.color;
    window.myEmoji = me.emoji;
    window.isHost  = me.is_host;
  }
}