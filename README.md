# 🕵️ Word Spy — Multiplayer Imposter Game

A real-time multiplayer social deduction game for Android & iOS browsers.
One player is the secret **Imposter** — they see the same word as everyone else but don't know they're the suspect!

---

## 🎮 How to Play

1. **Host** creates a room and shares the 4-letter code
2. **Players** join using the code (3–10 players)
3. Each round, one player becomes the **Organiser** who enters a secret word
4. Everyone (including the hidden Imposter) sees the word
5. Players give **voice hints** during the discussion phase
6. The **Organiser ends discussion** → 3-second countdown → 10-second voting window
7. Everyone (except organiser) votes for who they think is the Imposter
8. Scores are revealed — the Organiser role rotates each round!

### 📊 Scoring
| Action | Points |
|--------|--------|
| Correct vote (found the Imposter) | **+1** |
| Wrong vote | **-1** |
| Organiser (if ALL votes are wrong) | **+1 per wrong vote** |
| No vote submitted | **0** |

---

## 🚀 Option 1: Run Locally (WiFi Hotspot Play)

### Requirements
- Python 3.9+ installed
- All players on the same WiFi network

### Steps

```bash
# 1. Navigate to the project folder
cd word-spy-game

# 2. Install dependencies
pip install -r requirements.txt

# 3. Start the server
python server.py
```

The server will print:
```
🕵️  Word Spy server starting on port 5000
```

**Find your IP address:**
- Windows: Open CMD → type `ipconfig` → look for "IPv4 Address" (e.g. `192.168.1.5`)
- Mac/Linux: Open Terminal → type `ifconfig` → look for `inet` address

**Players connect:**
- Create a WiFi Hotspot on your device (or use existing WiFi)
- All players connect to the same network
- Open browser → go to `http://192.168.1.5:5000` (use your actual IP)
- Play instantly — no app install needed!

---

## ☁️ Option 2: Deploy on Railway (Play from Anywhere)

### Prerequisites
- [GitHub account](https://github.com) (free)
- [Railway account](https://railway.app) (free) — sign in with GitHub

---

### Step 1: Install Git

Download from https://git-scm.com/downloads and install.

Verify: open terminal and run `git --version`

---

### Step 2: Create a GitHub Repository

1. Go to [github.com](https://github.com)
2. Click **"+"** → **"New repository"**
3. Name it: `word-spy-game`
4. Set to **Public**
5. Click **"Create repository"**

---

### Step 3: Push Code to GitHub

Open terminal/command prompt in the `word-spy-game` folder:

```bash
git init
git add .
git commit -m "Initial commit - Word Spy game"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/word-spy-game.git
git push -u origin main
```

> Replace `YOUR_USERNAME` with your actual GitHub username

---

### Step 4: Deploy on Railway

1. Go to [railway.app](https://railway.app)
2. Click **"Start a New Project"**
3. Select **"Deploy from GitHub repo"**
4. Authorize Railway to access your GitHub
5. Select your `word-spy-game` repository
6. Railway automatically detects Python and starts deploying ✅

---

### Step 5: Get Your Public URL

1. In Railway dashboard → click your project
2. Click on the service → go to **"Settings"** tab
3. Scroll to **"Networking"** → click **"Generate Domain"**
4. You get a URL like:
   ```
   https://word-spy-game-production.up.railway.app
   ```
5. **Share this URL with all players!**

---

### Step 6: Play!

- Anyone with the URL can join from **anywhere in the world**
- Works on **Android** (Chrome) and **iOS** (Safari)
- No app installation needed — just open the URL in browser
- Optional: tap **"Add to Home Screen"** for app-like experience

---

## 📁 Project Structure

```
word-spy-game/
├── server.py              ← Flask + SocketIO backend
├── requirements.txt       ← Python dependencies
├── Procfile               ← Railway/Heroku deployment config
├── runtime.txt            ← Python version specification
├── README.md              ← This file
├── templates/
│   └── index.html         ← Single-page game UI
└── static/
    ├── manifest.json      ← PWA manifest (Add to Home Screen)
    ├── css/
    │   └── style.css      ← Mobile-first dark theme styles
    └── js/
        ├── app.js         ← Main game logic & UI
        ├── socket-handler.js ← WebSocket event handlers
        └── voice.js       ← Voice recording & playback
```

---

## 🛠️ Tech Stack

| Component | Technology |
|-----------|-----------|
| Backend | Python + Flask + Flask-SocketIO |
| Real-time | WebSockets (Socket.IO) |
| Frontend | HTML5 + CSS3 + Vanilla JavaScript |
| Voice | Web MediaRecorder API |
| Deployment | Railway (cloud) or local WiFi |

---

## 🎨 Features

- 🎭 **Hidden Imposter** — nobody knows who the imposter is (including the imposter!)
- 🎙️ **Voice Messages** — hold-to-record voice hints during discussion
- ⏱️ **Timed Voting** — 3-second countdown + 10-second voting window
- 🗳️ **Self-voting allowed** — the imposter can vote for themselves!
- 👑 **Rotating Organiser** — every player gets a turn as organiser
- 🏆 **Live Scoreboard** — real-time score updates after each round
- 🎊 **Confetti & Sounds** — animated game over celebration
- 📱 **PWA Support** — install as app on Android & iOS
- 🌐 **Works on any device** — no app store needed

---

## ❓ Troubleshooting

**"Room not found" error:**
- Make sure you're entering the exact 4-letter code (case-insensitive)
- The host must still be connected

**Voice not working:**
- Allow microphone permission when prompted
- iOS Safari: make sure you're on HTTPS (Railway provides this automatically)
- Chrome on Android: works out of the box

**Can't connect locally:**
- Make sure all devices are on the same WiFi network
- Check your firewall isn't blocking port 5000
- Try `http://` not `https://` for local connections

**Railway deployment issues:**
- Make sure `requirements.txt` and `Procfile` are in the root folder
- Check Railway logs for error messages
- Ensure your GitHub repo is public

---

## 📝 License

MIT License — free to use, modify, and share!