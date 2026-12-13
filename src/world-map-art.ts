import type { MapVenue } from './world-map-model.ts'

export const themes = [
  { turf:'#a8cf81', shade:'#6d9d64', sand:'#f3d9a1', roofs:['#cf725e','#ec9b63','#3c937f'], description:'Пляжи и причалы', mark:'☀' },
  { turf:'#d4bd9b', shade:'#a98769', sand:'#efcf9d', roofs:['#ad5d50','#dc9453','#688d7b'], description:'Улицы и павильоны', mark:'▦' },
  { turf:'#c8dce2', shade:'#84a4b3', sand:'#e7edf0', roofs:['#976b60','#698fae','#c38771'], description:'Сосны и снежные вершины', mark:'▲' },
  { turf:'#91c996', shade:'#529774', sand:'#f5dba4', roofs:['#cc7560','#e6a967','#5d99a1'], description:'Мостики и тропические бухты', mark:'≋' },
  { turf:'#b6c0b4', shade:'#849b8f', sand:'#d9c9ad', roofs:['#6d8ca8','#bd856e','#8f7795'], description:'Проспекты и городские крыши', mark:'▥' },
  { turf:'#a7c7ac', shade:'#6f9d8b', sand:'#ebd1a1', roofs:['#8e73a1','#c78e75','#547d84'], description:'Острова и большие заведения', mark:'✦' },
] as const
type Theme=typeof themes[number]
export const themeFor=(id:number)=>themes[(id-1)%themes.length]
type Point={x:number;y:number}

export function mapGeometry(portrait:boolean, overview:boolean,count:number) {
  const width=portrait?720:1200
  const height=portrait?1000:700
  const points=Array.from({length:count},(_,i):Point=>{
    if(overview) {
      const columns=portrait?2:3
      const rows=Math.ceil(count/columns)
      return {x:(i%columns+.5)*width/columns+(i%2?7:-7),y:(Math.floor(i/columns)+.44)*height/rows}
    }
    const route=[[.12,.68],[.23,.32],[.36,.54],[.49,.23],[.62,.49],[.77,.27],[.88,.59]]
    if(count===7) {
      const [x,y]=route[i]
      return portrait?{x:(.5+(y-.5)*1.12)*width,y:(.075+x*.90)*height}:{x:x*width,y:y*height}
    }
    return {x:(i%4+.5)*width/4,y:(Math.floor(i/4)+.48)*height/Math.ceil(count/4)}
  })
  return {width,height,points}
}

function random(seed:number) {
  return () => {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
}
function polygon(ctx:CanvasRenderingContext2D,points:readonly number[][],fill:string) {
  ctx.beginPath()
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
  ctx.closePath()
  ctx.fillStyle=fill
  ctx.fill()
}
function oval(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,fill:string) {
  ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2); ctx.fillStyle=fill; ctx.fill()
}
function route(ctx:CanvasRenderingContext2D, points:readonly Point[],color:string,width:number,dash:number[]=[]) {
  if(points.length<2) return
  ctx.beginPath()
  ctx.moveTo(points[0].x,points[0].y)
  for(let i=1;i<points.length;i++) {
    const a=points[i-1],b=points[i],mid=(a.x+b.x)/2
    ctx.bezierCurveTo(mid,a.y,mid,b.y,b.x,b.y)
  }
  ctx.strokeStyle=color; ctx.lineWidth=width; ctx.lineCap='round'; ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([])
}
function shoreline(ctx:CanvasRenderingContext2D,points:number[][],color:string) {
  const last=points.at(-1)!
  ctx.beginPath()
  ctx.moveTo((last[0]+points[0][0])/2,(last[1]+points[0][1])/2)
  points.forEach(([x,y],i)=>{
    const next=points[(i+1)%points.length]
    ctx.quadraticCurveTo(x,y,(x+next[0])/2,(y+next[1])/2)
  })
  ctx.closePath();ctx.fillStyle=color;ctx.fill()
}
function island(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,theme:Theme,seed:number) {
  const rng=random(seed)
  const coast=Array.from({length:20},(_,i)=>{
    const angle=i/20*Math.PI*2,variation=.87+rng()*.19
    return [x+Math.cos(angle)*rx*variation,y+Math.sin(angle)*ry*variation]
  })
  shoreline(ctx,coast.map(([a,b])=>[x+(a-x)*1.18,y+(b-y)*1.22+8]),'#78c9c0')
  shoreline(ctx,coast.map(([a,b])=>[a,b+15]),theme.shade)
  shoreline(ctx,coast,theme.sand)
  shoreline(ctx,coast.map(([a,b])=>[x+(a-x)*.91,y+(b-y)*.85-4]),theme.turf)
}
function tree(ctx:CanvasRenderingContext2D,x:number,y:number,s:number,world:number) {
  oval(ctx,x+s*.3,y+1,s*.95,s*.34,'#3b6a6048')
  ctx.fillStyle='#956b4f'; ctx.fillRect(x-s*.12,y-s*.95,s*.24,s)
  if(world===3) {
    for(let i=0;i<3;i++) {
      const a=s*(.9-i*.17)
      polygon(ctx,[[x-a,y-s*(.4+i*.44)],[x+a,y-s*(.4+i*.44)],[x,y-s*(2+i*.40)]],i===2?'#91b9ae':'#4d857a')
    }
  } else {
    oval(ctx,x-s*.30,y-s,s*.69,s*.81,'#567f56')
    oval(ctx,x+s*.19,y-s*1.35,s*.76,s*.84,world===4?'#5e9d73':'#78a565')
    oval(ctx,x-s*.08,y-s*1.53,s*.57,s*.60,world===4?'#8ebf72':'#a0c27b')
  }
}
function mountain(ctx:CanvasRenderingContext2D,x:number,y:number,s:number) {
  polygon(ctx,[[x-s,y],[x,y-s*1.7],[x+s*.91,y],[x+s*.18,y+s*.19]],'#85aab1')
  polygon(ctx,[[x,y-s*1.7],[x+s*.91,y],[x+s*.18,y+s*.19]],'#688e9d')
  polygon(ctx,[[x,y-s*1.7],[x+s*.40,y-s*.94],[x+s*.12,y-s*1.05],[x-s*.18,y-s*.86],[x-s*.40,y-s*.99]],'#f8f6e8')
}
function boat(ctx:CanvasRenderingContext2D,x:number,y:number,s:number) {
  oval(ctx,x,y+5,s*1.2,s*.30,'#f1f8d68e')
  polygon(ctx,[[x-s,y],[x+s,y],[x+s*.58,y+s*.32],[x-s*.58,y+s*.32]],'#ac6b50')
  polygon(ctx,[[x,y-s*1.2],[x,y-s*.08],[x+s*.70,y-s*.08]],'#fff1cb')
}
function dock(ctx:CanvasRenderingContext2D,x:number,y:number,s:number) {
  polygon(ctx,[[x-s*.45,y],[x+s*.45,y],[x+s*.43,y+s],[x-s*.43,y+s]],'#bb855b')
  for(let i=1;i<5;i++) {
    ctx.fillStyle='#efc990'
    ctx.fillRect(x-s*.41,y+i*s/5,s*.82,1.8)
  }
}
const lighten=(dark:string,factor:number)=> {
  const hex=Number.parseInt(dark.slice(1),16)
  return `rgb(${[16,8,0].map(shift=>Math.round((hex>>shift&255)*factor)).join(',')})`
}
function foodMark(ctx:CanvasRenderingContext2D,menu:string,index:number) {
  const type=/морож|сорбет|эскимо/.test(menu)?'cone':/чай|какао|кофе|лимонад|морс|напит/.test(menu)?'cup':
    /понч|ваф|пир|круасс|шоколад/.test(menu)?'bake':'plate'
  if(type==='cone') {
    polygon(ctx,[[-7,-1],[7,-1],[0,9]],'#b77a48')
    oval(ctx,0,-3,8,6,index%2?'#82bfa7':'#d99d91')
  } else if(type==='cup') {
    polygon(ctx,[[-7,-6],[7,-6],[5,7],[-5,7]],'#a76b53')
    oval(ctx,0,-6,7,2,'#efe0b3')
  } else {
    oval(ctx,0,1,10,6,'#edc78d')
    oval(ctx,0,-1,type==='bake'?5:7,3,index%2?'#b66b4c':'#709b68')
  }
}
export function paintBuilding(ctx:CanvasRenderingContext2D,x:number,y:number,scale:number,venue:MapVenue,index:number) {
  const theme=themeFor(venue.world)
  const bays=/лодки/.test(venue.service),street=/авто/.test(venue.service),patio=/столики/.test(venue.service)
  const w=43+(index%4)*5+(patio?6:0), d=22+(index%3)*3,h=33+((index+venue.nodes)%4)*7+(venue.world===5?9:0)
  const roof=theme.roofs[index%3]
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(scale,scale)
  oval(ctx,7,3,w+12,d+7,'#285d4f42')
  if(bays) dock(ctx,0,-1,26)
  if(street) {
    polygon(ctx,[[w*.4,2],[w*.88,-10],[w*.88+27,6],[w*.4+31,15]],'#8f9b9e')
    polygon(ctx,[[w*.67+12,3],[w*.67+21,-1],[w*.67+29,4],[w*.67+18,10]],'#e5b05c')
  }
  polygon(ctx,[[-w,0],[0,d*.70],[w,0],[0,-d*.53]],'#f5d9ae')
  polygon(ctx,[[-w*.92,-h],[0,-h+d*.54],[0,d*.45],[-w*.92,-2]],'#f6deaf')
  polygon(ctx,[[0,-h+d*.54],[w*.92,-h],[w*.92,-2],[0,d*.45]],'#d4ae84')
  if(index%3===0 || venue.world===3) {
    polygon(ctx,[[-w*1.05,-h],[0,-h-d],[w*1.05,-h],[0,-h+d*.61]],roof)
    polygon(ctx,[[-w*1.05,-h],[0,-h+d*.61],[w*1.05,-h],[0,-h+d*.61+5],[-w*1.05,-h+5]],lighten(roof,.79))
    polygon(ctx,[[-w*1.05,-h],[-w*.38,-h-d-12],[w*.62,-h-9],[0,-h+d*.61]],lighten(roof,1.13))
  } else {
    polygon(ctx,[[-w,-h],[0,-h-d*.66],[w,-h],[0,-h+d*.53]],roof)
    polygon(ctx,[[0,-h+d*.53],[w,-h],[w,-h+5],[0,-h+d*.53+5]],lighten(roof,.78))
    ctx.fillStyle=lighten(roof,1.24);ctx.fillRect(-w*.26,-h-d*.46,w*.45,6)
  }
  polygon(ctx,[[-w*.30,-22],[-w*.09,-19],[-w*.09,8],[-w*.30,4]],'#68938a')
  for(const a of [-.70,.20,.53]) {
    const b=a*w, edge=a<0?(-w*.1-b*.18):(-b*.26)
    polygon(ctx,[[b,-25+edge],[b+12,-23+edge],[b+12,-10+edge],[b,-12+edge]],a<0?'#99b7a0':'#718f85')
  }
  if(patio) {
    for(const a of [-25,5,28]) {
      oval(ctx,a,20+(a%2),8,4,'#a47955')
      oval(ctx,a,15+(a%2),8,5,'#fff0c8')
    }
  }
  oval(ctx,-w*.46,-h-4,13,9,'#fff1cc')
  ctx.translate(-w*.46,-h-4)
  foodMark(ctx,venue.menu,index)
  ctx.restore()
}

function terrain(ctx:CanvasRenderingContext2D,width:number,height:number,world:number,points:Point[],overview:boolean) {
  const rng=random(115+world)
  for(let i=0;i<65;i++) {
    const x=rng()*width,y=rng()*height,len=9+rng()*24
    ctx.strokeStyle=i%4===0?'#f4f3d899':'#e7ebd34d';ctx.lineWidth=1.5
    ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+len*.5,y-3,x+len,y);ctx.stroke()
  }
  if(!overview) {
    const theme=themeFor(world)
    if(world===4 || world===6) {
      points.forEach((point,i)=>island(ctx,point.x,point.y+2,width*.125,height*.115,theme,world*13+i))
    } else island(ctx,width*.50,height*.45,width*.48,height*.40,theme,77+world)
  }
}

export function paintMap(ctx:CanvasRenderingContext2D,geometry:ReturnType<typeof mapGeometry>,world:number|null,venues:readonly MapVenue[],complete:ReadonlySet<string>,worlds:readonly number[]) {
  const {width,height,points}=geometry
  const ocean=ctx.createLinearGradient(0,0,width,height)
  ocean.addColorStop(0,'#a8ddd0'); ocean.addColorStop(1,'#56aeb0')
  ctx.fillStyle=ocean;ctx.fillRect(0,0,width,height)
  terrain(ctx,width,height,world ?? 0,points,world===null)
  if(world===null) {
    route(ctx,points,'#ebeed366',30)
    route(ctx,points,'#f9edca',3,[4,13])
    points.forEach((p,i)=>{
      const id=worlds[i],theme=themeFor(id),r=width/(width===720?5.0:7.25)
      island(ctx,p.x,p.y+5,r,r*.49,theme,30+i)
      if(id===1 || id===4) {dock(ctx,p.x+r*.49,p.y+r*.32,r*.35); boat(ctx,p.x+r*.71,p.y+r*.73,r*.12)}
      if(id===3) {mountain(ctx,p.x-r*.49,p.y-22,r*.31); mountain(ctx,p.x+r*.26,p.y-23,r*.32)}
      tree(ctx,p.x-r*.67,p.y+6,r*.16,id)
      tree(ctx,p.x+r*.65,p.y-4,r*.15,id)
      const group=venues.filter(venue=>venue.world===id)
      if(group[2]) paintBuilding(ctx,p.x-r*.3,p.y+10,r/172,group[2],id+2)
      if(group[0]) paintBuilding(ctx,p.x+r*.20,p.y+17,r/144,group[0],id+4)
    })
    return
  }
  const regionalRandom=random(501+world)
  for(let i=0;i<42;i++) {
    const x=width*(.12+regionalRandom()*.76),y=height*(.18+regionalRandom()*.57)
    if((world===4 || world===6) || points.some(point=>Math.hypot(point.x-x,point.y-y)<79)) continue
    if(world===3 && i%5===0) mountain(ctx,x,y,18+regionalRandom()*18)
    else if(world===2 || world===5) oval(ctx,x,y,11+regionalRandom()*19,6,'#e5d3b39e')
    else if(i%3===0) tree(ctx,x,y,7+regionalRandom()*6,world)
    else oval(ctx,x,y,13+regionalRandom()*20,4,'#e4e6ac66')
  }
  route(ctx,points,'#8e76565c',21)
  route(ctx,points,world===4 || world===6?'#cf9b6b':'#f3d8a1',16)
  for(let i=1;i<points.length;i++) {
    if(complete.has(venues[i-1].id)) route(ctx,points.slice(i-1,i+1),'#509e80',5)
  }
  route(ctx,points,'#fff5cd',2,[4,10])
  const rng=random(290+world)
  points.forEach((p,i)=>{
    const side=i%2?1:-1
    const s=width===720?.83:1
    tree(ctx,p.x+side*64*s,p.y-34*s,12*s,world)
    tree(ctx,p.x+side*82*s,p.y-25*s,9*s,world)
    if(world===3) mountain(ctx,p.x-side*53*s,p.y-42*s,24*s)
    if(world===4 || world===6) boat(ctx,p.x+side*72*s,p.y+37*s,15*s)
    if(world===1 && i%2===0) dock(ctx,p.x-side*55*s,p.y+24*s,27*s)
    if(world===2 || world===5) paintBuilding(ctx,p.x-side*75*s,p.y-36*s,.37*s,venues[i],i+4)
    oval(ctx,p.x+side*42*s,p.y+14*s,4+rng()*4,3,'#f4edbd')
  })
  points.forEach((p,i)=>paintBuilding(ctx,p.x,p.y,width===720?.88:1,venues[i],i+(world-1)*7))
  ctx.fillStyle='#f8efd17b'
  ctx.font='700 18px system-ui'
  ctx.textAlign='right'
  ctx.fillText('✦  FOOD EMPIRE',width-30,height-26)
}
