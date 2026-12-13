// Use ISO date keys for comparisons. UTC math avoids the browser's local time zone.
const localDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kuala_Lumpur'})
const monthTitle=new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric',timeZone:'UTC'})
export function accessCalendar(form){
  const trigger=form.querySelector('#range-trigger')
  const apply=document.getElementById('apply-range')
  const summary=document.getElementById('range-summary')
  const shortDate=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
  const range=(a,b)=>shortDate.formatRange(new Date(a),new Date(b))
  const {start_on:start,end_on:end}=form.elements
  let from,to
  const panel=document.getElementById('custom-range'),grid=panel.querySelector('#range-days')
  const prev=panel.querySelector('#prev-month'),next=panel.querySelector('#next-month')
  const today=()=>localDate.format(new Date())
  let month
  function draw(){
    const first=new Date(month+'-01T00:00:00Z')
    const now=today()
    apply.disabled=!from||!to||to<now
    summary.textContent=!from?'Select a start date':!to?shortDate.format(new Date(from))+' – Select an end date':range(from,to)
    prev.disabled=month<=now.slice(0,7)
    next.disabled=month==='9999-12'
    panel.querySelector('#range-month').textContent=monthTitle.format(first)
    grid.replaceChildren()
    const date=new Date(first)
    while(date.getUTCMonth()===first.getUTCMonth()){
      const key=date.toISOString().slice(0,10)
      const day=document.createElement('button')
      day.type='button'
      day.textContent=date.getUTCDate()
      day.dataset.date=key
      day.setAttribute('aria-label',day.textContent+' '+monthTitle.format(first))
      day.setAttribute('aria-pressed',String(key===from||key===to))
      if(key===now)day.setAttribute('aria-current','date')
      if(key>from&&key<to&&from)day.className='between'
      if(date.getUTCDate()===1)day.style.gridColumnStart=(date.getUTCDay()+6)%7+1
      day.disabled=key<now
      day.onclick=()=>{
        if(!from||(to&&from>=today())||key<from){
          from=key
          to=''
        }else to=key
        draw()
        grid.querySelector('[data-date="'+key+'"]').focus({preventScroll:true})
      }
      grid.append(day)
      date.setUTCDate(date.getUTCDate()+1)
    }
  }
  function move(delta){
    const date=new Date(month+'-01T00:00:00Z')
    date.setUTCMonth(date.getUTCMonth()+delta)
    month=date.toISOString().slice(0,7)
    draw()
  }
  prev.onclick=()=>move(-1)
  next.onclick=()=>move(1)
  function valid(){
    return !!start.value&&end.value>=start.value&&end.value>=today()
  }
  function updateLabel(){
    trigger.textContent=valid()?range(start.value,end.value):'Select dates'
  }
  function open(){
    from=start.value
    to=end.value
    month=(from>today()?from:today()).slice(0,7)
    draw()
    panel.showModal()
    const focusDay=(grid.querySelector('button[aria-pressed=true]:enabled')||grid.querySelector('button:enabled'))
    focusDay?.focus({preventScroll:true})
  }
  trigger.onclick=open
  document.getElementById('clear-range').onclick=()=>{
    from=to=''
    draw()
  }
  document.getElementById('cancel-range').onclick=()=>panel.close()
  apply.onclick=()=>{
    start.value=from
    end.value=to
    updateLabel()
    panel.close()
    trigger.focus({preventScroll:true})
  }
  return {
    open,valid,
    reset(row){
      const custom=row?.access_duration==='custom'
      start.value=custom?localDate.format(new Date(row.access_started_at)):''
      end.value=custom?localDate.format(new Date(Date.parse(row.access_ends_at)-1)):''
    },
    show(custom){
      trigger.parentElement.inert=!custom
      if(custom)updateLabel()
    }
  }
}
