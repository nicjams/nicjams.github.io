// Both games use a flat board. A dot is an empty square. Horizontal runs never wrap.
function wordStep(i,step,n) {
    const j=i+step;
    return j>=0 && j<n*n && neighbor(i,j,n) ? j : -1;
}

function wordRuns(board,n) {
    const runs=[];
    for (let i=0;i<board.length;i++) {
        if (board[i]==='.') continue;
        for (const d of [1,n]) {
            const prev=wordStep(i,-d,n);
            if (prev>=0 && board[prev]!=='.') continue;
            const cells=[];
            for (let j=i;j>=0 && board[j]!=='.';j=wordStep(j,d,n)) cells.push(j);
            if (cells.length>1) runs.push({cells,word:cells.map(j=>board[j]).join('')});
        }
    }
    return runs;
}

function connectedWords(board,n) {
    const first=board.search(/[A-Z]/);
    if (first<0) return false;
    const seen=new Set([first]);
    for (const i of seen) {
        for (const d of [1,-1,n,-n]) {
            const j=wordStep(i,d,n);
            if (j>=0 && board[j]!=='.') seen.add(j);
        }
    }
    return seen.size===board.replaceAll('.','').length;
}

function invalidRun(runs) {
    const invalid=runs.find(r=>!houseWords.has(r.word));
    if (!invalid) return null;
    return {error:invalid.word+(invalid.word.length<3?' needs at least 3 letters.':' isn’t in the dictionary.'),bad:invalid.cells};
}

function weaveCheck(board,rack) {
    if (typeof board!=='string' || !/^[A-Z.]{121}$/.test(board)) return {error:'Invalid layout.'};
    const used=board.replaceAll('.','');
    if (spend(rack,used)===null) return {error:'Use only your tiles.'};
    if (used.length<3) return {error:'Tap a square, then tap letters to build a word.'};
    if (!connectedWords(board,11)) return {error:'Join every tile into a single crossword.'};
    const runs=wordRuns(board,11);
    const invalid=invalidRun(runs);
    if (invalid) return invalid;
    if (runs.length<2) return {error:'Cross your word with another word.'};
    return {points:used.length,words:runs.map(r=>r.word)};
}

// Three intersecting five-letter words guarantee a solution. Players may use any layout.
function weaveDeal() {
    const pool=('PLANE BRICK FLAME GREEN HEART TRAIN PEACH NIGHT HOUSE STONE CLOUD SWEET MONEY '+
        'OCEAN CHEST DREAM TIGER HORSE SHIRT WHALE LEMON CHAIR SNAKE RIVER SPACE GLOVE '+
        'SHEEP BROWN TRAIL BREAD TABLE MATCH SOUND BIRDY CHARM EAGLE FIELD APPLE WATER '+
        'CHAIR SHORE EARTH RADIO GRASS GRAPE CANDY LIGHT FRUIT SHARK STORM CABIN ROBOT').split(' ')
        .filter(w=>houseWords.has(w));
    const pick=arr=>arr[Math.floor(Math.random()*arr.length)];
    const options=(c,avoid)=>pool.filter(w=>w[2]===c&&!avoid.includes(w));
    const centers=pool.filter(w=>w[1]!==w[3] && [1,3].every(k=>options(w[k],[w]).length));
    const center=pick(centers);
    const arms=[1,3].map(k=>pick(options(center[k],[center])));
    return {rack:mix(center+arms.map(w=>w.slice(0,2)+w.slice(3)).join('')),solution:[center,...arms]};
}

function timeLabel(seconds) {
    return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}

class WeaveRace extends TableGame {
    constructor(...args) {
        super(...args);
        this.start();
    }

    start() {
        const s=this.s;
        const deal=weaveDeal();
        this.solution=deal.solution;
        this.racks=this.ids.map(()=>deal.rack);
        this.best=this.ids.map(()=>0);
        this.layouts=this.ids.map(()=>'.'.repeat(121));
        this.base=this.ids.map(id=>this.players[id].score);
        this.deadline=Date.now()+120000;
        s.phase='play';
        s.note='';
        s.started=firebase.database.ServerValue.TIMESTAMP;
        this.publish();
        this.clock=setInterval(()=>{
            const left=Math.max(0,Math.ceil((this.deadline-Date.now())/1000));
            this.area.querySelector('time').textContent=timeLabel(left);
            if (!left) this.resolve();
        },250);
    }

    move(i,a) {
        if (Date.now()>=this.deadline) return this.resolve();
        const check=weaveCheck(a.board,this.racks[i]);
        if (!check.points || check.points<=this.best[i]) return;
        this.best[i]=check.points;
        this.layouts[i]=a.board;
        this.score(i,this.base[i]+check.points);
        if (check.points===13) return this.resolve(i);
        this.render();
    }

    resolve(winner) {
        if (this.s.phase!=='play') return;
        clearInterval(this.clock);
        if (winner!==undefined) this.score(winner,this.base[winner]+18);
        this.s.note=winner===undefined?'Time! One solution · '+this.solution.join(' / '):
            this.s.names[winner]+' finished first · +5 bonus';
        this.s.phase='reveal';
        this.publish();
        gameDelay(this,()=>{
            if (this.s.round===3) endGame();
            else { this.s.round++; this.start(); }
        },6500);
    }

    render() {
        const s=this.s;
        const live=s.phase==='play';
        const left=Math.max(0,Math.ceil((this.deadline-Date.now())/1000));
        this.area.innerHTML=`<section class="table-game race-tv">
            <div class="table-heading"><span>Race ${s.round}/3 · 13 tiles</span>
            ${live?'<time>'+timeLabel(left)+'</time>':'<strong>Round results</strong>'}</div>
            <h2>${live?'First complete crossword wins':escapeHtml(s.note)}</h2>
            ${live?letterRack(this.racks[0],true,false):''}
            <div class="racers">${s.names.map((name,i)=>`<div>
            <strong>${escapeHtml(name)} · ${this.best[i]}/13</strong>
            ${live?`<progress max="13" value="${this.best[i]}"></progress>`:wordGrid(this.layouts[i],11)}
            </div>`).join('')}</div>
            <p>Best connected crossword counts · 3+ letters per word · Finish first for +5</p></section>`;
    }
}

function tileValue(c) {
    return 'AEIONRSTL'.includes(c)?1:'UDGMP'.includes(c)?2:'BCHFYW'.includes(c)?3:'KV'.includes(c)?4:7;
}

function premium(i) {
    const x=Math.abs(i%13-6),y=Math.abs(Math.floor(i/13)-6);
    if (x+y===8 && Math.min(x,y)===3) return '2W';
    if ((x===6 && y===0)||(y===6 && x===0)||x===5&&y===5) return '3L';
    if ((x+y===4 && x!==y)||(x===y&&x===3)) return '2L';
    return '';
}

function trailCheck(base,board,rack) {
    if (typeof board!=='string'||!/^[A-Z.]{169}$/.test(board)) return {error:'Invalid board.'};
    const added=[];
    for (let i=0;i<169;i++) {
        if (board[i]===base[i]) continue;
        if (base[i]!=='.') return {error:'Existing tiles are fixed.'};
        added.push(i);
    }
    if (!added.length) return {error:'Tap a square, then your tiles. Tap the cursor to turn.'};
    const left=spend(rack,added.map(i=>board[i]).join(''));
    if (left===null) return {error:'Use only your tiles.'};
    const runs=wordRuns(board,13).filter(r=>r.cells.some(i=>added.includes(i)));
    if (!runs.some(r=>added.every(i=>r.cells.includes(i)))) return {error:'Play in one unbroken line.'};
    if (!connectedWords(board,13)) return {error:'Connect to the trail.'};
    const invalid=invalidRun(runs);
    if (invalid) return invalid;
    const scores=runs.map(({cells,word})=>{
        let sum=0,multiple=1;
        for (const j of cells) {
            const bonus=added.includes(j)?premium(j):'';
            if (bonus==='2W') multiple*=2;
            sum+=tileValue(board[j])*(bonus==='3L'?3:bonus==='2L'?2:1);
        }
        return {word,points:sum*multiple};
    });
    return {added,left,scores,points:scores.reduce((total,r)=>total+r.points,0)};
}

function refillRack(left='') {
    while (left.length<8) {
        const vowels=(left.match(/[AEIOU]/g)||[]).length;
        const pool=vowels<3?'AAEEIOU':'BCDDFFGGHHJKLLMMNNNPPQRRRSSSTTTVWWXYZ';
        left+=pool[Math.floor(Math.random()*pool.length)];
    }
    return mix(left);
}

class LetterTrails extends TableGame {
    constructor(...args) {
        super(...args);
        this.s.board='.'.repeat(82)+'TRAIL'+'.'.repeat(82);
        this.racks=this.ids.map(()=>refillRack());
        this.publish();
    }

    move(i,a) {
        const s=this.s;
        if (a.swap===true) {
            this.racks[i]=refillRack();
            s.note=s.names[i]+' exchanged tiles';
            s.last=[];
        } else {
            const result=trailCheck(s.board,a.board,this.racks[i]);
            if (result.error) return;
            this.score(i,this.players[this.ids[i]].score+result.points);
            this.racks[i]=refillRack(result.left);
            s.board=a.board;
            s.last=result.added;
            s.note=s.names[i]+' · '+result.scores.map(r=>r.word).join(' + ')+' · +'+result.points;
        }
        s.turn=(i+1)%this.ids.length;
        if (!s.turn && s.round===8) return this.finish();
        if (!s.turn) s.round++;
        this.publish();
    }

    render() {
        const s=this.s;
        this.area.innerHTML=`<section class="table-game trails-tv">${tableHeading(s,'Letter Trails',8)}
            ${wordGrid(s.board,13,{recent:s.last})}
            <strong>${escapeHtml(s.note || 'Build from TRAIL')}</strong>${bonusKey()}</section>`;
    }
}

function bonusKey() {
    return '<div class="word-key"><span>2L · double letter</span><span>3L · triple letter</span><span>2W · double word</span></div>';
}

function letterRack(rack,weave,interactive) {
    return `<div class="letter-rack ${weave?'loose':''}">${[...rack].map((c,i)=>
        `<button data-tile="${i}" ${interactive?'':'disabled'}>${escapeHtml(c)}${weave?'':'<sub>'+tileValue(c)+'</sub>'}</button>`).join('')}</div>`;
}

function wordGrid(board,n,{cursor=-1,step=1,base,bad=[],recent=[],interactive=false}={}) {
    const tag=interactive?'button':'span';
    const cells=[...board].map((c,i)=>{
        const filled=c!=='.';
        const bonus=!filled && n===13?premium(i):'';
        const active=i===cursor;
        const mark=filled?escapeHtml(c):active?(step===1?'→':'↓'):bonus;
        const value=filled && n===13?`<sub>${tileValue(c)}</sub>`:'';
        const classes=[filled?'ink':'',filled&&base?.[i]==='.'?'draft':'',bad.includes(i)?'bad':'',
            recent.includes(i)?'latest':'',active?'cursor':''].join(' ');
        const label=String.fromCharCode(65+i%n)+(1+Math.floor(i/n))+' '+mark;
        return `<${tag} data-spot="${i}" data-bonus="${bonus}" class="${classes}" aria-label="${label}">${mark}${value}</${tag}>`;
    }).join('');
    return `<div class="word-grid" style="--side:${n}">${cells}</div>`;
}

function wordController(body,s,send) {
    const weave=s.kind==='weave', n=weave?11:13;
    const active=s.phase==='play' && (weave || s.seat===s.turn);
    const base=weave?'.'.repeat(121):s.board;
    const key=['word-board',myRoom,myPlayerId,s.session,s.round,s.rev].join('-');
    let board=base, cursor=-1, step=1, rack=s.rack, best=0, clock, zoom=false;
    let history=[];
    if (active) {
        try {
            const saved=JSON.parse(sessionStorage.getItem(key));
            if (saved?.board?.length===base.length) {
                board=saved.board;
                best=saved.best;
            }
        } catch {}
    }
    const heading=weave?`<div class="table-heading"><span>Word Weave · ${Number(s.round)}/3</span><time></time></div>`
        :tableHeading(s,'Letter Trails',8);
    body.innerHTML=`<section class="table-game word-phone">${heading}
        <div class="board-tools">
            <button data-tool="zoom">Zoom in</button>
            ${active?'<button data-tool="turn">Across →</button><button data-tool="undo">Undo</button><button data-tool="clear">Recall</button>':''}
        </div>
        <div class="word-window"></div>
        <div class="word-report" role="status"></div>
        <div class="rack-holder"></div>
        <div class="board-tools">
            <button data-tool="shuffle">Shuffle</button>
            ${!weave&&active?'<button data-tool="swap">Swap & pass</button><button data-tool="play">Play</button>':''}
        </div>
        ${weave?'':bonusKey()}
        <p class="word-instruction"></p>
        </section>`;
    const root=body.querySelector('.word-phone');
    const find=selector=>root.querySelector(selector);
    const viewport=find('.word-window');
    const report=find('.word-report');
    let check;
    function paint() {
        const placed=[...board].filter((c,i)=>c!=='.' && base[i]==='.').join('');
        const remaining=spend(rack,placed);
        check=weave?weaveCheck(board,rack):trailCheck(base,board,rack);
        viewport.innerHTML=wordGrid(board,n,{base,cursor,step,interactive:active,bad:check.bad,recent:s.last});
        find('.rack-holder').innerHTML=letterRack(remaining||'',weave,active);
        if (active) {
            find('[data-tool=turn]').textContent=step===1?'Across →':'Down ↓';
            find('[data-tool=undo]').disabled=!history.length;
            find('[data-tool=clear]').disabled=!placed;
            if (!weave) {
                find('[data-tool=play]').disabled=!check.points;
                find('[data-tool=play]').textContent=check.points?'Play +'+check.points:'Play';
            }
        }
        report.classList.toggle('valid',!!check.points);
        if (!active) report.textContent=s.note || 'Waiting for the next turn';
        else if (weave) {
            best=Math.max(best,check.points||0);
            report.textContent='Best '+best+'/13 · '+(check.error || check.words.join(' + '));
        } else report.textContent=check.error || check.scores.map(r=>r.word+' +'+r.points).join(' · ');
        find('.word-instruction').textContent=weave?
            'Cross words of 3+ letters. Tap placed tiles to take them back. All 13 wins automatically.':
            (active?'Build in a straight line. Tap a new tile to recall it. Every word needs 3+ letters.':
                'Your rack · Plan your next move while you wait.');
        if (active) {
            try { sessionStorage.setItem(key,JSON.stringify({board,best})); } catch {}
        }
    }
    function edit(next,at,undo=false) {
        if (!undo) history.push({board,cursor,step});
        board=next;
        cursor=at;
        paint();
        if (weave && check.points) send({board});
        if (zoom && cursor>=0) find('.cursor')?.scrollIntoView({block:'nearest',inline:'nearest'});
    }
    function advance(i) {
        do { i=wordStep(i,step,n); } while (i>=0 && board[i]!=='.');
        return i;
    }
    root.onclick=e=>{
        const b=e.target.closest('button');
        if (!b || b.disabled) return;
        const {tool,spot,tile}=b.dataset;
        if (tool==='zoom') {
            zoom=!zoom;
            viewport.classList.toggle('zoom',zoom);
            b.textContent=zoom?'Fit board':'Zoom in';
            viewport.scrollTop=(viewport.scrollHeight-viewport.clientHeight)/2;
            viewport.scrollLeft=(viewport.scrollWidth-viewport.clientWidth)/2;
            return;
        }
        if (tool==='shuffle') { rack=mix(rack); paint(); return; }
        if (!active) return;
        if (tool==='play' && check.points) return send({board});
        if (tool==='swap' && confirm('Exchange all eight letters and use this turn?')) return send({swap:true});
        if (tool==='undo'&&history.length) {
            const previous=history.pop();
            step=previous.step;
            return edit(previous.board,previous.cursor,true);
        }
        if (tool==='clear') return edit(base,-1);
        if (tool==='turn') step=step===1?n:1;
        if (spot!==undefined) {
            const i=Number(spot);
            if (base[i]!=='.') cursor=advance(i);
            else if (board[i]!=='.') return edit(board.slice(0,i)+'.'+board.slice(i+1),i);
            else if (i===cursor) step=step===1?n:1;
            else cursor=i;
        }
        if (tile!==undefined) {
            if (cursor<0) { report.textContent='Tap an empty square first.'; return; }
            return edit(board.slice(0,cursor)+b.textContent[0]+board.slice(cursor+1),advance(cursor));
        }
        paint();
    };
    if (weave) {
        const offset=db.ref('.info/serverTimeOffset');
        let skew=0;
        const sync=offset.on('value',snap=>skew=Number(snap.val())||0);
        const tick=()=>find('time').textContent=active?
            timeLabel(Math.max(0,Math.ceil((s.started+120000-Date.now()-skew)/1000))):'Results';
        tick();
        clock=setInterval(tick,300);
        paint();
        return ()=>{clearInterval(clock);offset.off('value',sync);};
    }
    paint();
}
