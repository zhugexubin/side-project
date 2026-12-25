// Visual feedback never drives the game clock or the next move.
window.Garden=(()=>{
  const root=document.documentElement
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const panel=document.getElementById('fontPanel')
  const themes=['jade','lake','dusk']
  const motionAllowed=()=>!reduced.matches && !root.hasAttribute('data-still')
  const active=new Set()
  function track(animation){
    active.add(animation)
    const cleanup=()=>active.delete(animation)
    animation.addEventListener('finish',cleanup)
    animation.addEventListener('cancel',cleanup)
  }
  const local=new Map()
  function save(key,value){
    local.set(key,value)
    try{localStorage.setItem('xianting.'+key,value)}catch{}
  }
  function read(key){
    try{return localStorage.getItem('xianting.'+key)??local.get(key)}catch{return local.get(key)}
  }
  panel.querySelector('#fontDone').insertAdjacentHTML('beforebegin',`
    <p>牌桌配色</p><div id="themes">
      <button data-felt="jade" style="--dot:#22805d">竹青</button>
      <button data-felt="lake" style="--dot:#33688e">湖蓝</button>
      <button data-felt="dusk" style="--dot:#884676">暮紫</button>
    </div><button id="motion"></button>`)
  const motion=panel.querySelector('#motion')
  function sync(){
    const theme=read('felt')
    root.dataset.felt=themes.includes(theme)?theme:'jade'
    root.toggleAttribute('data-still',read('still')==='yes')
    for(const b of panel.querySelectorAll('[data-felt]')) b.setAttribute('aria-pressed',b.dataset.felt===root.dataset.felt)
    if(!motionAllowed()){
      for(const animation of active) animation.cancel()
      document.querySelectorAll('.garden-spark').forEach(el=>el.remove())
    }
    motion.disabled=reduced.matches
    motion.textContent=reduced.matches?'已跟随系统减少动态效果':motionAllowed()?'互动动画 · 开':'互动动画 · 关'
    motion.setAttribute('aria-pressed',motionAllowed())
  }
  motion.onclick=()=>{save('still',motionAllowed()?'yes':'no');sync()}
  for(const b of panel.querySelectorAll('[data-felt]')) b.onclick=()=>{save('felt',b.dataset.felt);sync()}
  reduced.addEventListener('change',sync)
  window.addEventListener('storage',sync)
  sync()

  function animate(el,frames,duration,delay=0){
    if(el?.animate && motionAllowed()) track(el.animate(frames,{duration,delay,fill:'backwards',easing:'cubic-bezier(.2,.8,.3,1)'}))
  }
  function sparks(el,win=false){
    if(!el || !motionAllowed() || !el.animate) return
    const box=el.getBoundingClientRect()
    const container=el.closest('dialog')||document.body
    const count=win?30:8
    for(let i=0;i<count;i++){
      const part=document.createElement('span')
      part.className='garden-spark'
      part.setAttribute('aria-hidden','true')
      part.textContent='✦♦✧♠♥'[i%5]
      const angle=i*2*Math.PI/count
      const r=win?Math.min(innerWidth,innerHeight)*.42:34+i*3
      part.style.left=box.left+box.width/2-7+'px'
      part.style.top=box.top+box.height/2-8+'px'
      part.style.color=['#ffdb75','#ff9273','#fff7ce'][i%3]
      container.append(part)
      const a=part.animate([
        {opacity:0,transform:'scale(.3)'},
        {opacity:1,offset:.25},
        {opacity:0,transform:'translate('+Math.cos(angle)*r+'px,'+(Math.sin(angle)*r+(win?60:0))+'px) rotate(125deg)'}
      ],{duration:win?1050:510,easing:'ease-out'})
      track(a)
      a.onfinish=a.oncancel=()=>part.remove()
    }
  }
  for(const fan of document.querySelectorAll('#hall .fan')){
    const btn=document.createElement('button')
    btn.className='fan'
    btn.setAttribute('aria-label',fan.nextElementSibling.textContent+' · 切换展示牌')
    btn.append(...fan.children)
    fan.replaceWith(btn)
    btn.onclick=()=>{
      btn.prepend(btn.lastElementChild)
      animate(btn.lastElementChild,[{translate:'0 -28%',rotate:'24deg'},{translate:'0',rotate:'0deg'}],350)
      sparks(btn)
    }
  }

  function react(face){
    if(face.classList.contains('happy')) return
    face.classList.add('happy')
    animate(face,[{rotate:'0deg'},{rotate:'-12deg',scale:1.14},{rotate:'9deg'},{rotate:'0deg',scale:1}],430)
    sparks(face)
    setTimeout(()=>face.classList.remove('happy'),750)
  }
  function bindFaces(){
    for(const face of document.querySelectorAll('.seat .avatar,.seat .portrait')){
      face.removeAttribute('aria-hidden')
      face.tabIndex=0
      face.setAttribute('role','button')
      const label=face.closest('.seat').querySelector('.name,b')?.textContent.split(' ')[0]||'玩家'
      const role=face.querySelector('.role')?.textContent||''
      face.setAttribute('aria-label',label+role+' · 戳一戳头像')
      face.onclick=()=>react(face)
      face.onkeydown=e=>{
        if(e.key==='Enter'||e.key===' '){e.preventDefault();react(face)}
      }
    }
  }
  let previous,finished=false
  function turn({deal,move,row,source,big,done,won}){
    bindFaces()
    if(deal && (!previous || finished && !done)){
      document.querySelectorAll('#hand .card').forEach((card,i)=>{
        animate(card,[{translate:'0 -28px',opacity:0,rotate:'-8deg'},{translate:'0',opacity:1,rotate:'0deg'}],220,i*6)
      })
    }
    if(move && move!==previous && row && source && motionAllowed()){
      const a=source.getBoundingClientRect(),b=row.getBoundingClientRect()
      const x=a.left+a.width/2-b.left-b.width/2,y=a.top+a.height/2-b.top-b.height/2
      animate(row,[{translate:x+'px '+y+'px',scale:.42,opacity:0},{translate:'0',scale:1.06,opacity:1,offset:.78},{scale:1,translate:'0'}],290)
      animate(source,[{scale:1},{scale:1.12},{scale:1}],270)
      if(big) sparks(row)
    }
    if(done && won && !finished){
      const result=document.querySelector('#modal[open] h2')||document.getElementById('notice')
      sparks(result,true)
    }
    finished=done
    previous=move||'idle'
  }
  return {turn,reset(){previous=null;finished=false}}
})()
