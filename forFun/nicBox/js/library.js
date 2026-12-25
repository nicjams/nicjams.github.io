const catalog = [
    ['pitch','Pitch Please','Party',3,8,'#ff8fb7','Write a ridiculous pitch and win the vote.','Write a short answer. Vote for your favorite rival pitch. Each vote earns the writer 3 points. Five rounds.'],
    ['isles','Banner Isles','Strategy',2,4,'#64daca','Rally your fleets and capture the four island chains.','Place reinforcements, then make up to two raids or transfers along charted routes. Hold islands for points, capture beacons and complete chains for bonuses. Lead after ten rounds or eliminate all rivals.'],
    ['frontier','Crown Ridge','Strategy',2,4,'#ff9659','Expand your frontier and defend the peaks.','Take a neighboring square or fortify your land. Two hits break a fort. Peaks score 3, plains 1. Most land points after eight turns each wins.'],
    ['weave','Word Weave','Words',1,8,'#bfa3ff','Race to weave all 13 tiles into a crossword.','Everyone gets the same letters and two minutes. Build a connected crossword of words at least three letters long. Your largest valid layout scores one per tile. Finish first for five extra points. Three races.'],
    ['drawguess','Draw & Guess','Party',2,8,'#54e5c1','Sketch the secret word. Beat the clock.','Take two turns as the artist. Draw on your phone without writing letters. Fast guesses earn more points and help the artist too.'],
    ['decoy','House Impostor','Party',2,8,'#ffa865','Hide your fake among the house answers.','Imitate the house writer. Spot the one prewritten answer for 4 points and earn 2 per person who falls for yours. Five rounds.'],
    ['trivia','Trivia Showdown','Party',1,8,'#ff86ae','Race to lock in the right answer.','Pick one of four answers before time runs out. The fastest correct answer scores 100.'],
    ['links','Letter Trails','Words',2,4,'#f8d667','Cross the board and chain tile bonuses.','Add tiles in one line connected to the trail. Every word must have at least three letters. New bonus squares multiply letters or whole words. Each player gets eight turns and their own eight-tile rack.'],
    ['auction','Moon Market','Party',2,8,'#8bafff','Bid in secret for a cargo of moons.','Everyone spends their bid. The highest unique positive bid wins the cargo. Stretch 12 credits across five auctions.'],
    ['sync','Brain Twins','Party',2,8,'#a4e4f8','Think alike without saying a word.','Answer the prompt in a few words. Earn 2 points for every other matching answer. Capitalization and punctuation don’t matter. Five rounds.'],
    ['blackjack','Blackjack','Cards',1,6,'#67ddb1','Push your luck against the dealer.','Hit to draw or stand to keep your hand. Beat the dealer’s total without exceeding 21. Aces count as 1 or 11.'],
    ['outlier','Odd Word Out','Words',2,8,'#dfacfa','Find a long word nobody else will use.','Enter a 3–7 letter word starting with the given letter. Score its length if nobody matches it. Duplicates cancel out. Five rounds.'],
    ['gravity','Orb Drop','Strategy',2,2,'#ff907c','Stack four orbs in a straight line.','Take turns dropping orbs into columns. Connect four horizontally, vertically or diagonally to win.'],
    ['echo','Flash Code','Party',1,8,'#7bdafa','Catch the pattern before it disappears.','Memorize the symbols, then repeat them in order. Each correct sequence earns its length in points. Six rounds get progressively longer.'],
    ['orbit','Gravity Well','Strategy',2,8,'#a8c5ff','Predict the pull of the crowd.','Choose 0–100. The target is the group average times the fraction on screen. Closest earns 10 points, including ties. Five rounds.'],
    ['vault','Vault Crew','Strategy',2,8,'#f3d46a','Crack the safe or dash for the loot.','Reach the required number of locksmiths to open the vault. Each locksmith gets 4, each runner gets 8. If the vault stays shut, locksmiths get 1 and runners get nothing. Five rounds.'],
    ['war','Card War','Cards',2,4,'#ff96cd','Flip high and claim the growing pot.','Everyone flips one card per round. Highest rank wins, aces high. Ties roll the pot into the next round.'],
    ['checkers','Checkers','Strategy',2,2,'#a8a0ff','Chain jumps and crown your kings.','Tap a highlighted piece then its destination. Captures are mandatory. Reach the far side to move in both directions. Trap or capture every rival piece.'],
    ['wingspan','Wingspan','Strategy',2,5,'#addf73','Grow a sanctuary across three habitats.','Gather food to play birds. Forest birds increase food, grassland birds boost egg laying and wetland birds draw more cards. Score birds and eggs.']
].map(([id,title,category,min,max,color,tag,rules])=>({id,title,category,min,max,color,tag,rules}));

const byId = id => document.getElementById(id);
const party = () => Object.fromEntries(Object.entries(players).filter(([,p])=>p.connected));
const range = g => g.min === g.max ? g.min : g.min+'–'+g.max;
const fits = g => Object.keys(party()).length >= g.min && Object.keys(party()).length <= g.max;
let category = 'All', selected, launching = false;

function cover(g) {
    const tile = (x,y,r,label,fill='#fff9e7') => `<g transform="translate(${x} ${y}) rotate(${r})">
        <rect x="-24" y="-23" width="48" height="54" rx="9" fill="#191833"/>
        <rect x="-24" y="-27" width="48" height="54" rx="9" fill="${fill}"/>
        <text y="12" text-anchor="middle" fill="#191833" stroke="none" font-size="35" font-weight="900">${label}</text></g>`;
    const ink='#191833', paper='#fff9e7';
    const art = {
        pitch:tile(94,57,-13,'!')+tile(147,49,12,'$','#ffdd66'),
        decoy:tile(70,58,-9,'?')+tile(120,48,0,'?','#ae94fa')+tile(170,58,9,'?'),
        sync:tile(90,55,-10,'♥','#ff91ad')+tile(150,55,10,'♥','#ff91ad'),
        outlier:tile(70,58,-9,'A')+tile(120,48,0,'Z','#bafd86')+tile(170,58,9,'A'),
        orbit:'<g transform="rotate(-22 120 55)"><ellipse cx="120" cy="55" rx="90" ry="28" fill="none"/><circle cx="120" cy="55" r="36" fill="#262543"/><circle cx="192" cy="38" r="15" fill="#ff8d8d"/></g>',
        vault:'<rect x="61" y="14" width="118" height="82" rx="12" fill="#9ca4e4"/><circle cx="120" cy="55" r="32" fill="#fff2bd"/><path d="M96 55h48M120 31v48"/><circle cx="120" cy="55" r="12" fill="#ff974d"/>',
        isles:'<path fill="#fff5c2" d="M26 79l18-25 46-8 23 21-18 24-49 3Z M135 53l22-23 42 9 13 21-41 9Z"/><path fill="none" stroke-dasharray="4 7" d="M72 69q52-66 97-19"/><path d="M62 72V12l43 13-43 15" fill="#fe6390"/><path fill="#fed850" d="M173 53V8l33 11-33 14"/>',
        frontier:'<path fill="#944bf7" d="M39 98L97 25l54 73Z"/><path fill="#53d6bd" d="M98 98l51-63 46 63Z"/><path fill="white" d="M72 57l25-32 22 30-17-5-10 13-6-12Z"/><path fill="#ff5388" d="M149 36V6l34 10-34 9"/>',
        drawguess:'<g transform="rotate(-30 120 55)"><path fill="#ff6194" d="M35 55l36-17h120v34H71Z"/><path fill="#fff0ba" d="M35 55l36-17v34Z"/><path fill="#ffe54e" d="M76 38h83v34H76Z"/><path d="M76 55h83"/></g>',
        trivia:tile(95,58,-14,'!','#ffdd45')+tile(145,49,14,'?'),
        weave:tile(71,62,-13,'W')+tile(120,45,3,'O','#66e8bf')+tile(169,61,14,'W'),
        links:tile(95,42,-9,'A')+tile(147,53,8,'★','#ffa7cb')+tile(96,97,0,'T'),
        blackjack:tile(98,52,-16,'♠')+tile(142,59,14,'A','#ff90a4'),
        war:tile(87,54,-19,'K')+tile(153,54,19,'Q','#ffcc55'),
        checkers:[0,1,2].map(i=>`<ellipse cx="${107+i*12}" cy="${82-i*25}" rx="51" ry="21" fill="${i===1?ink:'#ff735d'}"/><ellipse cx="${107+i*12}" cy="${75-i*25}" rx="51" ry="21" fill="${i===1?ink:'#ffbf65'}"/>`).join(''),
        gravity:[0,1,2,3,4,5,6].map(i=>`<circle cx="${65+i%4*38}" cy="${81-Math.floor(i/4)*39}" r="17" fill="${i<4?'#ffeb89':ink}"/>`).join(''),
        echo:tile(64,55,-8,'◆')+tile(120,55,0,'●','#ff7fa0')+tile(176,55,8,'▲','#ffdb61'),
        auction:'<circle cx="120" cy="55" r="46" fill="#ffde72"/><ellipse cx="120" cy="55" rx="86" ry="14" transform="rotate(-20 120 55)" fill="none"/><circle cx="111" cy="33" r="9" fill="#ffa556"/>',
        wingspan:'<path fill="#fff7d8" d="M46 38l47 18Q138-30 166 42q9 82-104 43l33-14Z"/><path fill="#ff9058" d="M166 42l30 12-31 6Z"/><circle cx="148" cy="34" r="4"/><path fill="#59c6ff" d="M133 61Q121 107 67 54Z"/>'
    };
    return `<svg viewBox="0 0 240 110" aria-hidden="true" style="background:${g.color}"><circle cx="120" cy="100" r="95" fill="white" opacity=".19"/><path d="M26 18l3 9 9 3-9 3-3 9-3-9-9-3 9-3ZM213 63l4 11 11 4-11 4-4 11-4-11-11-4 11-4Z" fill="${paper}"/><g stroke="${ink}" stroke-width="3.6" stroke-linejoin="round">${art[g.id]}</g></svg>`;
}

function refreshLibrary() {
    const n = Object.keys(party()).length;
    byId('count').textContent = 'Players · '+n;
    const query = byId('search').value.trim().toLowerCase();
    const games = catalog.filter(g=>(category==='All'||g.category===category)
        && (!byId('fits').checked || fits(g))
        && [g.title,g.tag,g.category,g.rules].join(' ').toLowerCase().includes(query));
    byId('total').textContent = games.length+' of '+catalog.length+' games';
    byId('library').innerHTML = games.map(g=>`<button class="box" data-id="${g.id}" style="--accent:${g.color}">
        ${cover(g)}<small>${g.category} · ${range(g)} players</small><strong>${g.title}</strong><span>${g.tag}</span></button>`).join('') ||
        '<p>No matches. <button id="reset">Show all games</button></p>';
    if (selected) {
        byId('launch').disabled = launching || !fits(selected);
        const switching = byId('switch-note') && hostState==='playing';
        if (byId('switch-note')) byId('switch-note').textContent = switching
            ? 'Starting a new game ends this one and resets all scores.' : '';
        byId('launch').textContent = launching ? 'Starting…' : fits(selected) ? (switching
            ? (selected.id===hostGame?'Restart game':'Switch to '+selected.title) : 'Play with '+n+' now') :
            n<selected.min ? 'Waiting for '+(selected.min-n)+' more' : 'Up to '+selected.max+' players';
    }
}

document.addEventListener('DOMContentLoaded',()=>{
    for (const name of ['All',...new Set(catalog.map(g=>g.category))]) {
        const button = document.createElement('button');
        button.textContent = name;
        button.onclick = ()=>{
            category = name;
            for (const b of byId('filters').children) b.setAttribute('aria-pressed',b===button);
            refreshLibrary();
        };
        byId('filters').append(button);
    }
    byId('filters').firstChild.click();
    byId('search').oninput = byId('fits').onchange = refreshLibrary;
    byId('library').onclick = event=>{
        if (event.target.id==='reset') {
            byId('search').value='';
            byId('fits').checked=false;
            byId('filters').firstChild.click();
            return;
        }
        const id = event.target.closest('.box')?.dataset.id;
        if (!id) return;
        selected = catalog.find(g=>g.id===id);
        if (id==='weave' || id==='links') loadWordList().catch(()=>{});
        byId('details').innerHTML = cover(selected)+`<small>${selected.category} · ${range(selected)} players</small><h2>${selected.title}</h2><p>${selected.rules}</p>`;
        refreshLibrary();
        byId('preview').showModal();
    };
    byId('close').onclick = ()=>byId('preview').close();
    byId('launch').onclick = ()=>selectGame(selected);
});
