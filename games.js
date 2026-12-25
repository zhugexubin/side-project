'use strict'
let S=Shengji
const $=id=>document.getElementById(id)
const modal=$('modal')
const turnMs=30000
let deadline
let room,game,state,me=0,revision=0,timer,clock,auto=false,picked=[],bots=[]
const guest=()=>room && !room.host
const seats=()=>S===Gouji?6:S===Baohuang?5:4
const relative=i=>(i-me+seats())%seats()
const nameOf=i=>(S===Gouji?['我','左家','左友','对头','右友','右家']:S===Baohuang?['我','左家','左上','右上','右家']:['我','左家','对家','右家'])[relative(i)]
const ended=g=>['done','won'].includes(g.phase)
function callName(engine,g,m){
  const n=m.cards.length
  if(!n) return '不要'
  const type=m.type || (!engine.shape(g,m.cards)?'跟牌':n===1?'单张':n===2?'对子':'拖拉机')
  if(type==='挂王' || type==='四王炸' || type.endsWith('五十K')) return type
  if(m.power && type!=='同花顺') return '炸弹'
  if(['单张','对子','三张'].includes(type)){
    const r=m.point??(engine.face(m.cards[0])>=52?engine.face(m.cards[0])-39:engine.rank(m.cards[0]))
    if(r===15) return '侍卫'
    if(r>=13 && n>1) return (n===2?'对':'三个')+(r===13?'小王':'大王')
    return type+(r>=13?r:(r+12)%13)
  }
  if(/^\d+张$/.test(type)) return countName(n)
  return type
}
// Keep the count and rank in one utterance. Isolated rank syllables
// (especially 2, 3 and A) lose their ending when synthesized on their own.
function rankCall(n,point){
  return countName(n)+'二 三 四 五 六 七 八 九 十 钩 圈 凯 尖 小王 大王'.split(' ')[point]
}
function callParts(engine,g,m){
  const name=callName(engine,g,m)
  if(!engine.sameRankOnly || !m.cards.length) return [name]
  if(engine===Baohuang && m.cards.length===1 && m.cards[0]===53) return ['皇牌']
  if(m.type==='挂王' || m.type==='挂2'){
    const count=m.cards.filter(id=>engine.rank(id)===m.point).length
    return [rankCall(count,m.point),m.type]
  }
  const parts=[m.cards.length>=4?rankCall(m.cards.length,m.point):name]
  if(m.natural && g.duel) parts.push('够级')
  return parts
}
function countName(n){
  return '一 两 三 四 五 六 七 八 九 十 十一 十二 十三 十四 十五 十六'.split(' ')[n-1]+'张'
}
// Reuse the original instrumental track. Decode once so offline playback
// doesn't depend on browser support for cached media range requests.
const sound=(()=>{
  let ctx,music,fx,track,loading
  const enabled={music:true,fx:true,voice:true}
  const labels={music:'背景音乐',fx:'游戏音效',voice:'中文报牌'}
  let voiceEnd=0,session=0,queue=Promise.resolve()
  const sources=new Set(),decoded=new Map()
  function hush(){
    session++
    window.speechSynthesis?.cancel()
    for(const src of sources) src.stop()
    sources.clear()
    voiceEnd=0
  }
  function voiceLeft(){
    return ctx && ctx.state==='running'?Math.max(0,(voiceEnd-ctx.currentTime)*1000):0
  }
  function balance(){
    const playing=state && !document.hidden
    const duck=sources.size>0
    const fade=duck ? .018 : .09
    music.gain.setTargetAtTime(playing && enabled.music?(duck ? .055 : .24):0,ctx.currentTime,fade)
    fx.gain.setTargetAtTime(playing && enabled.fx?(duck ? .20 : 1):0,ctx.currentTime,fade)
  }
  function speak(parts,seat,clear=false){
    if(!enabled.voice || document.hidden) return
    const current=session

    const fallback=()=>{
      if(current!==session || !enabled.voice || document.hidden || !window.speechSynthesis) return
      const text=parts.map(key=>{
        if(key==='挂2') return '挂二'
        return key.replace(/^(单张|对子|三张)(\d+)$/,(_,type,index)=>type+'三 四 五 六 七 八 九 十 钩 圈 凯 尖 二 小王 大王'.split(' ')[index])
      }).join('，')
      const phrase=new SpeechSynthesisUtterance(text)
      phrase.lang='zh-CN'
      phrase.rate=clear?1:1.2
      speechSynthesis.speak(phrase)
    }
    queue=queue.then(async()=>{
      if(current!==session) return
      if(!ctx) return fallback()
      const buffers=await Promise.all(parts.map(key=>{
        if(!decoded.has(key)){
          const bytes=Uint8Array.from(atob(tableCalls[key]),c=>c.charCodeAt(0))
          decoded.set(key,ctx.decodeAudioData(bytes.buffer))
        }
        return decoded.get(key)
      }))
      if(current!==session || !enabled.voice || document.hidden) return
      if(ctx.state!=='running') return fallback()
      const rate=clear?[1,1.03,.96,1.01,.98,1.04][seat]:[1.12,1.23,1.05,1.17,1.1,1.2][seat]
      for(const buffer of buffers){
        const src=ctx.createBufferSource()
        src.buffer=buffer
        src.playbackRate.value=rate
        src.connect(ctx.destination)
        const start=Math.max(ctx.currentTime,voiceEnd)
        voiceEnd=start+buffer.duration/rate+(clear ? .09 : 0)
        sources.add(src)
        src.onended=()=>{
          if(sources.delete(src) && !sources.size) balance()
        }
        src.start(start)
      }
      balance()
    }).catch(fallback)
  }
  function mix(){
    if(!state || document.hidden || !enabled.voice) hush()
    if(!ctx) return
    const playing=state && !document.hidden
    balance()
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
    if(g.trick.length){
      const last=g.trick.at(-1)
      if(S!==Shengji || !ended(g)) speak(callParts(S,g,last),last.seat,!!S.sameRankOnly)
    }else if(g.number===1 && !S.sameRankOnly) hush()
    if(g.phase==='trump' || (g.order && g.number===1 && !g.trick.length)){
      mix()
      for(let i=0;i<7;i++) note(650+i*50,i*.055,.085,.06,105)
    }else if(g.phase==='bury'){
      note(523,0,.3)
      note(784,.09,.35)
    }else if(ended(g)){
      const win=S===Gouji?g.delta[me%2]>0:S===Baohuang?g.result===(S.royal(g,me)?1:-1):g.next%2===me%2
      const tune=S===Gouji && !g.delta[me%2]?[523,659,523]:win?[523,659,784,1047]:[494,440,330]
      // The final rank must be audible before the result melody starts.
      const playTune=()=>tune.forEach((hz,i)=>note(hz,i*.15,.56,.09))
      if(S.sameRankOnly && enabled.voice){
        queue.then(()=>setTimeout(()=>{if(state===g && ended(g)) playTune()},voiceLeft()+60))
      }else playTune()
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
      if(key==='voice' && enabled.voice) speak(['报牌开启'],0)
      if(key==='fx') note(784,0,.22)
    }
  }
  document.addEventListener('visibilitychange',mix)
  document.addEventListener('click',()=>{if(state) unlock()},true)
  return {unlock,mix,event,note,voiceLeft}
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
  window.Garden?.reset()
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
  $('brand').textContent='♠ 游戏大厅'
  if(message) dialog('好友房',message,[button('返回大厅',()=>modal.close())])
}
$('back').onclick=()=>dialog('离开本局？',room?.host?'房主离开将解散房间。':'本局进度不会保存。',[button('继续',()=>modal.close()),button('离开',()=>exit(),true)])
function gameName(){return S===FiftyK?'五十K':S===Gouji?'够级':S===Baohuang?'保皇':S===Guandan?'掼蛋':'升级'}
function selectGame(engine){
  S=engine
  $('table').classList.toggle('gd',S!==Shengji)
  $('table').classList.toggle('fk',S===FiftyK)
  $('table').classList.toggle('gj',S===Gouji)
  $('table').classList.toggle('bh',S===Baohuang)
  $('rules').querySelector('span').textContent=state?gameName():''
}
function fkRules(){
  dialog('五十K · 双副抓分','四人两副牌，每人 27 张，对家组队。金色是分牌，5 计 5 分，10 和 K 各计 10 分，全局共 200 分。首局房主先手，之后头游先手。',[
    paragraph('普通牌从大到小为大王、小王、2、A 至 3。可出单张、对子、三张、三带二、顺子（至少五张）、连对（至少三对）及飞机（至少两组三张，不带翅膀）。连牌不含 2 和王。跟牌要同型、等长、更大。'),
    paragraph('5、10、K 各一张组成炸弹。同花为正五十K，花色从大到小为 ♠ ♥ ♣ ♦，杂花为副五十K。四王炸最大，其次是四张及以上同点炸弹、正五十K、副五十K、普通牌。同点炸弹先比张数，再比点数。'),
    paragraph('无人再压时，本轮所有分归最后出牌者。赢家已走则对家接风。队友包揽前两名为双扣，直接 200 比 0。否则第三人出完即收本轮，末游抓分转给头游，手中剩分给对方队。分高者胜，平分时头游队胜。'),
    paragraph('首手 60 秒，之后每手 30 秒。点牌型轮换选牌，点顶部分数栏中央查看抓分明细。'),
    button('知道了',()=>modal.close(),true)])
}
function fkDetails(){
  const g=state
  const rows=g.captured.map((n,i)=>paragraph(nameOf(i)+' · '+(i%2===me%2?'我方':'对方')+' · 抓到 '+n+' 分'))
  const text=!ended(g)?'本轮待抢 '+g.pot+' 分':g.double?'双扣，头游队直接获得 200 分。':
    '末游 '+nameOf(g.order[3])+' 的 '+g.transfer+' 分归头游 '+nameOf(g.order[0])+'，剩牌 '+g.left+' 分归末游的对方队。'
  dialog('抓分明细',text,[...rows,button('返回',()=>modal.close(),true)])
}
function gjRules(){
  dialog('够级 · 六人联邦','四副牌，每人 36 张。隔座三人为同一联邦，蓝色为我方，红色为对方。正对面是你的对头。首局随机先出，以后由头科先出。首手 60 秒，之后每手 30 秒。',[
    paragraph('大王 ＞ 小王 ＞ 2 ＞ A 至 3。出同点牌，可挂 2 或王。所有 3 须留到最后单独一起出。跟牌要张数相同，从大到小逐张压过。'),
    paragraph('够级牌为六张 10、五张 J、四张 Q、三张 K、两张 A 及以上，纯 2 和带王的牌也够级。挂 2 计入总张数。'),
    paragraph('够级牌只由对头接，其他人跳过。用不挂 2 和王的 10 至 A 够级牌赢下对头即开点，座位显示 ★。本版开点只作记录。对头已出完时按顺序接，两人出完后进入四户乱缠，不再限制对头。'),
    paragraph('无人压过就重新领出，赢家已出完则顺延。头科、二科各得 2、1 分，二落、大落各扣 1、2 分，中间两名不计分。联邦按本局总分判胜负，连续开局累计比分。基础版不烧牌、不进贡。'),
    button('知道了',()=>modal.close(),true)])
}
function bhRules(){
  dialog('保皇 · 五人暗保','四副牌去掉一张 3，每人 43 张。持「皇」大王者为皇帝并先出，持「卫」小王者为暗卫，打出后公开身份。皇帝与侍卫对抗三名平民。',[
    paragraph('侍卫牌 ＞ 大王（含皇牌）＞ 小王 ＞ 2 ＞ A 至 3。每次出同点牌，可挂大小王或侍卫。所有 3 必须单独留到最后一手一起出。'),
    paragraph('跟牌张数相同，双方从大到小逐张比较，每张都要更大。可点「不要」。无人再压时重新领出，若领出者已出完，顺延给下一位。'),
    paragraph('皇帝和侍卫的名次之和小于 6 为保皇方胜，等于 6 平局，大于 6 平民胜。首手 60 秒，之后每手 30 秒。点 ⇄ 切换理牌，也可滑动连选。'),
    button('知道了',()=>modal.close(),true)])
}
function bhRole(g,i){
  return i===g.emperor?'皇帝':i===g.guard?'侍卫':i===me || g.revealed || ended(g)?'平民':'暗'
}
function gdRules(){
  dialog('掼蛋 · 红心配牌','两副牌，每人 27 张，对家组队。从 2 打到 A。大王 ＞ 小王 ＞ 级牌 ＞ A 到 2。金色是级牌，红心级牌可配普通牌，不能配王。默认同点数叠放，可滑动连选，点 ⇄ 切换理牌方式。横滑查看牌型，重复点同一牌型可轮换选牌，点 ↻ 切换出法。',[
    paragraph('可出单张、对子、三张、三带二、五张顺子、三连对、钢板（连续两组三张）。连牌按原点数，A 可接 2 或 K。同型比大小，首家出完无人压时由对家接风。'),
    paragraph('四王炸最大，其次为六张及以上炸弹、同花顺、五炸、四炸。炸弹先比张数，再比点数。'),
    paragraph('头游和对家包揽前二为双下，升 3 级。对家第三升 2 级，末游升 1 级。打 A 时本队拿头游且对家不垫底即通关。'),
    paragraph('下局自动进贡最大非配牌、还最小牌。双下时两家进贡，较大牌给头游，最大进贡方先出。进贡方共持两张大王则抗贡，头游先出。开局首手 60 秒，后续每手 30 秒，超时自动代打。'),
    button('知道了',()=>modal.close(),true)])
}
const places=['头游','二游','三游','末游']
function place(g,index){return g.double && index>=2?'双扣落败':S===Gouji?S.places[index]:S===Baohuang?'第'+(index+1)+'名':g.up===3 && index>=2?'双下':places[index]}
function describe(move){
  if(!move.cards.length) return '不要'
  if(move.type==='正五十K') return S.suits[S.suit(move.cards[0])]+move.type
  if(move.type==='副五十K') return move.type
  if(S===Gouji){
    const base=move.cards.filter(id=>S.rank(id)===move.point).length
    const extra=move.cards.length-base
    const attach=extra?' 挂'+(extra>1?extra+'张':S.ranks[S.rank(move.cards[0])]):''
    return base+' 张 '+S.ranks[move.point]+attach+(move.level?' · 够级':'')
  }
  return move.type+(move.type==='四王炸'?'':' · '+S.ranks[move.point])
}
function gdHistory(){
  const {trick,winner}=state.previous
  const rows=trick.map(move=>{
    const row=paragraph(nameOf(move.seat)+' · '+describe(move))
    row.className='play'
    row.append(...move.cards.map(card))
    return row
  })
  dialog('上一轮',nameOf(winner)+(S===FiftyK?' 抓到 '+state.previous.gain+' 分':' 拿到牌权'), [...rows,button('返回',()=>modal.close(),true)])
}
const sortModes=new Map([[FiftyK,0],[Gouji,0],[Baohuang,0],[Guandan,0],[Shengji,0]])
let resizeHand
window.addEventListener('resize',()=>resizeHand?.())
window.addEventListener('fontchange',()=>resizeHand?.())
function paintSelection(){
  for(const el of $('hand').querySelectorAll('.card')){
    const on=picked.includes(Number(el.dataset.id))
    el.classList.toggle('picked',on)
    el.setAttribute('aria-pressed',on)
  }
}
function renderRack(g,select,refresh){
  const gd=S!==Shengji, hand=$('hand'), tools=$('tools')
  if(!g.hand.length){$('rack').hidden=true;return}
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
    const maxCols=Math.max(1,Math.floor(width/(S.sameRankOnly?(wide?26:35):wide?(gd?32:26):gd?42:32)))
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
    const scale=Number(document.documentElement.style.getPropertyValue('--text-scale'))||1
    const rankSize=Math.min(28,strip*.81,cell*.435)*scale
    hand.style.setProperty('--rank',Math.max(11,Math.min(34,strip*.93,cell*.445,rankSize))+'px')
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
    const name=m.type.endsWith('五十K')?m.type:S.sameRankOnly && /^\d+张$/.test(m.type)?'多张':m.power && m.power!==5.5?'炸弹':m.type
    if(m.level){
      if(!choices.has('够级')) choices.set('够级',[])
      choices.get('够级').push(m)
    }
    if(!choices.has(name)) choices.set(name,[])
    choices.get(name).push(m)
  }
  for(const name of ['正五十K','副五十K','够级','挂2','挂王','多张','拖拉机','炸弹','同花顺','顺子','连对','飞机','三连对','钢板','三带二','三张','对子']){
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
    if(S===FiftyK){
      notice.textContent=(g.double?'双扣 · ':g.scores[0]===g.scores[1]?'平分，头游队胜 · ':'')+(g.next===me%2?'我方获胜':'对方获胜')
      controls.append(button('明细',fkDetails))
    }else if(S===Gouji){
      const score=g.delta[me%2]
      notice.textContent=(score===0?'平局':score>0?'我方胜':'对方胜')+' · 我方本局 '+(score>0?'+':'')+score+' 分'
    }else if(S===Baohuang) notice.textContent=(g.result===0?'平局':g.result>0?'保皇方胜':'平民胜')+' · 皇卫名次和 '+g.sum
    else notice.textContent=(g.next%2===me%2?'我方':'对方')+(g.phase==='won'?'通关':g.up===3?'双下 · 升 3 级':'获胜 · 升 '+g.up+' 级')
    $('hand').replaceChildren()
    controls.append(button('剩牌',()=>{
      const rows=g.order.map((seat,index)=>{
        const row=paragraph(place(g,index)+' · '+nameOf(seat)+(S===Gouji?(seat%2===me%2?' · 我方':' · 对方')+' '+S.points[index]+'分':S===Baohuang?' · '+bhRole(g,seat):'')+(g.remaining[seat].length?'':' · 已出完'))
        row.className='play'
        row.append(...g.remaining[seat].map(card))
        return row
      })
      dialog('本局名次','按出完手牌的顺序排列', [...rows,button('返回',()=>modal.close())])
    }))
    return
  }
  const prompt=S===FiftyK && g.phase==='pause'?nameOf(g.last.seat)+' 抓到 '+g.gain+' 分 · '+nameOf(g.turn)+(g.turn===g.last.seat?'领出':'接风'):g.phase==='pause'?nameOf(g.turn)+(g.last.seat===g.turn || S.sameRankOnly?' 领出':' 接风'):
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
    if(!hints.length) notice.textContent=S===Gouji?'没有更大的牌，请点「不要」':'没有更大的牌'
  }
}

$('rules').onclick=()=>{
  if(state) return S===FiftyK?fkRules():S===Gouji?gjRules():S===Baohuang?bhRules():S===Guandan?gdRules():sjRules()
  dialog('玩法规则','选择游戏查看规则。',[
    button('斗地主',()=>dialog('斗地主','三人对战，叫分最高者成为地主并获得三张底牌。地主先出，另外两人合作。任意一人出完牌，所在一方获胜。',[
      paragraph('跟牌需同牌型且更大。炸弹可压普通牌，双王最大。连续两家不要后，可自由领出。'),button('知道了',()=>modal.close(),true)])),
    button('升级',sjRules),button('掼蛋',gdRules),button('保皇',bhRules),button('够级',gjRules),button('五十K',fkRules),button('返回',()=>modal.close())])
}
const sjRules=()=>dialog('升级 · 双副拖拉机',
 '四人对家组队，从 2 打到 A。♟ 代表机器人。庄家选主，拿底后扣 8 张。金色为主牌，大王 ＞ 小王 ＞ 主级牌 ＞ 副级牌 ＞ 主花色普通牌。同大小先出者胜。',
 [paragraph('可领单张、同花同点对子或连续对子（跳过级牌），本版不甩牌。默认同花同点叠放，可滑动连选，点 ⇄ 切换理牌方式。点牌型可轮换选牌。跟足首家花色，有拖拉机先跟最长可跟的连对，再跟足对子。缺门可用同牌型主牌毙牌。'),
 paragraph('5 计 5 分，10 和 K 各计 10 分。闲家赢末墩，底分按单张、对子、拖拉机分别乘 2、4、8。闲家得 0、1–39、40–79 分，庄家队分别升 3、2、1 级，对家接庄。满 80 分换下家坐庄，每多 40 分闲家升一级。升过 A 获胜。'),
 paragraph('第一墩首手 60 秒，选主、扣底及之后每手各 30 秒。超时仅代打本回合，查看规则时继续计时。单机托管会在下一局自动关闭。'),button('知道了',()=>modal.close(),true)])
function paragraph(text){
  const p=document.createElement('p')
  p.textContent=text
  return p
}
$('previous').onclick=()=>{
  if(S!==Shengji) return gdHistory()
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
  const special=S===Baohuang && (id===52 || id===53)
  for(const label of special?(id===52?['侍','卫']:['皇','牌']):f>=52?[f===52?'小':'大','王']:[S.ranks[S.rank(id)],S.suits[S.suit(id)]]){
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
    ['#ffe0e3','#ffeccd','<g fill="#ad6749"><ellipse cx="12" cy="29" rx="10" ry="17"/><ellipse cx="52" cy="29" rx="10" ry="17"/></g>','<ellipse cx="21" cy="31" rx="10" ry="12" fill="#d79466"/>'],
    ['#ffeadf','#fffaf4','<g fill="#fffaf4"><ellipse cx="21" cy="16" rx="7" ry="16"/><ellipse cx="43" cy="16" rx="7" ry="16"/></g><path stroke="#ff9fa4" stroke-width="5" stroke-linecap="round" d="M21 7v10M43 7v10"/>',''],
    ['#ffe8be','#ca915d','<g fill="#b5794b"><circle cx="14" cy="17" r="10"/><circle cx="50" cy="17" r="10"/></g>','<ellipse cx="32" cy="42" rx="13" ry="10" fill="#ffe8bf"/>']
  ][position]
  el.innerHTML=`<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="${bg}"/>${ears}<ellipse cx="32" cy="35" rx="23" ry="22" fill="${fur}"/>${mask}
    <g fill="#29212a"><g class="eyes"><circle cx="22" cy="32" r="4"/><circle cx="42" cy="32" r="4"/></g>${position?'<ellipse cx="32" cy="39" rx="4" ry="3"/><path d="M27 43Q32 48 37 43" fill="none" stroke="#352c29" stroke-width="2"/>':''}</g>
    <g class="eyes" fill="white"><circle cx="21" cy="31" r="1.6"/><circle cx="41" cy="31" r="1.6"/></g><path class="smile" d="M18 33q4 -7 8 0m12 0q4 -7 8 0" stroke="#31242c" stroke-width="3" stroke-linecap="round" fill="none"/><g fill="#ff8686" opacity=".65"><ellipse cx="16" cy="40" rx="4" ry="2.5"/><ellipse cx="48" cy="40" rx="4" ry="2.5"/></g></svg>`
  return el
}
function display(){
  drawTable()
  const g=state, last=g.trick.at(-1)
  const seat=last && document.querySelector('#field .s'+relative(last.seat))
  const done=ended(g)
  const won=done && (S===Gouji?g.delta[me%2]>0:S===Baohuang?g.result===(S.royal(g,me)?1:-1):g.next%2===me%2)
  window.Garden?.turn({
    deal:true,done,won,
    move:last && [g.number,g.trick.length,last.seat,...last.cards].join('/'),
    source:seat?.querySelector('.portrait'),row:seat?.querySelector('.play'),
    big:last && (last.power || last.level || last.cards.length>=5)
  })
}
function drawTable(){
  const g=state
  clearInterval(clock)
  picked=[]
  resizeHand=null
  $('tools').replaceChildren()
  $('rack').hidden=S!==Shengji && ended(g)
  $('hall').hidden=true
  $('table').hidden=$('back').hidden=false
  const gd=S!==Shengji
  $('rules').querySelector('span').textContent=gameName()
  $('brand').textContent=room?gameName()+' · '+room.code:'♠ '+gameName()
  const mine=me%2
  const level=team=>S.ranks[g.levels[team]]||'通关'
  const summary=S===FiftyK?[
    ['ours','我方 '+g.scores[mine]],
    ['deal',ended(g)?'抓分明细':g.phase==='pause'?'收分 +'+g.gain:'桌面 '+g.pot+' 分'],
    ['theirs','对方 '+g.scores[1-mine]]
  ]:S===Gouji?[
    ['ours','我方 '+g.scores[mine]],
    ['deal',ended(g)?'联邦总分':g.order.length>=2?'四户乱缠':g.duel && g.phase==='play'?nameOf(g.turn)+'接够级':'够级规则 ⓘ'],
    ['theirs','对方 '+g.scores[1-mine]]
  ]:S===Baohuang?[
    ['deal','我是'+bhRole(g,me)],
    ['role',nameOf(g.emperor)+'坐庄'],
    ['role',g.revealed||ended(g)?nameOf(g.guard)+'亮保':'暗保']
  ]:[
    ['ours','我方 '+level(mine)],
    ['deal',gd?'打 '+S.ranks[g.level]+' · ♥'+S.ranks[g.level]+' 配':'主 '+(S.suits[g.trump]||'待定')+S.ranks[g.level]+' · 闲 '+g.score+' 分'],
    ['theirs','对方 '+level(1-mine)]
  ]
  $('bar').replaceChildren(...summary.map(([cls,text])=>{
    const action=S===FiftyK?fkDetails:S===Gouji?gjRules:null
    const chip=action && cls==='deal'?button(text,action):document.createElement('span')
    chip.className=cls
    chip.textContent=text
    return chip
  }))
  if(S===Guandan && (g.tribute.length || g.resisted)){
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
    if(S===Gouji){
      label.textContent=nameOf(i)+(g.opened[i]?'★':'')+' '+(g.order.includes(i)?place(g,g.order.indexOf(i)):n+'张')
      seat.classList.add(i%2===mine?'ally':'enemy')
    }
    if(S===Baohuang){
      const role=bhRole(g,i)
      const title=i===me?'我':role==='暗'?nameOf(i):role
      label.textContent=title+' '+(g.order.includes(i)?place(g,g.order.indexOf(i)):n+'张')
    }
    if(i===g.turn && !ended(g) && g.phase!=='pause') countdown(label)
    const row=document.createElement('div')
    row.className='play'
    const play=g.trick.findLast(t=>t.seat===i)
    if(play && !play.cards.length) row.textContent='不要'
    if(play && S===FiftyK && play.cards.length>5){
      row.textContent=play.cards.length+'张 · '+describe(play)
    }else if(play && S===Gouji && play.cards.length){
      const bins=new Map()
      for(const id of play.cards){
        const r=S.ranks[S.rank(id)]
        bins.set(r,(bins.get(r)||0)+1)
      }
      row.textContent=[...bins].map(([r,n])=>r+'×'+n).join(' ')
      row.classList.toggle('level',play.level)
    }else if(play && S===Baohuang && play.cards.length>3){
      row.textContent=play.cards.length+'张 '+S.ranks[play.point]+(play.type==='挂王'?' 挂王':'')
    }else if(play) row.append(...play.cards.map(card))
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
function turnTime(g){
  return g.phase==='play' && g.number===1 && !g.trick.length?60000:turnMs
}
function start(previous){
  modal.close()
  sound.unlock()
  auto=false
  game=S.deal(previous)
  update()
}
$('solo').onclick=()=>{selectGame(Shengji);start()}
$('fkSolo').onclick=()=>{selectGame(FiftyK);start()}
$('gjSolo').onclick=()=>{selectGame(Gouji);start()}
$('bhSolo').onclick=()=>{selectGame(Baohuang);start()}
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
  function actWhenReady(){
    // Wait for the spoken rank or suffix without extending the turn.
    const wait=robot && S.sameRankOnly?Math.min(sound.voiceLeft(),deadline-performance.now()):0
    if(wait>10) timer=setTimeout(()=>send(S.suggest(game)),wait)
    else send(S.suggest(game))
  }
  timer=setTimeout(actWhenReady,robot?Math.min(720,left):left)
}
function update(){
  if(ended(game)) auto=false
  revision++
  deadline=performance.now()+turnTime(game)
  bots=game.hands.map((_,i)=>i).slice(1).filter(i=>!room?.slots[i])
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
$('fkOnline').onclick=()=>openRoom(FiftyK)
$('gjOnline').onclick=()=>openRoom(Gouji)
$('bhOnline').onclick=()=>openRoom(Baohuang)
$('gdOnline').onclick=()=>openRoom(Guandan)
function openRoom(engine){
  selectGame(engine)
  modal.addEventListener('close',()=>{if(!room && !state) selectGame(Shengji)},{once:true})
  const input=document.createElement('input')
  input.placeholder='8 位'+gameName()+'房间号'
  input.inputMode='numeric'
  input.maxLength=8
  dialog(gameName()+' · 好友房',(S===Gouji?'2–6 人开局，前两位好友与房主同队。':S===Baohuang?'2–5 人开局，随机分配身份。':'2–4 人开局，首位好友坐对家。')+'空位由机器人补齐。房主请保持页面在前台。',[button('创建房间',()=>connect(true),true),paragraph('已有房间号'),input,button('加入',()=>{
    if(/^\d{8}$/.test(input.value)) connect(false,input.value)
    else {input.value='';input.focus()}
  }),paragraph('仅与信任的朋友分享房号。通过 PeerJS 公共服务建立连接，对方可能看到你的网络地址。'),button('返回',()=>modal.close())])
}
function waiting(){
  const count=room.slots.filter(Boolean).length
  const begin=button(count===seats()-1?(count===5?'六人开局':count===4?'五人开局':'四人开局'):'补齐机器人开局',()=>start(),true)
  begin.disabled=!count
  dialog('房号 '+room.code,'已到 '+(count+1)+' / '+seats()+' 人 · 将房号告诉朋友',[begin,button('解散房间',()=>exit())])
}
function connect(host,code=String(10000000+crypto.getRandomValues(new Uint32Array(1))[0]%90000000)){
  sound.unlock()
  const id=(S===FiftyK?'xt-fk-v1-':S===Gouji?'xt-gj-v1-':S===Baohuang?'xt-bh-v1-':S===Guandan?'xt-gd-v1-':'xt-sj-v1-')+code
  let peer
  try{peer=new Peer(host?id:undefined)}
  catch{return exit('请联网并使用支持 WebRTC 的浏览器。')}
  const r=room={host,code,peer,slots:Array(seats()).fill(null)}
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
      deadline=performance.now()+turnTime(state)
      sound.event(state)
      display()
    })
  })
  peer.on('connection',c=>c.on('open',()=>{
    const seat=(S===Gouji?[2,4,1,3,5]:S===Baohuang?[1,2,3,4]:[2,1,3]).find(i=>!r.slots[i])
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
