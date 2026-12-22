const test=require('node:test')
const assert=require('node:assert/strict')
const G=require('../gouji')
const copies=(r,n)=>Array.from({length:n},(_,i)=>r*4+i%4+54*Math.floor(i/4))
const shape=cards=>G.choices({hand:cards},cards)[0]

test('够级门槛、纯够级、挂2和挂王',()=>{
  for(let r=8;r<=12;r++){
    assert.ok(shape(copies(r,14-r)).natural)
    assert.equal(shape(copies(r,13-r)).level,false)
    const mixed=shape(copies(r,13-r).concat(0))
    assert.ok(mixed.level && !mixed.natural)
  }
  assert.ok(shape([0]).level)
  assert.ok(shape([8,52]).level)
  assert.equal(shape([8,0]).level,false)
  assert.equal(shape([8,12]),undefined)
  assert.ok(!G.beats(shape([12,13]),shape([8,0])))
  assert.ok(G.beats(shape([12,52]),shape([8,0])))
  assert.deepEqual(G.choices({hand:[4,8]},[4]),[])
  assert.ok(shape([4,5]))
})

test('够级只轮到对头，放行则开点，反压后牌权转回原对头',()=>{
  const g=Object.assign(G.deal(),{turn:0,hands:[[48,49,8],[9],[10],[0,1,11],[12],[13]]})
  assert.ok(G.act(g,[48,49]))
  assert.equal(g.turn,3)
  const pass=structuredClone(g)
  assert.ok(G.act(pass,[]))
  assert.ok(pass.opened[0])
  assert.equal(pass.phase,'pause')
  G.collect(pass)
  assert.equal(pass.turn,0)
  assert.equal(pass.last,null)
  assert.ok(G.act(g,[0,1]))
  assert.equal(g.turn,0)
  assert.ok(G.act(g,[]))
  assert.equal(g.turn,3)
  assert.ok(!g.opened.some(Boolean))
})

test('对头已走与四户乱缠按座次跟牌，禁止伪造和重复出牌',()=>{
  const g=Object.assign(G.deal(),{turn:0,hands:[[48,49,8],[9],[10],[],[12],[13]],order:[3]})
  for(const cards of [[9],[48,48],[],null]) assert.equal(G.act(g,cards),false)
  assert.ok(G.act(g,[48,49]))
  assert.equal(g.turn,1)
  Object.assign(g,{turn:1,hands:[[],[0,1,9],[10],[],[12],[13]],order:[3,0],last:null,trick:[]})
  assert.ok(G.act(g,[0,1]))
  assert.equal(g.turn,2)
  assert.ok(!g.duel)
})

test('六人各36张，隐藏手牌，联邦积分跨局累计，头科领下一局',()=>{
  let g=G.deal()
  const scores=[0,0]
  for(let round=0;round<15;round++){
    assert.ok(g.hands.every(h=>h.length===36))
    const played=[]
    for(let i=0;i<800 && g.phase!=='done';i++){
      if(g.phase==='pause'){G.collect(g);continue}
      const v=G.view(g,g.turn)
      assert.ok(!v.hands && !v.remaining)
      const cards=G.suggest(v)
      assert.ok(G.act(g,cards))
      played.push(...cards)
    }
    assert.equal(g.phase,'done')
    assert.equal(new Set(g.order).size,6)
    const all=played.concat(G.view(g,0).remaining.flat())
    assert.equal(all.length,216)
    assert.equal(new Set(all).size,216)
    g.order.forEach((seat,i)=>scores[seat%2]+=[2,1,0,0,-1,-2][i])
    assert.deepEqual(g.scores,scores)
    const next=G.deal(g)
    assert.equal(next.turn,g.order[0])
    assert.deepEqual(next.scores,scores)
    g=next
  }
})
