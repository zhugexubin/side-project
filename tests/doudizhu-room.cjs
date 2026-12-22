const test = require('node:test')
const assert = require('node:assert/strict')
const html = require('node:fs').readFileSync(require.resolve('../doudizhu.html'),'utf8')
const broadcast = new Function('room','game',
  html.slice(html.indexOf('function broadcast()'),html.indexOf('function receiveTable('))+'\nbroadcast()')

test('guest views rotate seats, hide other hands and reveal the kitty only after bidding',()=>{
  const views=[]
  const link=i=>({open:true,send:m=>{views[i]=structuredClone(m)}})
  const room={host:true,seats:[null,link(1),link(2)],revision:0}
  const game={phase:'bid',hands:[[1,2,3],[4,5],[6]],kitty:[10,11,12],turn:1,owner:-1,land:-1,
    plays:[0,0,0],say:['','',''],played:[22],passes:[]}
  broadcast(room,game)
  assert.deepEqual(views[1].state.hands,[[4,5],[null],[null,null,null]])
  assert.deepEqual(views[2].state.hands,[[6],[null,null,null],[null,null]])
  assert.deepEqual(views[2].state.kitty,[])
  assert.equal(views[1].state.turn,0)
  assert.equal(views[2].state.land,-1)
  game.land=1
  game.phase='play'
  game.hands[1].push(...game.kitty)
  broadcast(room,game)
  assert.deepEqual(views[2].state.kitty,game.kitty)
  assert.equal(views[2].state.land,2)
  assert.deepEqual(views[2].state.hands[2],Array(5).fill(null))
  game.phase='done'
  broadcast(room,game)
  assert.equal(views[2].revision,3)
  assert.deepEqual(views[2].state.hands,[game.hands[2],game.hands[0],game.hands[1]])
})
