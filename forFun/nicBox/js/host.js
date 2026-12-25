// Phone-side remote. The room owner handles every change of game.
let players = {};
let hostState, hostGame, hostRevision, hostTimeout;
let tvOnline = false, phoneOnline = false;

function closeLibrary() {
    byId('preview').close();
    byId('host-library').close();
    clearTimeout(hostTimeout);
    launching = false;
}

function renderHost() {
    const enabled = myIsHost && !!hostRevision;
    byId('host-button').hidden = !enabled;
    document.body.classList.toggle('hosting',enabled);
    byId('role-badge').textContent = myIsHost?'★ Host':'Player';
    if (!enabled) return closeLibrary();
    const playing = hostState==='playing';
    const name = catalog.find(g=>g.id===hostGame)?.title;
    byId('host-button').textContent = '★ Host  ·  '+(playing?'Switch game':'Game library')+'  ›';
    byId('host-now').textContent = 'Room '+myRoom+(name?' · '+name:'');
    byId('host-end').hidden = !playing;
    byId('host-lobby').hidden = hostState!=='results';
    if (hostState==='lobby') byId('waiting-message').textContent = 'Room '+myRoom+' · Open the game library above to start.';
    refreshLibrary();
}

function hostScreenChanged(room) {
    closeLibrary();
    byId('search').value='';
    byId('filters').firstChild.click();
    byId('host-library').scrollTop=0;
    hostState=room.state;
    hostGame=room.game;
    hostRevision=room.revision;
    renderHost();
}

function setupHostControls(room) {
    byId('host-button').onclick=()=>{
        renderHost();
        if (myIsHost) byId('host-library').showModal();
    };
    byId('return-phone').onclick=()=>byId('host-library').close();
    byId('host-lobby').onclick=()=>requestGame('lobby');
    byId('host-end').onclick=()=>{
        if (confirm('End this game for everyone and show the scores?')) requestGame('end');
    };
    room.child('host').on('value',snap=>{
        myIsHost = snap.val()===myPlayerId;
        renderHost();
    });
    room.child('players').on('value',snap=>{
        const before=Object.keys(party()).length;
        players=snap.val() || {};
        if (myIsHost && before!==Object.keys(party()).length) refreshLibrary();
    });
    db.ref('.info/connected').on('value',snap=>phoneOnline=!!snap.val());
    room.child('tvConnected').on('value',snap=>tvOnline=!!snap.val());
    room.child('hostError').on('value',snap=>{
        if (launching && snap.val()?.revision===hostRevision) {
            closeLibrary();
            showToast(snap.val().message);
        }
    });
}

function selectGame(game) {
    if (fits(game)) requestGame(game.id);
}

async function requestGame(game) {
    if (!myIsHost || launching || !hostRevision) return;
    if (!phoneOnline || !tvOnline) {
        closeLibrary();
        return showToast('Check the TV and phone connections, then try again.');
    }
    launching=true;
    refreshLibrary();
    const revision=hostRevision;
    const fail=()=>{
        if (revision!==hostRevision || !launching) return;
        closeLibrary();
        showToast('The TV didn’t respond. Check your connection and try again.');
    };
    hostTimeout=setTimeout(fail,9000);
    try {
        await getRoomRef(myRoom).child('hostRequest').set({game,revision,uid:myPlayerId});
    } catch { fail(); }
}
