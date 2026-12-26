// Reserve space for labels before projecting the floor. The central rectangle
// remains available for the drawing, also when the camera is zoomed in.
export function labelFrame(width,height,count,aspect,large){
  const slots=[],step=large?49:45,gap=6,band=step+9;
  const columns=Math.max(1,Math.floor((width-2*gap)/(large&&width>500?94:68)));
  const rows=Math.max(1,Math.floor((height-2*gap)/step));
  const sideWidth=Math.max(64,Math.min(large?124:102,Math.floor(width*.235)));
  const across=count<=2*columns,along=count<=2*rows;
  const horizontal=Math.min((width-20)/aspect,height-2*band-16);
  const vertical=Math.min((width-2*sideWidth-26)/aspect,height-20);
  const sides=count>0&&(!across||along&&vertical>horizontal);
  const ends=count>0&&(!sides||!along||!across&&horizontal>vertical);
  const insetX=sides?sideWidth+10:0,insetY=ends?band:0;
  const innerHeight=height-2*insetY;
  const sideRows=Math.max(0,Math.floor((innerHeight-2*gap)/step));
  const use=sides&&ends?Infinity:Math.ceil(count/2);
  const h=step-gap;
  if(ends){
    const n=Math.min(columns,use),slot=(width-2*gap)/n;
    for(let i=0;i<n;i++){
      const x=gap+(i+.5)*slot,w=Math.min(slot-gap,large?158:126);
      for(const top of [true,false]){
        const y=top?gap+h/2:height-gap-h/2;
        slots.push({x,y,w,h,port:[x,y+(top?1:-1)*h/2]});
      }
    }
  }
  if(sides){
    const n=Math.min(sideRows||(!ends?1:0),use);
    for(let i=0;i<n;i++){
      const y=insetY+gap+(i+.5)*(innerHeight-2*gap)/n;
      for(const left of [true,false]){
        const x=left?gap+sideWidth/2:width-gap-sideWidth/2;
        slots.push({x,y,w:sideWidth,h,port:[x+(left?1:-1)*sideWidth/2,y]});
      }
    }
  }
  return {slots,insetX,insetY};
}

// Match projected points to edge positions by minimum total line length.
// With straight segments a crossing is longer than swapping the two ends.
// Rectangular Hungarian assignment also handles unused positions at the edges.
export function placeLabels(points,slots){
  const n=points.length,m=slots.length;
  if(!n)return [];
  if(n>m)throw new Error('For få plasser til romnavn.');
  const costs=points.map(([x,y])=>slots.map(({port})=>Math.hypot(x-port[0],y-port[1])));
  const u=new Float64Array(n+1),v=new Float64Array(m+1);
  const match=new Int32Array(m+1),prev=new Int32Array(m+1);
  for(let i=1;i<=n;i++){
    match[0]=i;
    const min=new Float64Array(m+1).fill(Infinity),used=new Uint8Array(m+1);
    let j=0;
    do{
      used[j]=1;
      const row=match[j];
      let delta=Infinity,next=0;
      for(let k=1;k<=m;k++)if(!used[k]){
        const cost=costs[row-1][k-1]-u[row]-v[k];
        if(cost<min[k]){min[k]=cost;prev[k]=j}
        if(min[k]<delta){delta=min[k];next=k}
      }
      for(let k=0;k<=m;k++){
        if(used[k]){u[match[k]]+=delta;v[k]-=delta}
        else min[k]-=delta;
      }
      j=next;
    }while(match[j]);
    do{
      const k=prev[j];
      match[j]=match[k];j=k;
    }while(j);
  }
  const result=[];
  for(let j=1;j<=m;j++)if(match[j])result[match[j]-1]=slots[j-1];
  return result;
}
