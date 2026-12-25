// Four north–south chains. The dotted crossings are the only inter-chain sea routes.
const islandNames=['Reef','Briar','Opal','Kite','Juniper','Dusk','Pearl','Lark',
    'Iris','Moss','Tern','Haven','Frost','Star','Dune','Cove','Pine','Ember','Gale','Dawn'];
const isleColors=['#ff997e','#7ce3ff','#c2ed84','#d5b2ff'];
const isleMarks=['●','◆','▲','■'];
const beacons=[5,7,12,14];
const seaRoutes=[[0,1],[1,6],[2,3],[4,5],[5,6],[6,7],[8,9],[9,10],[10,11],
    [12,13],[13,14],[14,15],[16,17],[17,14],[18,19]];
for (let i=0;i<16;i++) seaRoutes.push([i,i+4]);
const islandXY=[[68,57],[185,71],[325,48],[455,66],[86,163],[204,178],[311,160],[442,182],
    [59,282],[179,291],[339,273],[460,302],[88,397],[196,412],[307,384],[426,414],
    [64,516],[173,535],[328,504],[456,529]];

function linkedIsles(a,b) {
    return seaRoutes.some(([i,j])=>(a===i&&b===j)||(a===j&&b===i));
}
function isleStats(lands,team) {
    const owned=lands.map((land,i)=>land.team===team?i:-1).filter(i=>i>=0);
    const lights=owned.filter(i=>beacons.includes(i)).length;
    const chains=[0,1,2,3].filter(x=>owned.filter(i=>i%4===x).length===5).length;
    return {count:owned.length,score:owned.length+2*lights+4*chains,reinforce:3+chains};
}

class BannerIsles extends TableGame {
    constructor(...args) {
        super(...args);
        // Balanced starts, with one beacon each and neutral islands for three crews.
        const s=this.s;
        const owners={
            2:[0,0,1,1, 0,0,1,1, 0,0,1,1, 0,0,1,1, 0,0,1,1],
            3:[0,0,1,1, 0,0,1,1, 0,0,-1,1, -1,2,2,1, 2,2,2,2],
            4:[0,0,1,1, 0,0,1,1, 0,2,1,3, 2,2,3,3, 2,2,3,3]
        }[this.ids.length];
        const order=mix(this.ids.map((_,i)=>i).join(''));
        s.lands=owners.map(i=>({team:i<0?-1:Number(order[i]),troops:2}));
        this.recount();
        this.nextPhase();
        this.publish();
    }

    recount() {
        this.s.stats=this.ids.map((id,i)=>isleStats(this.s.lands,i));
        this.s.stats.forEach((stat,i)=>this.score(i,stat.score));
    }

    nextPhase() {
        const s=this.s;
        s.supply=s.stats[s.turn].reinforce;
        s.moves=2;
    }

    advance() {
        const s=this.s;
        do {
            s.turn=(s.turn+1)%this.ids.length;
            if (!s.turn) {
                if (s.round===10) return this.finish();
                s.round++;
            }
        } while (!s.stats[s.turn].count);
        this.nextPhase();
        this.publish();
    }

    roll(count) {
        return Array.from({length:count},()=>1+Math.floor(Math.random()*6)).sort((a,b)=>b-a);
    }

    move(i,a) {
        const s=this.s;
        const {from,to,amount}=a;
        if (a.pass===true && !s.supply) return this.advance();
        if (!Number.isInteger(from) || s.lands[from]?.team!==i) return;
        const origin=s.lands[from];
        if (s.supply) {
            if (a.place!==true || !Number.isInteger(amount) || amount<1 || amount>s.supply) return;
            origin.troops+=amount;
            s.supply-=amount;
            s.note=s.names[i]+' reinforced '+islandNames[from]+' +'+amount;
            s.dice=null;
            return this.publish();
        }
        if (!linkedIsles(from,to) || !Number.isInteger(amount) || amount<1 || amount>=origin.troops) return;
        const dest=s.lands[to];
        const route=islandNames[from]+' → '+islandNames[to];
        s.dice=null;
        if (dest.team===i) {
            dest.troops+=amount;
            origin.troops-=amount;
            s.note=route+' · moved '+amount;
        } else {
            const attack=this.roll(Math.min(3,amount));
            const defense=this.roll(Math.min(2,dest.troops));
            s.dice={attack,defense};
            // Highest die wins, defender holds ties. A win removes up to two guards.
            if (attack[0]>defense[0]) {
                const loss=Math.min(2,dest.troops);
                dest.troops-=loss;
                s.note=route+' · defenders lost '+loss;
                if (!dest.troops) {
                    origin.troops-=amount;
                    dest.troops=amount;
                    dest.team=i;
                    s.note=s.names[i]+' captured '+islandNames[to]+'!';
                }
            } else {
                origin.troops--;
                s.note=route+' · raid repelled, attacker lost 1';
            }
        }
        this.recount();
        if (s.stats.filter(stat=>stat.count).length===1) {
            s.note=s.names[i]+' rules the islands!';
            return this.finish();
        }
        if (--s.moves===0) return this.advance();
        this.publish();
    }

    render() {
        this.area.innerHTML=`<section class="table-game isle-tv">${tableHeading(this.s,'Banner Isles',10)}
            <div class="isle-layout">${seaChart(this.s)}<div>${fleetLegend(this.s)}${battleLog(this.s)}
            <p>${islePrompt(this.s)}</p>${isleGuide()}</div></div></section>`;
    }
}

function seaChart(s,from=-1,to=-1,active=false) {
    const lines=seaRoutes.map(([i,j])=>{
        const [x,y]=islandXY[i], [u,v]=islandXY[j];
        const highlight=from===i||from===j;
        return `<line x1="${x}" y1="${y}" x2="${u}" y2="${v}" stroke="${highlight?'#fff6a5':'#8bb9cc'}" stroke-width="${highlight?6:3}" stroke-dasharray="${j-i===4?'none':'6 6'}"/>`;
    }).join('');
    const islands=islandXY.map(([x,y],i)=>{
        const {team,troops}=s.lands[i];
        const ready=active && ((team===s.turn && (s.supply||troops>1)) || (!s.supply&&linkedIsles(from,i)));
        const flag=beacons.includes(i)?'★ ':'';
        return `<button data-port="${i}" ${ready?'':'disabled'} style="left:${x/5.2}%;top:${y/5.9}%;--crew:${isleColors[team]||'#ddddcf'}"
            class="${from===i?'origin':to===i?'target':linkedIsles(from,i)&&!s.supply?'nearby':''}">
            <b>${isleMarks[team]||'◇'} ${Number(troops)}</b><span>${flag}${islandNames[i]}</span></button>`;
    }).join('');
    return `<div class="sea-chart"><svg viewBox="0 0 520 590" aria-hidden="true">${lines}</svg>${islands}</div>`;
}
function fleetLegend(s) {
    return '<div class="fleets">'+s.names.map((name,i)=>
        `<span style="--crew:${isleColors[i]}">${isleMarks[i]} ${escapeHtml(name)} · ${Number(s.stats[i].score)}${s.seat===i?' (you)':''}</span>`).join('')+'</div>';
}
function islePrompt(s) {
    if (s.phase==='end') return 'Final standings';
    if (s.supply) return 'Place '+Number(s.supply)+' reinforcements';
    return Number(s.moves)+' orders left · Raid or transfer';
}
function battleLog(s) {
    const dice=arr=>arr.map(n=>'⚀⚁⚂⚃⚄⚅'[n-1]).join(' ');
    return `<div class="battle-log">${s.dice?`<strong>Raid ${dice(s.dice.attack)} · Guard ${dice(s.dice.defense)}</strong>`:''}
        ${escapeHtml(s.note||'Claim the four chains')}</div>`;
}
function isleGuide() {
    return `<details><summary>How to play</summary><p>Place your reserves, then issue two orders. Tap a source with at least two troops and a connected destination. Friendly routes transfer troops. Raids roll one die per committed troop (up to 3) against up to 2 guards. Highest die wins, ties favor guards. A win removes up to two guards. Clear the island to move your raiders in. A loss costs one troop.</p>
        <p>1 point per island, +2 per ★ beacon. All five islands on a solid line give +4 and an extra reinforcement. Lead after ten rounds or eliminate every rival.</p></details>`;
}

function isleController(body,s,send) {
    let from=-1,to=-1;
    const active=s.phase==='play'&&s.turn===s.seat;
    const source=i=>s.lands[i].team===s.seat&&(s.supply||s.lands[i].troops>1);
    function draw() {
        const ready=from>=0&&(s.supply||to>=0);
        const limit=s.supply || (from>=0?s.lands[from].troops-1:0);
        const order=s.supply?'Reinforce':to<0?'Choose route':s.lands[to].team===s.seat?'Transfer':'Raid';
        const prompt=from<0?(s.supply?'Choose your island':'Pick a source with 2+ troops'):
            ready?order+' · '+islandNames[s.supply?from:to]:islandNames[from]+' → Tap a neighbor';
        body.innerHTML=`<section class="table-game isle-phone">${tableHeading(s,'Banner Isles',10)}
            ${fleetLegend(s)}${seaChart(s,from,to,active)}
            ${active?`<strong>${prompt}</strong><div class="board-tools">
            ${ready?`<select aria-label="Troops">${Array.from({length:limit},(_,k)=>`<option ${k===limit-1?'selected':''}>${k+1}</option>`).join('')}</select>
            <button data-order="go">${order}</button>`:''}
            ${from>=0?'<button data-order="cancel">Cancel</button>':''}
            ${!s.supply?'<button data-order="pass">End turn</button>':''}</div>`:''}
            <p>${islePrompt(s)}</p>${battleLog(s)}${isleGuide()}</section>`;
    }
    draw();
    const click=e=>{
        const b=e.target.closest('button');
        if (!active || !b || b.disabled) return;
        const {port,order}=b.dataset;
        if (order==='pass') return send({pass:true});
        if (order==='go') return send({from,to,amount:Number(body.querySelector('select').value),place:!!s.supply});
        if (order==='cancel') from=to=-1;
        if (port!==undefined) {
            const i=Number(port);
            if (!s.supply && linkedIsles(from,i)) to=i;
            else if (source(i)) { from=i; to=-1; }
        }
        draw();
    };
    body.addEventListener('click',click);
    return ()=>body.removeEventListener('click',click);
}
