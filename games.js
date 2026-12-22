'use strict'
let S=Shengji
const $=id=>document.getElementById(id)
const modal=$('modal')
const turnMs=30000
let deadline
let room,game,state,me=0,revision=0,timer,clock,auto=false,picked=[],bots=[]
const guest=()=>room && !room.host
const relative=i=>(i-me+4)%4
const nameOf=i=>['我','左家','对家','右家'][relative(i)]
const ended=g=>['done','won'].includes(g.phase)
// Reuse the original instrumental track. Decode once so offline playback
// doesn't depend on browser support for cached media range requests.
const sound=(()=>{
  let ctx,music,fx,track,loading
  const enabled={music:true,fx:true}
  const labels={music:'背景音乐',fx:'游戏音效'}
  function mix(){
    if(!ctx) return
    const playing=state && !document.hidden
    music.gain.setTargetAtTime(playing && enabled.music ? .24 : 0,ctx.currentTime,.06)
    fx.gain.setTargetAtTime(playing && enabled.fx?1:0,ctx.currentTime,.01)
    if(!playing || !enabled.music || loading || track) return
    loading=true
    fetch('./xianting.mp3').then(r=>r.arrayBuffer()).then(data=>ctx.decodeAudioData(data)).then(buffer=>{
      track=ctx.createBufferSource()
      track.buffer=buffer
      track.loop=true
      track.connect(music)
      track.start()
    }).catch(()=>{loading=false})
  }
  function unlock(){
    const Audio=window.AudioContext||window.webkitAudioContext
    if(!Audio) return
    if(!ctx){
      ctx=new Audio()
      music=ctx.createGain()
      fx=ctx.createGain()
      music.gain.value=0
      music.connect(ctx.destination)
      fx.connect(ctx.destination)
      mix()
    }
    if(ctx.state!=='running') ctx.resume().catch(()=>{})
  }
  function note(hz,offset,length,volume=.065,end=hz){
    if(!ctx || !enabled.fx || document.hidden) return
    const at=ctx.currentTime+offset
    const tone=ctx.createOscillator(), env=ctx.createGain()
    tone.type='triangle'
    tone.frequency.setValueAtTime(hz,at)
    tone.frequency.exponentialRampToValueAtTime(end,at+length)
    env.gain.setValueAtTime(0,at)
    env.gain.linearRampToValueAtTime(volume,at+.005)
    env.gain.exponentialRampToValueAtTime(.0001,at+length)
    tone.connect(env).connect(fx)
    tone.start(at)
    tone.stop(at+length)
  }
  function event(g){
    if(g.phase==='trump' || (g.order && g.number===1 && !g.trick.length)){
      mix()
      for(let i=0;i<7;i++) note(650+i*50,i*.055,.085,.06,105)
    }else if(g.phase==='bury'){
      note(523,0,.3)
      note(784,.09,.35)
    }else if(ended(g)){
      const tune=g.next%2===me%2?[523,659,784,1047]:[494,440,330]
      tune.forEach((hz,i)=>note(hz,i*.15,.56,.09))
    }else if(g.trick.length){
      const n=Math.min(4,g.trick.at(-1).cards.length)
      for(let i=0;i<n;i++) note(440+i*120,i*.04,.12,.105,70)
      if(g.phase==='pause'){
        note(g.turn%2===me%2?880:392,.24,.35)
        if(g.gain) note(1175,.32,.28,.04)
      }
    }else if(g.turn===me) note(660,0,.22)
  }
  for(const key of Object.keys(enabled)){
    const el=$(key)
    try{enabled[key]=localStorage.getItem('sj.'+key)!=='off'}catch{}
    function refresh(){
      el.setAttribute('aria-pressed',enabled[key])
      el.title=(enabled[key]?'关闭':'开启')+labels[key]
      el.setAttribute('aria-label',el.title)
    }
    refresh()
    el.onclick=()=>{
      unlock()
      enabled[key]=!enabled[key]
      try{localStorage.setItem('sj.'+key,enabled[key]?'on':'off')}catch{}
      refresh()
      mix()
      if(key==='fx') note(784,0,.22)
    }
  }
  document.addEventListener('visibilitychange',mix)
  document.addEventListener('click',()=>{if(state) unlock()},true)
  return {unlock,mix,event,note}
})()

function button(text,fn,primary=false){
  const el=document.createElement('button')
  el.textContent=text
  el.onclick=fn
  if(primary) el.className='primary'
  return el
}
function dialog(title,message,actions){
  modal.replaceChildren()
  const h=document.createElement('h2'), p=document.createElement('p')
  h.textContent=title
  p.textContent=message
  modal.append(h,p,...actions)
  if(!modal.open) modal.showModal()
}
function exit(message){
  resizeHand=null
  const old=room
  room=game=state=null
  sound.mix()
  me=revision=0
  auto=false
  clearTimeout(timer)
  clearInterval(clock)
  clearTimeout(old?.timeout)
  old?.peer.destroy()
  modal.close()
  $('previous').hidden=$('table').hidden=$('back').hidden=true
  $('hall').hidden=false
  selectGame(Shengji)
  $('brand').textContent='♠ 闲庭牌社'
  if(message) dialog('好友房',message,[button('返回大厅',()=>modal.close())])
}
$('back').onclick=()=>dialog('离开本局？',room?.host?'房主离开将解散房间。':'本局进度不会保存。',[button('继续',()=>modal.close()),button('离开',()=>exit(),true)])
function gameName(){return S===Guandan?'掼蛋':'升级'}
function selectGame(engine){
  S=engine
  $('table').classList.toggle('gd',S===Guandan)
  $('rules').querySelector('span').textContent=gameName()
}
function gdRules(){
  dialog('掼蛋 · 红心配牌','两副牌，每人 27 张，对家组队。从 2 打到 A。大王 ＞ 小王 ＞ 级牌 ＞ A 到 2。金色是级牌，红心级牌可配普通牌，不能配王。默认同点数叠放，可滑动连选，点 ⇄ 切换理牌方式。横滑查看牌型，重复点同一牌型可轮换选牌，点 ↻ 切换出法。',[
    paragraph('可出单张、对子、三张、三带二、五张顺子、三连对、钢板（连续两组三张）。连牌按原点数，A 可接 2 或 K。同型比大小，首家出完无人压时由对家接风。'),
    paragraph('四王炸最大，其次为六张及以上炸弹、同花顺、五炸、四炸。炸弹先比张数，再比点数。'),
    paragraph('头游和对家包揽前二为双下，升 3 级。对家第三升 2 级，末游升 1 级。打 A 时本队拿头游且对家不垫底即通关。'),
    paragraph('下局自动进贡最大非配牌、还最小牌。双下时两家进贡，较大牌给头游，最大进贡方先出。进贡方共持两张大王则抗贡，头游先出。每回合 30 秒，超时自动代打。'),
    button('知道了',()=>modal.close(),true)])
}
const places=['头游','二游','三游','末游']
function place(g,index){return g.up===3 && index>=2?'双下':places[index]}
function describe(move){
  if(!move.cards.length) return '不要'
  return move.type+(move.type==='四王炸'?'':' · '+Guandan.ranks[move.point])
}
function gdHistory(){
  const {trick,winner}=state.previous
  const rows=trick.map(move=>{
    const row=paragraph(nameOf(move.seat)+' · '+describe(move))
    row.className='play'
    row.append(...move.cards.map(card))
    return row
  })
  dialog('上一轮',nameOf(winner)+' 拿到牌权', [...rows,button('返回',()=>modal.close(),true)])
}
const sortModes=new Map([[Guandan,0],[Shengji,0]])
let resizeHand
window.addEventListener('resize',()=>resizeHand?.())
function paintSelection(){
  for(const el of $('hand').querySelectorAll('.card')){
    const on=picked.includes(Number(el.dataset.id))
    el.classList.toggle('picked',on)
    el.setAttribute('aria-pressed',on)
  }
}
function renderRack(g,select,refresh){
  const gd=S===Guandan, hand=$('hand'), tools=$('tools')
  const local={...g,hands:{[me]:g.hand}}
  const follow=!gd && select && g.trick[0]?.cards
  const suit=follow && S.group(g,follow[0])
  const mustFollow=follow && g.hand.filter(id=>S.group(g,id)===suit).length>=follow.length
  const patterns=Rack.options(S,g,gd)
  const mode=button('',()=>{sortModes.set(S,(sortModes.get(S)+1)%3);layout()})
  mode.title='切换手牌排列'
  const shortcuts=document.createElement('div')
  shortcuts.className='shortcuts'
  tools.replaceChildren(mode,shortcuts)
  // Apply the first card's action once per crossed card. Leave ordinary
  // taps and keyboard activation to the button's native click handler.
  let stroke,ignoreClick=false
  hand.onpointerdown=e=>{
    ignoreClick=false
    const el=e.target.closest('.pile .card')
    if(!select || !el || !e.isPrimary || e.button!==0) return
    const id=Number(el.dataset.id)
    stroke={el,pointer:e.pointerId,ids:new Set([id]),before:picked,remove:picked.includes(id),x:e.clientX,y:e.clientY}
  }
  hand.onpointermove=e=>{
    if(stroke?.pointer!==e.pointerId) return
    const dx=e.clientX-stroke.x,dy=e.clientY-stroke.y
    const steps=Math.ceil(Math.hypot(dx,dy)/7)
    const n=stroke.ids.size
    for(let i=1;i<=steps;i++){
      const el=document.elementFromPoint(stroke.x+dx*i/steps,stroke.y+dy*i/steps)?.closest('.pile .card')
      if(el) stroke.ids.add(Number(el.dataset.id))
    }
    stroke.x=e.clientX
    stroke.y=e.clientY
    if(stroke.ids.size===n) return
    ignoreClick=true
    picked=stroke.before.filter(id=>!stroke.ids.has(id))
    if(!stroke.remove) picked.push(...stroke.ids)
    sound.note(stroke.remove?440:740,0,.05)
    refresh()
  }
  hand.onpointerup=e=>{
    if(stroke?.pointer!==e.pointerId) return
    // Touch browsers can suppress the compatibility click after a swipe.
    if(e.pointerType==='touch' && !ignoreClick){
      ignoreClick=true
      stroke.el.click()
    }
    stroke=null
  }
  hand.onpointercancel=hand.onpointerleave=()=>{stroke=null}
  // Stack identical faces in Shengji, equal ranks in Guandan. Split very
  // tall bombs into neighboring columns so every card remains reachable.
  function stack(){
    const wide=innerWidth>innerHeight
    const compact=wide && innerHeight<=460
    const width=hand.clientWidth
    const columns=Rack.columns(S,g,gd,compact?4:5)
    const maxCols=Math.max(1,Math.floor(width/(wide?(gd?32:26):gd?42:32)))
    const lines=Math.min(columns.length>0?3:1,Math.ceil(columns.length/maxCols))
    const perLine=Math.ceil(columns.length/Math.max(1,lines))
    hand.replaceChildren()
    if(!perLine) return
    const rows=[]
    for(let i=0;i<columns.length;i+=perLine) rows.push(columns.slice(i,i+perLine))
    const levels=rows.reduce((n,row)=>n+Math.max(...row.map(c=>c.length)),0)
    const budget=innerHeight*(wide?(compact ? .32 : .36):.38)
    const cell=Math.min(82,(width-10)/perLine)
    const strip=Math.max(17,Math.min(34,cell*.7,budget/(levels+rows.length*1.45)))
    const tail=Math.max(0,Math.min(cell*.98,(budget-strip*levels)/rows.length))
    hand.style.setProperty('--strip',strip+'px')
    hand.style.setProperty('--tail',tail+'px')
    hand.style.setProperty('--rank',Math.max(11,Math.min(28,strip*.81,cell*.435))+'px')
    for(const cards of rows){
      const row=document.createElement('div')
      row.className='rackRow piles'
      row.style.width=Math.min(width,cell*cards.length)+'px'
      for(const ids of cards){
        const pile=document.createElement('div')
        pile.className='pile'
        for(const id of ids){
          const el=makeCard(id)
          el.dataset.pip=S.face(id)>=52?'★':S.suits[S.suit(id)]
          pile.append(el)
        }
        row.append(pile)
      }
      hand.append(row)
    }
    paintSelection()
  }
  function makeCard(id){
    const el=card(id)
    el.dataset.id=id
    el.disabled=!select
    el.setAttribute('aria-label',el.textContent+(el.classList.contains('wild')?' 配牌':''))
    if(mustFollow && S.group(g,id)!==suit) el.classList.add('dim')
    el.onclick=e=>{
      if(ignoreClick && e.detail) return
      sound.note(picked.includes(id)?440:740,0,.09)
      picked=picked.includes(id)?picked.filter(x=>x!==id):picked.concat(id)
      refresh()
    }
    return el
  }
  function layout(){
    const style=sortModes.get(S)
    if(!style){
      mode.textContent='叠牌 ⇄'
      return stack()
    }
    const byType=style===1
    mode.textContent=(byType?'按牌型':gd?'按点数':'按花色')+' ⇄'
    const units=Rack.groups(S,g,gd,byType,patterns)
    const width=hand.clientWidth
    const rows=Rack.lines(units,Math.min(width<530?3:2,Math.max(1,Math.ceil(g.hand.length*35/Math.max(1,width)))))
    const suitNames={'主':'主牌','♠':'♠ 黑桃','♦':'♦ 方块','♥':'♥ 红心','♣':'♣ 梅花'}
    const unitsForLabel=new Map()
    for(const {label,cards} of units) unitsForLabel.set(label,(unitsForLabel.get(label)||0)+cards.length)
    hand.replaceChildren()
    for(const units of rows){
      const row=document.createElement('div')
      row.className='rackRow'
      let block
      for(const {cards,label,kind} of units){
        if(!block || block.dataset.label!==label || (gd && kind!=='single')){
          block=document.createElement('div')
          block.className='packet '+kind
          block.dataset.label=label
          row.append(block)
        }
        block.style.flexGrow=Number(block.style.flexGrow)+cards.length
        for(const id of cards){
          const el=makeCard(id)
          if(kind==='pair') el.classList.add('twin')
          block.append(el)
        }
      }
      for(const group of row.children){
        const label=group.dataset.label
        const n=group.childElementCount
        const complete=!gd && n===unitsForLabel.get(label)
        group.dataset.caption=!gd && n>=3 && suitNames[label]?suitNames[label]+(complete?' · '+n:''):label
      }
      row.style.maxWidth=(units.reduce((n,u)=>n+u.cards.length,0)*54)+'px'
      hand.append(row)
    }
    paintSelection()
  }
  resizeHand=layout
  layout()
  const choices=new Map()
  for(const m of patterns){
    if(select && (gd?!S.beats(m,g.last):g.phase==='play' && S.error(local,m.cards))) continue
    const name=m.power && m.power!==5.5?'炸弹':m.type
    if(!choices.has(name)) choices.set(name,[])
    choices.get(name).push(m)
  }
  for(const name of ['拖拉机','炸弹','同花顺','顺子','三连对','钢板','三带二','三张','对子']){
    const list=choices.get(name)
    if(!list) continue
    if(gd){
      const cost=m=>m.cards.filter(id=>S.wild(g,id)).length*100+m.power*16+m.high
      list.sort((a,b)=>cost(a)-cost(b))
    }
    let i=0
    const chip=button(name,()=>{
      const move=list[i++%list.length]
      if(select && g.phase!=='bury'){
        picked=move.cards.slice()
        refresh(move)
      }else if(select){
        const chosen=move.cards.every(id=>picked.includes(id))
        const rest=picked.filter(id=>!move.cards.includes(id))
        picked=chosen?rest:rest.concat(move.cards)
        refresh()
      }else{
        for(const el of hand.querySelectorAll('.card')) el.classList.toggle('preview',move.cards.includes(Number(el.dataset.id)))
      }
    })
    chip.title='点击轮换'+name
    shortcuts.append(chip)
  }
  if(!shortcuts.childElementCount) shortcuts.textContent=select && g.phase==='play'?'点选手牌或使用提示':'共 '+g.hand.length+' 张'
}
function gdTable(g,active){
  const controls=$('controls'),notice=$('notice')
  if(ended(g)){
    notice.textContent=(g.next%2===me%2?'我方':'对方')+(g.phase==='won'?'通关':g.up===3?'双下 · 升 3 级':'获胜 · 升 '+g.up+' 级')
    $('hand').replaceChildren()
    controls.append(button('剩牌',()=>{
      const rows=g.order.map((seat,index)=>{
        const row=paragraph(place(g,index)+' · '+nameOf(seat)+(g.remaining[seat].length?'':' · 已出完'))
        row.className='play'
        row.append(...g.remaining[seat].map(card))
        return row
      })
      dialog('本局名次','按出完手牌的顺序排列', [...rows,button('返回',()=>modal.close())])
    }))
    return
  }
  const prompt=g.phase==='pause'?nameOf(g.turn)+(g.last.seat===g.turn?' 领出':' 接风'):
    (active?'请出牌':nameOf(g.turn)+' 正在出牌')+(g.last?' · '+nameOf(g.last.seat)+' '+describe(g.last):' · 自由领出')
  notice.textContent=prompt
  let variants=[],index=0,hint=0
  const hints=active?S.hints(g):[]
  const submit=button('出牌',()=>send({cards:picked,choice:index}),true)
  function mark(preferred){
    paintSelection()
    variants=S.choices(g,picked)
    index=Math.max(0,variants.findIndex(m=>m.type===preferred?.type && m.high===preferred.high))
    submit.disabled=!variants.length
    if(variants.length>1){
      const swap=button(describe(variants[index])+' ↻',()=>{
        index=(index+1)%variants.length
        swap.textContent=describe(variants[index])+' ↻'
      })
      notice.replaceChildren(swap)
    }else notice.textContent=variants.length?describe(variants[0]):picked.length?'牌型无效或压不过上家':prompt
  }
  renderRack(g,active,mark)
  if(active){
    if(g.last) controls.append(button('不要',()=>send([])))
    const tip=button('提示',()=>{picked=hints[hint++%hints.length].cards;mark()})
    tip.disabled=!hints.length
    controls.append(tip,button('重选',()=>{picked=[];mark()}),submit)
    mark()
    if(!hints.length) notice.textContent='没有更大的牌'
  }
}

$('rules').onclick=()=>{
  if(state) return S===Guandan?gdRules():sjRules()
  dialog('玩法规则','选择游戏查看规则。',[
    button('斗地主',()=>dialog('斗地主','三人对战，叫分最高者成为地主并获得三张底牌。地主先出，另外两人合作。任意一人出完牌，所在一方获胜。',[
      paragraph('跟牌需同牌型且更大。炸弹可压普通牌，双王最大。连续两家不要后，可自由领出。'),button('知道了',()=>modal.close(),true)])),
    button('升级',sjRules),button('掼蛋',gdRules),button('返回',()=>modal.close())])
}
const sjRules=()=>dialog('升级 · 双副拖拉机',
 '四人对家组队，从 2 打到 A。♟ 代表机器人。庄家选主，拿底后扣 8 张。金色为主牌，大王 ＞ 小王 ＞ 主级牌 ＞ 副级牌 ＞ 主花色普通牌。同大小先出者胜。',
 [paragraph('可领单张、同花同点对子或连续对子（跳过级牌），本版不甩牌。默认同花同点叠放，可滑动连选，点 ⇄ 切换理牌方式。点牌型可轮换选牌。跟足首家花色，有拖拉机先跟最长可跟的连对，再跟足对子。缺门可用同牌型主牌毙牌。'),
 paragraph('5 计 5 分，10 和 K 各计 10 分。闲家赢末墩，底分按单张、对子、拖拉机分别乘 2、4、8。闲家得 0、1–39、40–79 分，庄家队分别升 3、2、1 级，对家接庄。满 80 分换下家坐庄，每多 40 分闲家升一级。升过 A 获胜。'),
 paragraph('选主、扣底和每次出牌各限 30 秒。超时仅代打本回合，查看规则时继续计时。单机托管会在下一局自动关闭。'),button('知道了',()=>modal.close(),true)])
function paragraph(text){
  const p=document.createElement('p')
  p.textContent=text
  return p
}
$('previous').onclick=()=>{
  if(S===Guandan) return gdHistory()
  const {trick,winner,gain}=state.previous
  const rows=trick.map(({seat,cards})=>{
    const row=paragraph(nameOf(seat)+(winner===seat?' ★ ':'　'))
    row.className='play'
    row.append(...cards.map(card))
    return row
  })
  dialog('上一墩',nameOf(winner)+' 赢墩 · '+gain+' 分',[...rows,button('返回',()=>modal.close(),true)])
}
function card(id){
  const el=document.createElement('button')
  const f=S.face(id)
  el.className='card'+(f%2?' red':'')+(S.group(state,id)===4?' trump':'')
  if(S===Guandan && S.wild(state,id)){
    el.classList.add('wild')
    el.title='红心配牌'
  }
  for(const label of f>=52?[f===52?'小':'大','王']:[S.ranks[S.rank(id)],S.suits[S.suit(id)]]){
    const span=document.createElement('span')
    span.textContent=label
    el.append(span)
  }
  el.disabled=true
  return el
}
function countdown(label){
  const time=document.createElement('span')
  time.className='turnClock'
  time.setAttribute('role','timer')
  label.append(time)
  let previous
  function tick(){
    const seconds=Math.max(0,Math.ceil((deadline-performance.now())/1000))
    if(seconds===previous) return
    previous=seconds
    time.textContent=seconds+'秒'
    time.classList.toggle('urgent',seconds<=5)
    if(seconds>0 && seconds<=5 && state.turn===me && !auto) sound.note(seconds===1?1047:784,0,.12)
    if(!seconds) clearInterval(clock)
  }
  clock=setInterval(tick,150)
  tick()
}
// Vector portraits are embedded so they also work offline.
function portrait(position){
  const el=document.createElement('i')
  el.className='portrait'
  el.setAttribute('aria-hidden','true')
  const [bg,fur,ears,mask]=[
    ['#fff2ce','#ffc145','<path d="M25 20Q15 1 31 14Q44 0 37 21" fill="#ed9125"/>','<path fill="#ff8425" d="M24 38L32 33L40 38L32 44Z"/>'],
    ['#ffebd4','#ee813e','<path fill="#ee813e" d="M10 32L7 6L27 18H37L57 6L54 32Z"/>','<path fill="white" d="M9 30Q25 30 32 42Q39 30 55 30Q55 56 32 56Q9 56 9 30"/>'],
    ['#d9f5f9','#fff','<g fill="#25353c"><circle cx="15" cy="16" r="11"/><circle cx="49" cy="16" r="11"/></g>','<g fill="#28353b"><ellipse cx="21" cy="32" rx="8" ry="9"/><ellipse cx="43" cy="32" rx="8" ry="9"/></g>'],
    ['#ffe0e3','#ffeccd','<g fill="#ad6749"><ellipse cx="12" cy="29" rx="10" ry="17"/><ellipse cx="52" cy="29" rx="10" ry="17"/></g>','<ellipse cx="21" cy="31" rx="10" ry="12" fill="#d79466"/>']
  ][position]
  el.innerHTML=`<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="${bg}"/>${ears}<ellipse cx="32" cy="35" rx="23" ry="22" fill="${fur}"/>${mask}
    <g fill="#29212a"><circle cx="22" cy="32" r="4"/><circle cx="42" cy="32" r="4"/>${position?'<ellipse cx="32" cy="39" rx="4" ry="3"/><path d="M27 43Q32 48 37 43" fill="none" stroke="#352c29" stroke-width="2"/>':''}</g>
    <g fill="white"><circle cx="21" cy="31" r="1.6"/><circle cx="41" cy="31" r="1.6"/></g><g fill="#ff8686" opacity=".65"><ellipse cx="16" cy="40" rx="4" ry="2.5"/><ellipse cx="48" cy="40" rx="4" ry="2.5"/></g></svg>`
  return el
}
function display(){
  const g=state
  clearInterval(clock)
  picked=[]
  resizeHand=null
  $('tools').replaceChildren()
  $('rack').hidden=S===Guandan && ended(g)
  $('hall').hidden=true
  $('table').hidden=$('back').hidden=false
  const gd=S===Guandan
  $('brand').textContent=room?gameName()+' · '+room.code:'♠ '+gameName()
  const mine=me%2
  const level=team=>S.ranks[g.levels[team]]||'通关'
  const summary=[['ours','我方 '+level(mine)],['deal',gd?'打 '+S.ranks[g.level]+' · ♥'+S.ranks[g.level]+' 配':'主 '+(S.suits[g.trump]||'待定')+S.ranks[g.level]+' · 闲 '+g.score+' 分'],['theirs','对方 '+level(1-mine)]]
  $('bar').replaceChildren(...summary.map(([cls,text])=>{
    const chip=document.createElement('span')
    chip.className=cls
    chip.textContent=text
    return chip
  }))
  if(gd && (g.tribute.length || g.resisted)){
    $('bar').append(button(g.resisted?'抗贡':'贡牌',()=>{
      const rows=g.tribute.map(t=>{
        const row=paragraph(nameOf(t.i)+' 进贡 ')
        row.append(card(t.gift),'　'+nameOf(t.receiver)+' 还牌 ',card(t.back))
        return row
      })
      dialog('进贡记录',g.resisted?'进贡方持两张大王，抗贡。':'本局已自动交换贡牌。',[...rows,button('知道了',()=>modal.close())])
    }))
  }
  const field=$('field')
  field.replaceChildren()
  field.dataset.round=ended(g)?'本局结束':'第 '+g.number+(gd?' 轮':' 墩')
  $('previous').textContent=gd?'上轮':'上墩'
  $('previous').hidden=!g.previous
  g.sizes.forEach((n,i)=>{
    const seat=document.createElement('div')
    seat.className='seat s'+relative(i)+(i===g.turn && !ended(g)?' active':'')
    const label=document.createElement('b')
    label.textContent=nameOf(i)+(i===g.dealer?' · 庄':'')+(bots.includes(i)?' ♟':'')+'  '+n+'张'
    if(gd && g.order.includes(i)) label.textContent=nameOf(i)+' · '+place(g,g.order.indexOf(i))
    if(i===g.turn && !ended(g) && g.phase!=='pause') countdown(label)
    const row=document.createElement('div')
    row.className='play'
    const play=g.trick.findLast(t=>t.seat===i)
    if(play && !play.cards.length) row.textContent='不要'
    if(play) row.append(...play.cards.map(card))
    seat.append(portrait(relative(i)),label,row)
    field.append(seat)
  })
  const controls=$('controls'), notice=$('notice')
  controls.replaceChildren()
  $('hand').replaceChildren()
  const active=g.turn===me && !ended(g) && g.phase!=='pause'
  if(ended(g)){
    if(gd) gdTable(g,false)
    else {
      const won=g.next%2===mine
      notice.textContent=(won?'我方':'对方')+(g.phase==='won'?'通关':'接庄')+' · 升 '+g.up+' 级 · 扣底 +'+g.bonus+' 分 · 底牌如下'
      $('hand').append(...g.bottom.map(card))
    }
    if(guest()) controls.append('等待房主继续')
    else controls.append(button(g.phase==='won'?'重新比赛':'下一局',()=>start(g.phase==='done'?game:null),true))
    controls.append(button('回大厅',()=>exit()))
    return
  }
  if(gd) gdTable(g,active)
  else shengjiTable(g,active,controls,notice)
  if(!room) controls.append(button(auto?'取消托管':'托管',()=>{auto=!auto;display();schedule()}))
}
function shengjiTable(g,active,controls,notice){
  const task={trump:'选择主花色',bury:'扣底 8 张',play:g.trick.length?'跟 '+g.trick[0].cards.length+' 张':'领出'}[g.phase]
  notice.textContent=g.phase==='pause'?nameOf(g.turn)+' 赢得本墩 · '+g.gain+' 分':(active?'请':nameOf(g.turn)+' 正在')+task
  const local={...g,hands:{[me]:g.hand}}
  const select=g.phase==='bury'||g.phase==='play'
  const hint=()=>S.suggest(local)
  const submit=button(g.phase==='bury'?'扣底':'出牌',()=>send(picked),true)
  function highlight(){
    paintSelection()
    const error=S.error(local,picked)
    submit.disabled=!!error
    const type=S.shape(g,picked)?(picked.length===1?'单张':picked.length===2?'对子':'拖拉机'):'跟牌'
    notice.textContent=g.phase==='bury'?'扣底 '+picked.length+' / 8 张 · '+S.points(picked)+' 分':
      picked.length?(error||type+' · '+picked.length+' 张'):'请'+task
  }
  renderRack(g,active && select,highlight)
  if(active && select){
    controls.append(button('提示',()=>{picked=hint();highlight()}),button('重选',()=>{picked=[];highlight()}),submit)
    highlight()
  }else if(active){
    for(let i=0;i<4;i++) controls.append(button(S.suits[i],()=>send(i),i===hint()))
  }

}
function start(previous){
  modal.close()
  sound.unlock()
  auto=false
  game=S.deal(previous)
  update()
}
$('solo').onclick=()=>{selectGame(Shengji);start()}
$('gdSolo').onclick=()=>{selectGame(Guandan);start()}
function send(action){
  if(guest()){
    if(room.link.open) room.link.send({action,revision})
  }else if(S.act(game,action)) update()
}
function schedule(){
  clearTimeout(timer)
  if(ended(game)) return
  if(game.phase==='pause'){
    timer=setTimeout(()=>{S.collect(game);update()},1400)
    return
  }
  const robot=bots.includes(game.turn) || auto
  // Switching auto-play or re-rendering the hand never extends the turn.
  const left=Math.max(0,deadline-performance.now())
  timer=setTimeout(()=>send(S.suggest(game)),robot?Math.min(720,left):left)
}
function update(){
  if(ended(game)) auto=false
  revision++
  deadline=performance.now()+turnMs
  bots=[1,2,3].filter(i=>!room?.slots[i])
  state=S.view(game,0)
  room?.slots.forEach((c,i)=>{
    if(c?.open) c.send({state:S.view(game,i),seat:i,bots,revision})
  })
  sound.event(state)
  display()
  schedule()
}
modal.oncancel=e=>{if(room&&!state){e.preventDefault();exit()}}
$('online').onclick=()=>openRoom(Shengji)
$('gdOnline').onclick=()=>openRoom(Guandan)
function openRoom(engine){
  selectGame(engine)
  modal.addEventListener('close',()=>{if(!room && !state) selectGame(Shengji)},{once:true})
  const input=document.createElement('input')
  input.placeholder='8 位'+gameName()+'房间号'
  input.inputMode='numeric'
  input.maxLength=8
  dialog(gameName()+' · 好友房','2–4 人开局，首位好友坐对家。空位由机器人补齐。房主请保持页面在前台。',[button('创建房间',()=>connect(true),true),paragraph('已有房间号'),input,button('加入',()=>{
    if(/^\d{8}$/.test(input.value)) connect(false,input.value)
    else {input.value='';input.focus()}
  }),paragraph('仅与信任的朋友分享房号。通过 PeerJS 公共服务建立连接，对方可能看到你的网络地址。'),button('返回',()=>modal.close())])
}
function waiting(){
  const count=room.slots.filter(Boolean).length
  const begin=button(count===3?'四人开局':'补齐机器人开局',()=>start(),true)
  begin.disabled=!count
  dialog('房号 '+room.code,'已到 '+(count+1)+' / 4 人 · 将房号告诉朋友',[begin,button('解散房间',()=>exit())])
}
function connect(host,code=String(10000000+crypto.getRandomValues(new Uint32Array(1))[0]%90000000)){
  sound.unlock()
  const id=(S===Guandan?'xt-gd-v1-':'xt-sj-v1-')+code
  let peer
  try{peer=new Peer(host?id:undefined)}
  catch{return exit('请联网并使用支持 WebRTC 的浏览器。')}
  const r=room={host,code,peer,slots:[null,null,null,null]}
  const fail=()=>{if(r===room) exit('连接中断或房间不可用，请检查网络与房号。')}
  dialog('正在连接','请稍候…',[button('取消',()=>exit())])
  r.timeout=setTimeout(fail,18000)
  peer.on('error',()=>{if(!state && !r.slots.some(Boolean)) fail()})
  peer.on('open',()=>{
    if(r!==room) return
    if(host){clearTimeout(r.timeout);waiting();return}
    const c=r.link=peer.connect(id,{reliable:true,serialization:'json'})
    c.on('close',fail)
    c.on('error',fail)
    c.on('data',msg=>{
      if(r!==room || !msg) return
      clearTimeout(r.timeout)
      if(msg.wait) return dialog('房号 '+code,'已加入，等待房主开局。',[button('退出',()=>exit())])
      if(!msg.state || !Number.isInteger(msg.revision) || msg.revision<=revision) return
      if(!state || ended(state)) modal.close()
      me=msg.seat
      state=msg.state
      bots=msg.bots
      revision=msg.revision
      deadline=performance.now()+turnMs
      sound.event(state)
      display()
    })
  })
  peer.on('connection',c=>c.on('open',()=>{
    const seat=[2,1,3].find(i=>!r.slots[i])
    if(!host || room!==r || game || !seat){c.close();return}
    r.slots[seat]=c
    c.send({wait:true})
    waiting()
    c.on('data',msg=>{
      if(room===r && r.slots[seat]===c && game?.turn===seat && msg?.revision===revision) send(msg.action)
    })
    c.on('close',()=>{
      if(room!==r || r.slots[seat]!==c) return
      r.slots[seat]=null
      if(!game) waiting()
      else if(game.turn===seat) update()
    })
  }))
}
if(isSecureContext && location.protocol!=='file:' && 'serviceWorker' in navigator){
  navigator.serviceWorker.register('./ddz-sw.js',{scope:'./'}).catch(()=>{})
}
