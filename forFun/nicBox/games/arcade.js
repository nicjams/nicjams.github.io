// The TV owns the rules and scores. Each phone submits a move for one revision.
const symbols = ['◆','●','▲','★'];
const peaks = [6,8,12,16,18];
function mix(str) {
    const a = [...str];
    for (let i=a.length-1;i>0;i--) {
        const j = Math.floor(Math.random()*(i+1));
        [a[i],a[j]] = [a[j],a[i]];
    }
    return a.join('');
}
function spend(rack, letters) {
    for (const c of letters) {
        if (!rack.includes(c)) return null;
        rack = rack.replace(c,'');
    }
    return rack;
}
function neighbor(a,b,width) {
    return Math.abs(a%width-b%width)+Math.abs(Math.floor(a/width)-Math.floor(b/width))===1;
}
function canClaim(board,i,seat) {
    return board[i]===seat || (board[i]%10!==seat &&
        board.some((v,j)=>v%10===seat && neighbor(i,j,5)));
}
class ArcadeGame {
    constructor(room,players,area,game) {
        this.room = room;
        this.players = players;
        this.ids = Object.keys(players);
        this.area = area;
        this.game = game;
        this.s = {kind:game.id, title:game.title, rules:game.rules, ids:this.ids,
            names:Object.values(players).map(p=>p.name), rev:0, round:1, note:'', phase:'move'};
        this.ref = getRoomRef(room).child('gameState/actions');
        this.ref.on('child_added',snap=>{
            const {playerId,action} = snap.val();
            if (this.ids.includes(playerId) && action?.rev===this.s.rev && this.s.phase==='move') {
                this.move(playerId,action);
            }
        });
        const s = this.s;
        if (game.id==='frontier') {
            s.board = Array(25).fill(0);
            [0,24,4,20].slice(0,this.ids.length).forEach((i,k)=>s.board[i]=k+11);
            this.landScores();
        } else if (game.id==='gravity') {
            s.board = Array(42).fill(0);
        } else {
            s.credits = this.ids.map(()=>12);
            this.round();
            return;
        }
        s.turn = 0;
        this.publish();
    }

    cleanup() {
        clearTimeout(this.timer);
        this.ref.off('child_added');
    }

    score(id,value) {
        this.players[id].score = value;
        updateScoreDisplay(id,value);
    }

    publish() {
        this.s.rev++;
        this.area.innerHTML = arcadeView(this.s);
        updateGameState(this.room,{arcade:this.s,actions:null});
    }

    finish(note) {
        this.s.note = note;
        this.s.phase = 'end';
        this.publish();
        gameDelay(this,endGame,3200);
    }

    round() {
        const s = this.s;
        s.note = '';
        s.phase = 'move';
        s.locked = {};
        this.entries = {};
        if (s.kind==='auction') {
            s.prize = [4,7,3,9,6][s.round-1];
        } else {
            this.code = Array.from({length:s.round+2},()=>Math.floor(Math.random()*4)).join('');
            s.flash = this.code;
            s.phase = 'watch';
            this.publish();
            this.timer = setTimeout(()=>{
                s.phase = 'move';
                s.flash = '';
                this.openRound();
            },3500);
            return;
        }
        this.openRound();
    }

    openRound() {
        const seconds = 20;
        this.s.seconds = seconds;
        this.publish();
        const revision = this.s.rev;
        const count = n=>{
            if (this.s.rev!==revision || !n) return;
            this.area.querySelector('h2').textContent=n+' seconds';
            gameDelay(this,()=>count(n-1),1000);
        };
        count(seconds);
        this.timer = setTimeout(()=>this.resolve(),seconds*1000);
    }

    resolve() {
        clearTimeout(this.timer);
        const s = this.s;
        s.phase = 'reveal';
        if (s.kind==='auction') {
            const bids = this.ids.map((id,i)=>{
                const bid = this.entries[id] || 0;
                s.credits[i] -= bid;
                return bid;
            });
            const high = Math.max(0,...bids.filter(v=>bids.indexOf(v)===bids.lastIndexOf(v)));
            if (high) {
                const i = bids.indexOf(high);
                this.score(this.ids[i],this.players[this.ids[i]].score+s.prize);
                s.note = s.names[i]+' wins '+Number(s.prize)+' moons!';
            } else s.note = 'No unique bid!';
            s.note += '  '+bids.map((v,i)=>s.names[i]+' '+v).join(' · ');
        } else {
            const correct = this.ids.filter(id=>this.entries[id]===this.code);
            correct.forEach(id=>this.score(id,this.players[id].score+this.code.length));
            s.flash = this.code;
            s.note = correct.length+' of '+this.ids.length+' correct';
        }
        this.publish();
        gameDelay(this,()=>{
            if (s.round===(s.kind==='echo'?6:5)) endGame();
            else { s.round++; this.round(); }
        },4000);
    }

    feedback(id,msg) {
        getRoomRef(this.room).child('gameState/messages/'+id).push({msg});
    }

    move(id,a) {
        const s = this.s, index = this.ids.indexOf(id);
        if (s.turn!==undefined) {
            if (index!==s.turn) return;
            return this.boardMove(id,a);
        }
        if (s.locked[id]) return;
        if (s.kind==='auction' && (!Number.isInteger(a.value)||a.value<0||a.value>s.credits[index])) return;
        if (s.kind==='echo' && (typeof a.value!=='string'||a.value.length!==this.code.length)) return;
        this.entries[id]=a.value;
        s.locked[id]=true;
        if (Object.keys(this.entries).length===this.ids.length) return this.resolve();
        updateGameState(this.room,{['arcade/locked/'+id]:true});
    }

    landScores() {
        this.ids.forEach((id,i)=>this.score(id,this.s.board.reduce((n,v,j)=>
            n+(v%10===i+1 ? (peaks.includes(j)?3:1) : 0),0)));
    }

    boardMove(id,a) {
        const s=this.s, b=s.board, seat=s.turn+1, name=s.names[s.turn];
        let i=a.cell;
        if (!Number.isInteger(i)||i<0||i>=b.length) return;
        if (s.kind==='gravity') {
            if (i>=7 || b[i]) return;
            while (i+7<42 && !b[i+7]) i+=7;
            b[i]=seat;
            for (const step of [1,6,7,8]) {
                const line=[i];
                for (const d of [step,-step]) {
                    for (let j=i+d;b[j]===seat && Math.abs(j%7-(j-d)%7)<=1;j+=d) line.push(j);
                }
                if (line.length>=4) {
                    s.line=line;
                    this.score(id,100);
                    return this.finish(name+' connected four!');
                }
            }
            if (b.every(Boolean)) return this.finish('Board full · draw');
        } else if (s.kind==='frontier') {
            if (!canClaim(b,i,seat)) return;
            if (b[i]===seat) { b[i]+=10; s.note=name+' built a fort'; }
            else if (b[i]>10) { b[i]-=10; s.note=name+' broke a fort'; }
            else { b[i]=seat; s.note=name+' claimed '+(peaks.includes(i)?'a peak':'land'); }
            this.landScores();
            if (this.ids.filter((_,k)=>b.some(v=>v%10===k+1)).length===1) return this.finish(name+' controls the ridge!');
        }
        s.last=i??-1;
        do {
            s.turn=(s.turn+1)%this.ids.length;
            if (!s.turn) s.round++;
        } while (s.kind==='frontier'&&!b.some(v=>v%10===s.turn+1));
        if (s.kind==='frontier'&&s.round>8) {
            s.round--;
            return this.finish(s.note+' · Final scores');
        }
        this.publish();
    }
}

function tiles(str) {
    return '<div class="rack">'+[...str].map(c=>'<b>'+escapeHtml(c)+'</b>').join('')+'</div>';
}

function arcadeView(s,phone=false) {
    const index = phone ? s.ids.indexOf(myPlayerId) : -1;
    const active = phone && s.phase==='move' && (s.turn===undefined ? !s.locked?.[myPlayerId] : index===s.turn);
    let status = {watch:'Memorize',reveal:'Round results',end:'Game over'}[s.phase];
    if (!status) status = s.turn!==undefined ? (active?'Your turn':escapeHtml(s.names[s.turn])+' to play')
        : (phone&&!active?'Locked in':phone?'Make your move':s.seconds+' seconds');
    let panel = '';
    if (s.board) {
        const land=s.kind==='frontier', drop=s.kind==='gravity';
        const size=land?5:7;
        panel += '<div class="arena '+s.kind+'" style="--size:'+size+'">';
        s.board.forEach((v,i)=>{
            const team=land?v%10:drop?Number(v):0;
            const enabled = active && (land?canClaim(s.board,i,index+1):!s.board[i%7]);
            const mark = land ? (peaks.includes(i)?'▲':'')+(team?team:'')+(v>10?'▪':'')
                : (v===1?'●':v===2?'◆':'');
            const highlight = s.last===i || s.line?.includes(i);
            panel += `<button data-cell="${drop?i%7:i}" class="team${team} ${highlight?'recent':''} ${v?'filled':''}"
                aria-label="${'ABCDEFGHI'[i%size]}${1+Math.floor(i/size)} ${escapeHtml(String(mark))}" ${enabled?'':'disabled'}>${escapeHtml(String(mark))}</button>`;
        });
        panel+='</div>';
        if (land || drop) panel+='<div class="legend">'+s.names.map((name,i)=>
            `<b class="team${i+1}">${drop?symbols[1-i]:i+1} ${escapeHtml(name)}</b>`).join('')+'</div>';
        if (land) panel+='<p>▲ Peak · ▪ Fort · Tap your own land to fortify</p>';
    } else if (s.kind==='auction') {
        panel='<div class="moon">☾ '+Number(s.prize)+'</div><p>Highest unique bid wins · All bids cost credits</p>';
        if (phone) panel+='<h3>'+Number(s.credits[index])+' credits left</h3>';
        if (active) panel+='<div class="keys">'+Array.from({length:s.credits[index]+1},(_,v)=>'<button data-bid="'+v+'">'+v+'</button>').join('')+'</div>';
    } else if (s.kind==='echo') {
        panel+=tiles(s.flash?[...s.flash].map(i=>symbols[i]).join(''):'·'.repeat(s.round+2));
        if (active) panel+='<div class="keys">'+symbols.map((c,i)=>'<button data-symbol="'+i+'">'+c+'</button>').join('')+'</div>';
    }
    return `<article class="arcade"><small>${escapeHtml(s.title)} · Round ${Number(s.round)}</small>
        <h2>${status}</h2>${panel}<strong role="status">${escapeHtml(s.note)}</strong><p>${escapeHtml(s.rules)}</p></article>`;
}

function setupArcadeController(body) {
    let rev;
    watchGame('gameState/arcade', snap=>{
        const s=snap.val();
        if (!s || (s.rev===rev && !s.locked?.[myPlayerId])) return;
        rev=s.rev;
        body.innerHTML=arcadeView(s,true);
        const send = move=>playerAction(myRoom,myPlayerId,{rev:s.rev,...move});
        let sequence='';
        body.onclick=e=>{
            const b=e.target.closest('button');
            if (!b || b.disabled) return;
            if ('cell' in b.dataset) return send({cell:Number(b.dataset.cell)});
            if ('symbol' in b.dataset && sequence.length<s.round+2) {
                body.querySelectorAll('.rack b')[sequence.length].textContent=b.textContent;
                sequence+=b.dataset.symbol;
                if (sequence.length===s.round+2) send({value:sequence});
            }
            if ('bid' in b.dataset) send({value:Number(b.dataset.bid)});
        };
    });
    const ref=getRoomRef(myRoom).child('gameState/messages/'+myPlayerId);
    const listener=ref.on('child_added',snap=>showToast(snap.val().msg));
    subscriptions.push(()=>{ref.off('child_added',listener);body.onclick=null;});
}
