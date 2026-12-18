import { runtime } from './state.js';
import { setSpeed } from './simulation.js';
import { savePersisted } from './storage.js';
import { guideChapter, guideChapters, guidedStudio } from './tutorial-model.js';
import { tutorialStep } from './tutorial-steps.js';
import { menuGuide } from './tutorial-menus.js';
import { esc } from './utils.js';

const focusable = 'button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]';
const button = (key,text,primary=false) => '<button type="button" data-guide="'+key+'" class="guide-button'+
  (primary?' guide-primary':'')+'">'+esc(text)+'</button>';
const clamp = (value,min,max) => Math.max(min,Math.min(value,max));
let dispose;

// The cutout is painted over the application, never by raising the target's
// z-index. This works inside scrolling dialogs and sticky navigation alike.
function position(card,ring,step) {
  const v = window.visualViewport;
  const x=v?.offsetLeft || 0, y=v?.offsetTop || 0;
  const w=v?.width || innerWidth, h=v?.height || innerHeight;
  const gap=12, pad=5;
  card.style.maxHeight=Math.max(90,h-2*gap)+'px';
  card.style.width=step.peek?'auto':Math.min(w-gap*2,step.menu?490:336)+'px';
  const rect = step.target?.getBoundingClientRect();
  ring.hidden = !rect;
  if (!rect) {
    card.style.left=x+(w-card.offsetWidth)/2+'px';
    card.style.top=y+(h-card.offsetHeight)/2+'px';
    return;
  }
  const l=clamp(rect.left-pad,x+3,x+w-3),r=clamp(rect.right+pad,l,x+w-3);
  const t=clamp(rect.top-pad,y+3,y+h-3),b=clamp(rect.bottom+pad,t,y+h-3);
  Object.assign(ring.style,{left:l+'px',top:t+'px',width:(r-l)+'px',height:(b-t)+'px'});
  const width=card.offsetWidth, height=card.offsetHeight;
  let left=(l+r-width)/2, top;
  if (step.peek) {
    left=x+w-width-gap;
    top=t>y+height+gap*2 ? y+gap : y+h-height-gap;
  } else if (step.running) {
    left=x+w-width-gap;
    top=y+h-height-gap;
  } else if (b+gap*2+height <= y+h) top=b+gap;
  else if (t-gap*2-height>=y) top=t-height-gap;
  else if (w+x-r>=width+gap*2 || l-x>=width+gap*2) {
    left=w+x-r>=width+gap*2?r+gap:l-width-gap;
    top=(t+b-height)/2;
  } else {
    const below=h+y-b>t-y;
    card.style.maxHeight=Math.max(82,(below?h+y-b:t-y)-gap*2)+'px';
    top=below?b+gap:t-card.offsetHeight-gap;
  }
  card.style.left=clamp(left,x+gap,x+w-width-gap)+'px';
  card.style.top=clamp(top,y+gap,y+h-card.offsetHeight-gap)+'px';
}

function guideContent(s,step) {
  if (step.peek) return button('unpeek','Show tutorial',true);
  if (step.menu) {
    return '<div class="guide-head"><b>Menu guide</b>'+button('back','Back to tutorial',true)+'</div>'+
      '<div class="guide-tabs">'+Object.keys(menuGuide).map(name=>button(name,name,name===step.menu)).join('')+
      '</div><dl>'+menuGuide[step.menu].map(([title,text])=>'<dt>'+esc(title)+'</dt><dd>'+esc(text)+'</dd>').join('')+'</dl>';
  }
  if (step.skip) return '<h2>Leave the tutorial?</h2><p>Your work stays in this company. The guide won’t start again.</p>'+
    '<div class="guide-actions">'+button('leave','End tutorial')+button('back','Keep learning',true)+'</div>';
  const index=guideChapter(s);
  const label = step.finish?'Tutorial complete': (index+1)+' / '+guideChapters.length+' · '+guideChapters[index];
  const status = step.running?'Running':step.finish?'✓':'Paused';
  return '<div class="guide-head"><b>'+esc(label)+'</b><span>'+status+'</span></div>'+
    '<div class="guide-trail" aria-hidden="true">'+guideChapters.map((_,i)=>
      '<i class="'+(i<index||step.finish?'done':i===index?'current':'')+'"></i>').join('')+'</div>'+
    '<h2 id="guide-title">'+esc(step.title)+'</h2><p id="guide-hint">'+esc(step.text)+'</p>'+
    '<div class="guide-actions">'+button('menus','Menus')+
    (step.finish?button('leave','Finish tutorial',true):button('skip','Skip tutorial'))+
    (step.review?button('peek','Read screen'):'')+
    (step.retry?button('retry','Try again',true):step.next?button('next',step.next,true):'')+'</div>';
}

export function startTutorial() {
  dispose?.();
  const s=runtime.S;
  if (runtime.accountMode!=='cloud' || !guidedStudio(s) || typeof MutationObserver==='undefined') return;
  const root=document.createElement('div');
  root.id='first-game-guide';
  root.innerHTML='<div class="guide-ring" aria-hidden="true"></div>'+
    '<section class="guide-card" aria-label="First game tutorial" aria-live="polite" aria-atomic="true"></section>';
  document.body.append(root);
  const card=root.lastElementChild, ring=root.firstElementChild;
  const listeners=new AbortController();
  const on=(element,type,listener,capture=false)=>element?.addEventListener(type,listener,{capture,signal:listeners.signal});
  const view={page:0,dialog:null,skip:false,menu:'',peek:null};
  let step,frame,description='',marked,previousDescription;
  function unmark(){
    if (!marked) return;
    marked.removeAttribute('data-guide-target');
    if (previousDescription===null) marked.removeAttribute('aria-describedby');
    else marked.setAttribute('aria-describedby',previousDescription);
    marked=null;
  }
  function stop(){
    listeners.abort();
    observer.disconnect();
    cancelAnimationFrame(frame);
    unmark();
    root.remove();
    dispose=null;
  }
  dispose=stop;

  function controls(){
    const target=step?.target;
    const options=target && !step.readOnly ?
      [target,...target.querySelectorAll(focusable)].filter(el=>el.matches(step.allow || focusable) && el.getClientRects().length):[];
    return options.concat([...card.querySelectorAll('button')]);
  }
  function allowed(el) {
    if (card.contains(el)) return true;
    if (!step?.target?.contains(el) || step.readOnly) return false;
    if (step.allow) return !!el.closest(step.allow);
    return true;
  }
  function focusFirst(){
    const list=controls();
    const first=step.readOnly ? card.querySelector('[data-guide=next]') :
      !step.target ? card.querySelector('.guide-primary') : list[0];
    (first || list[0])?.focus({preventScroll:true});
  }
  function revealTarget() {
    marked?.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
  }
  function layout() {
    if (!step) return;
    position(card,ring,step);
  }
  function scheduleLayout(){
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(layout);
  }
  function refresh(){
    if (listeners.signal.aborted) return;
    if (runtime.S!==s || runtime.accountMode!=='cloud' || !guidedStudio(s)) return stop();
    if (runtime.saveProtection || runtime.saveValidationError || runtime.entryPending || runtime.cloudSync?.status==='conflict') return stop();
    const dialog=document.querySelector('#md:not([hidden]) > div');
    if (dialog!==view.dialog) {view.dialog=dialog;view.page=0;}
    let next = view.menu ? {menu:view.menu} : view.skip ? {skip:true} : tutorialStep(s,view);
    if (runtime.speed && !next.clock) setSpeed(0);
    if (next.clock && runtime.speed) next={...next,running:true,allow:'button[aria-label="Pause"]',
      title:'In progress · '+next.title,text:'Time will pause at the next decision. Use Pause to stop sooner.'};
    if (next.selector && !next.target?.getClientRects().length) {
      next={retry:true,title:'Find the next control',text:'The expected control is unavailable. Try again after the screen updates, or leave the tutorial to continue freely.'};
    }
    if (view.peek && view.peek!==next.target) view.peek=null;
    if (view.peek) next.peek=true;
    const html=guideContent(s,next);
    const changed=html!==description || step?.target!==next.target;
    step=next;
    if (!changed) return;
    unmark();
    root.classList.toggle('guide-scrim',!step.target);
    root.classList.toggle('guide-running',!!step.running);
    root.classList.toggle('guide-review',!!step.review);
    root.classList.toggle('guide-peek',!!step.peek);
    root.dataset.chapter=String(guideChapter(s));
    if (description!==html) {card.innerHTML=html;card.scrollTop=0;description=html;}
    if (step.target) {
      marked=step.target;
      previousDescription=marked.getAttribute('aria-describedby');
      marked.setAttribute('aria-describedby',((previousDescription || '')+' guide-title guide-hint').trim());
      marked.setAttribute('data-guide-target','');
      if (!step.running && !step.peek) revealTarget();
    }
    layout();
    if (!step.running && !step.input && !allowed(document.activeElement)) focusFirst();
    else if (step.input && !step.target.contains(document.activeElement))
      card.querySelector('[data-guide=next]')?.focus({preventScroll:true});
    scheduleLayout();
  }

  function advance() {
    if (step.intro) s.firstGameGuide.intro++;
    else if (step.input) {
      const field=step.target;
      if (!field.value.trim() || (field.id==='gn' && !field.value.replace(/[<>&"]/g,'').trim())) {
        field.focus();field.setCustomValidity('Enter a name to continue.');field.reportValidity();return;
      }
      field.setCustomValidity('');
      view.page++;
    } else view.page++;
    refresh();
  }
  on(card,'click',event=>{
    const key=event.target.closest('button')?.dataset.guide;
    if (!key) return;
    if (key==='leave') {
      delete s.firstGameGuide;
      stop();
      void savePersisted({force:true});
      return;
    }
    if (key==='next') return advance();
    if (key==='peek') view.peek=step.target;
    if (key==='unpeek') view.peek=null;
    if (key==='menus') view.menu='Studio';
    if (Object.hasOwn(menuGuide,key)) view.menu=key;
    if (key==='skip') view.skip=true;
    if (key==='back') {view.menu='';view.skip=false;}
    refresh();
  });

  // Capture before inline handlers and global shortcuts. Keep native actions
  // (radio labels, checkboxes, selects and disclosures) inside the spotlight.
  const block=e=>{e.preventDefault();e.stopImmediatePropagation();};
  function guard(e){
    if (e.type==='keydown') {
      if (e.key==='Tab') {
        const list=controls(),index=list.indexOf(document.activeElement);
        block(e);
        list[(index+(e.shiftKey?-1:1)+list.length)%list.length]?.focus({preventScroll:true});
        return;
      }
      if (e.key==='Escape') {
        if (e.target.matches('select')) return e.stopPropagation();
        block(e);
        if (view.menu || view.skip) {view.menu='';view.skip=false;refresh();}
        return;
      }
      if (e.key==='Enter' && step.input && e.target===step.target && !e.isComposing) {
        block(e);advance();return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
    }
    if (!allowed(e.target) || ['dragstart','drop'].includes(e.type)) {
      block(e);
      if (e.type==='focusin') focusFirst();
    }
  }
  for (const type of ['pointerdown','mousedown','click','auxclick','dblclick','keydown','focusin','submit','dragstart','drop','beforeinput'])
    on(window,type,guard,true);
  on(window,'input',e=>{if (step.input && e.target===step.target) e.target.setCustomValidity('');},true);
  for (const type of ['change','toggle','click']) on(window,type,()=>queueMicrotask(refresh),true);
  for (const type of ['resize','scroll']) {
    on(window,type,scheduleLayout,true);
    on(window.visualViewport,type,scheduleLayout);
  }
  on(document,'animationend',scheduleLayout,true);
  on(document,'transitionend',e=>{
    // Native disclosure transitions can have zero height on the first frame.
    if (e.target.matches('details[open]') && e.target.contains(marked)) revealTarget();
    scheduleLayout();
  },true);
  const observer=new MutationObserver(refresh);
  for (const id of ['main','nav','md','advisor-chat-root','top'])
    observer.observe(document.getElementById(id),{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','open','disabled']});
  refresh();
}
