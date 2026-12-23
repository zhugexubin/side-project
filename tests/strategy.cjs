const test=require('node:test')
const assert=require('node:assert/strict')
const B=require('../baohuang')
const G=require('../gouji')
const F=require('../fiftyk')
const D=require('../guandan')
const S=require('../shengji')

function table(engine,hand){
  const g=engine.deal()
  return {...engine.view(g,0),turn:0,hand,sizes:g.hands.map((_,i)=>i?10:hand.length),level:0}
}
function lead(engine,v,seat,cards){
  v.last={...engine.choices({...v,hand:cards},cards)[0],seat}
}

test('够级能直接走完时不盲目让队友',()=>{
  const v=table(G,[8,9])
  lead(G,v,2,[4,5])
  assert.deepEqual(G.suggest(v),v.hand)
})
test('保皇与够级能把挂王作为最后一手',()=>{
  for(const engine of [G,B]){
    const v=table(engine,[8,9,107])
    assert.deepEqual(engine.suggest(v),v.hand)
  }
})
test('保皇不为跟一张小牌拆开四张',()=>{
  const v=table(B,[16,17,18,19,5,6,7,58])
  v.emperor=1
  v.guard=null
  lead(B,v,1,[12])
  assert.deepEqual(B.suggest(v),[])
})
for(const [name,engine] of [['掼蛋',D],['五十K',F]]){
  test(name+'残局先用大王拿出牌权，留下完整顺子',()=>{
    const v=table(engine,[4,9,14,19,20,53])
    assert.deepEqual(engine.suggest(v),[53])
  })
  test(name+'队友领小牌时只在下家报单时封堵',()=>{
    const v=table(engine,[12,28,48,32,36,40])
    lead(engine,v,2,[8])
    assert.deepEqual(engine.suggest(v),[])
    v.sizes[1]=1
    assert.deepEqual(engine.suggest(v),[48])
  })
  test(name+'对手剩一张时先出对子',()=>{
    const v=table(engine,[8,9,16,28])
    v.sizes[1]=1
    assert.equal(engine.suggest(v).length,2)
  })
}
test('升级末家用能赢的最小同花牌收分',()=>{
  const g={trump:0,level:0,phase:'play',turn:0,hands:[[33,49]],
    trick:[{seat:1,cards:[29]},{seat:2,cards:[9]},{seat:3,cards:[13]}]}
  assert.deepEqual(S.suggest(g),[33])
})
test('五十K跟牌优先保留同花五十K',()=>{
  const v=table(F,[12,32,44,20,24,48,49,50,51,2])
  lead(F,v,1,[8])
  assert.deepEqual(F.suggest(v),[20])
})
