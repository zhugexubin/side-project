const test=require('node:test')
const assert=require('node:assert/strict')
const S=require('../shengji.js')
const pair=id=>[id,id+54]

test('follow suit and match available tractors before splitting into pairs',()=>{
  const g={phase:'play',turn:0,level:0,trump:0,
    hands:[[...pair(5),...pair(9),...pair(17),8]],
    trick:[{seat:3,cards:[...pair(21),...pair(25)]}]}
  assert.match(S.error(g,[5,9,17,8]),/花色/)
  assert.match(S.error(g,[...pair(5),...pair(17)]),/连对/)
  assert.equal(S.error(g,[...pair(5),...pair(9)]),'')
  assert(!S.act(g,[5,5,9,9]))
})
test('tractors skip the level and trump must match the lead pattern',()=>{
  const g={trump:0,level:2,phase:'play',hands:[[...pair(5),...pair(13)]],turn:0,trick:[]}
  assert.equal(S.error(g,g.hands[0]),'')
  g.trick=[{seat:0,cards:pair(5)},{seat:1,cards:[16,20]}]
  assert.equal(S.top(g).seat,0)
  g.trick.push({seat:2,cards:pair(16)})
  assert.equal(S.top(g).seat,2)
})
test('bottom bonus can switch dealer or win the match',()=>{
  const g={phase:'pause',dealer:0,turn:1,score:40,levels:[0,0],bottom:[32,44],hands:[[],[],[],[]],trick:[{cards:pair(1)}]}
  S.collect(g)
  assert.deepEqual([g.score,g.next,g.up],[120,1,1])
  g.levels[1]=12
  g.phase='pause'
  S.collect(g)
  assert.equal(g.phase,'won')
})
test('the dealer alone takes the kitty, legal automated rounds exhaust both decks',()=>{
  let previous
  for(let round=0;round<30;round++){
    const g=S.deal(previous)
    assert.equal(new Set([...g.hands.flat(),...g.bottom]).size,108)
    assert(!S.view(g,0).hands)
    assert(!S.view(g,0).bottom.length)
    S.act(g,S.suggest(g))
    assert.equal(g.hands[g.dealer].length,33)
    S.act(g,S.suggest(g))
    assert(g.hands.every(h=>h.length===25))
    const played=[]
    while(g.phase==='play'){
      const seat=g.turn
      const move=S.suggest({...S.view(g,seat),hands:{[seat]:g.hands[seat]}})
      assert(S.act(g,move))
      played.push(...move)
      if(g.phase==='pause') S.collect(g)
    }
    assert.equal(new Set([...played,...g.bottom]).size,108)
    assert.equal(S.points(played)+S.points(g.bottom),200)
    assert.equal(S.view(g,1).bottom.length,8)
    previous=g.phase==='done'?g:null
  }
})
