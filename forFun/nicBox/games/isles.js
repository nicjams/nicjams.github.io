// Ports use a stable continent offset so the TV and phone share one route graph.
const continents=[
    {name:'Northglass',color:'#80c9ed',ports:['Frost','Pike','Opal','Slate','Aurora','Drift','Seal','Tarn']},
    {name:'Wildmere',color:'#77d59d',ports:['Moss','Briar','Lark','Cedar','Grove','Fern','Vale','Ivy']},
    {name:'Sunreach',color:'#efb663',ports:['Dune','Flint','Brass','Saffron','Dawn','Sand','Oasis','Clay']},
    {name:'Ashfall',color:'#e78772',ports:['Ember','Cinder','Fang','Basalt','Blaze','Coal','Crag','Ruby']},
    {name:'Moonveil',color:'#bc9eed',ports:['Iris','Luna','Shade','Violet','Star','Mist','Dusk','Echo']},
    {name:'Pearlsea',color:'#58cec9',ports:['Tern','Kite','Shell','Shoal','Pearl','Haven','Cove','Reef']}
];
const islandNames=continents.flatMap(c=>c.ports);
const isleColors=['#ff927d','#73dfff','#bdef79','#d5adff','#ffdc5e','#ffa6d8'];
const isleMarks=['●','◆','▲','■','✚','⬟'];
const beacons=continents.map((_,i)=>8*i+4);
const regionOf=i=>Math.floor(i/8);
const domestic=[[0,1],[1,2],[0,3],[1,3],[1,4],[2,4],[3,4],[3,5],[3,6],[4,6],[4,7],[5,6],[6,7]];
const crossings=[[2,8],[7,13],[10,16],[15,21],[26,32],[31,37],[34,40],[39,45],
    [5,24],[7,26],[13,32],[15,34],[21,40],[23,42]];
const seaRoutes=[...crossings,...continents.flatMap((_,k)=>domestic.map(pair=>pair.map(i=>k*8+i)))];
const portOffsets=[[74,89],[192,79],[312,99],[122,178],[267,177],[68,265],[191,258],[320,268]];
const islandXY=islandNames.map((_,i)=>{
    const k=regionOf(i), [x,y]=portOffsets[i%8];
    return [x+400*(k%3)+Math.round(8*Math.sin(i*7)),y+340*Math.floor(k/3)+Math.round(6*Math.cos(i*3))];
});

function linkedIsles(a,b) {
    return seaRoutes.some(([i,j])=>(a===i&&b===j)||(a===j&&b===i));
}
function isleStats(lands,team) {
    const counts=continents.map(()=>0);
    let lights=0;
    lands.forEach((land,i)=>{
        if (land.team!==team) return;
        counts[regionOf(i)]++;
        if (beacons.includes(i)) lights++;
    });
    const count=counts.reduce((a,b)=>a+b,0);
    const held=counts.filter(n=>n===8).length;
    return {count,counts,held,score:count+2*lights+5*held,reinforce:3+2*held};
}

function initialLands(n) {
    const order=[...mix('012345'.slice(0,n))].map(Number);
    // Each crew has the same number of home regions, beacons and outposts.
    // Surplus regions are neutral in four- and five-player campaigns.
    const ring=[0,1,2,5,4,3];
    const homes=n===4?[0,1,4,3]:n===5?ring.slice(0,5):ring;
    const lands=islandNames.map(()=>({team:-1,troops:2}));
    homes.forEach((k,j)=>{
        const owner=order[j%n];
        const previous=homes[(j+homes.length-1)%homes.length];
        const foreign=order[(j+n-1)%n];
        const gateway=crossings.find(pair=>pair.some(i=>regionOf(i)===k)&&pair.some(i=>regionOf(i)===previous));
        const entry=gateway?.find(i=>regionOf(i)===k)??8*k;
        const flank=8*k+({0:3,2:1,5:3,7:6}[entry%8]);
        for (let i=k*8;i<k*8+8;i++) lands[i].team=i===entry||i===flank?foreign:owner;
    });
    return lands;
}

class BannerIsles extends TableGame {
    constructor(...args) {
        super(...args);
        this.s.lands=initialLands(this.ids.length);
        this.ids.forEach((id,i)=>{
            const dot=this.area.ownerDocument?.getElementById('score-'+id)?.querySelector('.score-color');
            if (dot) dot.style.background=isleColors[i];
        });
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
        if (s.phase!=='play' || i!==s.turn) return;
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
        const oldTeam=dest.team;
        const region=regionOf(to);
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
        const lost=oldTeam>=0 && s.stats[oldTeam].counts[region]===8;
        this.recount();
        if (oldTeam!==dest.team) {
            if (lost) s.note+=' '+continents[region].name+' bonus lost.';
            if (s.stats[i].counts[region]===8) s.note+=' '+continents[region].name+' secured! +5 points, +2 reserves.';
        }
        if (s.stats.filter(stat=>stat.count).length===1) {
            s.note=s.names[i]+' rules the islands!';
            return this.finish();
        }
        if (--s.moves===0) return this.advance();
        this.publish();
    }

    render() {
        const s=this.s;
        this.area.innerHTML=`<section class="table-game isle-tv">${tableHeading(s,'Banner Isles',10)}
            <div class="isle-layout">${seaChart(s)}
                <aside>${fleetLegend(s)}<strong>${islePrompt(s)}</strong>${battleLog(s)}
                <p class="isle-reward">Full continent · +5 points<br>+2 reserves each turn</p>
                ${isleGuide()}</aside></div></section>`;
    }
}

const coasts=[
    'M20 69L64 38 108 54 142 30 185 44 238 25 273 62 331 47 372 74 352 114 369 136 324 174 355 200 344 216 382 268 353 305 270 313 232 286 174 319 126 293 52 319 16 278 27 227 69 198 39 159 50 137 14 111Z',
    'M13 80L41 46 96 36 134 54 176 28 220 39 233 59 294 44 359 71 375 118 350 163 320 168 331 203 377 235 369 285 346 312 275 301 250 271 227 285 215 315 162 304 147 283 77 321 20 299 11 266 44 216 61 207 49 168 78 143 32 127Z',
    'M10 104L29 52 101 44 125 62 155 30 214 27 241 45 282 69 310 41 361 61 381 111 349 148 329 143 342 187 305 211 359 221 377 292 318 319 253 303 218 291 157 315 128 284 91 292 45 317 14 274 43 222 22 197 79 157 52 133Z'
];
function continentOwner(s,k) {
    return s.stats.findIndex(stat=>stat.counts[k]===8);
}

function seaChart(s,focus=-1,from=-1,to=-1,active=false) {
    const world=focus===-1;
    const w=world?1200:400, h=world?680:340;
    const x0=world?0:focus%3*400, y0=world?0:Math.floor(focus/3)*340;
    const visible=i=>world||regionOf(i)===focus;
    const coast=continents.map((c,k)=>{
        if (!world && k!==focus) return '';
        const owner=continentOwner(s,k);
        const color=isleColors[owner]||c.color;
        const mirror=k>=3?'translate(400 0) scale(-1 1)':'';
        return `<g transform="translate(${400*(k%3)} ${340*Math.floor(k/3)})">
            <path d="${coasts[k%3]}" transform="${mirror}" fill="${color}" fill-opacity=".19" stroke="${color}" stroke-opacity=".64" stroke-width="2" stroke-linejoin="round"/>
            <path d="${coasts[k%3]}" transform="${mirror}" fill="none" stroke="${color}" stroke-opacity=".13" stroke-width="11"/>
            <text x="200" y="22" text-anchor="middle" fill="${color}" font-size="20" font-weight="800" letter-spacing="2">${c.name.toUpperCase()}${owner<0?'':' '+isleMarks[owner]}</text>
        </g>`;
    }).join('');
    const lines=seaRoutes.map(([i,j])=>{
        if (!visible(i)||!visible(j)) return '';
        const [x,y]=islandXY[i], [u,v]=islandXY[j];
        const highlight=from===i||from===j;
        const abroad=regionOf(i)!==regionOf(j);
        return `<line x1="${x}" y1="${y}" x2="${u}" y2="${v}" stroke="${highlight?'#fff49b':abroad?'#ffe6ad':'#b9d5e3'}" stroke-width="${highlight?6:3}" stroke-dasharray="${abroad?'6 6':'none'}" opacity="${highlight||abroad?1:.7}"/>`;
    }).join('');
    const ports=islandXY.map(([x,y],i)=>{
        if (!visible(i)) return '';
        const {team,troops}=s.lands[i];
        const adjacent=!s.supply&&linkedIsles(from,i);
        const ready=active && (adjacent || (team===s.turn && (s.supply||troops>1)));
        const harbor=!world && crossings.some(edge=>edge.includes(i))?' ↗':'';
        const flag=beacons.includes(i)?'★ ':'';
        const owner=team<0?'Neutral':s.names[team];
        return `<button data-port="${i}" ${ready?'':'disabled'} style="left:${(x-x0)*100/w}%;top:${(y-y0)*100/h}%;--crew:${isleColors[team]||'#dedfd1'}"
            class="${from===i?'origin':to===i?'target':adjacent?'nearby':''}">
            <b>${isleMarks[team]||'◇'} ${Number(troops)}</b><span>${flag}${islandNames[i]}${harbor}</span>
            <span class="port-owner">${escapeHtml(owner)}</span></button>`;
    }).join('');
    return `<div class="sea-chart ${world?'world':'region'}"><svg viewBox="${x0} ${y0} ${w} ${h}" aria-hidden="true">${coast}${lines}</svg>${ports}</div>`;
}

function fleetLegend(s) {
    return '<div class="fleets">'+s.names.map((name,i)=>{
        const stats=s.stats[i];
        const bonus=stats.held?' · +'+2*stats.held+' reserves':'';
        return `<div style="--crew:${isleColors[i]}" class="${s.turn===i?'at-helm':''}">
            <strong>${isleMarks[i]} ${escapeHtml(name)}${s.seat===i?' (you)':''}</strong>
            <b>${stats.count?Number(stats.score)+' pts':'Out'}</b>
            <small>${Number(stats.count)} territories${bonus}</small></div>`;
    }).join('')+'</div>';
}

function islePrompt(s) {
    if (s.phase==='end') return 'Final standings';
    if (s.supply) return 'Place '+Number(s.supply)+' reinforcements';
    return Number(s.moves)+(s.moves===1?' order':' orders')+' left · Raid or transfer';
}
function battleLog(s) {
    const dice=arr=>arr.map(n=>'⚀⚁⚂⚃⚄⚅'[n-1]).join(' ');
    return `<div class="battle-log">${s.dice?`<strong>Raid ${dice(s.dice.attack)} · Guard ${dice(s.dice.defense)}</strong>`:''}
        ${escapeHtml(s.note||'Control all eight territories to claim a continent.')}</div>`;
}
function isleGuide() {
    return `<details><summary>How to play</summary><p>Place reserves, then issue two orders. Select a source with at least two troops and a connected destination. Solid lines connect local ports. Dotted routes cross the sea. On your phone, select a port marked ↗ to see sea routes. Friendly routes transfer troops. Gray ports are neutral.</p>
        <p>Raids roll one die per committed troop (up to 3) against up to 2 guards. Highest die wins, ties favor guards. A win removes up to two guards. Clear the territory to move your raiders in. A loss costs one troop.</p>
        <p>Each territory is worth 1 point, with +2 for a ★ beacon. Control all eight territories on a continent for +5 points and +2 reserves on top of your base 3 each turn. Lose a territory and the bonus ends. Lead after ten rounds or eliminate every rival.</p></details>`;
}

function continentTabs(s,focus) {
    return '<nav class="continent-tabs" aria-label="Continents">'+continents.map((c,k)=>{
        const i=continentOwner(s,k);
        const count=Number(s.stats[s.seat].counts[k]);
        return `<button data-region="${k}" aria-pressed="${k===focus}" style="--tint:${c.color}">
            ${c.name}<small>${i<0?count+'/8 held':isleMarks[i]+' '+(i===s.seat?'Yours':escapeHtml(s.names[i]))}</small></button>`;
    }).join('')+'</nav>';
}

function overseas(s,from) {
    if (s.supply || from<0) return '';
    const ports=crossings.filter(edge=>edge.includes(from)).map(edge=>edge.find(i=>i!==from));
    if (!ports.length) return '';
    return '<div class="overseas">Sea route '+ports.map(i=>{
        const {team,troops}=s.lands[i];
        return `<button data-sail="${i}" style="--crew:${isleColors[team]||'#dedfd1'}">${continents[regionOf(i)].name} · ${islandNames[i]} ${isleMarks[team]||'◇'} ${Number(troops)} ↗</button>`;
    }).join('')+'</div>';
}

function isleController(body,s,send) {
    let from=-1,to=-1;
    const active=s.phase==='play'&&s.turn===s.seat;
    const source=i=>s.lands[i].team===s.seat&&(s.supply||s.lands[i].troops>1);
    const counts=s.stats[s.seat].counts;
    let focus=counts.indexOf(Math.max(...counts));
    const last=Number(body.dataset.isleFocus);
    if (body.dataset.isleSession===String(s.session) && counts[last]) focus=last;
    const remember=()=>{
        body.dataset.isleSession=s.session;
        body.dataset.isleFocus=focus;
    };
    function draw() {
        const ready=from>=0&&(s.supply||to>=0);
        const limit=s.supply || (from>=0?s.lands[from].troops-1:0);
        const order=s.supply?'Reinforce':to<0?'Choose route':s.lands[to].team===s.seat?'Transfer':'Raid';
        const prompt=from<0?(s.supply?'Choose your territory':'Pick a source with 2+ troops'):
            ready?order+' · '+islandNames[s.supply?from:to]:islandNames[from]+' → Tap a neighbor';
        const stats=s.stats[s.seat];
        body.innerHTML=`<section class="table-game isle-phone">${tableHeading(s,'Banner Isles',10)}
            <div class="crew-strip" style="--crew:${isleColors[s.seat]}">${isleMarks[s.seat]} You · ${Number(stats.count)} territories · ${Number(stats.held)} continents · ${Number(stats.count?stats.reinforce:0)} reserves/turn</div>
            ${continentTabs(s,focus)}
            ${seaChart(s,focus,from,to,active)}
            ${active?`<strong>${prompt}</strong>${overseas(s,from)}<div class="board-tools">
            ${ready?`<select aria-label="Troops">${Array.from({length:limit},(_,k)=>`<option ${k===limit-1?'selected':''}>${k+1}</option>`).join('')}</select>
            <button data-order="go">${order}</button>`:''}
            ${from>=0?'<button data-order="cancel">Cancel</button>':''}
            ${!s.supply?'<button data-order="pass">End turn</button>':''}</div>`:''}
            <p>${islePrompt(s)}</p>${battleLog(s)}
            <p class="isle-reward">Full continent · +5 points and +2 reserves per turn</p>
            ${fleetLegend(s)}${isleGuide()}</section>`;
    }
    draw();
    const click=e=>{
        const b=e.target.closest('button');
        if (!b || b.disabled) return;
        const {port,order,region,sail}=b.dataset;
        if (region!==undefined) {
            focus=Number(region);
            if (s.supply || !crossings.some(edge=>edge.includes(from) && edge.some(j=>regionOf(j)===focus))) from=-1;
            to=-1;
            remember();
            draw();
            return;
        }
        if (!active) return;
        if (order==='pass') return send({pass:true});
        if (order==='go') {
            remember();
            return send({from,to,amount:Number(body.querySelector('select').value),place:!!s.supply});
        }
        if (order==='cancel') from=to=-1;
        if (sail!==undefined) {
            to=Number(sail);
            focus=regionOf(to);
        }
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
