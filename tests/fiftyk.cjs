const test=require('node:test')
const assert=require('node:assert/strict')
const F=require('../fiftyk')
const move=cards=>F.choices({},cards)[0]

test('五十K分牌和炸弹顺序，允许两副中的任意一张',()=>{
  assert.equal(F.points([12,32,44,3,53]),25)
  const series=[[0,1,2],[12,33,46],[15,35,47],[14,34,46],[13,33,45],[12,86,44],
    [4,5,6,7],[0,1,2,3],[4,5,6,7,58],[52,53,106,107]].map(move)
  assert.equal(series[1].type,'副五十K')
  assert.equal(series[5].type,'正五十K')
  for(let i=1;i<series.length;i++){
    assert.ok(F.beats(series[i],series[i-1]))
    assert.ok(!F.beats(series[i-1],series[i]))
  }
  assert.ok(!F.beats(move([13,32,44]),series[1]))
  assert.equal(move([12,32,43]),undefined)
})

test('顺子、连对和飞机不跨2，跟牌同型等长',()=>{
  const straight=move([4,8,12,16,20])
  assert.equal(straight.type,'顺子')
  assert.equal(move([4,5,8,9,12,13]).type,'连对')
  assert.equal(move([4,5,6,8,9,10]).type,'飞机')
  assert.equal(move([4,5,6,8,9]).type,'三带二')
  assert.equal(move([36,40,44,48,0]),undefined)
  assert.ok(!F.beats(move([8,12,16,20,24,28]),straight))
  assert.ok(F.beats(move([8,12,16,20,24]),straight))
})

test('桌分随跟牌累积，收分后对家接风，队友双扣直接200分',()=>{
  const g=Object.assign(F.deal(),{hands:[[12,33,46,8],[13,87,45],[4],[5]]})
  for(const bad of [[],[5],[12,12],[12,8]]) assert.ok(!F.act(g,bad))
  assert.ok(F.act(g,[12,33,46]))
  assert.equal(g.pot,25)
  assert.ok(F.act(g,[13,87,45]))
  assert.equal(g.pot,50)
  for(let i=0;i<3;i++) assert.ok(F.act(g,[]))
  assert.equal(g.phase,'pause')
  assert.equal(g.turn,3)
  assert.deepEqual(g.scores,[0,50])
  F.collect(g)
  assert.equal(g.previous.gain,50)
  assert.ok(F.act(g,[5]))
  assert.ok(g.double)
  assert.deepEqual(g.scores,[0,200])
})

test('结算末游抓分和剩牌分别转移，100平由头游取胜',()=>{
  const g=Object.assign(F.deal(),{order:[0,1],turn:2,hands:[[],[],[4],[12,32]],
    scores:[70,115],captured:[45,100,25,15]})
  assert.ok(F.act(g,[4]))
  assert.deepEqual(g.scores,[100,100])
  assert.equal(g.next,0)
  assert.equal(g.transfer,15)
  assert.equal(g.left,15)
  assert.deepEqual(F.view(g,3).remaining,g.hands)
})

test('双副机器人完整对局，每局108张、200分，局中隐藏其他手牌',()=>{
  let g=F.deal()
  for(let round=0;round<18;round++){
    const played=[]
    assert.ok(g.hands.every(h=>h.length===27))
    for(let n=0;n<400 && g.phase!=='done';n++){
      if(g.phase==='pause'){F.collect(g);continue}
      const v=F.view(g,g.turn)
      assert.ok(!v.hands && !v.remaining)
      assert.equal(v.pot+v.scores[0]+v.scores[1]+F.points(g.hands.flat()),200)
      const cards=F.suggest(v)
      assert.ok(F.act(g,cards))
      played.push(...cards)
    }
    assert.equal(g.phase,'done')
    const cards=played.concat(g.hands.flat())
    assert.equal(cards.length,108)
    assert.equal(new Set(cards).size,108)
    assert.equal(g.scores[0]+g.scores[1],200)
    const next=F.deal(g)
    assert.equal(next.turn,g.order[0])
    g=next
  }
})
