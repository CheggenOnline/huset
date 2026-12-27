// Normalized coordinates keep a boundary aligned with its floor plan at any
// resolution. A ring is closed implicitly, without repeating its first vertex.
export const maxCorners=48;
const coordinate=x=>Number.isFinite(x)&&x>=0&&x<=1;
const orientation=([x,y],[u,v],[a,b])=>Math.sign(Math.round(((u-x)*(b-y)-(v-y)*(a-x))*1e10));
const between=(v,a,b)=>v>=Math.min(a,b)&&v<=Math.max(a,b);
function onSegment(a,b,p){
  return orientation(a,b,p)===0&&between(p[0],a[0],b[0])&&between(p[1],a[1],b[1]);
}
function crossing(a,b,c,d){
  return orientation(a,b,c)*orientation(a,b,d)<0&&orientation(c,d,a)*orientation(c,d,b)<0;
}
export function contains(area,{x,y},edge=true){
  let inside=false;
  for(let i=0,j=area.length-1;i<area.length;j=i++){
    const a=area[j],b=area[i];
    if(onSegment(a,b,[x,y]))return edge;
    if((a[1]>y)!==(b[1]>y)&&x<a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]))inside=!inside;
  }
  return inside;
}
export function shapeError(points){
  if(!Array.isArray(points)||points.length<3||points.length>maxCorners)return 'Bruk mellom 3 og '+maxCorners+' hjørner.';
  if(!points.every(p=>Array.isArray(p)&&p.length===2&&p.every(coordinate)))return 'Plasser alle hjørnene på tegningen.';
  let size=0;
  const n=points.length;
  for(let i=0;i<n;i++){
    const a=points[i],b=points[(i+1)%n];
    size+=a[0]*b[1]-b[0]*a[1];
    for(let j=0;j<n;j++){
      if(j===i||j===(i+1)%n)continue;
      if(onSegment(a,b,points[j])||crossing(a,b,points[j],points[(j+1)%n]))return 'Grensen krysser seg selv. Flytt et hjørne eller angre.';
    }
  }
  return Math.abs(size)<.00004?'Området er for lite. Flytt hjørnene lenger fra hverandre.':'';
}

// Scan the centres of grid cells with the same half-open convention for
// adjacent rooms, so a shared edge never creates gaps or double assignments.
export function fillArea(points,cols,rows,visit){
  for(let row=0;row<rows;row++){
    const y=(row+.5)/rows,ends=[];
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const a=points[j],b=points[i];
      if((a[1]>y)!==(b[1]>y)){
        const x=a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]);
        ends.push(Math.ceil(x*cols-.5));
      }
    }
    ends.sort((a,b)=>a-b);
    for(let i=0;i<ends.length;i+=2){
      for(let x=ends[i];x<ends[i+1];x++)visit(row*cols+x);
    }
  }
}
export function areaGrid({w,h}){
  const scale=Math.min(1,244/Math.max(w,h));
  return {cols:Math.ceil(w*scale),rows:Math.ceil(h*scale)};
}
export function boundaryError(floor,index,points){
  const error=shapeError(points);
  if(error)return error;
  const room=floor.rooms[index];
  if(!contains(points,room))return 'Tegn rundt markøren for '+room.name+'.';
  const {cols,rows}=areaGrid(floor.plan),marked=new Set();
  fillArea(points,cols,rows,k=>marked.add(k));
  if(!marked.size)return 'Området er for lite. Flytt hjørnene lenger fra hverandre.';
  for(const [i,other] of floor.rooms.entries()){
    if(i===index)continue;
    if(contains(points,other,false))return 'Markøren for '+other.name+' ligger innenfor grensen.';
    if(!other.area)continue;
    let overlaps=false;
    fillArea(other.area,cols,rows,k=>{if(marked.has(k))overlaps=true});
    if(overlaps)return 'Området overlapper med '+other.name+'. Juster grensen mellom rommene.';
  }
  return '';
}
