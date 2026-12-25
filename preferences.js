// Both entry pages use compact, breakpoint-specific pixel sizes. Scale the
// declared lengths once so media queries and dynamically added UI still work.
;(()=>{
  const key='xianting.fontScale', sizes=[100,110,120,130]
  function scaleRules(rules){
    for(const rule of rules){
      if(rule.cssRules) scaleRules(rule.cssRules)
      const style=rule.style, size=style?.fontSize
      if(rule.selectorText==='#music') continue
      if(size && /px|v[hw]/.test(size) && !size.includes('var(')){
        style.setProperty('font-size','calc(('+size+') * var(--text-scale))',style.getPropertyPriority('font-size'))
      }
    }
  }
  for(const sheet of document.styleSheets) if(!sheet.href) scaleRules(sheet.cssRules)
  const css=document.createElement('style')
  css.textContent=`
    body{font-size:calc(16px * var(--text-scale))}
    header nav{flex-shrink:0}
    header button#textSize{white-space:nowrap;letter-spacing:0;min-width:0}
    #fontPanel{padding:20px;width:min(92vw,380px);text-align:left;font-size:calc(16px * var(--text-scale));overflow:auto}
    #fontPanel h2{margin:0;color:#ffe7a6;font-size:1.12em}
    #fontPanel p{margin:14px 0;font-size:1em;color:#fff9eb}
    #fontPanel div{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}
    #fontPanel button{min-width:0;padding:10px 0;margin:0;font-size:.9em;letter-spacing:0;border-radius:10px;background:#ffffff12;color:white;border:1px solid #ffffff45}
    #fontPanel button[aria-pressed=true],#fontPanel #fontDone{background:#ffda82;color:#332506}
    #fontPanel #fontDone{width:100%;margin-top:16px}
    @media(max-width:650px){
      header nav{gap:3px}
      header nav button,body:has(#table:not([hidden])) header nav button{padding-inline:4px;letter-spacing:0;min-width:0}
      header .logo{display:none}
      header #brand{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    }
    @media(max-width:390px){
      header nav button:not(#music):not(#fx),body:has(#table:not([hidden])) header nav button{font-size:min(3.9vw,calc(12px * var(--text-scale)));padding-inline:3px}
      header nav svg{max-width:17px}
      header h1{white-space:nowrap;font-size:16px}
    }`
  document.head.append(css)
  const dialog=document.createElement('dialog')
  dialog.id='fontPanel'
  dialog.setAttribute('aria-labelledby','fontTitle')
  dialog.innerHTML='<h2 id="fontTitle">全局字号</h2><p>预览 · 轮到你出牌了</p><div>'+sizes.map(n=>'<button data-size="'+n+'">'+n+'%</button>').join('')+'</div><button id="fontDone">完成</button>'
  document.body.append(dialog)
  const open=document.createElement('button')
  open.id='textSize'
  open.textContent='设置'
  open.setAttribute('aria-label','设置字号、桌布和动效')
  document.querySelector('header nav').prepend(open)
  open.onclick=()=>dialog.showModal()
  dialog.querySelector('#fontDone').onclick=()=>dialog.close()
  const buttons=dialog.querySelectorAll('[data-size]')
  function apply(n){
    if(!sizes.includes(n)) n=110
    document.documentElement.style.setProperty('--text-scale',n/100)
    for(const b of buttons) b.setAttribute('aria-pressed',Number(b.dataset.size)===n)
    window.dispatchEvent(new Event('fontchange'))
  }
  for(const b of buttons) b.onclick=()=>{
    apply(Number(b.dataset.size))
    try{localStorage.setItem(key,b.dataset.size)}catch{}
  }
  let saved
  try{saved=localStorage.getItem(key)}catch{}
  apply(Number(saved))
  window.addEventListener('storage',e=>{if(e.key===key) apply(Number(e.newValue))})
})()
