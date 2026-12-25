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

function continentOwner(s,k) {
    return s.stats.findIndex(stat=>stat.counts[k]===8);
}

// Draw sea passages beneath the land, from one exposed shore to another.
const passages=crossings.map(([a,b])=>{
    const shore=i=>atlas[regionOf(i)].shores[i%8];
    const candidates=i=>shore(i).slice(Math.floor(shore(i).length*.18),Math.ceil(shore(i).length*.82));
    let best=Infinity,path;
    for (const [x,y] of candidates(a)) for (const [u,v] of candidates(b)) {
        const dx=u-x,dy=v-y,d=dx*dx+dy*dy;
        if (d>=best) continue;
        best=d;
        path=`M${x} ${y}q${dx/2-dy*.14} ${dy/2+dx*.14} ${dx} ${dy}`;
    }
    return `<path d="${path}"/>`;
}).join('');

function seaChart(s,focus=-1,from=-1,to=-1,active=false) {
    const world=focus===-1;
    const box=world?[0,0,1440,860]:atlas[focus].box;
    const layers=[],borders=[],labels=[];
    atlas.forEach(({cells,coast,labels:centers,title},k)=>{
        if (!world && k!==focus) return;
        const owner=continentOwner(s,k);
        layers.push(`<path class="shelf" d="${coast}"/><path class="shore" d="${coast}"/>`);
        if (world) labels.push(`<text class="continent" x="${title[0]}" y="${title[1]}" fill="${isleColors[owner]||continents[k].color}">${continents[k].name.toUpperCase()}${owner<0?'':' '+isleMarks[owner]}</text>`);
        cells.forEach((d,j)=>{
            const i=k*8+j,[x,y]=centers[j];
            const {team,troops}=s.lands[i];
            const adjacent=!s.supply&&linkedIsles(from,i);
            const ready=active && (adjacent || (team===s.turn && (s.supply||troops>1)));
            const harbor=!world && crossings.some(edge=>edge.includes(i))?'↗ ':'';
            const flag=beacons.includes(i)?'★ ':'';
            const owner=team<0?'Neutral':s.names[team];
            const name=flag+islandNames[i];
            const state=i===from||i===to?'selected':adjacent?'nearby':'';
            const desc=escapeHtml(islandNames[i]+', '+owner+', '+Number(troops)+' troops').replaceAll('"','&quot;');
            layers.push(`<path data-port="${i}" role="button" aria-label="${desc}" tabindex="${ready?0:-1}" aria-disabled="${!ready}"
                fill="${isleColors[team]||'#c1c7c4'}" d="${d}"><title>${desc}</title></path>`);
            if (state) borders.push(`<path class="${state}" d="${d}"/>`);
            labels.push(`<g transform="translate(${x} ${y})" aria-hidden="true"><text y="-1" class="army"><tspan font-size="18">${harbor}</tspan>${isleMarks[team]||'◇'} ${Number(troops)}</text>
                <text y="19" class="place">${name}</text></g>`);
        });
        layers.push(`<path d="${coast}" fill="url(#relief)" pointer-events="none"/>`);
    });
    return `<div class="sea-chart ${world?'world':'region'}">
        <svg viewBox="${box.join(' ')}" aria-label="Banner Isles · ${world?'World':continents[focus].name}">
        <defs><pattern id="meridians" width="80" height="80" patternUnits="userSpaceOnUse"><path d="M0 80V0H80" fill="none" stroke="#a9f4ff" stroke-opacity=".18"/></pattern>
        <linearGradient id="relief" x2=".32" y2="1">
            <stop stop-color="#fffde1" stop-opacity=".22"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/>
            <stop offset="1" stop-color="#092a43" stop-opacity=".21"/>
        </linearGradient></defs>
        <rect width="1440" height="860" fill="url(#meridians)"/>
        ${world?`<g class="passages">${passages}</g>
        <g transform="translate(478 794)" fill="#ffdf97"><circle r="40" fill="none" stroke="#ffdf97"/>
        <path d="M0-51L9-9L48 0L9 9L0 48L-9 9L-48 0L-9-9Z"/><path fill="#194051" d="M0-42V0L-8-8ZM42 0H0L8-8ZM0 42V0L8 8ZM-42 0H0L-8 8Z"/><text y="-59">N</text></g>`:''}
        ${layers.join('')}${borders.join('')}${labels.join('')}</svg></div>`;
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
    return `<details><summary>How to play</summary><p>Place reserves, then issue two orders. Select a source with at least two troops and a connected destination. On land, move between territories that share a border. Dotted routes cross the sea. On your phone, select a port marked ↗ to see sea routes. Friendly routes transfer troops. Gray ports are neutral.</p>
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
        const b=e.target.closest('button,[data-port]');
        if (!b || b.disabled || b.getAttribute("aria-disabled")==="true") return;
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
    const key=e=>{
        if (e.target.matches('[data-port]') && ['Enter',' '].includes(e.key)) {
            e.preventDefault();
            click(e);
        }
    };
    body.addEventListener('keydown',key);
    return ()=>{
        body.removeEventListener('click',click);
        body.removeEventListener('keydown',key);
    };
}
