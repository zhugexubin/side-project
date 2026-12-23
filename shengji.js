// Two decks. Each physical card has a unique ID, while id % 54 is its face.
const Shengji=(()=>{
  const ranks='2 3 4 5 6 7 8 9 10 J Q K A'.split(' ')
  const suits='♠♥♣♦'
  const face=id=>id%54
  const rank=id=>Math.floor(face(id)/4)
  const suit=id=>face(id)%4
  const points=cards=>cards.reduce((n,id)=>n+([8,11].includes(rank(id))?10:rank(id)===3?5:0),0)
  const group=(g,id)=>rank(id)===13 || rank(id)===g.level || suit(id)===g.trump?4:suit(id)
  function strength(g,id){
    if(rank(id)===13) return 14+face(id)-52
    if(rank(id)===g.level) return suit(id)===g.trump?13:12
    return rank(id)-(rank(id)>g.level?1:0)
  }
  const sort=(g,h)=>h.slice().sort((a,b)=>group(g,b)-group(g,a)||strength(g,b)-strength(g,a)||face(b)-face(a))
  function deal(previous){
    const dealer=previous?.next??0
    const levels=previous?.levels.slice()??[0,0]
    const deck=Array.from({length:108},(_,i)=>i)
    for(let i=107;i;i--){
      const j=Math.floor(Math.random()*(i+1))
      ;[deck[i],deck[j]]=[deck[j],deck[i]]
    }
    const hands=[0,1,2,3].map(i=>deck.slice(i*25,i*25+25))
    return {dealer,levels,level:levels[dealer%2],turn:dealer,trump:-1,phase:'trump',hands,
      bottom:deck.slice(100),score:0,trick:[],number:1}
  }
  function pairs(cards){
    const seen=new Map(), result=[]
    for(const id of cards){
      if(seen.has(face(id))) result.push([seen.get(face(id)),id])
      seen.set(face(id),id)
    }
    return result
  }
  // Return every consecutive run of the requested number of pairs.
  function runs(g,cards,n){
    const ps=pairs(cards)
    if(n===1) return ps
    const out=[]
    function extend(run){
      if(run.length===2*n){out.push(run);return}
      const end=run.at(-1)
      for(const p of ps){
        if(group(g,p[0])===group(g,end) && strength(g,p[0])===strength(g,end)+1) extend(run.concat(p))
      }
    }
    ps.forEach(extend)
    return out
  }
  function shape(g,cards){
    if(!cards.length || !cards.every(id=>group(g,id)===group(g,cards[0]))) return false
    return cards.length===1 || (cards.length%2===0 && runs(g,cards,cards.length/2).length>0)
  }
  function required(g,same,n){
    const count=Math.min(pairs(same).length,Math.floor(n/2))
    let longest=count
    while(longest>1 && !runs(g,same,longest).length) longest--
    return {count,longest}
  }
  function error(g,cards){
    const hand=g.hands[g.turn]
    if(!Array.isArray(cards)||cards.length>33||new Set(cards).size!==cards.length||cards.some(id=>!hand.includes(id))) return '请选择手中的牌'
    if(g.phase==='bury') return cards.length===8?'':'请选择 8 张扣底'
    if(g.phase!=='play') return '未到出牌阶段'
    if(!g.trick.length) return shape(g,cards)?'':'请出单张、对子或拖拉机'
    const lead=g.trick[0].cards, n=lead.length
    if(cards.length!==n) return '请跟 '+n+' 张'
    const follows=id=>group(g,id)===group(g,lead[0])
    const same=hand.filter(follows), chosen=cards.filter(follows)
    if(chosen.length!==Math.min(same.length,n)) return '请优先跟足首家花色'
    const {count,longest}=required(g,same,n)
    if(longest>1 && !runs(g,chosen,longest).length) return '请跟 '+longest+' 连对'
    if(pairs(chosen).length<count) return '请跟足 '+count+' 对'
    return ''
  }
  function value(g,cards,lead){
    const color=group(g,cards[0])
    if(!shape(g,cards) || (color!==4 && color!==group(g,lead[0]))) return -1
    return (color===4?20:0)+Math.max(...cards.map(id=>strength(g,id)))
  }
  function top(g){
    const lead=g.trick[0].cards
    return g.trick.reduce((a,b)=>value(g,b.cards,lead)>value(g,a.cards,lead)?b:a)
  }
  function act(g,input){
    const seat=g.turn, hand=g.hands[seat]
    if(g.phase==='trump'){
      if(![0,1,2,3].includes(input)) return false
      g.trump=input
      hand.push(...g.bottom)
      g.bottom=[]
      g.phase='bury'
      return true
    }
    if(error(g,input)) return false
    g.hands[seat]=hand.filter(id=>!input.includes(id))
    if(g.phase==='bury'){
      g.bottom=input
      g.phase='play'
    }else{
      g.trick.push({seat,cards:sort(g,input)})
      g.turn=(seat+1)%4
      if(g.trick.length===4){
        g.turn=top(g).seat
        g.gain=points(g.trick.flatMap(t=>t.cards))
        if(g.turn%2!==g.dealer%2) g.score+=g.gain
        g.phase='pause'
      }
    }
    return true
  }
  function collect(g){
    if(g.phase!=='pause') return
    if(g.hands[g.turn].length){
      g.previous={trick:g.trick,winner:g.turn,gain:g.gain}
      g.trick=[]
      g.number++
      g.phase='play'
      return
    }
    const n=g.trick[0].cards.length
    g.bonus=g.turn%2===g.dealer%2?0:points(g.bottom)*(n===1?2:n===2?4:8)
    g.score+=g.bonus
    const change=g.score>=80
    g.next=(g.dealer+(change?1:2))%4
    g.up=change?Math.floor((g.score-80)/40):g.score===0?3:g.score<40?2:1
    g.levels[g.next%2]+=g.up
    g.phase=g.levels[g.next%2]>12?'won':'done'
  }
  function suggest(g){
    const hand=g.hands[g.turn], cost=id=>strength(g,id)+(group(g,id)===4?60:0)+points([id])*2
    const cheap=(a,b)=>cost(a)-cost(b)
    if(g.phase==='trump'){
      const counts=[0,0,0,0]
      for(const id of hand){
        if(rank(id)>=13) continue
        counts[suit(id)]+=rank(id)===g.level?1:4
      }
      for(const [id] of pairs(hand)) if(rank(id)<13) counts[suit(id)]+=3
      return counts.indexOf(Math.max(...counts))
    }
    const ordered=hand.slice().sort(cheap)
    if(g.phase==='bury'){
      // Keep pairs and side-suit winners, prefer creating a void to
      // discarding low cards from several long suits.
      const paired=new Set(pairs(hand).flat())
      const size=[0,0,0,0,0]
      for(const id of hand) size[group(g,id)]++
      const discard=id=>cost(id)+size[group(g,id)]*2+20*paired.has(id)+18*(strength(g,id)===11)
      return ordered.sort((a,b)=>discard(a)-discard(b)).slice(0,8)
    }
    if(!g.trick.length){
      for(let n=Math.floor(hand.length/2);n>0;n--){
        const options=runs(g,ordered,n)
        if(options.length) return options[0]
      }
      const ace=ordered.find(id=>group(g,id)!==4 && strength(g,id)===11)
      return [ace??ordered[0]]
    }
    const lead=g.trick[0].cards,n=lead.length
    const same=ordered.filter(id=>group(g,id)===group(g,lead[0]))
    const best=top(g), ally=best.seat%2===g.turn%2
    const source=same.length?same:ordered.filter(id=>group(g,id)===4)
    const combinations=n===1?source.map(id=>[id]):runs(g,source,n/2)
    if(!ally){
      const target=value(g,best.cards,lead)
      const win=combinations.filter(c=>value(g,c,lead)>target)
        .sort((a,b)=>value(g,a,lead)-value(g,b,lead))[0]
      if(win) return win
    }
    const {longest}=required(g,same,n)
    const cards=longest?runs(g,same,longest)[0].slice():[]
    for(const p of pairs(same)) if(cards.length+2<=n && !cards.includes(p[0])) cards.push(...p)
    const order=ally?(a,b)=>points([b])-points([a])||cheap(a,b):cheap
    for(const id of [...same.sort(order),...ordered.sort(order)]) if(cards.length<n && !cards.includes(id)) cards.push(id)
    return cards
  }
  function view(g,seat){
    const {hands,bottom,...state}=g
    return {...state,hand:sort(g,hands[seat]),sizes:hands.map(h=>h.length),
      bottom:['done','won'].includes(g.phase)?bottom:[]}
  }
  return {runs,shape,deal,act,collect,view,suggest,group,rank,suit,face,ranks,suits,error,points,top}
})()
if(typeof module!=='undefined') module.exports=Shengji
