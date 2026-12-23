// Six seats in play order. Alternating seats form a team, +3 is the rival.
const Gouji=(()=>{
  const ranks='2 3 4 5 6 7 8 9 10 J Q K A 小王 大王'.split(' ')
  const suits='♠♥♣♦'
  const face=id=>id%54
  const suit=id=>face(id)%4
  const rank=id=>face(id)>=52?face(id)-39:Math.floor(face(id)/4)
  const value=id=>rank(id)===0?13:rank(id)>12?rank(id)+1:rank(id)
  const order=(a,b)=>value(b)-value(a)||face(b)-face(a)
  const group=(g,id)=>rank(id)===0||rank(id)>12?4:suit(id)
  const wild=()=>false
  const places=['头科','二科','三科','四科','二落','大落']
  const points=[2,1,0,0,-1,-2]
  const opposite=i=>(i+3)%6
  function deal(previous){
    const deck=Array.from({length:216},(_,i)=>i)
    for(let i=215;i>0;i--){
      const j=Math.floor(Math.random()*(i+1))
      ;[deck[i],deck[j]]=[deck[j],deck[i]]
    }
    const hands=Array.from({length:6},(_,i)=>deck.slice(i*36,i*36+36))
    return {hands,turn:previous?.order[0]??Math.floor(Math.random()*6),phase:'play',order:[],
      number:1,trick:[],last:null,opened:Array(6).fill(false),scores:previous?.scores.slice()??[0,0]}
  }
  function view(g,seat){
    const {hands,...pub}=g
    return {...pub,hand:hands[seat].slice().sort(order),sizes:hands.map(h=>h.length),
      remaining:g.phase==='done'?hands:undefined}
  }
  function shape(cards,total){
    if(!cards.length) return
    const sorted=cards.slice().sort(order)
    const base=sorted.at(-1),point=rank(base),high=value(base)
    if(point===1 && cards.length!==total) return
    if(sorted.some(id=>rank(id)!==point && (value(id)<13 || point===1))) return
    const mixed=rank(sorted[0])!==point
    const type=mixed?(value(sorted[0])>13?'挂王':'挂2'):['','单张','对子','三张'][cards.length]||cards.length+'张'
    // 10 through A require six down to two cards respectively.
    const enough=point>=8 && point<=12 && cards.length>=14-point
    const natural=!mixed && enough
    const level=enough || high>=13 || value(sorted[0])>13
    return {type,point,high,power:0,cards:sorted,natural,level}
  }
  const beats=(m,last)=>!last || (m.cards.length===last.cards.length &&
    m.cards.every((id,i)=>value(id)>value(last.cards[i])))
  function choices(g,cards){
    const m=shape(cards,g.hand?.length??g.hands[g.turn].length)
    return m && beats(m,g.last)?[m]:[]
  }
  function moves(g,hand){
    const bins=Array.from({length:15},()=>[])
    for(const id of hand) bins[rank(id)].push(id)
    const extras=[...bins[0],...bins[13],...bins[14]]
    const list=[]
    bins.forEach(pool=>{
      for(let n=1;n<=pool.length;n++){
        const cards=pool.slice(0,n)
        const base=shape(cards,hand.length)
        if(!base) continue
        list.push(base)
        if(base.point===1) continue
        // Match the cheapest available attachment to each higher slot.
        const available=extras.filter(id=>value(id)>base.high)
        if(!g.last){
          for(const extra of [bins[0],bins[13],bins[14]]){
            if(extra.length && value(extra[0])>base.high) list.push(shape(cards.concat(extra[0]),hand.length))
          }
          continue
        }
        const need=g.last.cards.length-n
        if(need<=0 || need>available.length) continue
        for(let i=need-1;i>=0;i--){
          const at=available.findIndex(id=>value(id)>value(g.last.cards[i]))
          if(at<0) break
          cards.push(available.splice(at,1)[0])
        }
        if(cards.length===n+need) list.push(shape(cards,hand.length))
      }
    })
    return list
  }
  function hints(g){
    const counts=Array(15).fill(0)
    g.hand.forEach(id=>counts[rank(id)]++)
    const cost=m=>m.high-4*m.cards.length+12*(counts[m.point]>m.cards.length)+
      15*m.cards.filter(id=>rank(id)!==m.point).length-(m.natural&&!g.opened[g.turn]?6:0)
    return moves(g,g.hand).filter(m=>beats(m,g.last)).sort((a,b)=>cost(a)-cost(b))
  }
  const strategy=typeof module!=='undefined'?require('./strategy.js'):TableStrategy
  function suggest(g){
    const v=g.hand?g:view(g,g.turn)
    if(choices(v,v.hand).length) return v.hand.slice()
    return strategy.choose(v,hints(v),rank,moves,i=>i%2===v.turn%2)
  }
  function nextLive(g,i){
    do i=(i+1)%6
    while(!g.hands[i].length)
    return i
  }
  function closeRound(g){
    const m=g.last
    if(g.duel && m.natural) g.opened[m.seat]=true
    g.turn=g.hands[m.seat].length?m.seat:nextLive(g,m.seat)
    g.phase='pause'
  }
  function act(g,input){
    if(g.phase!=='play') return false
    const seat=g.turn,hand=g.hands[seat]
    const cards=Array.isArray(input)?input:input?.cards
    if(!Array.isArray(cards)||cards.length>hand.length||new Set(cards).size!==cards.length||!cards.every(id=>hand.includes(id))) return false
    if(cards.length){
      const m=choices(g,cards)[0]
      if(!m) return false
      g.last={...m,seat}
      g.trick.push(g.last)
      g.hands[seat]=hand.filter(id=>!cards.includes(id))
      if(!g.hands[seat].length) g.order.push(seat)
      if(g.order.length===5){
        g.order.push(g.hands.findIndex(h=>h.length))
        g.delta=[0,0]
        g.order.forEach((i,pos)=>{g.delta[i%2]+=points[pos]})
        g.scores=g.scores.map((n,t)=>n+g.delta[t])
        g.phase='done'
        return true
      }
      g.duel=m.level && g.order.length<2 && g.hands[opposite(seat)].length>0
      if(g.duel){g.turn=opposite(seat);return true}
    }else{
      if(!g.last) return false
      g.trick.push({seat,cards:[]})
      if(g.duel){closeRound(g);return true}
    }
    // The last player might already be out. Stop at their seat anyway.
    do g.turn=(g.turn+1)%6
    while(g.turn!==g.last.seat && !g.hands[g.turn].length)
    if(g.turn===g.last.seat) closeRound(g)
    return true
  }
  function collect(g){
    if(g.phase!=='pause') return
    g.previous={winner:g.last.seat,trick:g.trick}
    g.number++
    g.trick=[]
    g.last=null
    g.duel=false
    g.phase='play'
  }
  return {sameRankOnly:true,ranks,suits,rank,face,suit,group,wild,places,points,deal,view,beats,moves,choices,hints,suggest,act,collect}
})()
if(typeof module!=='undefined') module.exports=Gouji
