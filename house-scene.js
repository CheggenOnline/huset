import {decodePlan} from './house-model.js?v=20';
import {areaGrid,fillArea} from './room-areas.js?v=19';


// Trace the long runs of ink on each axis. Short strokes, furniture and
// lettering stay in the floor texture instead of becoming full-height walls.
function wallMesh(plan,ink,minRun=.075){
  const {w,h}=plan,mask=new Uint8Array(ink.length);
  const unit=Math.max(w,h),minLength=Math.max(7,Math.round(unit*minRun));
  const thick=Math.max(1,Math.ceil(unit*.0065));
  function scan(rows,cols,step,stride){
    for(let r=0;r<rows;r++){
      for(let c=0;c<cols;){
        const start=c;
        while(c<cols&&ink[r*stride+c*step])c++;
        if(c-start>=minLength){
          const mid=r*stride+Math.floor((start+c)/2)*step;
          let a=r,b=r;
          while(a>0&&ink[mid+(a-1-r)*stride])a--;
          while(b<rows-1&&ink[mid+(b+1-r)*stride])b++;
          if(b-a+1>=thick||c-start>unit*.22){
            const radius=b-a+1<thick?Math.ceil(thick/2):0;
            for(let y=Math.max(0,r-radius);y<=Math.min(rows-1,r+radius);y++)
              for(let x=start;x<c;x++)mask[y*stride+x*step]=1;
          }
        }
        c++;
      }
    }
  }
  scan(h,w,1,w);scan(w,h,w,1);
  // Compress collinear boundary edges into vertical quadrilaterals.
  const edges=[[],[],[],[]];
  function outline(rows,cols,across,stride,normal,side){
    for(let r=0;r<rows;r++){
      const outer=r+normal<0||r+normal>=rows;
      for(let c=0;c<cols;){
        const start=c;
        while(c<cols){
          const i=r*stride+c*across;
          if(!mask[i]||(!outer&&mask[i+normal*stride]))break;
          c++;
        }
        const p=r+(normal>0?1:0);
        if(c>start)edges[side].push(across===1?[start,p,c,p]:[p,start,p,c]);
        c++;
      }
    }
  }
  outline(h,w,1,w,-1,0);outline(w,h,w,1,1,1);
  outline(h,w,1,w,1,2);outline(w,h,w,1,-1,3);
  return {mask,edges};
}

// A short wall beside a doorway can complete a corner. Include those
// segments for snapping without changing the light fields or the 3D mesh.
export function editingWalls(plan){
  const {w,h}=plan;
  return {w,h,edges:wallMesh(plan,decodePlan(plan),.035).edges};
}

const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const mix=(a,b,t)=>a+(b-a)*t;
function surface(w,h){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  return canvas.getContext('2d');
}

// Walk outwards from all markers simultaneously. A wall blocks propagation,
// while an opening can connect the two halves of an L-shaped space. Work on a
// small grid, independent of screen size and the device's pixel ratio.
function partition(w,h,mask,rooms){
  const {cols,rows}=areaGrid({w,h});
  const zone=new Int16Array(cols*rows).fill(-1),queue=new Uint32Array(zone.length);
  const cell=(x,y)=>clamp(Math.floor(x*cols/w),0,cols-1)+cols*clamp(Math.floor(y*rows/h),0,rows-1);
  for(let i=0;i<mask.length;i++)if(mask[i])zone[cell(i%w,Math.floor(i/w))]=-2;
  // Explicit boundaries take precedence over detected walls and furniture.
  // Only unassigned cells can be reached by the automatic flood fill.
  rooms.forEach(({area},i)=>{
    if(area)fillArea(area,cols,rows,k=>{zone[k]=i});
  });
  let tail=0;
  rooms.forEach(({x,y,area},id)=>{
    if(area)return;
    const p=cell(x*w,y*h);
    for(let r=0;r<=9;r++){
      for(let v=-r;v<=r;v++)for(let u=-r;u<=r;u++){
        if(Math.abs(u)+Math.abs(v)!==r||p%cols+u<0||p%cols+u>=cols)continue;
        const q=p+v*cols+u;
        if(zone[q]===-1){queue[tail++]=q;zone[q]=id;return}
      }
    }
  });
  for(let i=0;i<tail;i++){
    const p=queue[i],x=p%cols;
    if(x&&zone[p-1]===-1){zone[p-1]=zone[p];queue[tail++]=p-1}
    if(x<cols-1&&zone[p+1]===-1){zone[p+1]=zone[p];queue[tail++]=p+1}
    if(zone[p-cols]===-1){zone[p-cols]=zone[p];queue[tail++]=p-cols}
    if(zone[p+cols]===-1){zone[p+cols]=zone[p];queue[tail++]=p+cols}
  }
  return {zone,cols,rows,at:(x,y)=>x<0||x>=w||y<0||y>=h?-1:zone[cell(x,y)]};
}

export function createScene(floor){
  const {plan,rooms}=floor,{w,h}=plan,ink=decodePlan(plan);
  const {mask,edges}=wallMesh(plan,ink);
  let left=w,top=h,right=0,bottom=0;
  const lines=surface(w,h),pixels=lines.createImageData(w,h);
  for(let i=0;i<ink.length;i++)if(ink[i]){
    const x=i%w,y=Math.floor(i/w);
    left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x+1);bottom=Math.max(bottom,y+1);
    pixels.data.set(mask[i]?[196,216,235,255]:[150,176,202,158],i*4);
  }
  lines.putImageData(pixels,0,0);
  // The drawing and anchors share original pixel coordinates. Cropping never
  // moves a saved marker or rewrites the source plan.
  for(const room of rooms){
    left=Math.min(left,room.x*w);top=Math.min(top,room.y*h);
    right=Math.max(right,room.x*w);bottom=Math.max(bottom,room.y*h);
    for(const [x,y] of room.area||[]){
      left=Math.min(left,x*w);top=Math.min(top,y*h);
      right=Math.max(right,x*w);bottom=Math.max(bottom,y*h);
    }
  }
  if(right-left<w*.18||bottom-top<h*.18){left=0;top=0;right=w;bottom=h}
  const bounds={left,top,right,bottom,width:right-left,height:bottom-top};
  const roof=surface(w,h);
  for(let i=0;i<ink.length;i++)if(!mask[i])pixels.data[4*i+3]=0;
  roof.putImageData(pixels,0,0);
  const areas=partition(w,h,mask,rooms);
  return {w,h,bounds,edges,areas,lines:lines.canvas,roof:roof.canvas};
}

// Lighting is computed only when a lamp or metric changes, not on every
// animation frame. Its area is constrained by the same walls as hit testing.
export function prepareTexture(model,rooms,stats,metric='lights'){
  const {zone,cols,rows}=model.areas;
  const glow=metric==='lights'?stats.map(({lights})=>lights.total?lights.on/lights.total:0):null;
  const key=metric+':'+(glow??stats.map(s=>s[metric]+':'+s.unit)).join(',');
  if(model.key===key)return;
  const ctx=surface(cols,rows),image=ctx.createImageData(cols,rows),data=image.data;
  const colors=stats.map(s=>{
    if(glow)return [38,57,78];
    let v=s[metric];
    if(v==null)return [38,57,78];
    if(metric==='temp'&&s.unit==='°F')v=(v-32)*5/9;
    const t=clamp(metric==='temp'?(v-17)/8:(v-30)/40,0,1);
    return metric==='temp'?[43+130*t,88+14*t,143-88*t]:[56-26*t,69+51*t,85+79*t];
  });
  for(let i=0;i<zone.length;i++){
    const n=zone[i],r=rooms[n],strength=glow?.[n];
    let [red,green,blue]=colors[n]||[36,53,72];
    if(r&&strength){
      const dx=(i%cols-r.x*cols),dy=Math.floor(i/cols)-r.y*rows;
      const d=(dx*dx+dy*dy)/Math.max(rows,cols)**2;
      const beam=Math.exp(-d*32);
      // Blend both the warm room tint and the hotspot, preserving the
      // original colours at zero and full light.
      red=mix(red,Math.min(255,154+110*beam),strength);
      green=mix(green,99+102*beam,strength);
      blue=mix(blue,44+64*beam,strength);
    }
    const k=i*4;
    data[k]=red;data[k+1]=green;data[k+2]=blue;data[k+3]=255;
  }
  ctx.putImageData(image,0,0);
  model.texture=ctx.canvas;model.key=key;
}

const baseColors=['#2d425d','#263a51','#425975','#324b67'];
const wallColors=['#68829c','#4b647f','#819bb3','#5b7794'];
const front=[[0,1],[1,2],[3,2],[0,3]];
function renderLevel(ctx,item,shape,pose,space){
  const {model:m,rooms}=item,{bounds:cut}=m;
  const {sc,ox,oy}=pose,{co,si,cs,sn}=shape;
  const a=co*sc,b=si*cs*sc,d=co*cs*sc,e=-si*sc,z=sn*sc;
  const x0=ox-a*(cut.left+cut.right)/2-e*(cut.top+cut.bottom)/2;
  const y0=oy-b*(cut.left+cut.right)/2-d*(cut.top+cut.bottom)/2;
  const point=(x,y,h=0)=>[x0+a*x+e*y,y0+b*x+d*y-z*h];
  const {left:l,top:t,right:r,bottom:k}=cut;
  const corners=[[l,t],[r,t],[r,k],[l,k]];
  const wall=shape.wall,slab=shape.slab,side=[-co,si,co,-si];
  function faces(edges,bottom,top,colors){
    for(let i=0;i<4;i++){
      if(side[i]<.0001)continue;
      ctx.beginPath();
      for(const [x1,y1,x2,y2] of edges[i]){
        const [u,v]=point(x1,y1,bottom),[x,y]=point(x2,y2,bottom),rise=(top-bottom)*z;
        ctx.moveTo(u,v);ctx.lineTo(x,y);ctx.lineTo(x,y-rise);ctx.lineTo(u,v-rise);ctx.closePath();
      }
      ctx.fillStyle=colors[i];ctx.fill();
    }
  }
  const texture=(img,v=0)=>{
    ctx.save();
    ctx.transform(a,b,e,d,x0,y0-z*v);
    ctx.beginPath();ctx.rect(l,t,r-l,k-t);ctx.clip();
    ctx.drawImage(img,0,0,m.w,m.h);
    ctx.restore();
  };
  if(space){
    const edges=front.map(([i,j])=>[[...corners[i],...corners[j]]]);
    ctx.save();ctx.beginPath();
    for(const [x,y] of corners)ctx.lineTo(...point(x,y,-slab));
    ctx.closePath();ctx.shadowBlur=18;ctx.shadowColor='#020712ca';ctx.shadowOffsetY=8;ctx.fillStyle='#172234';ctx.fill();ctx.restore();
    faces(edges,-slab,0,baseColors);
    faces(edges,-slab*.18,0,wallColors);
  }
  texture(m.texture);
  if(space){
    ctx.save();ctx.globalAlpha*=.61;texture(m.lines);ctx.restore();
    faces(m.edges,0,wall,wallColors);
    texture(m.roof,wall);
  }else texture(m.lines);
  // Map labels can move independently of the light source and 3D room pin.
  const anchors=rooms.map(({x,y,label})=>!space&&label?
    point(clamp(label[0]*m.w,l,r),clamp(label[1]*m.h,t,k)):point(x*m.w,y*m.h));
  const hit=(x,y)=>{
    const det=a*d-b*e;
    const u=((x-x0)*d-(y-y0)*e)/det,v=((y-y0)*a-(x-x0)*b)/det;
    if(u<l||v<t||u>=r||v>=k)return -1;
    return m.areas.at(u,v);
  };
  return {anchors,hit};
}

function geometry(model,yaw,tilt){
  const {width:w,height:h}=model.bounds;
  const co=Math.cos(yaw),si=Math.sin(yaw),cs=Math.cos(tilt),sn=Math.sin(tilt);
  const wall=Math.max(w,h)*.054,slab=wall*.38;
  const width=Math.abs(co)*w+Math.abs(si)*h;
  const height=(Math.abs(si)*w+Math.abs(co)*h)*cs+(wall+slab)*sn;
  return {co,si,cs,sn,wall,slab,width,height};
}
export function canvasContext(canvas,width,height){
  const ratio=Math.min(2.5,window.devicePixelRatio||1,4096/Math.max(width,height));
  const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const ctx=canvas.getContext('2d');
  ctx.setTransform(w/width,0,0,h/height,0,0);ctx.clearRect(0,0,width,height);
  return ctx;
}

export function drawMini(canvas,item){
  const {width,height}=canvas.getBoundingClientRect();
  if(!width||!height)return;
  const shape=geometry(item.model,0,0);
  renderLevel(canvasContext(canvas,width,height),item,shape,
    {sc:Math.min(width/shape.width,height/shape.height),ox:width/2,oy:height/2},false);
}

// Orthographic camera shared by stacked 3D, the animated flight and 2D.
// Layers spread enough to show all rooms, even when rotating the building.
export function paint(canvas,items,state,width,height,flight){
  const ctx=canvasContext(canvas,width,flight?.bufferHeight||height);
  const space=state.mode==='3d',n=items.length;
  const u=flight?.progress||0;
  const yaw=space?Math.atan2(Math.sin(state.yaw),Math.cos(state.yaw))*(1-u):0;
  const tilt=space?state.tilt*(1-u):0;
  const step=height/n,pad=space?10:2;
  const camera=state.camera,projected=[];
  // At rest all levels share the same physical width. A selected floor
  // interpolates from its exact live projection, including any pinch or pan.
  const shapes=items.map(i=>geometry(i.model,space?state.yaw:0,space?state.tilt:0));
  const unit= Math.min(...shapes.map((s,j)=>Math.min((width-2*pad)/s.width,(step-(space?18:4))/s.height)*items[j].model.bounds.width));
  const sceneW=Math.max(...shapes.map((s,i)=>s.width*unit/items[i].model.bounds.width));
  const sceneH=(n-1)*step+Math.max(...shapes.map((s,i)=>s.height*unit/items[i].model.bounds.width));
  const maxX=Math.max(0,(sceneW*camera.zoom-width)/2+16);
  const maxY=Math.max(0,(sceneH*camera.zoom-height)/2+16);
  if(!flight){
    camera.x=camera.zoom===1?0:clamp(camera.x,-maxX,maxX);
    camera.y=camera.zoom===1?0:clamp(camera.y,-maxY,maxY);
  }
  for(let j=0;j<n;j++){
    const item=items[j],{model}=item;
    const sc=unit*camera.zoom/model.bounds.width;
    const shape=shapes[j];
    const ox=width/2+camera.x;
    const oy=height/2+camera.y+((j+.5-n/2)*step+(shape.wall-shape.slab)*shape.sn*unit/model.bounds.width/2)*camera.zoom;
    projected.push({item,sc,ox,oy,shape,slot:height/2+camera.y+(j-n/2)*step*camera.zoom,span:step*camera.zoom});
  }
  if(space&&n>1&&!flight){
    ctx.save();ctx.strokeStyle='#93c9fa42';ctx.lineWidth=1;ctx.setLineDash([3,5]);
    for(const sign of [-1,1]){
      const x=projected[0].ox+sign*sceneW*camera.zoom*.48;
      ctx.beginPath();ctx.moveTo(x,projected[0].oy);ctx.lineTo(x,projected[n-1].oy);ctx.stroke();
    }
    ctx.restore();
  }
  const result=[];
  for(const level of projected){
    const {item}=level;
    if(flight){
      if(item.index===flight.floor){
        const f=flight.source;
        level.sc=mix(f.sc,Math.min((flight.toW-4)/item.model.bounds.width,(flight.toH-4)/item.model.bounds.height),u);
        level.ox=mix(f.ox,width/2,u);level.oy=mix(f.oy,flight.toH/2,u);
        level.shape=geometry(item.model,yaw,tilt);
      }else{
        if(u>.45)continue;
        level.oy+=Math.sign(level.oy-flight.source.oy)*u*height*.9;
      }
    }
    if(level.oy+level.sc*level.shape.height/2<0||level.oy-level.sc*level.shape.height/2>height)continue;
    ctx.save();
    if(flight&&item.index!==flight.floor)ctx.globalAlpha=Math.max(0,1-u/.45);
    result.push({...level,...renderLevel(ctx,item,level.shape,level,space&&u<1)});
    ctx.restore();
  }
  return result;
}
