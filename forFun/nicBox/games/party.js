// Short simultaneous rounds. Only the display decides when voting closes.
const partyKinds=['pitch','decoy','sync','outlier','orbit','vault'];
const partyPrompts={
    pitch:[
        'Sell a sleeping bag for a giraffe in one sentence.',
        'What should a haunted hotel put on its welcome mat?',
        'A rejected slogan for a theme park on the moon.',
        'Give a terrible excuse for missing your own wedding.',
        'Name a perfume designed for pirates.',
        'Write the first line of a very nervous superhero’s speech.',
        'Invent a warning label for a self-driving couch.',
        'Why did the robot quit its job at the bakery?',
        'Name a band made up entirely of retired dentists.',
        'A customer review of the world’s smallest swimming pool.'
    ],
    decoy:[
        ['A lost chapter from a wizard’s cookbook','How to unboil an egg'],
        ['An award for mediocre villains','Most improved evil laugh'],
        ['A sign at the ghost gym','Please wipe down your chains'],
        ['A headline in the pigeon newspaper','Statue shortage hits downtown'],
        ['The worst floor in a magic elevator','Floor minus Tuesday'],
        ['Name a luxury resort for ants','The Crumb Palace'],
        ['An awkward thing for a fortune cookie to say','We need to talk about last Thursday'],
        ['A new event in the sloth Olympics','Synchronized blinking'],
        ['The first rule of the secret sandwich club','Bring your own triangle'],
        ['An unpopular flavor of toothpaste','Warm parking lot']
    ],
    sync:[
        'Name something always missing from the kitchen.',
        'A snack for a road trip?', 'Name an animal that needs a vacation.',
        'What belongs on a pizza?', 'Name a sound you hear at night.',
        'Something you would take to a desert island?', 'Pick a lucky number.',
        'Name a color for a spaceship.', 'Name a food you eat with your hands.',
        'What should a dog be named?', 'Name a place to hide a treasure map.'
    ],
    outlier:[...'BCDFGLMPRSTW'],
    orbit:[0.5,0.75,1,1.25,1.5]
};
function normalized(text) {
    return text.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
}

class PartyGame extends ArcadeGame {
    round() {
        const s=this.s;
        if (s.round===1) this.deck=[...(partyPrompts[s.kind] || [])];
        const item=this.deck.splice(Math.floor(Math.random()*this.deck.length),1)[0];
        s.prompt=item;
        if (s.kind==='vault') {
            this.required=Math.max(1,Math.ceil(this.ids.length*[.5,.7,.35,.8,.5][s.round-1]));
            s.prompt='Needed · '+this.required+' locksmith'+(this.required===1?'':'s');
        }
        if (s.kind==='orbit') {
            this.factor=item;
            s.prompt='Target = average × '+item;
        }
        if (s.kind==='outlier') s.prompt='Starts with '+item;
        if (s.kind==='decoy') [s.prompt,this.house]=item;
        s.results=[];
        s.options=[];
        this.begin('write', ['pitch','decoy'].includes(s.kind)?40:20);
    }

    begin(stage,seconds) {
        const s=this.s;
        s.stage=stage;
        s.locked={};
        this.entries={};
        this.publish();
        this.timer=setTimeout(()=>this.closeStage(),seconds*1000);
        const rev=s.rev;
        const tick=n=>{
            if (rev!==s.rev || !n) return;
            this.area.querySelector('time').textContent=n+'s';
            gameDelay(this,()=>tick(n-1),1000);
        };
        tick(seconds);
    }

    publish() {
        this.s.rev++;
        this.area.innerHTML=partyView(this.s);
        updateGameState(this.room,{party:this.s,actions:null});
    }

    move(id,a) {
        const s=this.s;
        if (s.locked[id] || s.stage==='results') return;
        let value=a.value;
        if (s.stage==='vote') {
            if (!Number.isInteger(value) || !this.choices[value] || this.choices[value].id===id) return;
        } else if (s.kind==='vault') {
            if (!['Locksmith','Runner'].includes(value)) return;
        } else if (s.kind==='orbit') {
            if (!Number.isInteger(value)||value<0||value>100) return;
        } else {
            if (typeof value!=='string'||value.length>80||!normalized(value)) return this.feedback(id,'Include a letter or number.');
            value=value.trim();
            if (s.kind==='outlier') {
                value=value.toUpperCase();
                if (value.length>7||!houseWords.has(value)||!value.startsWith(s.prompt.at(-1))) return this.feedback(id,'Try another 3–7 letter word with the required initial.');
            }
            if (s.kind==='decoy' && normalized(value)===normalized(this.house)) return this.feedback(id,'That answer is taken. Try another.');
        }
        this.entries[id]=value;
        s.locked[id]=true;
        this.area.querySelector('output').textContent=Object.keys(this.entries).length+' / '+this.ids.length+' in';
        updateGameState(this.room,{['party/locked/'+id]:true});
        if (this.ids.every(pid=>s.locked[pid])) this.closeStage();
    }

    closeStage() {
        clearTimeout(this.timer);
        const s=this.s;
        const submissions=Object.entries(this.entries);
        const values=Object.values(this.entries);
        const points=Object.fromEntries(this.ids.map(id=>[id,0]));
        let summary='Round results';
        if (s.kind==='pitch'||s.kind==='decoy') {
            if (s.stage==='write') {
                this.choices=submissions.map(([id,text])=>({id,text}));
                if (s.kind==='decoy') this.choices.push({id:null,text:this.house});
                if (this.choices.length>=2) {
                    for (let i=this.choices.length-1;i>0;i--) {
                        const j=Math.floor(Math.random()*(i+1));
                        [this.choices[i],this.choices[j]]=[this.choices[j],this.choices[i]];
                    }
                    s.options=this.choices.map(c=>c.text);
                    s.own={};
                    this.choices.forEach((c,i)=>{if(c.id) s.own[c.id]=i;});
                    return this.begin('vote',20);
                }
                summary='Too few entries for a vote';
            } else {
                for (const [id,index] of submissions) {
                    const author=this.choices[index].id;
                    if (author) points[author]+=s.kind==='pitch'?3:2;
                    else points[id]+=4;
                }
                if (s.kind==='decoy') summary='House answer · '+this.house;
            }
            this.entries=Object.fromEntries(this.choices.filter(c=>c.id).map(c=>[c.id,c.text]));
        } else if (s.kind==='vault') {
            const opened=values.filter(v=>v==='Locksmith').length>=this.required;
            summary=opened?'Vault opened!':'Vault stayed shut';
            for (const [id,v] of submissions) points[id]=v==='Runner'?(opened?8:0):(opened?4:1);
        } else if (s.kind==='orbit' && values.length) {
            const target=values.reduce((a,b)=>a+b,0)*this.factor/values.length;
            const closest=Math.min(...values.map(v=>Math.abs(v-target)));
            summary='Target · '+target.toFixed(2);
            for (const [id,v] of submissions) if (Math.abs(v-target)===closest) points[id]=10;
        } else {
            for (const [id,v] of submissions) {
                const matches=values.filter(w=>normalized(v)===normalized(w)).length-1;
                points[id]=s.kind==='sync'?2*matches:(matches?0:v.length);
            }
        }
        s.results=this.ids.map(id=>{
            const player=this.players[id];
            this.score(id,player.score+points[id]);
            return player.name+' · '+(this.entries[id]??'—')+'  +'+points[id];
        });
        s.note=summary;
        s.stage='results';
        this.publish();
        gameDelay(this,()=>{if (++s.round>5) endGame();else this.round();},6500);
    }
}

function partyView(s,phone=false) {
    const locked=phone&&s.locked?.[myPlayerId];
    let panel='';
    if (s.stage==='results') {
        panel='<h3>'+escapeHtml(s.note)+'</h3>'+s.results.map(r=>'<p>'+escapeHtml(r)+'</p>').join('');
    } else if (s.stage==='vote') {
        panel='<h3>'+(s.kind==='pitch'?'Pick your favorite':'Which one did the house write?')+'</h3>';
        panel+=s.options.map((text,i)=>`<button data-vote="${i}" ${!phone||locked||s.own?.[myPlayerId]===i?'disabled':''}>${escapeHtml(text)}</button>`).join('');
    } else if (phone&&!locked) {
        if (s.kind==='vault') panel='<div class="keys"><button data-role="Locksmith">Locksmith</button><button data-role="Runner">Runner</button></div>';
        else panel=`<form><input required aria-label="Your answer" ${s.kind==='orbit'?'type="number" min="0" max="100" placeholder="0–100"':'maxlength="80" placeholder="Your answer"'} autocomplete="off"><button>Submit</button></form>`;
    }
    return `<article class="arcade social"><small>${escapeHtml(s.title)} · ${Number(s.round)} / 5</small>
        <h2>${escapeHtml(s.prompt)}</h2>${panel}
        ${s.stage==='results'?'':phone?(locked?'<strong>Locked in ✓</strong>':''):'<time></time><output>0 / '+s.ids.length+' in</output>'}
        <p>${escapeHtml(s.rules)}</p></article>`;
}

function setupPartyController(body) {
    let rev;
    watchGame('gameState/party',snap=>{
        const s=snap.val();
        if (!s || (rev===s.rev&&!s.locked?.[myPlayerId])) return;
        rev=s.rev;
        body.innerHTML=partyView(s,true);
        const send=value=>playerAction(myRoom,myPlayerId,{rev:s.rev,value});
        body.querySelectorAll('[data-vote]').forEach(b=>b.onclick=()=>send(Number(b.dataset.vote)));
        body.querySelectorAll('[data-role]').forEach(b=>b.onclick=()=>send(b.dataset.role));
        const form=body.querySelector('form');
        if (form) form.onsubmit=e=>{
            e.preventDefault();
            const value=form.querySelector('input').value;
            send(s.kind==='orbit'?Number(value):value);
        };
    });
    const ref=getRoomRef(myRoom).child('gameState/messages/'+myPlayerId);
    const listener=ref.on('child_added',snap=>showToast(snap.val().msg));
    subscriptions.push(()=>ref.off('child_added',listener));
}
