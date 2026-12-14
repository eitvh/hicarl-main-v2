import {createElement,ChevronDown,Check,ListFilter,CalendarDays,Infinity as InfinityIcon,CalendarRange} from 'lucide'

function positionMenu(menu,button,compact=false){
  const rect=button.getBoundingClientRect()
  menu.hidden=false
  menu.style.maxHeight=''
  menu.style.width=Math.min(innerWidth-16,compact?210:Math.max(174,rect.width))+'px'
  const left=compact?rect.right-menu.offsetWidth:rect.left
  menu.style.left=Math.max(8,Math.min(left,innerWidth-menu.offsetWidth-8))+'px'
  const below=innerHeight-rect.bottom
  const above=below<menu.scrollHeight+18&&rect.top>below
  menu.style.maxHeight=Math.max(50,(above?rect.top:below)-16)+'px'
  menu.style.top=(above?rect.top-menu.offsetHeight-6:rect.bottom+6)+'px'
  menu.classList.toggle('above',above)
}

// One menu outside the scrolling table so the last row can open upwards.
export function actionMenu(){
  const menu=document.createElement('div')
  menu.id='member-menu'
  menu.className='choice-menu'
  menu.role='menu'
  menu.hidden=true
  document.body.append(menu)
  let anchor
  function close(restore=false){
    if(!anchor)return
    const previous=anchor
    anchor=null
    menu.hidden=true
    previous.setAttribute('aria-expanded','false')
    if(restore)previous.focus({preventScroll:true})
  }
  function toggle(button,items,last=false){
    if(anchor===button)return close(true)
    close()
    anchor=button
    button.setAttribute('aria-expanded','true')
    menu.setAttribute('aria-label',button.getAttribute('aria-label'))
    menu.replaceChildren(...items)
    positionMenu(menu,button,true)
    items[last?items.length-1:0].focus({preventScroll:true})
  }
  menu.onkeydown=event=>{
    const items=Array.from(menu.children)
    const index=items.indexOf(document.activeElement)
    if(event.key==='Tab')return close(true)
    if(event.key==='Escape'){event.preventDefault();return close(true)}
    const target={ArrowDown:index+1,ArrowUp:index-1,Home:0,End:items.length-1}[event.key]
    if(target===undefined)return
    event.preventDefault()
    items[(target+items.length)%items.length].focus()
  }
  document.addEventListener('pointerdown',event=>{
    if(anchor&&!anchor.contains(event.target)&&!menu.contains(event.target))close()
  })
  document.addEventListener('focusin',event=>{
    if(anchor&&event.target!==anchor&&!menu.contains(event.target))close()
  })
  document.addEventListener('scroll',event=>{
    if(!anchor||menu.contains(event.target))return
    const rect=anchor.getBoundingClientRect()
    const table=anchor.closest('.table-scroll').getBoundingClientRect()
    if(rect.bottom<=Math.max(table.top,0)||rect.top>=Math.min(table.bottom,innerHeight))return close()
    positionMenu(menu,anchor,true)
  },true)
  for(const event of ['resize','hashchange'])window.addEventListener(event,()=>close())
  return {toggle,close}
}

// Keep the form's native value, reset behavior and disabled state.
export function enhanceSelect(select,{calendar=false,renderOption,disabledText}={}){
  const dialog=select.closest("dialog")
  const button=document.createElement('button')
  const menu=document.createElement('div')
  const label=select.getAttribute('aria-label')
  const icon=value=>{
    if(calendar)return createElement(value==='forever'?InfinityIcon:value==='custom'?CalendarRange:CalendarDays)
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
  if(select.labels?.length){
    button.id=select.id+'-trigger'
    select.labels[0].htmlFor=button.id
  }
  if(select.hasAttribute('aria-describedby'))button.setAttribute('aria-describedby',select.getAttribute('aria-describedby'))
  button.className='choice'
  button.setAttribute('aria-controls',menu.id)
  button.setAttribute('aria-expanded','false')
  const items=Array.from(select.options,(option,i)=>{
    const item=document.createElement('div')
    item.id=menu.id+'-'+i
    item.role='option'
    if(renderOption)item.append(renderOption(option))
    else item.append(icon(option.value),option.text)
    item.append(createElement(Check))
    item.onpointerdown=event=>event.preventDefault()
    item.onclick=()=>choose(i)
    menu.append(item)
    return item
  })
  let cursor=0
  function sync(){
    const text=select.disabled&&disabledText?disabledText:select.selectedOptions[0].text
    button.disabled=select.disabled
    button.setAttribute('aria-label',label+', '+text)
    if(renderOption){
      const value=document.createElement('span')
      value.textContent=text
      button.replaceChildren(value,createElement(ChevronDown))
    }else button.replaceChildren(icon(select.value),text,createElement(ChevronDown))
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
    positionMenu(menu,button)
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
    if(key==='Escape'&&!menu.hidden){
      event.preventDefault()
      event.stopPropagation()
      return close()
    }
    if(key==='Tab')return close()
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
  if(dialog){
    dialog.append(menu)
    dialog.addEventListener('scroll',close)
    dialog.addEventListener('close',close)
  }else document.body.append(menu)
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
