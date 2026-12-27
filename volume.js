// Homey reports each speaker as a whole percentage in Huset. Move all
// speakers by the same amount, skipping any that reach an end stop.
const valid=n=>Number.isInteger(n)&&n>=0&&n<=100;
export function averageVolume(levels){
  if(!levels.length||!levels.every(valid))return null;
  return Math.round(levels.reduce((sum,n)=>sum+n,0)/levels.length);
}
export function balancedLevels(levels,target){
  if(!valid(target)||averageVolume(levels)===null)throw new Error('Ukjent eller ugyldig volum.');
  const next=levels.slice();
  const delta=target*levels.length-levels.reduce((sum,n)=>sum+n,0);
  const direction=Math.sign(delta);
  // Assign indivisible percentage points starting at the quieter end when
  // raising and the louder end when lowering. Never reverse the balance.
  const order=levels.map((_,i)=>i).sort((a,b)=>direction*(levels[a]-levels[b]));
  let left=Math.abs(delta);
  while(left){
    for(const i of order){
      if(!valid(next[i]+direction))continue;
      next[i]+=direction;
      left--;
      if(!left)break;
    }
  }
  return next;
}

// At 0% or 100% the device readings alone cannot reconstruct the balance.
// Remember it locally only while clipped or rounded. Use it only if the
// speakers still report exactly what this phone last set.
const balances=new Map();
async function storageKey(home,ids){
  if(!globalThis.crypto?.subtle)return null;
  const bytes=new TextEncoder().encode(JSON.stringify([home,ids]));
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return 'webapps.huset.balance.'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function volumePlan(home,players,target){
  const ordered=[...players].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  const live=ordered.map(p=>p.volume);
  const ids=ordered.map(p=>p.id);
  const key=ids.length>1?await storageKey(home,ids):null;
  const id=key||JSON.stringify([home,ids]);
  let saved=balances.get(id);
  if(key)try{saved=JSON.parse(localStorage.getItem(key))}catch{}
  const previous=saved?.base;
  const base=Array.isArray(previous)&&previous.length===live.length&&previous.every(valid)&&
    live.every((v,i)=>v===saved.last?.[i])?previous:live;
  const last=balancedLevels(base,target);
  return {
    levels:new Map(ids.map((id,i)=>[id,last[i]])),
    confirm(){
      if(ids.length<2)return;
      const changed=base.some((v,i)=>v-base[0]!==last[i]-last[0]);
      if(changed)balances.set(id,{base,last});else balances.delete(id);
      if(key)try{
        if(changed)localStorage.setItem(key,JSON.stringify({base,last}));
        else localStorage.removeItem(key);
      }catch{}
    }
  };
}
