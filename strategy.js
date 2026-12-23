// Only the acting player's public view enters the search.
const TableStrategy=(()=>{
  // For small hands, count remaining plays by trying combinations containing
  // a fixed card. This avoids searching permutations of the same partition.
  function planner(v,moves){
    const lead={...v,last:null}, memo=new Map([['',0]])
    function turns(hand){
      const key=hand.join(',')
      if(memo.has(key)) return memo.get(key)
      let best=hand.length
      for(const m of moves(lead,hand)){
        if(!m.cards.includes(hand[0])) continue
        if(m.cards.length===hand.length){best=1;break}
        if(best===2) continue
        best=Math.min(best,1+turns(hand.filter(id=>!m.cards.includes(id))))
      }
      memo.set(key,best)
      return best
    }
    return turns
  }

  function choose(v,options,rank,moves,ally,wild){
    const {hand,last,sizes,turn}=v
    const finish=options.find(m=>m.cards.length===hand.length)
    if(finish) return finish.cards
    if(!options.length) return []
    const active=Array.from(sizes,(_,i)=>(turn+i+1)%sizes.length).filter(i=>i!==turn&&sizes[i])
    const next=v.duel?(turn+3)%6:active[0]
    const threat=n=>active.some(i=>!ally(i)&&sizes[i]===n)
    const block=last && next!==last.seat && !ally(next) && sizes[next]===last.cards.length && sizes[next]<=2 && !last.power
    if(last && ally(last.seat) && (!block || last.high>=12 || !sizes[last.seat])) return []
    const grouped=!!v.opened || v.emperor!==undefined
    const count=Array(16).fill(0)
    hand.forEach(id=>count[rank(id)]++)
    const turns=!grouped && hand.length<=9?planner(v,moves):null
    // A suited 5-10-K is a bomb even though its ranks are all different.
    const protectedCards=new Set()
    if(v.pot!==undefined){
      const leads=last?moves({...v,last:null},hand):options
      for(const m of leads) if(m.type==='正五十K') m.cards.forEach(id=>protectedCards.add(id))
    }
    let best, score=Infinity
    for(const m of options){
      const n=m.cards.length
      const rest=count.slice()
      for(const id of m.cards) rest[rank(id)]--
      let cost=m.high-4*n
      for(let r=0;r<rest.length;r++){
        if(rest[r] && rest[r]<count[r]) cost+=count[r]>=4?48:12
      }
      if(grouped){
        cost+=14*m.cards.filter(id=>rank(id)!==m.point).length
        if(m.natural && !v.opened[turn]) cost-=8
      }else{
        cost+=m.power*12
        if(m.type!=='正五十K' && m.cards.some(id=>protectedCards.has(id))) cost+=36
        if(wild) cost+=12*m.cards.filter(id=>wild(v,id)).length
        if(v.pot>=20 && last) cost-=m.high*1.6
      }
      const left=turns?turns(hand.filter(id=>!m.cards.includes(id))):rest.filter(Boolean).length
      if(turns) cost+=left*24
      // Regain the lead with a stopper before the last combination.
      if(left===1 && (m.high>=13 || m.power)) cost-=90
      if(!last && n<=2 && !m.power){
        if(threat(n)) cost+=160-8*m.high
        else if(ally(next) && sizes[next]===n) cost-=52
        else if(active.some(i=>ally(i)&&sizes[i]===n)) cost-=25
      }
      if(block && !m.power) cost-=m.high*10
      if(cost<score){score=cost;best=m}
    }
    if(last && !block){
      if(best.power && (v.pot||0)<10 && sizes[last.seat]>3 && hand.length>7) return []
      if(v.guard===null && turn!==v.emperor && last.seat!==v.emperor && best.high>=13 && sizes[last.seat]>2) return []
      if(grouped && hand.length>7 && sizes[last.seat]>3 && count[best.point]>=4 && best.cards.length<count[best.point]) return []
    }
    return best.cards
  }
  return {choose}
})()
if(typeof module!=='undefined') module.exports=TableStrategy
