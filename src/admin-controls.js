import {createElement,ChevronDown,Check,ListFilter} from 'lucide'

// Keep the form's native value, reset behavior and disabled state.
export function enhanceSelect(select){
  const button=document.createElement('button')
  const menu=document.createElement('div')
  const label=select.getAttribute('aria-label')
  const icon=value=>{
    if(!value)return createElement(ListFilter)
    const dot=document.createElement('span')
    dot.className='status-dot '+value
    return dot
  }
  menu.id=select.id+'-options'
  menu.role='listbox'
  menu.className='choice-menu'
  menu.setAttribute('aria-label',label)
  menu.hidden=true
  button.type='button'
  button.role='combobox'
  button.className='choice'
  button.setAttribute('aria-controls',menu.id)
  button.setAttribute('aria-expanded','false')
  const items=Array.from(select.options,(option,i)=>{
    const item=document.createElement('div')
    item.id=menu.id+'-'+i
    item.role='option'
    item.append(icon(option.value),option.text,createElement(Check))
    item.onpointerdown=event=>event.preventDefault()
    item.onclick=()=>choose(i)
    menu.append(item)
    return item
  })
  let cursor=0
  function sync(){
    const text=select.selectedOptions[0].text
    button.disabled=select.disabled
    button.setAttribute('aria-label',label+', '+text)
    button.replaceChildren(icon(select.value),text,createElement(ChevronDown))
    items.forEach((item,i)=>item.setAttribute('aria-selected',String(i===select.selectedIndex)))
  }
  function highlight(index){
    cursor=(index+items.length)%items.length
    items.forEach((item,i)=>item.classList.toggle('highlight',i===cursor))
    button.setAttribute('aria-activedescendant',items[cursor].id)
    items[cursor].scrollIntoView({block:'nearest'})
  }
  function open(){
    button.focus({preventScroll:true})
    const rect=button.getBoundingClientRect()
    menu.hidden=false
    menu.style.width=Math.min(innerWidth-16,Math.max(174,rect.width))+'px'
    menu.style.left=Math.max(8,Math.min(rect.left,innerWidth-menu.offsetWidth-8))+'px'
    const below=innerHeight-rect.bottom
    const above=below<menu.scrollHeight+18&&rect.top>below
    menu.style.maxHeight=Math.max(50,(above?rect.top:below)-16)+'px'
    menu.style.top=(above?rect.top-menu.offsetHeight-6:rect.bottom+6)+'px'
    menu.classList.toggle('above',above)
    button.setAttribute('aria-expanded','true')
    highlight(select.selectedIndex)
  }
  function close(){
    menu.hidden=true
    button.setAttribute('aria-expanded','false')
    button.removeAttribute('aria-activedescendant')
  }
  function choose(index){
    select.selectedIndex=index
    close()
    select.dispatchEvent(new Event('change',{bubbles:true}))
  }
  button.onclick=()=>menu.hidden?open():close()
  button.onblur=close
  button.onkeydown=event=>{
    const key=event.key
    if(key==='Tab'||key==='Escape')return close()
    if(key==='Enter'||key===' '){
      event.preventDefault()
      return menu.hidden?open():choose(cursor)
    }
    if(event.ctrlKey||event.metaKey||event.altKey)return
    const match=key.length===1?items.findIndex(item=>item.textContent.toLowerCase().startsWith(key.toLowerCase())):-1
    if(!['ArrowDown','ArrowUp','Home','End'].includes(key)&&match<0)return
    event.preventDefault()
    if(menu.hidden)open()
    if(match>=0)highlight(match)
    else if(key==='Home'||key==='End')highlight(key==='Home'?0:items.length-1)
    else highlight(cursor+(key==='ArrowDown'?1:-1))
  }
  document.addEventListener('pointerdown',event=>{
    if(!button.contains(event.target)&&!menu.contains(event.target))close()
  })
  for(const event of ['scroll','resize','hashchange'])window.addEventListener(event,close)
  select.addEventListener('change',sync)
  select.form?.addEventListener('reset',()=>queueMicrotask(sync))
  new MutationObserver(sync).observe(select,{attributeFilter:['disabled']})
  sync()
  select.hidden=true
  select.after(button)
  document.body.append(menu)
  return sync
}

// A short confirmation stays visible even on a fast response.
const timers=new WeakMap()
export function refreshing(button){
  clearTimeout(timers.get(button))
  button.dataset.state='busy'
  button.setAttribute('aria-busy','true')
  return success=>{
    button.setAttribute('aria-busy','false')
    button.dataset.state=success?'done':'failed'
    timers.set(button,setTimeout(()=>delete button.dataset.state,1600))
  }
}
