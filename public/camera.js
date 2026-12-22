// Keep the image on-device. Compare isolated digits with rendered type samples.
export function recognize(event){
  const {pixels,w,h}=event.data
  function split(data,width,height){
    const lum=new Uint8Array(width*height)
    let low=255,high=0
    for(let i=0;i<lum.length;i++){
      const v=lum[i]=(data[i*4]+data[i*4+1]+data[i*4+2])/3
      low=Math.min(low,v)
      high=Math.max(high,v)
    }
    if(high-low<50)return []
    const dark=(x,y)=>lum[y*width+x]<(low+high)/2
    const glyphs=[]
    let left=-1,top=height,bottom=0
    for(let x=0;x<=width;x++){
      let count=0,min=height,max=0
      if(x<width)for(let y=0;y<height;y++)if(dark(x,y)){
        count++
        min=Math.min(y,min)
        max=y
      }
      if(count>=2){
        if(left<0)left=x
        top=Math.min(top,min)
        bottom=Math.max(bottom,max)
      }else if(left>=0){
        const dy=bottom-top+1,dx=x-left
        if(dy>height*.22 && dx>=2){
          const bits=[]
          for(let j=0;j<28;j++)for(let i=0;i<18;i++)
            bits.push(dark(left+Math.floor((i+.5)*dx/18),top+Math.floor((j+.5)*dy/28)))
          glyphs.push(bits)
        }
        top=height;bottom=0;left=-1
      }
    }
    return glyphs
  }
  const input=split(pixels,w,h)
  if(input.length!==5)return postMessage('')
  const ctx=new OffscreenCanvas(100,100).getContext('2d')
  const templates=[]
  for(const font of ['monospace','sans-serif','serif'])for(const weight of ['normal','bold']){
    for(let n=0;n<10;n++){
      ctx.fillStyle='white'
      ctx.fillRect(0,0,100,100)
      ctx.font=weight+' 76px '+font
      ctx.fillStyle='black'
      ctx.fillText(String(n),12,80)
      const [bits]=split(ctx.getImageData(0,0,100,100).data,100,100)
      if(bits)templates.push({n,bits})
    }
  }
  let result=''
  for(const glyph of input){
    const scores=templates.map(({n,bits})=>({n,error:bits.reduce((s,v,i)=>s+(v!==glyph[i]),0)})).sort((a,b)=>a.error-b.error)
    const best=scores[0]
    if(!best||best.error>110||scores.find(x=>x.n!==best.n).error-best.error<9)return postMessage('')
    result+=best.n
  }
  postMessage(result)
}

export function scanner(input){
  const root=document.createElement('div'),video=document.createElement('video')
  video.playsInline=true
  const start=document.createElement('button'),read=document.createElement('button'),stop=document.createElement('button')
  const note=document.createElement('p')
  start.textContent='Scan tag'
  read.textContent='Read digits'
  stop.textContent='Stop camera'
  root.append(start,video,read,stop,note)
  let worker,observer
  function close(){
    worker?.terminate()
    observer?.disconnect()
    video.srcObject?.getTracks().forEach(t=>t.stop())
    video.srcObject=null
    video.hidden=read.hidden=stop.hidden=true
    start.disabled=false
    document.removeEventListener('visibilitychange',close)
    window.removeEventListener('pagehide',close)
  }
  close()
  start.onclick=async()=>{
    start.disabled=true
    try{
      video.srcObject=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}})
      if(!root.isConnected || document.hidden)return close()
      observer=new MutationObserver(()=>{if(!root.isConnected)close()})
      observer.observe(document.body,{subtree:true,childList:true})
      document.addEventListener('visibilitychange',close)
      window.addEventListener('pagehide',close)
      video.hidden=read.hidden=stop.hidden=false
      await video.play()
      note.textContent='Center five digits in the camera.'
    }catch{close();note.textContent='Camera unavailable. Type the tag.'}
  }
  stop.onclick=close
  read.onclick=()=>{
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
    const w=canvas.width=Math.floor(video.videoWidth*.6),h=canvas.height=Math.floor(video.videoHeight*.24)
    if(!w||!h)return
    ctx.drawImage(video,video.videoWidth*.2,video.videoHeight*.38,w,h,0,0,w,h)
    const pixels=ctx.getImageData(0,0,w,h).data
    worker?.terminate()
    const url=URL.createObjectURL(new Blob(['onmessage='+recognize.toString()],{type:'text/javascript'}))
    worker=new Worker(url)
    URL.revokeObjectURL(url)
    worker.onerror=()=>{note.textContent='Type the tag.'}
    worker.onmessage=e=>{
      if(!e.data){note.textContent='Try again or type the tag.';return}
      input.value=e.data
      input.dispatchEvent(new Event('input',{bubbles:true}))
      note.textContent='Verify tag '+e.data
      close()
    }
    worker.postMessage({pixels,w,h},[pixels.buffer])
  }
  return root
}
