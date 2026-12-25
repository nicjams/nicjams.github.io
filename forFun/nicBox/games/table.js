// Keep dictionary downloads off the lobby and non-word game startup paths.
let wordListReady;
function loadWordList() {
    if (typeof houseWords!=='undefined') return Promise.resolve();
    if (!wordListReady) {
        wordListReady=new Promise((resolve,reject)=>{
            const script=document.createElement('script');
            script.src='games/words.js?v=table1';
            script.onload=()=>resolve();
            script.onerror=()=>{
                wordListReady=null;
                reject(new Error('Dictionary unavailable'));
            };
            document.head.append(script);
        });
    }
    return wordListReady;
}

// The TV validates moves and sends each player the shared board plus their own rack.
class TableGame {
    constructor(room,players,area,game) {
        this.room=room;
        this.players=players;
        this.ids=Object.keys(players);
        this.area=area;
        this.game=game;
        this.s={kind:game.id,names:Object.values(players).map(p=>p.name),
            round:1,turn:0,rev:0,phase:'play',note:'',session:revision};
        this.actions=getRoomRef(room).child('gameState/actions');
        this.actions.on('child_added',snap=>{
            const {playerId,action}=snap.val();
            const i=this.ids.indexOf(playerId);
            if (i<0 || this.s.phase!=='play' || action?.type!==this.s.kind ||
                action.session!==this.s.session || action.rev!==this.s.rev) return;
            if (this.s.kind!=='weave' && i!==this.s.turn) return;
            this.move(i,action);
        });
    }

    score(i,total) {
        const id=this.ids[i];
        if (this.players[id].score===total) return;
        this.players[id].score=total;
        updateScoreDisplay(id,total);
    }

    publish() {
        this.s.rev++;
        const patch={actions:null};
        this.ids.forEach((id,i)=>{
            patch['table/'+id]={...this.s,seat:i,rack:this.racks?.[i] || ''};
        });
        updateGameState(this.room,patch);
        this.render();
    }

    finish() {
        this.s.phase='end';
        this.publish();
        gameDelay(this,endGame,5000);
    }

    cleanup() {
        clearInterval(this.clock);
        this.actions.off('child_added');
    }
}

function setupTableController(body,kind) {
    let dispose;
    watchGame('gameState/table/'+myPlayerId,snap=>{
        const state=snap.val();
        if (!state || state.kind!==kind || state.session!==hostRevision) return;
        dispose?.();
        const send=move=>playerAction(myRoom,myPlayerId,{
            ...move,type:kind,rev:state.rev,session:state.session
        }).catch(()=>showToast('Move failed. Check your connection.'));
        dispose=kind==='isles'?isleController(body,state,send):wordController(body,state,send);
    });
    subscriptions.push(()=>dispose?.());
}

function tableHeading(s,title,limit) {
    const status=s.phase==='end'?'Final board':s.turn===s.seat?'Your turn':escapeHtml(s.names[s.turn])+' to play';
    return `<div class="table-heading"><span>${title} · ${Number(s.round)}/${limit}</span><strong>${status}</strong></div>`;
}
