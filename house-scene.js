import {decodePlan} from './house-model.js?v=24';
import {areaGrid,fillArea} from './room-areas.js?v=19';
import {lightPlan,paintGlow} from './room-glow.js?v=22';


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
  for(let i=0;i<ink.length;i++)if(ink[i]){
    const x=i%w,y=Math.floor(i/w);
    left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x+1);bottom=Math.max(bottom,y+1);
  }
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
  const model={w,h,bounds,edges,ink,mask,areas:partition(w,h,mask,rooms),
    lines:surface(w,h).canvas,roof:surface(w,h).canvas};
  paintWalls(model,[],null);
  return model;
}

// The wall mask includes both sides of a shared wall. Assign each face to
// its adjacent room, then propagate only through wall material, stopping
// halfway between opposite faces. This leaves the neighbour's side dark.
function assignWalls(model){
  const {w,h,mask,edges,areas}=model;
  const queue=new Uint32Array(mask.length);
  let tail=0;
  const reach=Math.max(3,Math.ceil(Math.max(w,h)*.016));
  for(const [side,runs] of edges.entries()){
    const dx=[0,1,0,-1][side],dy=[-1,0,1,0][side];
    for(const [x1,y1,x2,y2] of runs){
      const length=x2-x1+y2-y1;
      for(let i=0;i<length;i++){
        const x=x1+(dy?i:0)-(dx>0?1:0),y=y1+(dx?i:0)-(dy>0?1:0);
        const p=y*w+x;
        if(mask[p]!==1)continue;
        for(let d=0;d<=reach;d++){
          const u=x+dx*d,v=y+dy*d;
          // A narrow gap or a second line (window, cupboard) can separate
          // the face from the first assigned cell. Stop at the first room.
          if(u<0||u>=w||v<0||v>=h)break;
          const room=areas.at(u,v);
          if(room<0)continue;
          // 0 is open space, 1 is an unassigned wall, 2+ are room indices.
          mask[p]=room+2;queue[tail++]=p;break;
        }
      }
    }
  }
  function visit(i,room){
    if(mask[i]===1){mask[i]=room;queue[tail++]=i}
  }
  let head=0;
  for(let depth=0;depth<reach*2&&head<tail;depth++){
    const end=tail;
    while(head<end){
      const p=queue[head++],x=p%w,room=mask[p];
      if(x)visit(p-1,room);
      if(x+1<w)visit(p+1,room);
      visit(p-w,room);visit(p+w,room);
    }
  }
  model.assigned=true;
}

// Split long 3D faces where room ownership changes. The geometry is reused
// during camera moves, including the transition from 3D to the map.
function litFaces({edges,w,mask},active){
  return edges.map((runs,side)=>{
    const parts=[],horizontal=side%2===0;
    for(const [x,y,right,bottom] of runs){
      const start=(y-(side===2?1:0))*w+x-(side===1?1:0);
      const length=right-x+bottom-y;
      let from=-1;
      for(let i=0;i<=length;i++){
        if(i<length&&active[mask[start+i*(horizontal?1:w)]-2]){
          if(from<0)from=i;
        }else if(from>=0){
          parts.push(horizontal?[x+from,y,x+i,y]:[x,y+from,x,y+i]);
          from=-1;
        }
      }
    }
    return parts;
  });
}

const wallPaint={
  normal:{top:[196,216,235],sides:['#68829c','#4b647f','#819bb3','#5b7794']},
  black:{top:[5,9,14],sides:['#101820','#080e16','#141d28','#0c131c']},
  green:{top:[56,244,152],sides:['#21a96c','#168855','#2ec87a','#1c9d63']},
  red:{top:[255,63,71],sides:['#d82538','#a91e31','#ed3040','#bb2334']}
};
function paintWalls(model,stats,layer){
  const active=stats.map(s=>s.activity);
  const key=layer?layer+active.map(Number).join(''):'normal';
  if(model.wallKey===key)return;
  const {w,h,ink,mask}=model,base=layer?wallPaint.black:wallPaint.normal;
  const highlight=layer&&active.some(Boolean)?wallPaint[layer]:null;
  if(highlight&&!model.assigned)assignWalls(model);
  const lines=model.lines.getContext('2d'),roof=model.roof.getContext('2d');
  const pixels=lines.createImageData(w,h),data=pixels.data;
  for(let i=0;i<ink.length;i++)if(ink[i]){
    const wall=mask[i];
    const color=highlight&&active[wall-2]?highlight:base;
    const k=4*i;
    data[k]=wall?color.top[0]:150;data[k+1]=wall?color.top[1]:176;
    data[k+2]=wall?color.top[2]:202;data[k+3]=wall?255:158;
  }
  lines.putImageData(pixels,0,0);
  for(let i=0;i<mask.length;i++)if(!mask[i])data[4*i+3]=0;
  roof.putImageData(pixels,0,0);
  model.wallSides=base.sides;
  model.highlight=highlight?{edges:litFaces(model,active),colors:highlight.sides,color:'rgb('+highlight.top.join(',')+')'}:null;
  model.wallKey=key;
}

// Activity changes only wall colour. Fire replaces the lamp glow solely
// inside the room identified by the same partition as floor hit testing.
export function prepareTexture(model,rooms,stats,layer=null){
  paintWalls(model,stats,layer);
  const {zone,cols,rows}=model.areas;
  const glow=lightPlan(model,rooms,stats);
  const fires=stats.map(s=>!!(layer&&s.fire));
  const key=JSON.stringify([glow,fires]);
  if(model.key===key)return;
  const ctx=surface(cols,rows),image=ctx.createImageData(cols,rows),data=image.data;
  paintGlow(model.areas,glow,data);
  if(fires.some(Boolean)){
    for(let i=0;i<zone.length;i++)if(fires[zone[i]]){
      const k=i*4;
      data[k]=220;data[k+1]=36;data[k+2]=47;
    }
  }
  ctx.putImageData(image,0,0);
  model.texture=ctx.canvas;model.key=key;
}

const baseColors=['#2d425d','#263a51','#425975','#324b67'];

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
    faces(edges,-slab*.18,0,wallPaint.normal.sides);
  }
  texture(m.texture);
  // A manually outlined open area can have no detected walls, or only
  // diagonal ones. Keep its activity visible along the inside of the line.
  if(m.highlight){
    ctx.save();
    ctx.transform(a,b,e,d,x0,y0);
    ctx.strokeStyle=m.highlight.color;
    ctx.lineJoin='round';ctx.lineWidth=Math.max(2,3/sc);
    rooms.forEach(({area},i)=>{
      if(!area||!item.stats[i].activity)return;
      ctx.save();ctx.beginPath();
      for(const [x,y] of area)ctx.lineTo(x*m.w,y*m.h);
      ctx.closePath();ctx.clip();ctx.stroke();ctx.restore();
    });
    ctx.restore();
  }
  if(space){
    ctx.save();ctx.globalAlpha*=.61;texture(m.lines);ctx.restore();
    faces(m.edges,0,wall,m.wallSides);
    if(m.highlight)faces(m.highlight.edges,0,wall,m.highlight.colors);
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
