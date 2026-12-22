const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const source=fs.readFileSync(require.resolve('../games.js'),'utf8')
const setup=source.slice(source.indexOf('function turnTime(g)'),source.indexOf('modal.oncancel'))
const createTable=new Function('S','performance','setTimeout',`
  const turnMs=30000, modal={close(){}}, sound={unlock(){},event(){}}
  const $=()=>({}), display=()=>{}, clearTimeout=()=>{}, guest=()=>false
  const ended=g=>['done','won'].includes(g.phase)
  let room,game,state,timer,deadline,bots,revision=0,auto=false
  ${setup}
  return {start,update,schedule,get game(){return game},get auto(){return auto},set auto(value){auto=value}}
`)
test('a solo timeout acts once and toggling auto does not reset the deadline',()=>{
  let now=0, pending
  const table=createTable(require('../shengji'),{now:()=>now},(fn,ms)=>{pending={fn,ms}})
  table.start()
  for(const phase of ['trump','bury','play']){
    assert.equal(table.game.phase,phase)
    assert.equal(pending.ms,phase==='play'?60000:30000)
    now+=pending.ms-5000
    table.auto=true
    table.schedule()
    assert.equal(pending.ms,720)
    table.auto=false
    table.schedule()
    assert.equal(pending.ms,5000)
    now+=5000
    pending.fn()
    assert.equal(table.auto,false)
  }
  assert.equal(table.game.turn,1)
  assert.equal(pending.ms,720)
  table.auto=true
  table.game.phase='done'
  table.update()
  assert.equal(table.auto,false)
  table.start(table.game)
  assert.equal(table.auto,false)
  assert.equal(pending.ms,30000)
})
