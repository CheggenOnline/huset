import {encodePlan,decodePlan} from './house-model.js?v=9';

function surface(w,h){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  return c.getContext('2d',{willReadFrequently:true});
}

// Turn a drawing into high-contrast linework. Infer the paper polarity and
// an ink threshold from the histogram. No original pixels or EXIF leave the phone.
function linework(ctx){
  const {width:w,height:h}=ctx.canvas;
  const src=ctx.getImageData(0,0,w,h).data;
  const gray=new Uint8Array(w*h),hist=new Uint32Array(256);
  let total=0;
  for(let i=0;i<gray.length;i++){
    const n=i*4;
    const v=gray[i]=(src[n]*54+src[n+1]*183+src[n+2]*19)>>8;
    hist[v]++;total+=v;
  }
  let count=0,sum=0,best=0,threshold=127;
  for(let t=0;t<255;t++){
    count+=hist[t];sum+=hist[t]*t;
    const rest=gray.length-count;
    if(!count||!rest)continue;
    const variance=count*rest*(sum/count-(total-sum)/rest)**2;
    if(variance>best){threshold=t;best=variance}
  }
  const inverse=total/gray.length<125;
  const limit=inverse?Math.max(98,threshold):Math.min(192,Math.max(68,threshold));
  let pixels=0;
  for(let i=0;i<gray.length;i++){
    gray[i]=Number(inverse?gray[i]>limit:gray[i]<=limit);pixels+=gray[i];
  }
  if(pixels<8||pixels>gray.length*.85)throw new Error('Fant ingen tydelig tegning. Prøv et utsnitt med mørke vegger på lys bakgrunn.');
  return encodePlan(w,h,gray);
}
export async function importPlan(file){
  if(!file||file.size>24*1024*1024)throw new Error('Velg en bildefil på inntil 24 MB.');
  if(!/^image\/(?:png|jpeg|webp|heic|heif)$/i.test(file.type))throw new Error('Velg et bilde. For PDF kan du bruke et skjermbilde av etasjen.');
  let image;
  try{image=await createImageBitmap(file)}
  catch{throw new Error('Klarte ikke å åpne bildet. Bruk et skjermbilde i PNG eller JPEG.')}
  try{
    const max=Math.max(image.width,image.height);
    for(let length=Math.min(864,Math.max(256,max));length>=140;length=Math.floor(length*.78)){
      const w=Math.round(length*image.width/max),h=Math.round(length*image.height/max);
      if(Math.min(w,h)<8)break;
      const ctx=surface(w,h);
      ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);
      ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,w,h);
      const plan=linework(ctx);
      ctx.canvas.width=1;
      if(plan.ink.length<=20000)return plan;
    }
    throw new Error('Tegningen har for mange små detaljer. Beskjær den til én etasje og prøv på nytt.');
  }finally{image.close()}
}

// A small original drawing for trying the interaction in demo mode.
export function sampleFloor(){
  const ctx=surface(720,468);
  ctx.fillStyle='white';ctx.fillRect(0,0,720,468);
  ctx.strokeStyle='#151b26';ctx.lineWidth=12;
  ctx.strokeRect(20,20,680,428);
  const lines=(size,parts)=>{
    ctx.lineWidth=size;
    ctx.beginPath();
    for(const [x,y,a,b] of parts){ctx.moveTo(x,y);ctx.lineTo(a,b)}
    ctx.stroke();
  };
  lines(9,[[285,20,285,134],[285,201,285,448],[20,234,175,234],[239,234,285,234],
    [285,205,325,205],[406,205,700,205],[505,20,505,205]]);
  ctx.lineWidth=3;
  for(const [x,y,w,h] of [[32,32,231,46],[32,77,43,120],[111,115,114,47],[33,277,129,158],
    [39,284,38,66],[39,359,38,66],[206,391,67,44],[301,32,72,109],[648,269,36,153],
    [415,266,116,76],[368,379,197,52],[369,294,43,85],[520,33,77,74],[619,33,67,74]]){
    ctx.strokeRect(x,y,w,h);
  }
  for(const [x,y] of [[121,184],[164,184],[206,184],[618,148]]){
    ctx.beginPath();ctx.arc(x,y,13,0,2*Math.PI);ctx.stroke();
  }
  for(const [x,y,w,h] of [[63,11,97,18],[350,11,88,18],[541,11,75,18],[12,320,16,86],[691,247,18,104],[383,440,121,18],[557,440,81,18]]){
    ctx.fillStyle='#fff';ctx.fillRect(x,y,w,h);ctx.strokeRect(x+2,y+2,w-4,h-4);
  }
  const room=(name,x,y,device,caps)=>({name,x,y,sensors:caps.map(cap=>({device,cap}))});
  return {plan:linework(ctx),rooms:[
    room('Stue',.69,.75,'living',['measure_temperature','measure_humidity','measure_co2']),
    room('Kjøkken',.21,.31,'kitchen',['measure_temperature','measure_power']),
    room('Soverom',.22,.79,'bed',['measure_temperature','alarm_contact']),
    room('Bad',.57,.28,'bath',['measure_humidity','measure_temperature'])
  ]};
}

export function planImage(plan,mode='paper'){
  const {w,h}=plan;
  const ctx=surface(w,h),bits=decodePlan(plan);
  const image=ctx.createImageData(w,h);
  const paper=mode==='paper';
  const ink=paper?[37,49,67,255]:[32,58,85,134];
  const background=paper?[247,249,251,255]:[0,0,0,0];
  for(let n=0;n<bits.length;n++)image.data.set(bits[n]?ink:background,n*4);
  ctx.putImageData(image,0,0);
  return ctx.canvas;
}
