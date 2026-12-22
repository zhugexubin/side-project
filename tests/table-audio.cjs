const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const source=fs.readFileSync(require.resolve('../games.js'),'utf8')
const extract=(start,end)=>source.slice(source.indexOf('function '+start),source.indexOf(end,source.indexOf('function '+start)))
const {callName,callParts}=new Function('Baohuang',extract('callName','const sound=')+'return {callName,callParts}')(require('../baohuang'))
const turnTime=new Function('turnMs',extract('turnTime','function start(previous)')+'return turnTime')(30000)
const clips=require('../calls.js')
const G=require('../guandan'),S=require('../shengji'),B=require('../baohuang')

test('只有第一手享有60秒，之后重新领出仍为30秒',()=>{
  for(const engine of [B,G,S]){
    const g=engine.deal()
    if(engine===S){
      assert.equal(turnTime(g),30000)
      engine.act(g,1)
      assert.equal(turnTime(g),30000)
      engine.act(g,engine.suggest(g))
    }
    assert.equal(turnTime(g),60000)
    engine.act(g,engine.suggest(g))
    assert.equal(turnTime(g),30000)
    assert.equal(turnTime({...g,trick:[],number:2}),30000)
  }
})
test('实际出牌匹配离线报牌音频，升级区分拖拉机和散牌跟牌',()=>{
  const g={level:0,trump:1}
  assert.equal(callName(S,g,{cards:[4,58,8,62]}),'拖拉机')
  assert.equal(callName(S,g,{cards:[4,5]}),'跟牌')
  assert.equal(callName(S,g,{cards:[52]}),'单张13')
  assert.equal(callName(G,g,{cards:[]}), '不要')
  for(const engine of [B,G]){
    for(const m of engine.moves(g,Array.from({length:engine===B?216:108},(_,i)=>i))){
      const name=callName(engine,g,m)
      assert.ok(clips[name]?.length>200,name)
    }
  }
})

test('保皇逐张数报点，挂王区分所挂的底牌，皇牌和侍卫单独报',()=>{
  const say=cards=>callParts(B,{},B.choices({hand:cards},cards)[0])
  assert.deepEqual(say([8,9,10,11]),['四张','点2'])
  assert.deepEqual(say([20,21,22,23]),['四张','点5'])
  assert.deepEqual(say([12,13,106]),['两张','点3','挂王'])
  assert.deepEqual(say([53]),['皇牌'])
  assert.deepEqual(say([52]),['侍卫'])
  assert.deepEqual(callParts(B,{},{cards:[]}),['不要'])
  for(let r=0;r<16;r++) assert.ok(clips['点'+r])
  for(const m of B.moves({},Array.from({length:216},(_,i)=>i))){
    for(const key of callParts(B,{},m)) assert.ok(clips[key],key)
  }
})

test('够级四副牌的王无身份标记，挂2及对头够级牌可离线报牌',()=>{
  const engine=require('../gouji')
  const say=cards=>callParts(engine,{duel:true},engine.choices({hand:cards},cards)[0])
  assert.deepEqual(say([53]),['单张14'])
  assert.deepEqual(say([52]),['单张13'])
  assert.deepEqual(say([12,13,0]),['两张','点3','挂2'])
  assert.deepEqual(say([48,49]),['对子11','够级'])
  for(const name of ['挂2','够级']) assert.ok(clips[name]?.length>200)
})

test('正副五十K各自播报，开局首手60秒',()=>{
  const F=require('../fiftyk')
  assert.equal(turnTime(F.deal()),60000)
  for(const [cards,key] of [[[12,32,44],'正五十K'],[[12,33,44],'副五十K']]){
    assert.deepEqual(callParts(F,{},F.choices({},cards)[0]),[key])
    assert.ok(clips[key]?.length>200)
  }
})
