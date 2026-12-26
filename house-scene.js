import {decodePlan} from './house-model.js?v=11';
import {planImage} from './plan.js?v=11';

// Trace the long runs of ink on each axis. Short strokes, furniture and
// lettering stay in the floor texture instead of becoming full-height walls.
function wallMesh(plan){
  const {w,h}=plan,ink=decodePlan(plan),mask=new Uint8Array(ink.length);
  const unit=Math.max(w,h),minLength=Math.max(7,Math.round(unit*.075));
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
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const g=canvas.getContext('2d');
  const top=g.createImageData(w,h);
  for(let i=0;i<mask.length;i++)if(mask[i])top.data.set([253,252,244,255],i*4);
  g.putImageData(top,0,0);
  const shade=document.createElement('canvas');shade.width=w;shade.height=h;
  const s=shade.getContext('2d');s.drawImage(canvas,0,0);
  s.globalCompositeOperation='source-in';s.fillStyle='#273249';s.fillRect(0,0,w,h);
  return {edges,roof:canvas,shade,mask};
}

export function createScene(plan){
  const {w,h}=plan,base=planImage(plan,'floor'),mesh=wallMesh(plan),unit=Math.max(w,h);
  const floor=document.createElement('canvas');
  floor.width=w;floor.height=h;
  const ctx=floor.getContext('2d');
  const tone=ctx.createLinearGradient(0,0,w,h);
  tone.addColorStop(0,'#f2efdf');tone.addColorStop(.5,'#dacdbb');tone.addColorStop(1,'#c0ada0');
  ctx.fillStyle=tone;ctx.fillRect(0,0,w,h);
  const step=Math.max(3,unit*.016);
  for(let row=0;row*step<h;row++){
    ctx.fillStyle=row%3===1?'#8259310b':'#fffbeb0e';ctx.fillRect(0,row*step,w,step);
    ctx.fillStyle='#7e60421c';ctx.fillRect(0,row*step,w,1);
    for(let x=((row*3)%7)*step;x<w;x+=step*9)ctx.fillRect(x,row*step,1,step);
  }
  ctx.drawImage(base,0,0);
  // Directional soft contact shadows at wall bases.
  for(let i=1;i<=13;i++){
    ctx.globalAlpha=.071-i*.003;
    ctx.drawImage(mesh.shade,i*unit*.0019,i*unit*.0013);
  }
  ctx.globalAlpha=1;
  const paper=planImage(plan);
  return {w,h,floor,paper,...mesh};
}

// Orthographic camera. The same projection places world-space wall corners,
// shadows and sensor anchors, so pins stay on the plan during rotation.
export function paint(canvas,model,state,rooms,width,height){
  const ctx=canvas.getContext('2d'),dpr=Math.min(2.5,devicePixelRatio||1);
  const W=Math.round(width*dpr),H=Math.round(height*dpr);
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
  const {w,h}=model;
  const yaw=state.flat?0:state.yaw,tilt=state.flat?0:state.tilt;
  const c=Math.cos(yaw),s=Math.sin(yaw),cosT=Math.cos(tilt),sinT=Math.sin(tilt);
  const bw=w*Math.abs(c)+h*Math.abs(s),bh=(w*Math.abs(s)+h*Math.abs(c))*cosT;
  const unit=Math.max(w,h),wall=unit*.075,slab=unit*.027;
  const {insetX,insetY}=state.frame;
  const viewW=width-2*insetX,viewH=height-2*insetY;
  ctx.save();ctx.beginPath();ctx.rect(insetX,insetY,viewW,viewH);ctx.clip();
  const zoom=state.camera?.zoom||1;
  const scale=zoom*Math.min((viewW-20)/bw,(viewH-20)/(bh+(wall+slab)*sinT));
  const a=c*scale,b=s*cosT*scale,d=c*cosT*scale,e=-s*scale,z=sinT*scale;
  let ox=width/2-(w*a+h*e)/2,oy=height/2-(w*b+h*d)/2+(wall-slab)*z*.5;
  if(zoom>1){
    const cam=state.camera,room=rooms[state.room];
    if(cam.x==null){
      cam.x=room?-(a*(room.x-.5)*w+e*(room.y-.5)*h):0;
      cam.y=room?-(b*(room.x-.5)*w+d*(room.y-.5)*h):0;
    }
    const dx=Math.max(0,(bw*scale-viewW)/2+18),dy=Math.max(0,((bh+(wall+slab)*sinT)*scale-viewH)/2+18);
    ox+=cam.x=Math.min(dx,Math.max(-dx,cam.x));
    oy+=cam.y=Math.min(dy,Math.max(-dy,cam.y));
  }
  const point=(x,y,v=0)=>[ox+a*x+e*y,oy+b*x+d*y-z*v];
  const texture=(img,v=0)=>{
    ctx.save();ctx.transform(a,b,e,d,ox,oy-z*v);ctx.drawImage(img,0,0);ctx.restore();
  };
  const anchors=rooms.map(r=>point(r.x*w,r.y*h,0));
  const sides=[-c,s,c,-s];
  function faces(edges,bottom,top,colors){
    for(let i=0;i<4;i++){
      if(sides[i]<.001)continue;
      ctx.beginPath();
      for(const [x1,y1,x2,y2] of edges[i]){
        const [u,v]=point(x1,y1,bottom),[x,y]=point(x2,y2,bottom),rise=(top-bottom)*z;
        ctx.moveTo(u,v);ctx.lineTo(x,y);ctx.lineTo(x,y-rise);ctx.lineTo(u,v-rise);ctx.closePath();
      }
      ctx.fillStyle=colors[i];ctx.fill();
    }
  }
  const corners=[point(0,0,-slab),point(w,0,-slab),point(w,h,-slab),point(0,h,-slab)];
  ctx.save();ctx.beginPath();
  for(const [x,y] of corners)ctx.lineTo(x,y);
  ctx.closePath();ctx.shadowBlur=18*dpr;ctx.shadowColor='#010715ad';ctx.shadowOffsetY=9*dpr;ctx.fillStyle='#172234';ctx.fill();ctx.restore();
  if(!state.flat){
    const plinth=[[[0,0,w,0]],[[w,0,w,h]],[[0,h,w,h]],[[0,0,0,h]]];
    faces(plinth,-slab,0,['#76899e','#495d74','#94a7b7','#667f97']);
    faces(plinth,-slab*.25,0,['#bcbbbc','#969da8','#e2d8c7','#aea89d']);
  }
  texture(state.flat?model.paper:model.floor);
  const active=rooms[state.room];
  if(active){
    ctx.save();ctx.transform(a,b,e,d,ox,oy);ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
    const x=active.x*w,y=active.y*h;
    const glow=ctx.createRadialGradient(x,y,0,x,y,unit*.21);
    glow.addColorStop(0,'#ffba4cc7');glow.addColorStop(1,'#ffbb4500');
    ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);ctx.restore();
  }
  if(!state.flat){
    faces(model.edges,0,wall,['#9099a4','#6f8195','#dad2c8','#b0bbc1']);
    texture(model.roof,wall);
  }
  ctx.restore();
  // Invert the floor projection for taps inside a room. A detected wall
  // between a tap and a marker prevents selecting a room on the other side.
  function roomAt(px,py,visible){
    if(px<insetX||py<insetY||px>width-insetX||py>height-insetY)return -1;
    const det=a*d-b*e;
    const x=((px-ox)*d-(py-oy)*e)/det,y=((py-oy)*a-(px-ox)*b)/det;
    if(x<0||x>=w||y<0||y>=h)return -1;
    let best=-1,limit=unit*.32;
    for(const i of visible){
      const dx=rooms[i].x*w-x,dy=rooms[i].y*h-y,dist=Math.hypot(dx,dy);
      if(dist>=limit)continue;
      const steps=Math.ceil(dist);
      let blocked=false;
      for(let t=2;t<steps-2;t++){
        if(model.mask[Math.floor(y+dy*t/steps)*w+Math.floor(x+dx*t/steps)]){blocked=true;break}
      }
      if(!blocked){best=i;limit=dist}
    }
    return best;
  }
  return {anchors,roomAt};
}
