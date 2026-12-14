import {enhanceSelect} from './admin-controls'

const format=document.getElementById('asset-format')
const size=document.getElementById('asset-size')
const status=document.getElementById('asset-status')
const links=document.querySelectorAll('.asset-grid a[download]')
let busy=false

function optionLabel(title,detail){
  const content=document.createElement('span')
  const caption=document.createElement('small')
  caption.textContent=detail
  content.append(title,caption)
  return content
}
const descriptions={SVG:'Scalable vector',PNG:'Transparent corners',JPG:'White corners'}
enhanceSelect(format,{renderOption:option=>optionLabel(option.text,descriptions[option.value])})
enhanceSelect(size,{
  disabledText:'Scalable',
  renderOption:option=>optionLabel(...option.text.split(' · '))
})

function updateOptions(event){
  size.disabled=format.value==='SVG'
  status.textContent=''
  for(const link of links){
    link.lastChild.textContent='Download '+format.value
    link.setAttribute('aria-label',link.getAttribute('aria-label').replace(/as \w+$/,'as '+format.value))
  }
  if(event&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    document.querySelectorAll('.asset-grid article').forEach((card,index)=>{
      card.animate([{opacity:.65,transform:'translateY(4px)'},{opacity:1,transform:'none'}],
        {duration:220,delay:index*32,easing:'ease-out'})
    })
  }
}
format.addEventListener('change',updateOptions)
size.addEventListener('change',updateOptions)
updateOptions()

async function rasterize(url,type,pixels){
  // Give the vector its final dimensions before decoding, independent of the preview size.
  const response=await fetch(url)
  if(!response.ok)throw new Error('Logo unavailable')
  const svg=new DOMParser().parseFromString(await response.text(),'image/svg+xml').documentElement
  svg.setAttribute('width',pixels)
  svg.setAttribute('height',pixels)
  const source=URL.createObjectURL(new Blob([svg.outerHTML],{type:'image/svg+xml'}))
  const canvas=document.createElement('canvas')
  try{
    const image=new Image()
    image.src=source
    await image.decode()
    canvas.width=canvas.height=pixels
    const ctx=canvas.getContext('2d')
    if(type==='image/jpeg'){
      ctx.fillStyle='#fff'
      ctx.fillRect(0,0,pixels,pixels)
    }
    ctx.drawImage(image,0,0,pixels,pixels)
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,type,1))
    if(!blob||blob.type!==type)throw new Error('Encoding failed')
    return blob
  }finally{
    URL.revokeObjectURL(source)
    canvas.width=canvas.height=0
  }
}

for(const link of links)link.addEventListener('click',async event=>{
  if(format.value==='SVG')return
  event.preventDefault()
  if(busy)return
  busy=true
  const pixels=Number(size.value)
  const extension=format.value.toLowerCase()
  const label=link.lastChild
  label.textContent='Preparing…'
  status.textContent=''
  try{
    const blob=await rasterize(link.href,extension==='png'?'image/png':'image/jpeg',pixels)
    const download=document.createElement('a')
    download.href=URL.createObjectURL(blob)
    download.download=link.download.replace(/\.svg$/,'-'+pixels+'px.'+extension)
    download.click()
    setTimeout(()=>URL.revokeObjectURL(download.href),30000)
  }catch{
    status.textContent='Could not export this logo. Try a smaller size or download the SVG.'
  }finally{
    label.textContent='Download '+format.value
    busy=false
  }
})
