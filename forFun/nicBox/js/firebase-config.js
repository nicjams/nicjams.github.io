// Firebase configuration for nicBox
// Using Firebase v9 compat for simpler CDN usage

const firebaseConfig = {
    apiKey: "AIzaSyDgMPT7eLhd0ENaEOwZ87IV9fkm2UNYyDA",
    authDomain: "nicbox-7321a.firebaseapp.com",
    databaseURL: "https://nicbox-7321a-default-rtdb.firebaseio.com",
    projectId: "nicbox-7321a",
    storageBucket: "nicbox-7321a.firebasestorage.app",
    messagingSenderId: "681526218135",
    appId: "1:681526218135:web:0ef9fa6d96e83c0f7a88d2"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.database();

// ─── Room Management ───────────────────────────────────────────

async function seatIdentity() {
    const auth = firebase.auth();
    await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION);
    if (auth.currentUser) return auth.currentUser.uid;
    return (await auth.signInAnonymously()).user.uid;
}

function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from(crypto.getRandomValues(new Uint8Array(6)), n=>chars[n%32]).join('');
}

async function createRoom() {
    const code = generateRoomCode();
    const owner = await seatIdentity();
    // Rules reject collisions without granting read access to unjoined rooms.
    await getRoomRef(code).set({
        owner, code, revision:1, state:'lobby', tvConnected:true, createdAt:firebase.database.ServerValue.TIMESTAMP
    });
    return code;
}

async function joinRoom(roomCode, playerName, avatar) {
    const playerId = await seatIdentity();
    const ref = getRoomRef(roomCode).child('players/'+playerId);
    const colors = ['#FF6B6B','#4ECDC4','#45B7D1','#96CEB4','#FFEAA7','#DDA0DD','#98D8C8','#F7DC6F'];
    const color = colors[Math.floor(Math.random()*colors.length)];
    try {
        await ref.set({
            name:playerName, avatar, color, isHost:false, score:0, connected:true,
            joinedAt:firebase.database.ServerValue.TIMESTAMP
        });
    } catch (error) {
        if (/permission/i.test(error.message)) throw new Error('Room unavailable. Check the code and TV connection.');
        throw error;
    }
    return {playerId,color,isHost:false};
}

function getRoomRef(roomCode) {
    return db.ref(`rooms/${roomCode}`);
}

// ─── Presence / Disconnect ─────────────────────────────────────

function setupPresence(roomCode, playerId) {
    const connRef = db.ref(`rooms/${roomCode}/players/${playerId}/connected`);
    const connectedRef = db.ref('.info/connected');

    connectedRef.on('value', (snap) => {
        if (snap.val() === true) {
            connRef.onDisconnect().set(false);
            connRef.set(true);
        }
    });
}

// ─── Game State Helpers ────────────────────────────────────────

function updateGameState(roomCode, updates) {
    return db.ref(`rooms/${roomCode}/gameState`).update(updates);
}

function setRoomState(roomCode, state) {
    return db.ref(`rooms/${roomCode}/state`).set(state);
}

function setRoomGame(roomCode, gameName) {
    return db.ref(`rooms/${roomCode}/game`).set(gameName);
}

function playerAction(roomCode, playerId, action) {
    return db.ref(`rooms/${roomCode}/gameState/actions`).push({
        playerId: playerId,
        action: {type:'arcade',...action},
        timestamp: firebase.database.ServerValue.TIMESTAMP
    });
}

// Wipe gameState between games so stale actions don't re-fire child_added
// listeners when the next game attaches its handlers.
function resetGameState(roomCode) {
    return db.ref(`rooms/${roomCode}/gameState`).set({});
}

// If the current host disconnects, promote another connected player.
function setupHostTransfer(roomCode) {
    const roomRef = db.ref(`rooms/${roomCode}`);
    let host = null;
    roomRef.child('players').on('value', snap=>{
        const players = snap.val() || {};
        if (players[host]?.connected) return;
        const next = Object.keys(players).filter(id=>players[id].connected)
            .sort((a,b)=>players[a].joinedAt-players[b].joinedAt)[0] || null;
        if (next===host) return;
        const updates = {host:next,hostRequest:null};
        if (host && players[host]) updates[`players/${host}/isHost`]=false;
        if (next) updates[`players/${next}/isHost`]=true;
        host=next;
        roomRef.update(updates);
    });
}

// TV abandonment: when the display closes, mark the room closed so stale rooms
// can be garbage-collected (and new joiners get a clear error instead of
// joining a dead room). We keep the record for a short grace period in case
// the TV reconnects.
function setupRoomOwnership(roomCode) {
    const roomRef = db.ref(`rooms/${roomCode}`);
    const aliveRef = roomRef.child('tvConnected');
    const connectedRef = db.ref('.info/connected');

    connectedRef.on('value', (snap) => {
        if (snap.val() !== true) return;
        aliveRef.onDisconnect().set(false);
        roomRef.child('closedAt').onDisconnect().set(firebase.database.ServerValue.TIMESTAMP);
        aliveRef.set(true);
        roomRef.child('closedAt').set(null);
    });
}
