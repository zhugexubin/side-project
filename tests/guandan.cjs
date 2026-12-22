const test=require('node:test')
const assert=require('node:assert/strict')
const G=require('../guandan.js')

test('红心级牌配普通牌，不配王，顺子允许 A 在两端',()=>{
  const types=cards=>G.choices({level:0},cards).map(m=>m.type)
  assert.deepEqual(types([1,4]),['对子'])
  assert.deepEqual(types([1,53]),[])
  assert.deepEqual(types([1,55]),['对子'])
  assert.deepEqual(types([48,0,4,8,12]),['同花顺','顺子'])
  assert.ok(types([32,37,40,44,48]).includes('顺子'))
  assert.deepEqual(types([44,48,0,4,8]),[])
  assert.ok(types([4,5,8,9,12,1]).includes('三连对'))
  assert.ok(types([4,5,6,8,9,1]).includes('钢板'))
  assert.ok(types([4,5,6,52,106]).includes('三带二'))
})

test('同花顺大于五炸，小于六炸，四王最大',()=>{
  const g={level:0}
  for(const cards of [[4,5,6,7],[4,5,6,7,58],[8,12,16,20,24],
    [4,5,6,7,58,59],[4,5,6,7,58,59,60,61,1,55],[52,53,106,107]]){
    g.last=G.choices(g,cards)[0]
    assert.ok(g.last)
    assert.deepEqual(G.choices(g,cards),[])
  }
})

test('不能重复出牌或出他人牌，出完无人接由对家接风，双下升三级',()=>{
  const g=Object.assign(G.deal(),{hands:[[4],[8],[12],[16]]})
  for(const bad of [[],[8],[4,4],{cards:[4],choice:2}]) assert.equal(G.act(g,bad),false)
  assert.equal(G.act(g,[4]),true)
  for(let i=0;i<3;i++) assert.ok(G.act(g,[]))
  assert.equal(g.phase,'pause')
  assert.equal(g.turn,2)
  G.collect(g)
  assert.ok(G.act(g,[12]))
  assert.equal(g.phase,'done')
  assert.deepEqual(g.levels,[3,0])
  assert.deepEqual(G.view(g,1).remaining,[[],[8],[],[16]])
})

test('单贡避开红心级牌，双贡大牌给头游，两张大王抗贡',()=>{
  const g={level:0,hands:[[8],[12],[16],[52,1,20]]}
  const exchange=order=>{
    const round=structuredClone({...g,tribute:[],turn:0})
    G.exchange(round,order)
    return round
  }
  assert.deepEqual(exchange([0,1,2,3]).tribute,[{i:3,receiver:0,gift:52,back:8}])
  const double=exchange([0,2,1,3])
  assert.equal(double.turn,3)
  assert.deepEqual(double.hands,[[52],[16],[12],[8,1,20]])
  g.hands[1].push(53)
  g.hands[3].push(107)
  const resisted=exchange([0,2,1,3])
  assert.equal(resisted.resisted,true)
  assert.deepEqual(resisted.hands,g.hands)
})

test('机器人连续对局合法，局中隐藏对手手牌，每局 108 张无重复',()=>{
  let g=G.deal()
  for(let round=0;round<12;round++){
    assert.ok(g.hands.every(h=>h.length===27))
    const played=[]
    for(let n=0;n<450 && ['pause','play'].includes(g.phase);n++){
      if(g.phase==='pause'){G.collect(g);continue}
      const v=G.view(g,g.turn)
      assert.equal(v.hands,undefined)
      assert.equal(v.remaining,undefined)
      const cards=G.suggest(v)
      assert.ok(G.act(g,cards))
      played.push(...cards)
    }
    assert.ok(['done','won'].includes(g.phase))
    const all=played.concat(g.hands.flat())
    assert.equal(all.length,108)
    assert.equal(new Set(all).size,108)
    g=G.deal(g.phase==='won'?null:g)
  }
})
