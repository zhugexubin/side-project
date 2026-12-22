// Work only with the local hand. A physical card appears once on the rack,
// while shortcuts may share cards (e.g. a straight and a straight flush).
const Rack=(()=>{
  function options(S,g,gd){
    if(gd) return S.moves(g,g.hand).filter(m=>m.cards.length>1)
    const result=[]
    for(let n=1;n<=g.hand.length/2;n++){
      const sets=S.runs(g,g.hand,n)
      if(!sets.length) break
      for(const cards of sets) result.unshift({type:n===1?'对子':'拖拉机',cards})
    }
    return result
  }
  function groups(S,g,gd,byType,patterns){
    const bins=new Map()
    for(const id of g.hand){
      const key=gd?(S.wild(g,id)?'配':S.rank(id)):S.face(id)
      if(!bins.has(key)) bins.set(key,[])
      bins.get(key).push(id)
    }
    const units=[]
    const used=new Set()
    function add(label,cards,kind,priority){
      units.push({label,cards,kind,priority})
      cards.forEach(id=>used.add(id))
    }
    if(byType){
      for(const m of patterns){
        if(!['拖拉机','四王炸'].includes(m.type)||m.cards.some(id=>used.has(id))) continue
        add(m.type,m.cards,m.type==='拖拉机'?'run':'bomb',1)
      }
    }
    for(const [key,cards] of bins){
      if(used.has(cards[0])) continue
      const n=cards.length
      if(gd){
        if(key==='配') add('配',cards,'wild',0)
        else if(n>=4) add(n+(S.sameRankOnly?'张':'炸'),cards,'bomb',1)
        else add(['','单张','对子','三张'][n],cards,['','single','pair','triple'][n],5-n)
      }else{
        const group=S.group(g,cards[0])
        const suit=group===4?'主':S.suits[group]
        add(byType && n===2?suit+'对':suit,cards,n===2?'pair':'single',3-n)
      }
    }
    return byType?units.sort((a,b)=>a.priority-b.priority):units
  }
  // Keep a set intact at line breaks. Balance the rows by finding the
  // smallest capacity that fits the requested number of rows.
  function lines(units,count){
    function pack(limit){
      const rows=[]
      let size=0
      for(const unit of units){
        if(!size || size+unit.cards.length>limit){rows.push([]);size=0}
        rows.at(-1).push(unit)
        size+=unit.cards.length
      }
      return rows
    }
    let limit=Math.max(1,...units.map(u=>u.cards.length))
    while(pack(limit).length>count) limit++
    return pack(limit)
  }
  function columns(S,g,gd,limit){
    const bins=new Map()
    for(const id of g.hand){
      const key=gd?S.rank(id):S.face(id)
      if(!bins.has(key)) bins.set(key,[])
      bins.get(key).push(id)
    }
    const result=[]
    for(const cards of bins.values()){
      const size=Math.ceil(cards.length/Math.ceil(cards.length/limit))
      for(let i=0;i<cards.length;i+=size) result.push(cards.slice(i,i+size))
    }
    return result
  }
  return {groups,options,lines,columns}
})()
if(typeof module!=='undefined') module.exports=Rack
