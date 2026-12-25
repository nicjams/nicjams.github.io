// Run with node --test tests/rules.test.cjs from nicBox.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({
    getRoomRef:()=>({child(){return this;},on(){},off(){},push(){}}),
    updateGameState(){}, updateScoreDisplay(){}, gameDelay(){}, endGame(){},
    escapeHtml:String, setTimeout(){}, clearTimeout(){}
});
for (const file of ['words','arcade','party']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../games',file+'.js'),'utf8'),context);
}
const {ArcadeGame,PartyGame,pairs,spend,partyKinds} = vm.runInContext(
    '({ArcadeGame,PartyGame,pairs,spend,partyKinds})',context);
function start(id) {
    const Game=partyKinds.includes(id)?PartyGame:ArcadeGame;
    const players={a:{score:0,name:'Ada'},b:{score:0,name:'Bo'}};
    return new Game('test',players,{querySelector(){return {}}},{id,title:id,rules:''});
}

test('all Weave puzzles use nine letters and exactly one shared center',()=>{
    for (const pair of pairs) {
        const [x,y]=pair.split(' ');
        assert.equal(x.length,5);
        assert.equal(y.length,5);
        assert.equal(x[2],y[2]);
        const g=start('weave');
        g.solution=[x,y];
        g.s.rack=x+y.slice(0,2)+y.slice(3);
        g.move('a',{x:y,y:x});
        assert.equal(g.players.a.score,10);
    }
    assert.equal(spend('APPLE','PEEL'),null);
});

test('Letter Trails rejects off-turn moves, occupied squares and missing letters',()=>{
    const g=start('links');
    g.s.rack='EEARBCDFGH';
    const move={cell:38,word:'TREE',step:-9};
    g.move('b',move);
    g.move('a',{...move,step:1});
    g.move('a',{...move,word:'TENT'});
    assert.equal(g.s.turn,0);
    g.move('a',move);
    assert.equal(g.s.turn,1);
    assert.equal(g.s.rack.length,10);
    assert.equal(g.s.board[11],'E');
    assert.equal(g.players.a.score,3);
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
