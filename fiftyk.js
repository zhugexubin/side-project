// Two decks, opposing seats play together. Each ID is a physical card.
const FiftyK=(()=>{
  const ranks='2 3 4 5 6 7 8 9 10 J Q K A 小王 大王'.split(' ')
  const suits='♠♥♣♦'
  const face=id=>id%54
  const rank=id=>face(id)>=52?face(id)-39:Math.floor(face(id)/4)
  const suit=id=>face(id)%4
  const value=r=>r===0?13:r>12?r+1:r
  const pointValue=id=>rank(id)===3?5:[8,11].includes(rank(id))?10:0
  const points=cards=>cards.reduce((sum,id)=>sum+pointValue(id),0)
  const group=(g,id)=>pointValue(id)?4:suit(id)
  const wild=()=>false
  const beats=(a,b)=>!b || a.power>b.power || (a.power===b.power && a.type===b.type &&
    a.cards.length===b.cards.length && a.high>b.high)
  function deal(previous){
    const deck=Array.from({length:108},(_,i)=>i)
    for(let i=107;i>0;i--){
      const j=Math.floor(Math.random()*(i+1))
      ;[deck[i],deck[j]]=[deck[j],deck[i]]
    }
    return {hands:Array.from({length:4},(_,i)=>deck.slice(i*27,i*27+27)),
      phase:'play',turn:previous?.order[0]??0,number:1,trick:[],last:null,order:[],
      pot:0,captured:[0,0,0,0],scores:[0,0]}
  }
  function view(g,seat){
    const {hands,...pub}=g
    const hand=hands[seat].slice().sort((a,b)=>value(rank(b))-value(rank(a))||face(b)-face(a))
    return {...pub,hand,sizes:hands.map(h=>h.length),remaining:g.phase==='done'?hands:undefined}
  }
  function moves(g,hand){
    const bins=Array.from({length:15},()=>[])
    for(const id of hand) bins[rank(id)].push(id)
    const result=[]
    function add(type,cards,point,power=0,high=value(point)){
      result.push({type,cards,point,power,high})
    }
    bins.forEach((pool,r)=>{
      for(let n=1;n<=pool.length;n++){
        add(['','单张','对子','三张'][n]||n+'炸',pool.slice(0,n),r,n>=4?n:0)
      }
      if(pool.length>=3) bins.forEach((pair,p)=>{
        if(p!==r && pair.length>=2) add('三带二',pool.slice(0,3).concat(pair.slice(0,2)),r)
      })
    })
    // Runs use 3 through A. Equal lengths are required when following.
    for(const [type,width,min] of [['顺子',1,5],['连对',2,3],['飞机',3,2]]){
      for(let start=1;start<=13-min;start++){
        const run=[]
        for(let end=start;end<=12 && bins[end].length>=width;end++){
          run.push(...bins[end].slice(0,width))
          if(end-start+1>=min) add(type,run.slice(),end)
        }
      }
    }
    // One representative per suit combination keeps shortcuts distinct
    // while still accepting either physical copy in a manual selection.
    const distinct=r=>[...new Map(bins[r].map(id=>[suit(id),id])).values()]
    const fives=distinct(3),tens=distinct(8),kings=distinct(11)
    for(const a of fives) for(const b of tens) for(const c of kings){
      const pure=suit(a)===suit(b) && suit(a)===suit(c)
      add(pure?'正五十K':'副五十K',[a,b,c],11,pure?2:1,pure?4-suit(a):0)
    }
    if(bins[13].length===2 && bins[14].length===2) add('四王炸',bins[14].concat(bins[13]),14,9)
    return result
  }
  function choices(g,cards){
    return moves(g,cards).filter(m=>m.cards.length===cards.length && beats(m,g.last))
  }
  function hints(g){
    const count=Array(15).fill(0)
    for(const id of g.hand) count[rank(id)]++
    const rated=[]
    for(const m of moves(g,g.hand)){
      if(!beats(m,g.last)) continue
      const rest=count.slice()
      let cost=m.high-5*m.cards.length+m.power*18
      for(const id of m.cards) rest[rank(id)]--
      for(let i=0;i<15;i++) if(rest[i] && rest[i]<count[i]) cost+=count[i]>=4?55:5
      if(m.cards.length===g.hand.length) cost=-1000
      if(!g.last && m.cards.length===1 && g.sizes[(g.turn+2)%4]===1) cost-=45
      if(g.last && g.pot>=20) cost-=m.high*1.3
      rated.push({...m,cost})
    }
    return rated.sort((a,b)=>a.cost-b.cost)
  }
  function suggest(g){
    const v=g.hand?g:view(g,g.turn)
    const best=hints(v)[0]
    if(!best) return []
    if(v.last && best.cards.length!==v.hand.length){
      if(v.last.seat%2===v.turn%2) return []
      if(best.power && v.pot<10 && v.sizes[v.last.seat]>4 && v.hand.length>7) return []
    }
    return best.cards
  }
  function take(g){
    const winner=g.last.seat
    g.captured[winner]+=g.pot
    g.scores[winner%2]+=g.pot
    g.gain=g.pot
    g.pot=0
  }
  function settle(g){
    take(g)
    g.double=g.order.length===2
    g.order.push(...[0,1,2,3].filter(i=>g.hands[i].length))
    const first=g.order[0]%2,last=g.order[3]
    if(g.double){
      g.scores[first]=200
      g.scores[1-first]=0
    }else{
      g.transfer=g.captured[last]
      g.left=points(g.hands[last])
      g.scores[last%2]-=g.transfer
      g.scores[first]+=g.transfer
      g.scores[1-last%2]+=g.left
    }
    g.next=g.scores[0]===g.scores[1]?first:Number(g.scores[1]>g.scores[0])
    g.phase='done'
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
      g.pot+=points(cards)
      g.hands[seat]=hand.filter(id=>!cards.includes(id))
      if(!g.hands[seat].length){
        g.order.push(seat)
        if(g.order.length===3 || (g.order.length===2 && g.order[0]%2===seat%2)){
          settle(g)
          return true
        }
      }
    }else{
      if(!g.last) return false
      g.trick.push({seat,cards:[]})
    }
    do g.turn=(g.turn+1)%4
    while(!g.hands[g.turn].length && g.turn!==g.last.seat)
    if(g.turn===g.last.seat){
      take(g)
      g.phase='pause'
      if(!g.hands[g.turn].length) g.turn=(g.turn+2)%4
    }
    return true
  }
  function collect(g){
    if(g.phase!=='pause') return
    g.previous={winner:g.last.seat,trick:g.trick,gain:g.gain}
    g.last=null
    g.trick=[]
    g.gain=0
    g.number++
    g.phase='play'
  }
  return {ranks,suits,rank,suit,face,group,wild,points,deal,view,choices,beats,moves,hints,suggest,act,collect}
})()
if(typeof module!=='undefined') module.exports=FiftyK
