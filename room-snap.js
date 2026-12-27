// Work in plan coordinates, then measure distances in CSS pixels at the
// current zoom. Only the editor needs these transient targets.
export const unit=v=>Math.round(Math.max(0,Math.min(1,v))*10000)/10000;
export function snapTargets(model,rooms,index){
  const {w,h}=model,points=[],segments=[],corners=new Map();
  const min=Math.max(5,Math.max(w,h)*.026);
  function endpoint(x,y,axis){
    const key=y*(w+1)+x;
    let p=corners.get(key);
    if(!p){
      p={at:[unit(x/w),unit(y/h)],axis,kind:'Veggende'};
      points.push(p);corners.set(key,p);
    }else if(p.axis!==axis)p.kind='Hjørne';
    return p.at;
  }
  function segment(a,b,kind){
    segments.push({a,b,kind});
  }
  // The wall mesh already splits the sides at door openings, bends and
  // junctions. Ignore the short steps caused by rasterizing a drawing.
  for(const side of model.edges)for(const [x1,y1,x2,y2] of side){
    if(Math.hypot(x2-x1,y2-y1)<min)continue;
    const axis=x1===x2?'v':'h';
    segment(endpoint(x1,y1,axis),endpoint(x2,y2,axis),'Vegg');
  }
  rooms.forEach(({area},n)=>{
    if(n===index||!area)return;
    area.forEach((at,i)=>{
      points.push({at,kind:'Nabohjørne'});
      segment(at,area[(i+1)%area.length],'Romgrense');
    });
  });
  return {points,segments};
}

export function snapTo(targets,raw,rect,vertices,selected=-1,previous=null){
  const {width:w,height:h}=rect;
  const [x,y]=raw;
  let best=null,score=Infinity;
  function offer(at,kind,limit,bias,source){
    const dx=(at[0]-x)*w,dy=(at[1]-y)*h;
    const held=previous?.source===source&&previous.kind===kind;
    const distance=Math.hypot(dx,dy);
    if(distance>limit+(held?2:0))return;
    const cost=distance+bias-(held?2:0);
    if(cost>=score)return;
    // A magnet must never fold two vertices of the same room together.
    if(vertices.some(([u,v],i)=>i!==selected&&Math.hypot((u-at[0])*w,(v-at[1])*h)<3))return;
    score=cost;best={at,kind,source};
  }
  for(const p of targets.points){
    if(Math.abs(p.at[0]-x)*w>14||Math.abs(p.at[1]-y)*h>14)continue;
    const shared=p.kind==='Nabohjørne';
    offer(p.at,p.kind,shared?12:11,shared?-4:0,p);
  }
  for(const edge of targets.segments){
    const {a,b,kind}=edge;
    const dx=(b[0]-a[0])*w,dy=(b[1]-a[1])*h,length=dx*dx+dy*dy;
    if(length<1)continue;
    const t=((x-a[0])*w*dx+(y-a[1])*h*dy)/length;
    if(t<=0||t>=1)continue;
    const along=f=>[unit(a[0]+f*(b[0]-a[0])),unit(a[1]+f*(b[1]-a[1]))];
    if(length>=48*48&&Math.abs(t-.5)*Math.sqrt(length)<10)offer(along(.5),'Midtpunkt',7,2,edge);
    if(Math.abs((x-a[0])*w*dy-(y-a[1])*h*dx)<=8*Math.sqrt(length)){
      offer(along(t),kind,kind==='Vegg'?5:6,kind==='Vegg'?11:8,edge);
    }
  }
  return best;
}
