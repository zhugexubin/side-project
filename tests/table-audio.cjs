const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const source=fs.readFileSync(require.resolve('../games.js'),'utf8')
const extract=(start,end)=>source.slice(source.indexOf('function '+start),source.indexOf(end,source.indexOf('function '+start)))
const callName=new Function(extract('callName','const sound=')+'return callName')()
const turnTime=new Function('turnMs',extract('turnTime','function start(previous)')+'return turnTime')(30000)
const clips=require('../calls.json')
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
