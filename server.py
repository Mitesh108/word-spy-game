import os
import random
import string
import time
from flask import Flask, render_template, request
from flask_socketio import SocketIO, emit, join_room, leave_room

app = Flask(__name__)
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'word-spy-secret-2024-xK9mP')

socketio = SocketIO(
    app,
    cors_allowed_origins="*",
    async_mode='threading',
    ping_timeout=60,
    ping_interval=25
)

# In-memory game rooms storage
rooms = {}

PLAYER_COLORS = [
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4',
    '#FFEAA7', '#DDA0DD', '#98D8C8', '#F7DC6F',
    '#BB8FCE', '#85C1E9'
]

PLAYER_EMOJIS = ['🦊', '🐺', '🦁', '🐯', '🦝', '🐻', '🦄', '🐸', '🦋', '🐙']


def generate_room_code():
    while True:
        code = ''.join(random.choices(string.ascii_uppercase, k=4))
        if code not in rooms:
            return code


def get_room_by_sid(sid):
    for code, room in rooms.items():
        for player in room['players']:
            if player['sid'] == sid:
                return room
    return None


def get_player_by_sid(room, sid):
    for player in room['players']:
        if player['sid'] == sid:
            return player
    return None


def get_players_public(room):
    return [{
        'name': p['name'],
        'score': p['score'],
        'is_host': p['is_host'],
        'color': p['color'],
        'emoji': p['emoji'],
        'sid': p['sid']
    } for p in room['players']]


# ─────────────────────────────────────────────
#  HTTP Routes
# ─────────────────────────────────────────────

@app.route('/')
def index():
    return render_template('index.html')


# ─────────────────────────────────────────────
#  Socket.IO Events
# ─────────────────────────────────────────────

@socketio.on('connect')
def on_connect():
    print(f'[+] Client connected: {request.sid}')


@socketio.on('disconnect')
def on_disconnect():
    sid = request.sid
    room = get_room_by_sid(sid)
    if not room:
        return

    player = get_player_by_sid(room, sid)
    if not player:
        return

    player_name = player['name']
    room['players'] = [p for p in room['players'] if p['sid'] != sid]

    if len(room['players']) == 0:
        del rooms[room['code']]
        return

    # Reassign host if host left
    if room['host_sid'] == sid:
        room['players'][0]['is_host'] = True
        room['host_sid'] = room['players'][0]['sid']

    socketio.emit('player_left', {
        'player_name': player_name,
        'players': get_players_public(room)
    }, room=room['code'])

    print(f'[-] {player_name} left room {room["code"]}')


@socketio.on('create_room')
def on_create_room(data):
    name = data.get('name', '').strip()
    if not name or len(name) > 20:
        emit('error', {'message': 'Enter a valid name (max 20 chars)'})
        return

    sid = request.sid
    code = generate_room_code()
    idx = 0

    rooms[code] = {
        'code': code,
        'host_sid': sid,
        'players': [{
            'sid': sid,
            'name': name,
            'score': 0,
            'is_host': True,
            'color': PLAYER_COLORS[idx],
            'emoji': PLAYER_EMOJIS[idx]
        }],
        'phase': 'lobby',
        'organiser_index': 0,
        'organiser_order': [],
        'imposter_sid': None,
        'current_word': None,
        'votes': {},
        'round': 0,
        'total_rounds': 0,
    }

    join_room(code)
    emit('room_created', {
        'code': code,
        'my_sid': sid,
        'players': get_players_public(rooms[code])
    })
    print(f'[+] Room {code} created by {name}')


@socketio.on('join_room_game')
def on_join_room(data):
    name = data.get('name', '').strip()
    code = data.get('code', '').strip().upper()

    if not name or len(name) > 20:
        emit('error', {'message': 'Enter a valid name (max 20 chars)'})
        return
    if not code:
        emit('error', {'message': 'Enter a room code'})
        return
    if code not in rooms:
        emit('error', {'message': 'Room not found! Check the code.'})
        return

    room = rooms[code]

    if room['phase'] != 'lobby':
        emit('error', {'message': 'Game already in progress!'})
        return
    if len(room['players']) >= 10:
        emit('error', {'message': 'Room is full (max 10 players)'})
        return

    existing_names = [p['name'].lower() for p in room['players']]
    if name.lower() in existing_names:
        emit('error', {'message': 'Name already taken in this room!'})
        return

    sid = request.sid
    idx = len(room['players'])
    player = {
        'sid': sid,
        'name': name,
        'score': 0,
        'is_host': False,
        'color': PLAYER_COLORS[idx % len(PLAYER_COLORS)],
        'emoji': PLAYER_EMOJIS[idx % len(PLAYER_EMOJIS)]
    }
    room['players'].append(player)
    join_room(code)

    emit('joined_room', {
        'code': code,
        'my_sid': sid,
        'players': get_players_public(room)
    })

    socketio.emit('player_joined', {
        'player_name': name,
        'players': get_players_public(room)
    }, room=code, include_self=False)

    print(f'[+] {name} joined room {code}')


@socketio.on('start_game')
def on_start_game(data):
    sid = request.sid
    room = get_room_by_sid(sid)
    if not room:
        return
    if room['host_sid'] != sid:
        emit('error', {'message': 'Only the host can start the game'})
        return
    if len(room['players']) < 3:
        emit('error', {'message': 'Need at least 3 players to start!'})
        return

    player_sids = [p['sid'] for p in room['players']]
    random.shuffle(player_sids)
    room['organiser_order'] = player_sids
    room['organiser_index'] = 0
    room['round'] = 1
    room['total_rounds'] = len(player_sids)

    _start_round(room)


def _start_round(room):
    room['phase'] = 'word_entry'
    room['votes'] = {}
    room['current_word'] = None
    room['imposter_word'] = None
    room['imposter_sid'] = None

    organiser_sid = room['organiser_order'][room['organiser_index']]
    organiser_player = get_player_by_sid(room, organiser_sid)
    organiser_name = organiser_player['name'] if organiser_player else 'Unknown'

    for player in room['players']:
        is_organiser = (player['sid'] == organiser_sid)
        # Organiser can only pick OTHER players as imposter (not themselves)
        pickable = [p for p in get_players_public(room) if p['sid'] != organiser_sid]
        socketio.emit('round_started', {
            'round': room['round'],
            'total_rounds': room['total_rounds'],
            'is_organiser': is_organiser,
            'organiser_name': organiser_name,
            'organiser_sid': organiser_sid,
            'players': get_players_public(room),
            'pickable_players': pickable if is_organiser else []
        }, room=player['sid'])


@socketio.on('submit_words')
def on_submit_words(data):
    sid = request.sid
    room = get_room_by_sid(sid)
    if not room:
        return

    organiser_sid = room['organiser_order'][room['organiser_index']]
    if sid != organiser_sid:
        emit('error', {'message': 'Only the organiser can submit words'})
        return

    imposter_sid  = data.get('imposter_sid', '').strip()
    imposter_word = data.get('imposter_word', '').strip()
    real_word     = data.get('real_word', '').strip()

    if not imposter_sid:
        emit('error', {'message': 'Please select the imposter first!'})
        return
    if not imposter_word or len(imposter_word) > 50:
        emit('error', {'message': 'Enter a valid word for the imposter (max 50 chars)'})
        return
    if not real_word or len(real_word) > 50:
        emit('error', {'message': 'Enter a valid word for everyone else (max 50 chars)'})
        return
    if imposter_sid == organiser_sid:
        emit('error', {'message': 'Organiser cannot be the imposter!'})
        return

    # Validate imposter is in the room
    if not get_player_by_sid(room, imposter_sid):
        emit('error', {'message': 'Selected player not found in room'})
        return

    room['imposter_sid']  = imposter_sid
    room['current_word']  = real_word
    room['imposter_word'] = imposter_word
    room['phase']         = 'discussion'

    organiser_player = get_player_by_sid(room, organiser_sid)
    organiser_name   = organiser_player['name'] if organiser_player else 'Unknown'

    # Send personalised words to each player
    for player in room['players']:
        if player['sid'] == organiser_sid:
            # Organiser sees both words so they remember the setup
            socketio.emit('word_revealed', {
                'word': real_word,
                'imposter_word': imposter_word,
                'organiser_name': organiser_name,
                'organiser_sid': organiser_sid,
                'is_organiser': True
            }, room=player['sid'])
        elif player['sid'] == imposter_sid:
            # Imposter gets their different misleading word
            socketio.emit('word_revealed', {
                'word': imposter_word,
                'organiser_name': organiser_name,
                'organiser_sid': organiser_sid,
                'is_organiser': False
            }, room=player['sid'])
        else:
            # All other players get the real word
            socketio.emit('word_revealed', {
                'word': real_word,
                'organiser_name': organiser_name,
                'organiser_sid': organiser_sid,
                'is_organiser': False
            }, room=player['sid'])

    print(f'[*] Words submitted in room {room["code"]}: real="{real_word}", imposter="{imposter_word}"')


@socketio.on('end_discussion')
def on_end_discussion(data):
    sid = request.sid
    room = get_room_by_sid(sid)
    if not room:
        return

    organiser_sid = room['organiser_order'][room['organiser_index']]
    if sid != organiser_sid:
        emit('error', {'message': 'Only the organiser can end discussion'})
        return
    if room['phase'] != 'discussion':
        return

    room['phase'] = 'countdown'
    socketio.emit('discussion_ended', {}, room=room['code'])
    socketio.start_background_task(_voting_countdown, room['code'])


def _voting_countdown(room_code):
    """3-second countdown before voting opens."""
    for count in range(3, 0, -1):
        socketio.emit('countdown_tick', {'count': count}, room=room_code)
        socketio.sleep(1)

    if room_code not in rooms:
        return

    room = rooms[room_code]
    room['phase'] = 'voting'
    organiser_sid = room['organiser_order'][room['organiser_index']]

    socketio.emit('voting_started', {
        'duration': 10,
        'players': get_players_public(room),
        'organiser_sid': organiser_sid
    }, room=room_code)

    socketio.start_background_task(_auto_end_voting, room_code)


def _auto_end_voting(room_code):
    """10-second voting window with per-second ticks."""
    for seconds_left in range(9, -1, -1):
        socketio.sleep(1)
        if room_code not in rooms:
            return
        if rooms[room_code]['phase'] != 'voting':
            return
        socketio.emit('vote_timer', {'seconds_left': seconds_left}, room=room_code)

    if room_code in rooms and rooms[room_code]['phase'] == 'voting':
        _process_results(room_code)


@socketio.on('submit_vote')
def on_submit_vote(data):
    sid = request.sid
    room = get_room_by_sid(sid)
    if not room or room['phase'] != 'voting':
        return

    organiser_sid = room['organiser_order'][room['organiser_index']]
    if sid == organiser_sid:
        return  # Organiser cannot vote

    voted_for_sid = data.get('voted_for_sid')
    if not voted_for_sid:
        return

    # Prevent double voting
    if sid in room['votes']:
        return

    room['votes'][sid] = voted_for_sid

    non_organiser_count = len([p for p in room['players'] if p['sid'] != organiser_sid])
    votes_in = len(room['votes'])

    socketio.emit('vote_update', {
        'votes_in': votes_in,
        'total_votes': non_organiser_count
    }, room=room['code'])

    # If everyone voted, end early
    if votes_in >= non_organiser_count:
        _process_results(room['code'])


def _process_results(room_code):
    if room_code not in rooms:
        return

    room = rooms[room_code]
    if room['phase'] == 'results':
        return  # Already processed

    room['phase'] = 'results'

    organiser_sid = room['organiser_order'][room['organiser_index']]
    imposter_sid = room['imposter_sid']

    # ── Scoring ──────────────────────────────────────────────────────────
    # Correct vote (voted for imposter): +1
    # Wrong vote: -1
    # Organiser: +1 per wrong vote ONLY if ALL votes are wrong
    score_changes = {}
    all_wrong = True

    for voter_sid, voted_for_sid in room['votes'].items():
        if voted_for_sid == imposter_sid:
            score_changes[voter_sid] = 1
            all_wrong = False
        else:
            score_changes[voter_sid] = -1

    # Players who didn't vote get -1 (penalty for not participating)
    for player in room['players']:
        if player['sid'] != organiser_sid and player['sid'] not in score_changes:
            score_changes[player['sid']] = -1

    if all_wrong and room['votes']:
        score_changes[organiser_sid] = len(room['votes'])
    else:
        score_changes[organiser_sid] = 0

    # Apply changes
    for player in room['players']:
        player['score'] += score_changes.get(player['sid'], 0)

    # Build vote details for display
    vote_details = []
    for voter_sid, voted_for_sid in room['votes'].items():
        voter = get_player_by_sid(room, voter_sid)
        voted_for = get_player_by_sid(room, voted_for_sid)
        if voter and voted_for:
            vote_details.append({
                'voter_name': voter['name'],
                'voter_color': voter['color'],
                'voter_emoji': voter['emoji'],
                'voted_for_name': voted_for['name'],
                'voted_for_color': voted_for['color'],
                'voted_for_emoji': voted_for['emoji'],
                'correct': voted_for_sid == imposter_sid
            })

    imposter_player = get_player_by_sid(room, imposter_sid)
    organiser_player = get_player_by_sid(room, organiser_sid)

    # Build score change map by name for display
    score_change_display = {}
    for p in room['players']:
        score_change_display[p['name']] = score_changes.get(p['sid'], 0)

    is_last_round = (room['organiser_index'] >= room['total_rounds'] - 1)

    socketio.emit('round_results', {
        'imposter_name': imposter_player['name'] if imposter_player else '?',
        'imposter_color': imposter_player['color'] if imposter_player else '#fff',
        'imposter_emoji': imposter_player['emoji'] if imposter_player else '❓',
        'word': room['current_word'],
        'vote_details': vote_details,
        'score_changes': score_change_display,
        'all_wrong': all_wrong,
        'organiser_name': organiser_player['name'] if organiser_player else '?',
        'players': get_players_public(room),
        'is_last_round': is_last_round
    }, room=room_code)

    print(f'[*] Results processed for room {room_code}. Imposter: {imposter_player["name"] if imposter_player else "?"}')


@socketio.on('next_round')
def on_next_round(data):
    sid = request.sid
    room = get_room_by_sid(sid)
    if not room or room['host_sid'] != sid:
        return

    room['organiser_index'] += 1

    if room['organiser_index'] >= room['total_rounds']:
        room['phase'] = 'game_over'
        players_sorted = sorted(room['players'], key=lambda p: p['score'], reverse=True)
        winner = players_sorted[0] if players_sorted else None
        socketio.emit('game_over', {
            'players': get_players_public(room),
            'winner_name': winner['name'] if winner else 'Nobody',
            'winner_emoji': winner['emoji'] if winner else '🏆',
            'winner_color': winner['color'] if winner else '#fff'
        }, room=room['code'])
    else:
        room['round'] += 1
        _start_round(room)


@socketio.on('play_again')
def on_play_again(data):
    sid = request.sid
    room = get_room_by_sid(sid)
    if not room or room['host_sid'] != sid:
        return

    for player in room['players']:
        player['score'] = 0

    player_sids = [p['sid'] for p in room['players']]
    random.shuffle(player_sids)
    room['organiser_order'] = player_sids
    room['organiser_index'] = 0
    room['round'] = 1
    room['total_rounds'] = len(player_sids)

    _start_round(room)


@socketio.on('voice_message')
def on_voice_message(data):
    sid = request.sid
    room = get_room_by_sid(sid)
    if not room or room['phase'] != 'discussion':
        return

    player = get_player_by_sid(room, sid)
    if not player:
        return

    socketio.emit('voice_message', {
        'sender_name': player['name'],
        'sender_color': player['color'],
        'sender_emoji': player['emoji'],
        'audio_data': data.get('audio_data'),
        'timestamp': time.time()
    }, room=room['code'])


# ─────────────────────────────────────────────
#  Entry Point
# ─────────────────────────────────────────────

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    print(f'[Word Spy] Server starting on http://0.0.0.0:{port}')
    socketio.run(app, host='0.0.0.0', port=port, debug=False, allow_unsafe_werkzeug=True)
