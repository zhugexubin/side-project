'use strict'
const S=Shengji, $=id=>document.getElementById(id)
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
    if(g.phase==='trump'){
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
  $('brand').textContent='♠ 闲庭牌社'
  if(message) dialog('好友房',message,[button('返回大厅',()=>modal.close())])
}
$('back').onclick=()=>dialog('离开本局？',room?.host?'房主离开将解散房间。':'本局进度不会保存。',[button('继续',()=>modal.close()),button('离开',()=>exit(),true)])
$('rules').onclick=()=>dialog('升级 · 双副拖拉机',
 '四人对家组队，从 2 打到 A。♟ 代表机器人。庄家选主，拿底后扣 8 张。金色为主牌，大王 ＞ 小王 ＞ 主级牌 ＞ 副级牌 ＞ 主花色普通牌。同大小先出者胜。',
 [paragraph('可领单张、同花同点对子或连续对子（跳过级牌），本版不甩牌。跟足首家花色，有拖拉机先跟最长可跟的连对，再跟足对子。缺门可用同牌型主牌毙牌。'),
 paragraph('5 计 5 分，10 和 K 各计 10 分。闲家赢末墩，底分按单张、对子、拖拉机分别乘 2、4、8。闲家得 0、1–39、40–79 分，庄家队分别升 3、2、1 级，对家接庄。满 80 分换下家坐庄，每多 40 分闲家升一级。升过 A 获胜。'),
 paragraph('选主、扣底和每次出牌各限 30 秒。超时仅代打本回合，查看规则时继续计时。单机托管会在下一局自动关闭。'),button('知道了',()=>modal.close(),true)])
function paragraph(text){
  const p=document.createElement('p')
  p.textContent=text
  return p
}
$('previous').onclick=()=>{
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
function display(){
  const g=state
  clearInterval(clock)
  picked=[]
  $('hall').hidden=true
  $('table').hidden=$('back').hidden=false
  $('brand').textContent=room?'升级 · '+room.code:'♠ 升级'
  const mine=me%2
  $('bar').textContent='我方 '+(S.ranks[g.levels[mine]]||'通关')+' · 对方 '+(S.ranks[g.levels[1-mine]]||'通关')+' ｜ 主 '+(S.suits[g.trump]||'待定')+S.ranks[g.level]+' ｜ 闲家 '+g.score+' 分'
  const field=$('field')
  field.replaceChildren()
  field.dataset.round=ended(g)?'本局结束':'第 '+g.number+' 墩'
  $('previous').hidden=!g.previous
  g.sizes.forEach((n,i)=>{
    const seat=document.createElement('div')
    seat.className='seat s'+relative(i)+(i===g.turn?' active':'')
    const label=document.createElement('b')
    label.textContent=nameOf(i)+(i===g.dealer?' · 庄':'')+(bots.includes(i)?' ♟':'')+' · '+n+'张'
    if(i===g.turn && !ended(g) && g.phase!=='pause') countdown(label)
    const row=document.createElement('div')
    row.className='play'
    const play=g.trick.find(t=>t.seat===i)
    if(play) row.append(...play.cards.map(card))
    seat.append(label,row)
    field.append(seat)
  })
  const controls=$('controls'), notice=$('notice')
  controls.replaceChildren()
  $('hand').replaceChildren()
  const active=g.turn===me && !ended(g) && g.phase!=='pause'
  if(ended(g)){
    const won=g.next%2===mine
    notice.textContent=(won?'我方':'对方')+(g.phase==='won'?'通关':'接庄')+' · 升 '+g.up+' 级 · 扣底 +'+g.bonus+' 分 · 底牌如下'
    $('hand').append(...g.bottom.map(card))
    if(guest()) controls.textContent='等待房主继续'
    else controls.append(button(g.phase==='won'?'重新比赛':'下一局',()=>start(g.phase==='done'?game:null),true))
    controls.append(button('回大厅',()=>exit()))
    return
  }
  const task={trump:'选择主花色',bury:'扣底 8 张',play:g.trick.length?'跟 '+g.trick[0].cards.length+' 张':'领出'}[g.phase]
  notice.textContent=g.phase==='pause'?nameOf(g.turn)+' 赢得本墩 · '+g.gain+' 分':(active?'请':nameOf(g.turn)+' 正在')+task
  const local={...g,hands:{[me]:g.hand}}
  const select=g.phase==='bury'||g.phase==='play'
  const hint=()=>S.suggest(local)
  const submit=button(g.phase==='bury'?'扣底':'出牌',()=>send(picked),true)
  function highlight(){
    Array.from($('hand').children).forEach((el,i)=>{
      const on=picked.includes(g.hand[i])
      el.classList.toggle('picked',on)
      el.setAttribute('aria-pressed',on)
    })
    const error=S.error(local,picked)
    submit.disabled=!!error
    notice.textContent=picked.length?(error||'已选 '+picked.length+' 张'):'请'+task
  }
  for(const id of g.hand){
    const el=card(id)
    el.disabled=!active||!select
    if(active && g.trick.length && g.hand.filter(x=>S.group(g,x)===S.group(g,g.trick[0].cards[0])).length>=g.trick[0].cards.length &&
      S.group(g,id)!==S.group(g,g.trick[0].cards[0])) el.classList.add('dim')
    el.onclick=()=>{
      sound.note(picked.includes(id)?440:740,0,.09)
      picked=picked.includes(id)?picked.filter(x=>x!==id):picked.concat(id)
      highlight()
    }
    $('hand').append(el)
  }
  if(active && select){
    controls.append(button('提示',()=>{picked=hint();highlight()}),button('重选',()=>{picked=[];highlight()}),submit)
    highlight()
  }else if(active){
    for(let i=0;i<4;i++) controls.append(button(S.suits[i],()=>send(i),i===hint()))
  }
  if(!room){
    controls.append(button(auto?'取消托管':'托管',()=>{auto=!auto;display();schedule()}))
  }
}
function start(previous){
  modal.close()
  sound.unlock()
  auto=false
  game=S.deal(previous)
  update()
}
$('solo').onclick=()=>start()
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
$('online').onclick=()=>{
  const input=document.createElement('input')
  input.placeholder='8 位升级房间号'
  input.inputMode='numeric'
  input.maxLength=8
  dialog('升级 · 好友房','2–4 人开局，首位好友坐对家。空位由机器人补齐。房主请保持页面在前台。',[button('创建房间',()=>connect(true),true),paragraph('已有房间号'),input,button('加入',()=>{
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
  const id='xt-sj-v1-'+code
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
