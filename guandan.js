// The two copies of a card have distinct IDs. Red hearts of the current
// level can complete a pattern but cannot represent a joker.
const Guandan=(()=>{
  const ranks='2 3 4 5 6 7 8 9 10 J Q K A 小王 大王'.split(' ')
  const suits='♠♥♣♦'
  const face=id=>id%54
  const suit=id=>face(id)%4
  const rank=id=>face(id)>=52?face(id)-39:Math.floor(face(id)/4)
  const wild=(g,id)=>face(id)===4*g.level+1
  const strength=(g,r)=>r===g.level?13:r>12?r+1:r
  const order=(g,a,b)=>strength(g,rank(b))-strength(g,rank(a))||face(b)-face(a)
  const beats=(a,b)=>!b || a.power>b.power || (a.power===b.power && a.type===b.type && a.high>b.high)
  function moves(g,hand){
    const buckets=Array.from({length:15},()=>[])
    const hearts=[]
    for(const id of hand){
      if(wild(g,id)) hearts.push(id)
      else buckets[rank(id)].push(id)
    }
    const list=[]
    function match(type,high,needs,power=0,color=-1){
      const cards=[]
      let used=0
      for(const [r,n] of needs){
        const pool=color<0?buckets[r]:buckets[r].filter(id=>suit(id)===color)
        for(let i=0;i<n;i++){
          if(i<pool.length) cards.push(pool[i])
          else if(r<13 && used<hearts.length) cards.push(hearts[used++])
          else return
        }
      }
      if(used===cards.length && needs[0][0]!==g.level) return
      list.push({type,high,power,cards,point:needs[0][0]})
    }
    for(let r=0;r<15;r++){
      if(!buckets[r].length && r!==g.level && !hearts.length) continue
      const high=strength(g,r)
      match('单张',high,[[r,1]])
      match('对子',high,[[r,2]])
      if(r>=13 || buckets[r].length+hearts.length<3) continue
      match('三张',high,[[r,3]])
      for(let p=0;p<15;p++) if(p!==r) match('三带二',high,[[r,3],[p,2]])
      for(let n=4;n<=buckets[r].length+hearts.length;n++) match(n+'炸',high,[[r,n]],n)
    }
    match('四王炸',16,[[13,2],[14,2]],11)
    // A can be low before 2 or high after K. Level cards use their
    // printed rank in sequences.
    for(const [type,len,n] of [['顺子',5,1],['三连对',3,2],['钢板',2,3]]){
      if(hand.length<len*n) continue
      for(let end=len-2;end<=12;end++){
        const needs=Array.from({length:len},(_,i)=>[(end-i+13)%13,n])
        match(type,end,needs)
        if(n===1) for(let s=0;s<4;s++) match('同花顺',end,needs,5.5,s)
      }
    }
    return list
  }
  function choices(g,cards){
    return moves(g,cards).filter(m=>m.cards.length===cards.length && beats(m,g.last))
      .sort((a,b)=>(g.last?1:-1)*(a.power-b.power || a.high-b.high))
  }
  function deal(prev){
    const deck=Array.from({length:108},(_,i)=>i)
    for(let i=107;i>0;i--){
      const j=Math.floor(Math.random()*(i+1))
      ;[deck[i],deck[j]]=[deck[j],deck[i]]
    }
    const levels=prev?prev.levels.slice():[0,0]
    const turn=prev?.next??0
    const g={turn,levels,level:levels[turn%2],phase:'play',number:1,order:[],trick:[],last:null,
      hands:[0,1,2,3].map(i=>deck.slice(i*27,i*27+27)),tribute:[]}
    if(prev) exchange(g,prev.order)
    return g
  }
  function exchange(g,order){
    const double=order[0]%2===order[1]%2
    const losers=double?order.slice(2):[order[3]]
    if(losers.flatMap(i=>g.hands[i]).filter(id=>face(id)===53).length===2){
      g.resisted=true
      return
    }
    const offers=losers.map(i=>{
      const gift=g.hands[i].filter(id=>!wild(g,id)).sort((a,b)=>orderByStrength(a,b))[0]
      return {i,gift}
    })
    function orderByStrength(a,b){return strength(g,rank(b))-strength(g,rank(a))}
    offers.sort((a,b)=>orderByStrength(a.gift,b.gift))
    g.turn=offers[0].i
    offers.forEach(({i,gift},index)=>{
      const receiver=order[index]
      const h=g.hands[receiver]
      const back=h.slice().sort((a,b)=>orderByStrength(b,a))[0]
      h[h.indexOf(back)]=gift
      g.hands[i][g.hands[i].indexOf(gift)]=back
      g.tribute.push({i,receiver,gift,back})
    })
  }
  function act(g,input){
    if(g.phase!=='play') return false
    const cards=Array.isArray(input)?input:input?.cards
    const seat=g.turn, hand=g.hands[seat]
    if(!Array.isArray(cards)||cards.length>10||new Set(cards).size!==cards.length||!cards.every(id=>hand.includes(id))) return false
    if(cards.length){
      const choice=input.choice??0
      if(!Number.isInteger(choice)) return false
      const move=choices(g,cards)[choice]
      if(!move || !Array.isArray(move.cards)) return false
      g.last={...move,seat}
      g.trick.push(g.last)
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
      g.phase='pause'
      if(!g.hands[g.turn].length) g.turn=(g.turn+2)%4
    }
    return true
  }
  function collect(g){
    if(g.phase!=='pause') return
    g.previous={trick:g.trick,winner:g.last.seat}
    g.trick=[]
    g.last=null
    g.number++
    g.phase='play'
  }
  function settle(g){
    g.order.push(...[0,1,2,3].filter(i=>g.hands[i].length))
    g.next=g.order[0]
    const team=g.next%2
    g.up=4-g.order.indexOf((g.next+2)%4)
    const win=g.levels[team]===12 && g.level===12 && g.up>=2
    g.levels[team]=Math.min(12,g.levels[team]+g.up)
    g.phase=win?'won':'done'
  }
  function view(g,seat){
    const {hands,...state}=g
    return {...state,hand:hands[seat].slice().sort((a,b)=>order(g,a,b)),sizes:hands.map(h=>h.length),
      remaining:['won','done'].includes(g.phase)?hands:undefined}
  }
  function hints(g){
    const h=g.hand
    const counts=Array(15).fill(0)
    h.forEach(id=>counts[rank(id)]++)
    const unique=new Map()
    for(const m of moves(g,h)){
      if(!beats(m,g.last)) continue
      const key=m.cards.slice().sort((a,b)=>a-b).join(',')
      if(unique.has(key)) continue
      let cost=m.power*30+m.high-m.cards.length*6
      const rest=counts.slice()
      for(const id of m.cards){
        rest[rank(id)]--
        if(wild(g,id)) cost+=12
      }
      for(let i=0;i<15;i++) if(rest[i] && rest[i]<counts[i]) cost+=counts[i]>=4?80:7
      if(m.cards.length===h.length) cost=-1000
      if(!g.last && m.cards.length===1 && g.sizes[(g.turn+2)%4]===1) cost-=70
      if(m.cards.length===1 && [1,3].some(k=>g.sizes[(g.turn+k)%4]===1)) cost+=90-m.high*6
      unique.set(key,{...m,cost})
    }
    return [...unique.values()].sort((a,b)=>a.cost-b.cost)
  }
  function suggest(g){
    const local=g.hand?g:view(g,g.turn)
    const best=hints(local)[0]
    if(!best) return []
    if(best.cards.length===local.hand.length) return best.cards
    if(g.last && g.last.seat%2===g.turn%2) return []
    if(g.last && best.power && local.sizes[g.last.seat]>6 && local.hand.length>9) return []
    return best.cards
  }
  const group=(g,id)=>rank(id)===g.level?4:suit(id)
  return {moves,beats,group,ranks,suits,face,suit,rank,wild,choices,hints,deal,view,act,collect,suggest,exchange}
})()
if(typeof module!=='undefined') module.exports=Guandan
