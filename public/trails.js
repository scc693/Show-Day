// Synthetic elevation field and walking routes, in a 960 × 620 local grid.
const stops=[
  [480,530,'Main gate','flag','Start here for tickets and information.'],
  [275,300,'Exhibit hall','warehouse','Take the gold walk left from the gate.'],
  [705,355,'Food court','utensils','Follow the blue walk right from the gate.'],
  [200,158,'Craft pavilion','tent','Continue uphill past the exhibit hall on the gold walk.'],
  [785,164,'Midway','ferris-wheel','Follow the blue walk past the food court.'],
  [486,218,'Show ring','fence','Take the green walk straight up from the gate.'],
  [479,384,'Restrooms','house','First stop along the green walk.']
]
const routes=[
  ['#b3660b','Gold walk','M480 530 Q415 452 338 447 T275 300 Q320 223 200 158'],
  ['#196499','Blue walk','M480 530 C620 530 565 360 705 355 S722 244 785 164'],
  ['#176647','Green walk','M480 530 Q524 459 479 384 T486 218']
]
function relief(canvas,icon){
  const ctx=canvas.getContext('2d')
  const pixels=ctx.createImageData(960,620)
  const height=(x,y)=> 105-y*.13+24*Math.cos(x/71+y/99)+12*Math.sin(x/36-y/60)+6*Math.sin(y/17+x/43)+Math.abs(x-480)*.12
  for(let y=0;y<620;y++)for(let x=0;x<960;x++){
    const z=height(x,y)
    const slope=height(x+1,y+1)-z
    const shade=22*slope-(z%15<.85?17:0)
    const grass=Math.min(1,Math.max(0,(155-z)/120))
    pixels.data.set([108+109*grass+shade,161+68*grass+shade,133+28*grass+shade,255],4*(y*960+x))
  }
  ctx.putImageData(pixels,0,0)
  ctx.lineCap='round'
  for(const [color,,line] of routes){
    for(const [stroke,width] of [['#ffffffdb',16],[color,8]]){
      ctx.strokeStyle=stroke
      ctx.lineWidth=width
      ctx.stroke(new Path2D(line))
    }
  }
  const pine=new Image()
  pine.onload=()=>{
    for(let i=0;i<480;i++){
      const x=i*137.38%960,y=i*62.78%620
      if(y>75&&x>85&&x<875&&!(y>350&&x<195)&&!(y>455&&x>710))continue
      const w=14+i%14
      ctx.drawImage(pine,x,y,w,w)
    }
  }
  pine.src='data:image/svg+xml,'+encodeURIComponent(icon('tree-pine',32).replace('<svg','<svg xmlns="http://www.w3.org/2000/svg"').replace('currentColor','#285941').replace('fill="none"','fill="#53845b"'))
}
export function trailMap(main,data,icon,editor,current,toggle,onSelect){
  main.querySelector('.atlas')?.remove()
  const label=i=>stops[i][2]+([2,3].includes(i)?' · '+data.spaces[i-2].booth:'')
  const closed=i=>data.closed.includes(i)
  main.insertAdjacentHTML('beforeend',`<div class="atlas"><div><div class="terrain">
    <canvas width="960" height="620" aria-hidden="true"></canvas>
    ${stops.map(([x,y],i)=>`<button data-stop="${i}" aria-label="${label(i)}" style="left:${x/9.6}%;top:${y/6.2}%">${i+1}<span>${stops[i][2]}</span></button>`).join('')}
    </div><div class="legend">${routes.map(([c,n])=>`<b style="color:${c}">${n}</b>`).join('')}<small>Illustrative · Not to scale</small></div></div>
    <div class="guide"><h3>Destinations</h3>
    ${stops.map((s,i)=>`<button data-stop="${i}">${icon(s[3])}${i+1}. ${label(i)}</button>`).join('')}
    <div class="panel"></div></div></div>`)
  const atlas=main.querySelector('.atlas')
  relief(atlas.querySelector('canvas'),icon)
  function choose(i){
    onSelect(i)
    for(const button of atlas.querySelectorAll('[data-stop]')){
      const j=Number(button.dataset.stop)
      button.setAttribute('aria-pressed',j===i)
      button.classList.toggle('closed',closed(j))
      if(closed(j)){
        button.setAttribute('aria-label',label(j)+' closed')
        if(button.closest('.guide')&&!button.textContent.endsWith('Closed'))button.append(' · Closed')
      }
      button.onclick=()=>choose(j)
    }
    atlas.querySelector('.panel').innerHTML=`<h2>${label(i)}</h2>${[2,3].includes(i)?data.spaces[i-2].name:''}<p>${closed(i)?'Closed · Ask at the information desk.':stops[i][4]}</p>${editor&&i?`<button class="primary">${closed(i)?'Reopen':'Mark closed'}</button>`:''}`
    if(editor&&i)atlas.querySelector('.panel button').onclick=()=>toggle(i)
  }
  choose(current)
}
