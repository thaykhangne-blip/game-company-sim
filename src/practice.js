// Practice gets its own document, module graph, simulation clock and runtime.
// Keep credentials and save data in the parent. Pass only the destination,
// optional chapter and current display preferences to the practice document.
export const practiceFrame = typeof window !== 'undefined' &&
  window.frameElement?.hasAttribute?.('data-studio-practice') ? window.frameElement : null;

export function practiceAction(action) {
  practiceFrame?.dispatchEvent(new CustomEvent('practice-action',{detail:action}));
}

export const returningToGame = practiceFrame?.dataset.studioPractice==='current';
export const guestPractice = practiceFrame?.dataset.studioPractice==='guest';
export function practiceBackLabel(destination=practiceFrame?.dataset.studioPractice) {
  if(destination==='guest')return 'Back to guest menu';
  return destination==='current'?'Return to game':'Back to account';
}

export function runPractice(destination,chapter=null) {
  const back=practiceBackLabel(destination);
  const display=document.documentElement.dataset;
  const dialog=document.createElement('dialog');
  dialog.className='practice-window';
  dialog.setAttribute('aria-label','Tutorial');
  dialog.innerHTML='<div class="practice-loading"><p role="status"></p>'+
    '<button type="button" class="bt">'+back+'</button>'+
    '<button type="button" class="bt on" data-practice-retry hidden>Try again</button></div>';
  const loading=dialog.firstElementChild;
  const status=loading.querySelector('p'), retry=loading.querySelector('[data-practice-retry]');
  const leave=loading.querySelector('button');
  document.body.append(dialog);
  return new Promise(resolve=>{
    let frame, timer;
    function discard() {
      clearTimeout(timer);
      const previous=frame;
      frame=null;
      previous?.remove();
    }
    function finish(action) {
      discard();
      dialog.close();
      dialog.remove();
      resolve(action);
    }
    function failed() {
      if (!frame || !dialog.open) return;
      // The player may have advanced to another chapter since opening.
      chapter=frame.dataset.practiceChapter ?? null;
      discard();
      status.textContent='Practice stopped. Your save is unchanged.';
      retry.textContent=chapter===null?'Restart tutorial':'Restart chapter';
      retry.hidden=false;
      loading.hidden=false;
      retry.focus();
    }
    function launch() {
      discard();
      status.textContent='Opening practice studio…';
      retry.hidden=true;
      loading.hidden=false;
      leave.focus?.();
      frame=document.createElement('iframe');
      frame.title='Practice studio';
      frame.dataset.studioPractice=destination;
      if(chapter!==null)frame.dataset.practiceChapter=String(chapter);
      if(display?.appearance==='light')frame.dataset.appearance='light';
      if(display?.reducedMotion==='true')frame.dataset.reducedMotion='true';
      frame.addEventListener('practice-action',event=>{
        if(event.target!==frame || !dialog.open)return;
        switch(event.detail){
          case 'started': clearTimeout(timer); loading.hidden=true; frame.focus(); break;
          case 'replay': chapter=frame.dataset.practiceChapter ?? null; launch(); break;
          case 'ready': case 'exit': finish(event.detail); break;
          case 'error': failed(); break;
        }
      });
      // A missing document or module can fail before the child can signal us.
      timer=setTimeout(failed,30000);
      frame.src=new URL('../?practice=1',import.meta.url).href;
      dialog.append(frame);
    }
    dialog.addEventListener('cancel',event=>{
      event.preventDefault();
      if (!loading.hidden) finish('exit');
    });
    leave.onclick=()=>finish('exit');
    retry.onclick=launch;
    dialog.showModal();
    launch();
  });
}
