const clamp=(value,lo,hi)=>Math.max(lo,Math.min(value,hi));

// A single control for the player and each speaker. Keep it outside the
// player's overflow container and inside the modal layer for speaker rows.
export function openVolumeFader(button,{label,level,commit,onClose,delay=0}){
  const dialog=button.closest('dialog'),controller=new AbortController();
  const listen=(el,type,fn,capture=false)=>el.addEventListener(type,fn,{capture,signal:controller.signal});
  const slider=document.createElement('div');
  slider.className='speakerFader';
  slider.tabIndex=0;
  slider.setAttribute('role','slider');
  slider.setAttribute('aria-label',label);
  slider.setAttribute('aria-orientation','vertical');
  slider.setAttribute('aria-valuemin','0');
  slider.setAttribute('aria-valuemax','100');
  slider.innerHTML='<span class="speakerRail"><span class="speakerThumb"><span></span></span></span>';
  (dialog||document.body).append(slider);
  const number=slider.querySelector('.speakerThumb span');
  let value=level,base=level,drag=null,timer=null,writing=false,closing=false,travel,scroll;
  function position(){
    const rect=button.getBoundingClientRect();
    const css=getComputedStyle(slider);
    const top=8+(parseFloat(css.getPropertyValue('--safeTop'))||0);
    const bottom=innerHeight-8-(parseFloat(css.getPropertyValue('--safeBottom'))||0);
    const height=Math.min(396,bottom-top);
    slider.style.height=height+'px';
    const rail=slider.firstElementChild;
    travel=rail.clientHeight;
    const ideal=rect.top+rect.height/2-rail.offsetTop-travel*(1-level/100);
    slider.style.top=clamp(ideal,top,bottom-height)+'px';
    slider.style.left=clamp(rect.left+(rect.width-slider.offsetWidth)/2,6,innerWidth-slider.offsetWidth-6)+'px';
    scroll=dialog?dialog.scrollTop:scrollY;
  }
  function preview(next){
    value=clamp(Math.round(next),0,100);
    slider.style.setProperty('--level',value+'%');
    slider.setAttribute('aria-valuenow',value);
    slider.setAttribute('aria-valuetext',value+' prosent');
    number.textContent=value+' %';
  }
  function sync(nextButton,nextLevel){
    if(!nextButton||nextButton.disabled||!Number.isFinite(nextLevel))return destroy();
    if(button!==nextButton){
      button=nextButton;
      button.setAttribute('aria-expanded','true');
      if(!drag&&!writing)position();
    }
    level=nextLevel;
    if(!drag&&!writing&&!timer)preview(level);
  }
  function destroy(focus=false){
    if(controller.signal.aborted)return;
    controller.abort();clearTimeout(timer);timer=null;drag=null;
    slider.remove();
    button.setAttribute('aria-expanded','false');
    if(focus)button.focus({preventScroll:true});
    onClose();
  }
  function dismiss(focus=false){
    if(writing)return;
    if(timer){closing=true;send();return}
    destroy(focus);
  }
  async function send(){
    clearTimeout(timer);timer=null;
    if(writing||controller.signal.aborted)return;
    writing=true;
    slider.setAttribute('aria-busy','true');
    slider.setAttribute('aria-disabled','true');
    try{await commit(value,base)}
    finally{
      writing=false;
      slider.removeAttribute('aria-busy');
      slider.removeAttribute('aria-disabled');
      if(closing)destroy();else preview(level);
    }
  }
  function finish(apply){
    if(!drag)return;
    const {from,resume}=drag;drag=null;
    if(!apply)preview(from);
    if(value===base||value===level){preview(level);return}
    if(!apply&&!resume){preview(level);return}
    if(delay)timer=setTimeout(send,delay);else send();
  }
  function begin(pointer,y){
    const resume=!!timer;
    if(!resume)base=level;
    clearTimeout(timer);timer=null;
    drag={pointer,y,from:value,resume};
  }
  listen(slider,'pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    e.preventDefault();
    if(writing||drag||document.body.classList.contains('busy'))return;
    slider.setPointerCapture(e.pointerId);
    begin(e.pointerId,e.clientY);
  });
  listen(slider,'pointermove',e=>{
    if(drag?.pointer!==e.pointerId)return;
    // The thumb moves less than half the distance travelled by the finger.
    preview(drag.from+(drag.y-e.clientY)*Math.min(.28,45/travel));
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(slider,type,e=>{
    if(drag?.pointer===e.pointerId)finish(type==='pointerup');
  });
  listen(slider,'keydown',e=>{
    if(e.key==='Escape'){
      e.preventDefault();e.stopPropagation();dismiss(true);return;
    }
    const step={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1,PageUp:5,PageDown:-5}[e.key];
    if(!step)return;
    e.preventDefault();
    if(writing||drag?.pointer!=null||document.body.classList.contains('busy'))return;
    if(!drag)begin();
    preview(value+step);
  });
  listen(slider,'keyup',e=>{if(drag&&drag.pointer==null&&/^(Arrow|Page)/.test(e.key))finish(true)});
  listen(slider,'blur',()=>dismiss());
  listen(document,'pointerdown',e=>{if(!slider.contains(e.target))dismiss()},true);
  if(dialog)listen(dialog,'cancel',e=>{e.stopImmediatePropagation();e.preventDefault();dismiss(true)},true);
  listen(dialog||window,'scroll',()=>{
    if(Math.abs((dialog?dialog.scrollTop:scrollY)-scroll)>2)dismiss();
  });
  listen(window,'resize',()=>{if(writing)position();else dismiss()});
  listen(document,'visibilitychange',()=>{if(document.hidden&&!writing)destroy()});
  button.setAttribute('aria-expanded','true');
  preview(level);position();
  slider.focus({preventScroll:true});
  return {sync,destroy};
}

export function mountSpeakerLevels(form,options,onChange){
  const controller=new AbortController();
  const buttons=Array.from(form.querySelectorAll('.speakerVolume'));
  const speakers=new Map(options.map(s=>[s.id,s]));
  let active=null,offline=false;
  function sync(latest,unavailable=offline){
    offline=unavailable;
    const fresh=latest&&new Map(latest.map(s=>[s.id,s]));
    for(const button of buttons){
      const s=speakers.get(button.dataset.output);
      if(fresh){
        const next=fresh.get(s.id);
        s.volume=next?.volume??null;
        s.canAdjust=!!next?.canAdjust;
      }
      const known=Number.isFinite(s.volume)&&!offline;
      button.textContent=known?s.volume+' %':'—';
      button.disabled=!known||!s.canAdjust;
      button.setAttribute('aria-label','Volum for '+s.name+', '+(known?s.volume+' prosent':'utilgjengelig'));
      if(active?.button===button)active.fader.sync(button,s.volume);
    }
  }
  for(const button of buttons)button.addEventListener('click',()=>{
    if(offline||button.disabled||document.body.classList.contains('busy'))return;
    active?.fader.destroy();
    const speaker=speakers.get(button.dataset.output);
    const fader=openVolumeFader(button,{
      label:'Volum for '+speaker.name,level:speaker.volume,
      async commit(value,from){await onChange(speaker,value,from);sync()},
      onClose(){active=null}
    });
    active={button,fader};
  },{signal:controller.signal});
  sync();
  return {sync,destroy(){controller.abort();active?.fader.destroy()}};
}
