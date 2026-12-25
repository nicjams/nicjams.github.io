// Run with node --test tests/rules.test.cjs from nicBox.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({
    revision:1, firebase:{database:{ServerValue:{TIMESTAMP:1}}},setInterval(){},clearInterval(){},
    getRoomRef:()=>({child(){return this;},on(){},off(){},push(){}}),
    updateGameState(){}, updateScoreDisplay(){}, gameDelay(){}, endGame(){},
    escapeHtml:String, setTimeout(){}, clearTimeout(){}
});
for (const file of ['words','arcade','party','table','crosswords','isles']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../games',file+'.js'),'utf8'),context);
}
const {ArcadeGame,PartyGame,WeaveRace,LetterTrails,BannerIsles,weaveCheck,trailCheck,seaRoutes,partyKinds} = vm.runInContext(
    '({ArcadeGame,PartyGame,WeaveRace,LetterTrails,BannerIsles,weaveCheck,trailCheck,seaRoutes,partyKinds})',context);
function start(id) {
    const Game={weave:WeaveRace,links:LetterTrails,isles:BannerIsles}[id] || (partyKinds.includes(id)?PartyGame:ArcadeGame);
    const players={a:{score:0,name:'Ada'},b:{score:0,name:'Bo'}};
    return new Game('test',players,{querySelector(){return {}}},{id,title:id,rules:''});
}

function put(board,index,step,word) {
    const cells=[...board];
    for (const c of word) {
        cells[index]=c;
        index+=step;
    }
    return cells.join('');
}

test('Word Weave deals are solvable and only the first finisher gets the bonus',()=>{
    for (let i=0;i<80;i++) {
        const g=start('weave');
        assert.equal(g.racks[0],g.racks[1]);
        const [across,left,right]=g.solution;
        const spine=put('.'.repeat(121),58,1,across);
        const partial=put(spine,37,11,left);
        const full=put(partial,39,11,right);
        assert.equal(weaveCheck(partial,g.racks[0]).points,9);
        assert.equal(weaveCheck(full,g.racks[0]).points,13);
        g.move(0,{board:partial});
        g.move(0,{board:spine});
        assert.equal(g.players.a.score,9);
        g.move(1,{board:full});
        assert.equal(g.players.b.score,18);
        assert.equal(g.s.phase,'reveal');
    }
});

test('Word Weave accepts freeform crossings and rejects disconnected and fabricated tiles',()=>{
    const cross=put(put('.'.repeat(121),0,1,'CAT'),1,11,'ART');
    assert.equal(weaveCheck(cross,'CATRT').points,5);
    assert(weaveCheck(cross,'CATRR').error);
    assert(weaveCheck(put(cross,55,1,'DOG'),'CATRTDOG').error);
    assert(weaveCheck(put(cross,11,1,'X'),'CATRTX').error);
});

test('Letter Trails applies new premiums, then retires them when an existing word grows',()=>{
    const base=put('.'.repeat(169),82,1,'TRAIL');
    // TRAIL down from its T. A at (4,8) is neutral, I at (4,9) is neutral.
    const down=put(base,82,13,'TRAIL');
    const check=trailCheck(base,down,'RAIL');
    assert.equal(check.points,5);
    assert(!!trailCheck(base,down,'RAIX').error);
    assert(!!trailCheck(base,put(base,0,1,'CAT'),'CAT').error);
    assert(!!trailCheck(base,put(base,82,1,'CAT'),'CAT').error);
    const empty='.'.repeat(169);
    const cat=put(empty,15,1,'CAT');
    assert.equal(trailCheck(put(empty,15,1,'C'),cat,'AT').points,10);
    assert.equal(trailCheck(cat,put(cat,18,1,'S'),'S').points,6);
    assert.equal(trailCheck(put(empty,78,1,'C'),put(empty,78,1,'CAT'),'AT').points,6);
    assert.equal(trailCheck(put(empty,4,1,'C'),put(empty,4,1,'CAT'),'AT').points,7);
});

test('Letter Trails refills only the mover and ends after eight turns each',()=>{
    const g=start('links');
    g.racks=['RAINBCDE','TREESABC'];
    const board=put(g.s.board,82,13,'TRAIN');
    g.move(0,{board});
    assert.equal(g.s.board,board);
    assert.equal(g.racks[0].length,8);
    assert.equal(g.racks[1],'TREESABC');
    assert.equal(g.s.turn,1);
    for (let i=1;i<16;i++) g.move(i%2,{swap:true});
    assert.equal(g.s.phase,'end');
});

test('Banner Isles enforces supply, links, garrisons and defender ties',()=>{
    const g=start('isles');
    const [from,to]=seaRoutes.flatMap(([i,j])=>[[i,j],[j,i]])
        .find(([i,j])=>g.s.lands[i].team===0 && g.s.lands[j].team===1);
    const raid={from,to,amount:3};
    g.move(0,raid);
    assert.equal(g.s.moves,2);
    g.move(0,{place:true,from,amount:g.s.supply});
    g.move(0,{...raid,to:19});
    g.move(0,{...raid,amount:g.s.lands[from].troops});
    assert.equal(g.s.moves,2);
    g.roll=()=>[4];
    g.move(0,raid);
    assert.equal(g.s.lands[from].troops,6);
    assert.equal(g.s.lands[to].team,1);
    g.roll=n=>[n];
    g.move(0,raid);
    assert.equal(g.s.lands[to].team,0);
    assert.equal(g.s.lands[to].troops,3);
    assert.equal(g.s.turn,1);
    assert(g.players.a.score>g.players.b.score);
});

test('Orb Drop detects diagonals but never wraps rows',()=>{
    const g=start('gravity');
    for (const col of [0,1,1,2,4,2,2,3,4,3,5,3,3]) g.move(g.ids[g.s.turn],{cell:col});
    assert.equal(g.players.a.score,100);
    const h=start('gravity');
    for (const i of [33,34,35,40,41]) h.s.board[i]=1;
    h.move('a',{cell:1});
    assert.equal(h.players.a.score,0);
});

test('Crown Ridge requires adjacent land and two hits against forts',()=>{
    const g=start('frontier');
    g.move('a',{cell:6});
    assert.equal(g.s.turn,0);
    g.s.board[1]=12;
    g.move('a',{cell:1});
    assert.equal(g.s.board[1],2);
    g.move('b',{cell:23});
    g.move('a',{cell:1});
    assert.equal(g.s.board[1],1);
});

test('Moon Market charges tied bids once and blocks overspending',()=>{
    const g=start('auction');
    g.move('a',{value:13});
    g.move('a',{value:5});
    g.move('a',{value:6});
    g.move('b',{value:5});
    assert.equal(g.players.a.score,0);
    assert.equal(g.s.credits[0],7);
    assert.equal(g.s.credits[1],7);
});

test('party scoring normalizes punctuation and blocks self votes',()=>{
    const twins=start('sync');
    twins.move('a',{value:'Don’t!'});
    twins.move('b',{value:'dont'});
    assert.equal(twins.players.a.score,2);
    const bluff=start('decoy');
    bluff.move('a',{value:'One'});
    bluff.move('b',{value:'Two'});
    bluff.move('a',{value:bluff.s.own.a});
    assert.equal(bluff.s.locked.a,undefined);
    bluff.move('a',{value:bluff.choices.findIndex(c=>!c.id)});
    bluff.move('b',{value:bluff.s.own.a});
    assert.equal(bluff.players.a.score,6);
});
