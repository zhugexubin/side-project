const test=require('node:test')
const assert=require('node:assert/strict')
const B=require('../baohuang')

test('四副去一张3，皇帝先出，暗卫仅本人可见，出卫后公开',()=>{
  const g=B.deal()
  assert.equal(g.emperor,g.turn)
  assert.notEqual(g.guard,g.emperor)
  assert.ok(g.hands[g.emperor].includes(53))
  assert.ok(g.hands[g.guard].includes(52))
  assert.equal(new Set(g.hands.flat()).size,215)
  assert.ok(!g.hands.flat().includes(4))
  for(let seat=0;seat<5;seat++){
    const v=B.view(g,seat)
    assert.equal(v.hand.length,43)
    assert.equal(v.hands,undefined)
    assert.equal(v.remaining,undefined)
    assert.equal(v.guard,seat===g.guard?seat:null)
  }
  g.turn=g.guard
  assert.ok(B.act(g,[52]))
  assert.equal(B.view(g,g.emperor).guard,g.guard)
})

test('挂王按张压制，禁止混点、重复、提前打3和首手过牌',()=>{
  const g=Object.assign(B.deal(),{turn:0,hands:[[5,8,10,12,106],[12,13,53],[14],[16],[17]]})
  for(const cards of [[],[5],[8,8],[8,12],[53],[5,106]]) assert.ok(!B.act(g,cards))
  assert.ok(B.act(g,[8,106]))
  assert.equal(g.last.type,'挂王')
  assert.ok(!B.act(g,[12,13]))
  assert.ok(B.act(g,[53,12]))
  assert.ok(B.choices({hand:[5,6]},[5,6]).length)
})

test('机器人完整对局，任意身份均不依赖隐藏牌，名次结算且牌数守恒',()=>{
  for(let round=0;round<12;round++){
    const g=B.deal(),played=[]
    for(let n=0;n<700 && g.phase!=='done';n++){
      if(g.phase==='pause'){B.collect(g);continue}
      const move=B.suggest(B.view(g,g.turn))
      assert.ok(B.act(g,move))
      played.push(...move)
    }
    assert.equal(g.phase,'done')
    assert.equal(new Set(g.order).size,5)
    const all=played.concat(B.view(g,0).remaining.flat())
    assert.equal(all.length,215)
    assert.equal(new Set(all).size,215)
    assert.equal(g.sum,g.order.indexOf(g.emperor)+g.order.indexOf(g.guard)+2)
    assert.equal(g.result,Math.sign(6-g.sum))
  }
})
