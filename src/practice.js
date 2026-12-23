// Practice gets its own document, module graph, simulation clock and runtime.
// The parent keeps the pending login or current studio. Only the return destination and optional chapter number are passed to practice.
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
  const dialog=document.createElement('dialog');
  dialog.className='practice-window';
  dialog.setAttribute('aria-label','Tutorial');
  dialog.innerHTML='<div class="practice-loading"><p role="status">Opening practice studio…</p>'+
    '<button type="button" class="bt">'+back+'</button></div>';
  const loading=dialog.firstElementChild;
  document.body.append(dialog);
  return new Promise(resolve=>{
    let frame;
    function finish(action) {
      frame?.remove();
      dialog.close();
      dialog.remove();
      resolve(action);
    }
    function launch(index=chapter) {
      frame?.remove();
      loading.hidden=false;
      frame=document.createElement('iframe');
      frame.title='Practice studio';
      frame.dataset.studioPractice=destination;
      if(index!==null)frame.dataset.practiceChapter=String(index);
      frame.addEventListener('practice-action',event=>{
        if(event.target!==frame || !dialog.open)return;
        switch(event.detail){
          case 'started': loading.hidden=true; frame.focus(); break;
          case 'replay': launch(frame.dataset.practiceChapter); break;
          case 'ready': case 'exit': finish(event.detail); break;
          case 'error':
            loading.querySelector('p').textContent='The practice studio couldn’t open. Your save is unchanged.';
            loading.hidden=false;
            break;
        }
      });
      frame.src=new URL('../?practice=1',import.meta.url).href;
      dialog.append(frame);
    }
    dialog.addEventListener('cancel',event=>event.preventDefault());
    loading.querySelector('button').onclick=()=>finish('exit');
    dialog.showModal();
    launch();
  });
}
