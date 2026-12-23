// Run with node --test tests/doudizhu-ai.cjs. Exercise the actual offline page.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const html = fs.readFileSync(require.resolve('../doudizhu.html'), 'utf8')
function section(start,end){
  const from=html.indexOf(start), to=html.indexOf(end,from)
  assert(from>=0 && to>from)
  return html.slice(from,to)
}
const {options,decideMove,planMoves,passWeight,rank}=new Function(
  section('const rank =','function wildLabel')+
  section('function patterns',"const key='xianting")+
  section('function handPlanner','function robot()')+
  'return {options,decideMove,planMoves,passWeight,rank}'
)()

const ranks='3456789TJQKA2xy'
const levels=['简单','困难','大师']
function choose(level,cards,{land=0,next=12,other=12,last='',owner=2,wild='',unseen='',kitty=''}={}){
  const deck=Array.from({length:54},(_,i)=>i)
  function take(s){
    return Array.from(s,c=>{
      const i=deck.findIndex(id=>ranks[rank(id)]===c)
      assert(i>=0,'invalid test hand')
      return deck.splice(i,1)[0]
    })
  }
  const hand=take(cards)
  const previous=take(last)
  const pending=take(unseen)
  if(unseen) assert.equal(pending.length,next+other)
  const g={
    turn:0,land,owner,wild:wild?ranks.indexOf(wild):-1,
    hands:[hand,{length:next},{length:other}], // no private opponent cards
    played:unseen?deck.concat(previous):previous,
    kitty:pending.filter(id=>kitty.includes(ranks[rank(id)])),
    last:previous.length?options(previous,null)[0]:null
  }
  const moves=options(hand,g.last,g.wild)
  const choice=decideMove(g,moves,level)
  assert(choice?moves.includes(choice):!!last)
  return choice
}

for(const level of levels){
  test(level+' respects a teammate and passes on a routine single instead of bombing',()=>{
    assert.equal(choose(level,'38KK2',{land:1,owner:2,last:'5'}),null)
    assert.equal(choose(level,'33334579JQ',{last:'A'}),null)
    assert.equal(choose(level,'34579JQxy',{last:'2'}),null)
    assert.equal(choose(level,'34579JQxy',{wild:'6',last:'2'}),null)
  })
  test(level+' covers an exposed teammate, feeds the next farmer and blocks either opponent',()=>{
    assert.equal(choose(level,'48Q2',{land:1,next:1,last:'5'}).high,12)
    assert.equal(choose(level,'366QK',{land:2,next:1}).high,0)
    for(const danger of [{next:1},{other:1}]){
      assert.equal(choose(level,'344J',danger).type,'对子')
    }
  })
  test(level+' takes an immediate win, including wildcard finishes',()=>{
    assert.equal(choose(level,'34456',{wild:'4'}).type,'顺子')
    assert.equal(choose(level,'KK',{land:1,last:'QQ'}).type,'对子')
    assert.equal(choose(level,'3334',{wild:'4'}).bomb,'软炸')
  })
}
test('advanced levels lead a stopper before the last combination',()=>{
  for(const level of ['困难','大师']){
    assert.equal(choose(level,'334455y').high,14)
    assert.equal(choose(level,'34567xy').type,'王炸')
    assert.equal(choose(level,'34567',{last:'3'}),null)
    assert.equal(choose(level,'3456Q',{wild:'Q',last:'3'}),null)
  }
})
test('a farmer can force a win by leading 3 to the other farmer with one card left',()=>{
  // Even with the landlord down to one, either unseen card beats 3.
  const state={land:2,next:1,other:1,unseen:'49'}
  assert.equal(choose('困难','38',state).high,0)
  assert.equal(choose('大师','38',state).high,0)
  assert.equal(choose('大师','38',{...state,kitty:'9'}).high,0)
})

test('identical cards use the strongest legal wildcard straight',()=>{
  for(const level of levels){
    const move=choose(level,'5678QJK',{wild:'Q',last:'34567'})
    assert.equal(move.type,'顺子')
    assert.equal(ranks[move.high],'9')
  }
})
test('take the lead with a bomb if the remaining straight can go out',()=>{
  for(const level of ['困难','大师']){
    assert.equal(choose(level,'3333456789',{last:'A'}).type,'炸弹')
    assert.equal(choose(level,'3456789xy',{last:'2'}).type,'王炸')
  }
})

test('lookahead cashes a high card before exposing a vulnerable straight',()=>{
  // No unseen single beats 2, but 6789T could beat 34567. The next farmer
  // has one card. Only the counts and the union of opposing cards are public.
  const hand=[0,4,8,12,16,52,48]
  const unseen=[13,17,20,24,28,32,36,37]
  const g={
    turn:0,land:0,owner:-1,wild:-1,last:null,kitty:[],passes:[],
    hands:[hand,{length:1},{length:7}],
    played:Array.from({length:54},(_,i)=>i).filter(id=>!hand.includes(id) && !unseen.includes(id))
  }
  const moves=options(hand,null)
  const snapshot=JSON.stringify(g)
  const search=planMoves(g,moves,'大师')
  let step=search.next()
  assert.equal(step.value.type,'顺子')
  let samples=0
  while(!step.done){
    assert(moves.includes(step.value))
    step=search.next()
    samples++
  }
  assert(samples>1)
  assert.equal(step.value.type,'单张')
  assert.equal(step.value.high,12)
  assert.equal(decideMove(g,moves,'大师'),step.value)
  assert.equal(JSON.stringify(g),snapshot)
})

test('a previous pass is soft evidence and applies only to the passing seat',()=>{
  const t={passes:[{seat:2,high:11,size:2}]}
  assert.equal(passWeight(t,1,[48,49]),1)
  assert.equal(passWeight(t,2,[48,44]),1)
  const weight=passWeight(t,2,[48,49])
  assert(weight>0 && weight<1)
})
