// All positions are relative to the original plan. Resolve saved IDs only
// against current lights in this room, never against a dashboard tile.
export function inRoom(model,index,[x,y]){
  return model.areas.at(x*model.w,y*model.h)===index;
}

export function power(light){
  if(!light?.on||light.available===false)return 0;
  const level=Number.isFinite(light.level)?light.level/100:light.dim;
  return Number.isFinite(level)?Math.max(0,Math.min(1,level)):1;
}

// Keep the texture key independent of names, captions and other sensor data.
// Every linked Homey light counts once in the ambient part. Its individual
// lamps contribute local light at the same dim level.
export function lightPlan(model,rooms,stats){
  return rooms.map((room,index)=>{
    const {on,total}=stats[index].lights;
    if(!on||!total)return null;
    const positions=new Map(room.lamps?.map(l=>[l.id,l.points]));
    const spots=[];
    let ambient=0,automatic=0,unplaced=0;
    for(const light of room.lights){
      const level=power(light);
      if(!level)continue;
      const points=positions.get(light.id)?.filter(p=>inRoom(model,index,p));
      if(points?.length){
        for(const [x,y] of points)spots.push([x,y,level]);
        ambient+=level*level;
      }else{
        // Fall back to the original room marker, including after a boundary
        // change that left this light without a valid point.
        automatic+=level;unplaced++;
      }
    }
    const centre=unplaced?[room.x,room.y,automatic/total,automatic/unplaced]:null;
    return {ambient:ambient/total,spots,centre};
  });
}

// The beam is a separable Gaussian. Cache its horizontal profile per lamp
// and draw only the nearby cells belonging to the source room.
function addBeam(field,zone,cols,rows,room,size,[x,y,level]){
  const cx=x*cols-.5,cy=y*rows-.5;
  const radius=Math.max(1.3,size*(.055+.445*level));
  const spread=1/(radius*radius),reach=radius*2.6;
  const left=Math.max(0,Math.ceil(cx-reach)),right=Math.min(cols-1,Math.floor(cx+reach));
  const top=Math.max(0,Math.ceil(cy-reach)),bottom=Math.min(rows-1,Math.floor(cy+reach));
  const column=new Float32Array(cols);
  const intensity=1.8*Math.pow(level,.78);
  for(let i=left;i<=right;i++)column[i]=intensity*Math.exp(-spread*(i-cx)**2);
  for(let j=top;j<=bottom;j++){
    const factor=Math.exp(-spread*(j-cy)**2);
    for(let i=left,k=j*cols+i;i<=right;i++,k++){
      if(zone[k]===room)field[k]+=column[i]*factor;
    }
  }
}

export function paintGlow({zone,cols,rows},plans,data){
  const size=new Uint32Array(plans.length);
  for(const n of zone)if(n>=0)size[n]++;
  const field=new Float32Array(zone.length);
  const scale=Math.max(cols,rows);
  plans.forEach((plan,n)=>{
    if(!plan)return;
    const span=Math.sqrt(size[n]);
    for(const spot of plan.spots)addBeam(field,zone,cols,rows,n,span,spot);
  });
  for(let i=0,k=0;i<zone.length;i++,k+=4){
    const n=zone[i],plan=plans[n];
    let r=n<0?36:38,g=n<0?53:57,b=n<0?72:78;
    if(plan?.centre){
      // Preserve the proportional room glow for lights without positions.
      const [x,y,strength,level]=plan.centre;
      const dx=i%cols-x*cols,dy=Math.floor(i/cols)-y*rows;
      const radius=scale*(.22+.78*level);
      const beam=Math.exp(-32*(dx*dx+dy*dy)/(radius*radius));
      r+=(Math.min(255,154+110*beam)-r)*strength;
      g+=(99+102*beam-g)*strength;
      b+=(44+64*beam-b)*strength;
    }
    if(plan?.spots.length){
      // Gentle saturation makes neighbouring pools merge continuously at
      // high power instead of clipping to a row of white dots.
      const t=1-Math.exp(-field[i]-.25*plan.ambient);
      r+=(255-r)*t*(1.6-.6*t);
      g+=(225-g)*t*(.65+.35*t);
      b+=(143-b)*t*t-108*t*(1-t);
    }
    data[k]=r;data[k+1]=g;data[k+2]=b;data[k+3]=255;
  }
}
