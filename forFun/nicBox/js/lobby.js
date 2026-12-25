// ═══════════════════════════════════════════════════════════
// nicBox — Lobby & Screen Manager (TV Side)
// ═══════════════════════════════════════════════════════════

let currentRoom = null;
let currentGame = null;
let players = {};
let roomListeners = [];
let revision = 1;

// ─── Initialization ────────────────────────────────────────

async function initLobby() {
    try {
        console.log("Initializing lobby...");
        const roomCode = await createRoom();
        currentRoom = roomCode;
        console.log("Room created:", roomCode);

        // Mark the TV as the owner of this room; reassign host if first player
        // disconnects.
        setupRoomOwnership(roomCode);
        setupHostTransfer(roomCode);

        // Display room code
        document.getElementById('room-code').textContent = roomCode;

        listenForPlayers(roomCode);
        listenForGameState(roomCode);
        listenForHost(roomCode);
        const url = new URL('join.html', location.href);
        url.searchParams.set('room',roomCode);
        byId('join-url').href = url.href;
        byId('join-url').textContent = url.host + url.pathname;
        byId('copy').disabled = false;
        byId('copy').onclick = async ()=>{
            try {
                await navigator.clipboard.writeText(url.href);
                showToast('Invite copied');
            } catch { prompt('Copy your invite',url.href); }
        };
        const qr = qrcode(0,'M');
        qr.addData(url.href);
        qr.make();
        byId('qr').innerHTML = qr.createSvgTag(5,20);
        byId('preview-join').innerHTML = qr.createSvgTag(5,20)+'<span>Scan to join<br><b></b></span>';
        byId('preview-join').querySelector('b').textContent=roomCode;
    } catch (err) {
        console.error(err);
        if (currentRoom) {
            byId('qr').textContent = 'Use the invite link below';
            return;
        }
        byId('qr').textContent = /permission/i.test(err.message) ? 'Firebase denied room access.' :
            'Unable to connect to Firebase. Check your connection.';
        byId('join-url').textContent='Join another room';
        byId('copy').disabled=false;
        byId('copy').textContent='Retry connection';
        byId('copy').onclick=()=>location.reload();
        byId('lobby-waiting').textContent='You can still browse the library.';
    }
}

// ─── Player Listeners ──────────────────────────────────────

function listenForPlayers(roomCode) {
    const playersRef = getRoomRef(roomCode).child('players');

    playersRef.on('value', (snapshot) => {
        players = snapshot.val() || {};
        for (const p of Object.values(players)) p.avatar = escapeHtml(p.avatar);
        if (!currentGame || currentGame.finished) {
            renderPlayerBubbles();
            refreshLibrary();
        }
    });

    roomListeners.push({ ref: playersRef, event: 'value' });
}

function renderPlayerBubbles() {
    const container = document.getElementById('lobby-players');
    container.innerHTML = '';

    const entries = Object.entries(party());

    entries.forEach(([id, player], index) => {
        const bubble = document.createElement('div');
        bubble.className = `player-bubble${player.isHost ? ' host' : ''}`;
        bubble.style.animationDelay = `${index * 0.1}s`;
        bubble.style.borderColor = player.color || 'transparent';

        bubble.innerHTML = `
            <span class="player-avatar">${player.avatar || '😀'}</span>
            <span class="player-name">${escapeHtml(player.name)}</span>
            ${player.isHost ? '<span class="player-host-badge">★ Host</span>' : ''}
            <span class="connection-dot ${player.connected ? 'online' : 'offline'}"></span>
        `;

        container.appendChild(bubble);
    });

    // Update waiting message
    const waitingEl = document.getElementById('lobby-waiting');
    if (entries.length === 0) {

        waitingEl.style.display = 'block';
    } else {
        waitingEl.style.display = 'none';
    }
}

// ─── Game State Listener ───────────────────────────────────

function listenForGameState(roomCode) {
    const roomRef = getRoomRef(roomCode);

    roomRef.child('state').on('value', (snapshot) => {
        const state = snapshot.val();
        handleStateChange(state);
    });
}

function handleStateChange(state) {
    switch (state) {
        case 'lobby':
            showScreen('lobby-screen');
            break;
        case 'picking':
            showScreen('lobby-screen');
            break;
        case 'playing':
            showScreen('game-screen');
            break;
        case 'results':
            showScreen('results-screen');
            break;
    }
}

// ─── Screen Management ─────────────────────────────────────

function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
    const screen = document.getElementById(screenId);
    if (screen) screen.classList.remove('hidden');
}

// Keep game ownership on the TV. Every transition invalidates older phone requests.
function listenForHost(code) {
    const room = getRoomRef(code);
    room.child('hostRequest').on('value', snap=>{
        const request = snap.val();
        if (!request || request.revision !== revision || launching) return;
        const host = players[request.uid];
        if (!host?.connected || !host.isHost) return;
        if (request.game==='end' && currentGame && !currentGame.finished) return endGame();
        if (request.game==='lobby') return showGamePicker();
        const game = catalog.find(g=>g.id===request.game);
        if (game && fits(game)) return selectGame(game);
        room.update({hostRequest:null,hostError:{revision,message:'Player count changed. Choose another game.'}});
    });
}

function transition(state) {
    return {state,revision:++revision,hostRequest:null,hostError:null};
}

function stopGame() {
    if (currentGame && !currentGame.finished) {
        currentGame.finished=true;
        currentGame.cleanup();
    }
    currentGame=null;
}

function showGamePicker() {
    stopGame();
    renderPlayerBubbles();
    refreshLibrary();
    getRoomRef(currentRoom).update({game:null,gameState:null,roster:null,active:null,...transition('lobby')});
}

async function selectGame(game) {
    if (!currentRoom || launching || !fits(game)) return;
    launching = true;
    refreshLibrary();
    if (['links','weave','outlier'].includes(game.id)) {
        try {
            await loadWordList();
        } catch {
            launching=false;
            byId('preview').close();
            showToast('Dictionary unavailable. Check your connection and try again.');
            getRoomRef(currentRoom).update({hostRequest:null,hostError:{revision,message:'Dictionary unavailable. Please retry.'}});
            refreshLibrary();
            return;
        }
        if (!fits(game)) {
            launching=false;
            refreshLibrary();
            getRoomRef(currentRoom).update({hostRequest:null,hostError:{revision,message:'Player count changed.'}});
            return;
        }
    }
    stopGame();
    const roster = party();
    const update = {gameState:null, game:game.id, ...transition('playing'), roster:Object.keys(roster),active:{}};
    for (const [id,p] of Object.entries(roster)) {
        update.active[id]=true;
        update[`players/${id}/score`] = 0;
        p.score = 0;
    }
    try {
        await getRoomRef(currentRoom).update(update);
        byId('preview').close();
        byId('game-name').textContent = game.title;
        byId('game-code').textContent = 'Room '+currentRoom;
        renderScoreboard();
        const area = byId('game-area');
        area.replaceChildren();
        const Game = {weave:WeaveRace,links:LetterTrails,isles:BannerIsles,trivia:TriviaGame,war:WarGame,blackjack:BlackjackGame,
            checkers:CheckersGame,drawguess:DrawGuessGame,wingspan:WingspanGame}[game.id] || (partyKinds.includes(game.id) ? PartyGame : ArcadeGame);
        currentGame = new Game(currentRoom, roster, area, game);
    } catch (error) {
        console.error(error);
        showGamePicker();
        byId('preview').close();
        showToast('Could not start this game. Please retry.');
    } finally {
        launching = false;
        refreshLibrary();
    }
}

// Ignore pending animations and round transitions once their game is gone.
function gameDelay(game, callback, delay) {
    return setTimeout(()=>{ if (currentGame === game && !game.finished) callback(); },delay);
}

function renderScoreboard() {
    const sb = document.getElementById('scoreboard');
    sb.innerHTML = '';

    Object.entries(currentGame?.players || party()).forEach(([id, player]) => {
        const item = document.createElement('div');
        item.className = 'score-item';
        item.id = `score-${id}`;
        item.innerHTML = `
            <span class="score-color" style="background: ${player.color}"></span>
            <span>${escapeHtml(player.name)}</span>
            <strong>${player.score || 0}</strong>
        `;
        sb.appendChild(item);
    });
}

function updateScoreDisplay(playerId, score) {
    const el = document.getElementById(`score-${playerId}`);
    if (el) {
        const strong = el.querySelector('strong');
        if (strong) strong.textContent = score;
    }

    // Also update in Firebase
    getRoomRef(currentRoom).child(`players/${playerId}/score`).set(score);
}

// ─── End Game / Results ────────────────────────────────────

function endGame() {
    if (!currentGame || currentGame.finished) return;
    currentGame.finished = true;
    if (currentGame.cleanup) {
        currentGame.cleanup();
    }

    showResults();
}

function showResults() {
    getRoomRef(currentRoom).update(transition('results'));

    const sorted = Object.entries(currentGame.players)
        .map(([id, p]) => ({ id, ...p }))
        .sort((a, b) => (b.score || 0) - (a.score || 0));

    // Build podium
    const podium = document.getElementById('results-podium');
    podium.innerHTML = '';

    const places = ['first', 'second', 'third'];
    const medals = ['🥇', '🥈', '🥉'];
    const rank = p => sorted.findIndex(other=>other.score===p.score);
    const order = [1, 0, 2]; // Show 2nd, 1st, 3rd

    order.forEach((placeIndex) => {
        const player = sorted[placeIndex];
        if (!player) return;

        const place = document.createElement('div');
        place.className = 'podium-place';
        place.innerHTML = `
            <span style="font-size: 2rem;">${player.avatar || '😀'}</span>
            <span style="font-weight: 700;">${escapeHtml(player.name)}</span>
            <div class="podium-bar ${places[rank(player)]}">
                <span class="podium-rank">${medals[rank(player)]}</span>
                <span style="font-weight: 800; font-size: 1.2rem;">${player.score || 0}</span>
            </div>
        `;
        podium.appendChild(place);
    });

    // Full list
    const list = document.getElementById('results-list');
    list.innerHTML = sorted.map((p, i) => `
        <div style="display: flex; align-items: center; gap: 12px; padding: 8px 16px;
                    background: var(--bg-glass); border-radius: 8px; margin-bottom: 8px;">
            <span style="font-weight: 800; color: var(--text-muted); width: 24px;">${rank(p) + 1}</span>
            <span>${p.avatar}</span>
            <span style="flex: 1; font-weight: 600;">${escapeHtml(p.name)}</span>
            <span style="font-weight: 800; color: var(--neon-green);">${p.score || 0}</span>
        </div>
    `).join('');
}

// ─── Utilities ─────────────────────────────────────────────

function showToast(message, duration = 3000) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), duration);
}

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// ─── Start ─────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', initLobby);
