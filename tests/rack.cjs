const test=require('node:test')
const assert=require('node:assert/strict')
const Rack=require('../rack')
const G=require('../guandan')
const S=require('../shengji')

test('按牌型聚拢炸弹、对子和红心配牌，按点数保留原顺序',()=>{
  const g={level:0,hand:[53,1,55,48,4,5,6,7,0,2]}
  const options=Rack.options(G,g,true)
  const groups=Rack.groups(G,g,true,true,options)
  assert.deepEqual(groups.map(u=>u.label),['配','4炸','对子','单张','单张'])
  assert.deepEqual(Rack.groups(G,g,true,false,options).flatMap(u=>u.cards),g.hand)
  assert.ok(options.some(m=>m.type==='6炸' && m.cards.includes(55)))
})

test('升级按牌型优先展示最长拖拉机，跨过级牌，保留对子快捷选择',()=>{
  const g={level:2,trump:1,hand:[12,66,4,58,0,54,7]}
  const options=Rack.options(S,g,false)
  const groups=Rack.groups(S,g,false,true,options)
  assert.equal(groups[0].label,'拖拉机')
  assert.equal(groups[0].cards.length,6)
  assert.equal(options.filter(m=>m.type==='对子').length,3)
  assert.deepEqual(Rack.lines(groups,3)[0][0].cards,groups[0].cards)
})

test('不同屏幕行数和理牌方式下，每张手牌都只出现一次，理牌不修改游戏状态',()=>{
  for(const engine of [G,S]){
    for(let i=0;i<30;i++){
      const game=engine.deal()
      if(engine===S) engine.act(game,i%4)
      const g=engine.view(game,0)
      const original=structuredClone(g)
      const patterns=Rack.options(engine,g,engine===G)
      for(const mode of [false,true]){
        const units=Rack.groups(engine,g,engine===G,mode,patterns)
        for(const count of [1,2,3]){
          const rows=Rack.lines(units,count)
          assert.ok(rows.length<=count)
          assert.deepEqual(rows.flat().flatMap(u=>u.cards).sort(),g.hand.slice().sort())
        }
      }
      assert.deepEqual(g,original)
    }
  }
})

test('叠牌按掼蛋点数或升级牌面分列，高炸拆成相邻且均衡的两列',()=>{
  const g={hand:[4,5,6,7,58,59,60,61,8,9]}
  assert.deepEqual(Rack.columns(G,g,true,5),[[4,5,6,7],[58,59,60,61],[8,9]])
  assert.deepEqual(Rack.columns(S,g,false,4),[[4,58],[5,59],[6,60],[7,61],[8],[9]])
  assert.deepEqual(Rack.columns(G,{hand:[]},true,4),[])
  for(const engine of [S,G]){
    const round=engine.deal()
    if(engine===S) engine.act(round,1)
    const hand=engine.view(round,0)
    const piles=Rack.columns(engine,hand,engine===G,4)
    assert.deepEqual(piles.flat().sort(),hand.hand.slice().sort())
    assert.ok(piles.every(pile=>pile.length<=4))
  }
})
