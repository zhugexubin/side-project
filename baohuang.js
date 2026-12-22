// Five-player dark guard variant. 53 is the marked big joker and 52
// the guard. The other three decks use ordinary jokers.
const Baohuang=(()=>{
  const ranks='2 3 4 5 6 7 8 9 10 J Q K A 小王 大王 侍卫'.split(' ')
  const suits='♠♥♣♦'
  const face=id=>id%54
  const suit=id=>face(id)%4
  const rank=id=>id===52?15:face(id)>=52?face(id)-39:Math.floor(face(id)/4)
  const strength=r=>r===0?13:r>=13?r+1:r
  const group=(g,id)=>id===52||id===53?4:suit(id)
  const wild=()=>false
  const order=(a,b)=>strength(rank(b))-strength(rank(a))||face(b)-face(a)
  const royal=(g,i)=>i===g.emperor || i===g.guard
  function deal(){
    const deck=Array.from({length:216},(_,i)=>i).filter(id=>id!==4)
    for(let i=deck.length-1;i;i--){
      const j=Math.floor(Math.random()*(i+1))
      ;[deck[i],deck[j]]=[deck[j],deck[i]]
    }
    const hands=Array.from({length:5},(_,i)=>deck.slice(i*43,i*43+43))
    const emperor=hands.findIndex(h=>h.includes(53))
    let guard=hands.findIndex(h=>h.includes(52))
    if(guard===emperor){
      guard=(emperor+1+Math.floor(Math.random()*4))%5
      const k=Math.floor(Math.random()*43)
      hands[emperor][hands[emperor].indexOf(52)]=hands[guard][k]
      hands[guard][k]=52
    }
    return {hands,emperor,guard,turn:emperor,order:[],revealed:false,number:1,trick:[],last:null,phase:'play'}
  }
  function view(g,seat){
    const {hands,guard,...pub}=g
    const done=g.phase==='done'
    return {...pub,guard:done||g.revealed||seat===guard?guard:null,
      hand:hands[seat].slice().sort(order),sizes:hands.map(h=>h.length),remaining:done?hands:undefined}
  }
  function shape(cards,total){
    if(!cards.length) return
    const sorted=cards.slice().sort(order)
    const values=sorted.map(rank)
    const point=values.at(-1)
    if(point===1 && cards.length!==total) return
    if(values.some(r=>r!==point && (r<13 || point===1))) return
    const type=values[0]!==point?'挂王':['','单张','对子','三张'][cards.length]||cards.length+'张'
    return {type,point,high:strength(point),power:0,cards:sorted}
  }
  const beats=(m,last)=>!last || (m.cards.length===last.cards.length &&
    m.cards.every((id,i)=>strength(rank(id))>strength(rank(last.cards[i]))))
  function choices(g,cards){
    const m=shape(cards,g.hand?.length??g.hands[g.turn].length)
    return m && beats(m,g.last)?[m]:[]
  }
  function moves(g,hand){
    const bins=Array.from({length:16},()=>[])
    for(const id of hand) bins[rank(id)].push(id)
    const list=[]
    function add(cards){
      const m=shape(cards,hand.length)
      if(m) list.push(m)
    }
    bins.forEach((pool,r)=>{
      for(let n=1;n<=pool.length;n++){
        const base=pool.slice(0,n)
        add(base)
        if(r===1 || !g.last || n>=g.last.cards.length) continue
        // Complete a response with the smallest available higher jokers.
        const need=g.last.cards.length-n
        const extra=[]
        for(let i=need-1;i>=0;i--){
          const min=Math.max(r,12,rank(g.last.cards[i])===0?12:rank(g.last.cards[i]))
          const id=bins.slice(min+1).flat().find(x=>!extra.includes(x))
          if(id===undefined) break
          extra.push(id)
        }
        if(extra.length===need) add(base.concat(extra))
      }
    })
    return list
  }
  function hints(g){
    const cost=m=>m.high+20*(m.type==='挂王')-m.cards.length*4
    return moves(g,g.hand).filter(m=>beats(m,g.last)).sort((a,b)=>cost(a)-cost(b))
  }
  function suggest(g){
    const v=g.hand?g:view(g,g.turn)
    const best=hints(v)[0]
    if(!best) return []
    if(v.last && best.cards.length<v.hand.length){
      const ally=v.guard!==null && royal(v,v.turn)===royal(v,v.last.seat)
      if(ally || (v.guard===null && v.turn!==v.emperor && v.last.seat!==v.emperor && best.high>=13)) return []
    }
    return best.cards
  }
  function act(g,input){
    if(g.phase!=='play') return false
    const seat=g.turn, hand=g.hands[seat]
    const cards=Array.isArray(input)?input:input?.cards
    if(!Array.isArray(cards)||cards.length>hand.length||new Set(cards).size!==cards.length||!cards.every(id=>hand.includes(id))) return false
    if(!cards.length){
      if(!g.last) return false
      g.trick.push({seat,cards:[]})
    }else{
      const m=choices(g,cards)[0]
      if(!m) return false
      g.last={...m,seat}
      g.trick.push(g.last)
      if(cards.includes(52)) g.revealed=true
      g.hands[seat]=hand.filter(id=>!cards.includes(id))
      if(!g.hands[seat].length) g.order.push(seat)
      if(g.order.length===4){
        g.order.push(g.hands.findIndex(h=>h.length))
        g.sum=g.order.indexOf(g.emperor)+g.order.indexOf(g.guard)+2
        g.result=Math.sign(6-g.sum)
        g.phase='done'
        return true
      }
    }
    do g.turn=(g.turn+1)%5
    while(g.turn!==g.last.seat && !g.hands[g.turn].length)
    if(g.turn===g.last.seat){
      g.phase='pause'
      while(!g.hands[g.turn].length) g.turn=(g.turn+1)%5
    }
    return true
  }
  function collect(g){
    if(g.phase!=='pause') return
    g.previous={winner:g.last.seat,trick:g.trick}
    g.number++
    g.last=null
    g.trick=[]
    g.phase='play'
  }
  return {sameRankOnly:true,ranks,suits,rank,face,suit,group,wild,royal,deal,view,beats,moves,choices,hints,suggest,act,collect}
})()
if(typeof module!=='undefined') module.exports=Baohuang
