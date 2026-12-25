// Sample turns are local illustrations. Never instantiate a game or attach a room listener.
function gameExample(id,step) {
    const names=['Ada','Bo'];
    const last=step===2;
    const scene=(visual,...notes)=>({visual,caption:notes[step]});
    const prompt=(question,answers,highlight=[])=>`<div class="sample-question"><h3>${question}</h3>${answers.map((answer,i)=>
        `<div class="${highlight.includes(i)?'picked':''}">${answer}</div>`).join('')}</div>`;
    const reveal=(question,choices,result,highlight)=>prompt(question,
        choices.map((c,i)=>last?result[i]:step||!i?c:'•••'),last?highlight:step?[]:[0]);
    switch(id) {
        case 'pitch':
            return scene(reveal('A slogan for a theme park on the moon',
                ['All thrills, no atmosphere','Gravity is optional','One small step for fun'],
                ['All thrills, no atmosphere · +6','Gravity is optional · +3','One small step for fun · +0'],[0]),
                'Write a pitch on your phone.','Vote for another player’s pitch.','Two votes earn Ada six points.');
        case 'decoy':
            return scene(reveal('A sign at the ghost gym',
                ['No body? No problem.','Please wipe down your chains','Free spirit weights'],
                ['Your fake · +2','House answer ✓','Bo’s fake'],[1]),
                'Write a convincing fake.','Find the house answer among the fakes.','Bo picked your fake. You earn two points.');
        case 'sync':
            return scene(reveal('A snack for a road trip?', ['Popcorn','Chips','popcorn!'],
                ['Ada · Popcorn +2','Bo · Chips +0','Cal · popcorn! +2'],[0,2]),
                'Answer without consulting your team.','Reveal everyone’s snacks.','Ada and Cal match, even with punctuation.');
        case 'outlier':
            return scene(reveal('Starts with M',['MARBLE','MINT','MINT'],
                ['MARBLE · +6','MINT · +0','MINT · +0'],[0]),
                'Try a word nobody else will use.','Compare all three entries.','Both MINTs cancel out. MARBLE scores six.');
        case 'orbit':
            return scene(reveal(last?'Target 30 · Average 60 × 0.5':'Target = average × 0.5',
                ['Ada · 30','Bo · 60','Cal · 90'],['Ada · 30  +10','Bo · 60','Cal · 90'],[0]),
                'Choose a number from 0 to 100.','The three guesses average 60.','Ada hits half the average exactly.');
        case 'vault':
            return scene(reveal(last?'🔓 Vault opened':'🔒 Two locksmiths needed',
                ['Ada · Runner','Bo · Locksmith','Cal · Locksmith'],
                ['Ada · +8','Bo · +4','Cal · +4'],[0,1,2]),
                'Risk a run for the loot.','Two teammates work the lock.','The vault opens and the runner takes eight.');
        case 'auction':
            return scene(reveal('☾  4 moons for sale',['Ada · 3 credits','Bo · 4 credits','Cal · 4 credits'],
                ['Ada wins · +4 moons','Bo · tied bid','Cal · tied bid'],[0]),
                'Bid three of your twelve credits.','Two higher bids tie at four.','Three is the highest unique bid. Everyone pays.');
        case 'trivia':
            return scene(prompt('Which planet has the shortest day?',
                ['A · Mars',last?'B · Jupiter ✓':'B · Jupiter','C · Earth','D · Venus'],step?[1]:[]),
                'Read the question on the TV.','Lock in Jupiter on your phone.','Fastest correct answer · +100 points');
        case 'echo':
            return scene(`<div class="sample-question"><h3>${['Memorize','Your turn','Perfect!'][step]}</h3>
                ${tiles(step===1?'···':'◆★●')}</div>`,
                'Remember these three symbols.','Repeat the sequence from memory.','Three correct symbols earn three points.');
        case 'drawguess':
            return scene(`<div class="sample-question"><svg viewBox="0 0 320 174" class="sketch" aria-label="A drawing of a sailboat">
                <g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="5">
                <path stroke="#303254" d="M65 111 Q155 117 258 109 L223 143 Q155 148 97 141 Z M155 112L153 19"/>
                ${step?'<path stroke="#d34864" d="M144 29L82 99L145 99Z M166 37L221 99L167 100Z"/>':''}
                ${last?'<path stroke="#299cca" d="M25 153q20 20 45 0t45 0t45 0t45 0t45 0t45 0"/>':''}</g></svg>
                <h3>${['Bo · A bowl?','Cal · A ship?','Ada · Sailboat ✓'][step]}</h3></div>`,
                'Sketch the secret word on your phone.','Add details while the room guesses.','A correct guess helps the artist score too.');
        case 'isles': {
            const lands=Array.from({length:48},(_,i)=>({team:i===4&&!last||i>=8?1:0,troops:i===1?[2,5,2][step]:i===4?[1,1,3][step]:2}));
            return scene(seaChart({lands,names,stats:names.map((_,i)=>isleStats(lands,i))},0,step===1?1:-1,step===1?4:-1),
                'Ada holds seven territories in Northglass.','Reinforce Pike and raid neighboring Aurora.','Northglass secured · +5 points and +2 reserves per turn');
        }
        case 'links':
        case 'weave': {
            const trail=id==='links',n=trail?13:11,mid=(n*n-1)/2,board=Array(n*n).fill('.');
            const write=(word,start,stride)=>[...word].forEach((letter,i)=>board[start+i*stride]=letter);
            const r=trail?mid-1:mid+1;
            write(trail?'TRAIL':'STAR',mid-2,1);
            if (step) write('RAIN',r,n);
            if (last&&!trail) write('STONE',mid+3*n-2,1);
            return scene(`<div class="table-game">${wordGrid(board.join(''),n,{recent:last&&trail?[r+3*n]:step?[r+n,r+2*n,r+3*n]:[]})}</div>`,
                trail?'The shared board begins with TRAIL.':'Start with STAR across the center.','Use the R to build RAIN down the board.',
                trail?'The N lands on 2L. RAIN scores five.':'Cross STONE through the N to use 11 of 13 tiles.');
        }
        case 'gravity':
        case 'frontier': {
            const drop=id==='gravity',board=Array(drop?42:25).fill(0);
            if (drop) {
                for (const i of [36,37,38]) board[i]=1;
                for (const i of [29,30,41]) board[i]=2;
                if (step) board[39]=1;
            } else {
                Object.assign(board,{0:11,1:1,6:1,7:1,17:2,18:2,23:2,24:12});
                board[12]=[0,1,11][step];
            }
            const visual=arcadeView({kind:id,board,names,turn:0,round:4,title:'',rules:'',note:'',
                last:step?(drop?39:12):-1,line:drop&&last?[36,37,38,39]:[]});
            return drop?scene(visual,'Ada has three coral orbs in a row.','Drop an orb into the fifth column.','Four in a row wins the game.'):
                scene(visual,'Ada borders the central peak.','Claim the peak for three land points.','On a later turn, build a fort to protect it.');
        }
        case 'checkers': {
            const pieces=[{42:1,35:2,21:2},{28:1,21:2},{14:1}][step];
            return scene('<div class="sample-checkers">'+Array.from({length:64},(_,i)=>
                `<span class="man${pieces[i]||0}"></span>`).join('')+'</div>',
                'Red must jump the adjacent black piece.','Land on the other side to capture it.','Jump again with the same piece.');
        }
        case 'war':
        case 'blackjack': {
            const war=id==='war';
            const hand=(label,cards)=>`<div class="sample-hand">${label}${cards.map(c=>
                `<b class="${c==='?'?'back':/[♥♦]/.test(c)?'red':''}">${c}</b>`).join('')}</div>`;
            return war?scene(hand('Bo',last?['K♣','7♥']:[step?'K♣':'?'])+hand('Ada',last?['K♦','A♠']:[step?'K♦':'?']),
                'Each player flips one card.','Two kings tie. The pot carries over.','Ada’s ace beats seven and takes all four cards.'):
                scene(hand('Dealer',['10♣',last?'8♦':'?'])+hand('Ada',step?['9♥','5♣','6♠']:['9♥','5♣']),
                    'Ada has 14. Hit or stand?','Draw a six and stand on 20.','The dealer reveals 18. Ada wins.');
        }
        case 'wingspan':
            return scene(prompt('Ada’s sanctuary',['🌲 Forest · Gather food','🌾 Grassland · Lay eggs',
                step?'💧 Wetland · 🦆 Mallard '+(last?'🥚':''):'💧 Wetland · Empty'],[[0],[2],[1,2]][step]),
                'Gather a seed and an invertebrate.','Spend the food to play a mallard.','Lay an egg on the mallard for another point.');
    }
}

const gameTips={
    pitch:'Read your answer aloud in your head. A short punchline is easier to spot in a crowded vote.',
    isles:'Watch the ★ territories. They score two extra points and can be worth defending even without a full continent.',
    frontier:'Build toward a peak from two directions so you can retake it if a rival moves in.',
    weave:'Start with a long word. Its vowels give you places to cross shorter words.',
    drawguess:'Sketch the outline first. Add the detail that separates your word from similar guesses.',
    decoy:'Match the tone of the prompt. A believable answer can attract more votes than a big punchline.',
    trivia:'Keep your phone ready. Read all four choices before locking one in.',
    links:'Look for a multiplier a few spaces from a letter you can reuse. Only newly placed tiles activate bonuses.',
    auction:'A tie can let a smaller bid win. Save a few credits for the last auction.',
    sync:'Go with your first thought. You want someone else to think of it too.',
    blackjack:'An ace can switch from 11 to 1 when another card would put you over 21.',
    outlier:'A less common five-letter word can beat a seven-letter word that two players submit.',
    gravity:'Check the row above your move. Your orb may give a rival a spot to complete four.',
    echo:'Give each symbol a short name and repeat the sequence in pairs.',
    orbit:'Estimate the group average first, then apply the multiplier shown on the TV.',
    vault:'Count how many runners the group can afford before the vault stays locked.',
    war:'Watch the pot after a tie. The next winning flip can collect several rounds of cards.',
    checkers:'Check where a jump ends. A forced follow-up can leave your piece exposed.',
    wingspan:'Choose a habitat that improves the action you expect to use most often.'
};

function showGamePage(game) {
    const page=byId('preview');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let playing=!reduced.matches,step=0,timer;
    page.style.setProperty('--accent',game.color);
    byId('details').innerHTML=`<div class="game-intro">
        <div class="game-meta">${game.category} &nbsp; · &nbsp; ${range(game)} players</div>
        <h1 id="game-title">${game.title}</h1><p>${game.tag}</p></div>
        <section class="demo" aria-label="Gameplay preview">
            <div class="demo-top"><strong>Gameplay preview</strong><span id="sample-count"></span></div>
            <div id="sample-board" inert></div>
            <p id="sample-caption"></p>
            <div class="demo-controls"><button id="sample-prev" aria-label="Previous step">‹</button>
            <button id="sample-toggle"></button><button id="sample-next" aria-label="Next step">›</button></div>
        </section>
        <section class="game-rules"><h2>How to play</h2><p>${game.rules}</p>
        <p class="game-tip"><b>Tip</b> ${gameTips[game.id]}</p></section>`;
    function draw() {
        clearTimeout(timer);
        const {visual,caption}=gameExample(game.id,step);
        byId('sample-board').innerHTML=`<div class="sample-frame">${visual}</div>`;
        byId('sample-caption').textContent=caption;
        byId('sample-count').textContent=`Step ${step+1} of 3`;
        byId('sample-toggle').textContent=playing?'Ⅱ  Pause':'▶  Play preview';
        if (playing) timer=setTimeout(()=>{step=(step+1)%3;draw();},4200);
    }
    function move(delta) {
        playing=false;
        step=(step+delta+3)%3;
        draw();
    }
    byId('sample-prev').onclick=()=>move(-1);
    byId('sample-next').onclick=()=>move(1);
    byId('sample-toggle').onclick=()=>{playing=!playing;draw();};
    page.onclose=()=>{
        clearTimeout(timer);
        if (!page.open && byId('library').closest('dialog:not([open]),.hidden')===null)
            byId('library').querySelector(`[data-id="${game.id}"]`)?.focus({preventScroll:true});
    };
    draw();
    page.showModal();
    page.scrollTop=0;
}
