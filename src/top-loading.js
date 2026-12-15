// Non-blocking page activity indicator. Game state and saves are untouched.
// Real requests keep the indicator alive; fast page changes create a short pulse.
let count=0, visible=false, shownAt=0, progress=0;
let startTimer=null, finishTimer=null, hideTimer=null;
let stepTimers=[];
const el=()=>typeof document==='undefined'?null:document.getElementById?.('top-loading')||null;
function clearSteps(){
  for(const id of stepTimers)clearTimeout(id);
  stepTimers=[];
}
function clearFinish(){
  clearTimeout(finishTimer);finishTimer=null;
  clearTimeout(hideTimer);hideTimer=null;
}
function setProgress(node,value){
  progress=Math.max(0,Math.min(1,value));
  node.style?.setProperty?.('--top-loading-progress',String(progress));
}
function show(){
  startTimer=null;
  if(!count)return;
  const node=el();
  if(!node)return;
  clearSteps();
  clearFinish();
  node.hidden=false;
  node.classList?.remove?.('is-finishing');
  visible=true;
  shownAt=Date.now();
  setProgress(node,.10);
  // Indeterminate progress moves quickly at first and slows while awaiting
  // completion. Only a completed operation may move the bar to 100%.
  for(const [time,value] of [[100,.30],[420,.49],[1100,.66],[2400,.81],[5000,.91]]){
    stepTimers.push(setTimeout(()=>{
      if(count&&visible)setProgress(node,value);
    },time));
  }
}
function complete(){
  clearTimeout(startTimer);startTimer=null;
  clearSteps();
  if(!visible)return;
  const node=el();
  if(!node){visible=false;return;}
  setProgress(node,1);
  clearFinish();
  const hold=Math.max(140,320-(Date.now()-shownAt));
  finishTimer=setTimeout(()=>{
    finishTimer=null;
    if(count)return;
    node.classList?.add?.('is-finishing');
    hideTimer=setTimeout(()=>{
      hideTimer=null;
      if(count)return;
      node.hidden=true;
      node.classList?.remove?.('is-finishing');
      visible=false;
      progress=0;
    },180);
  },hold);
}
export function beginTopLoading({delay=120}={}){
  const node=el();
  if(!node)return()=>{};
  if(!count){
    clearTimeout(startTimer);startTimer=null;
    clearFinish();
    if(visible){
      node.hidden=false;
      node.classList?.remove?.('is-finishing');
      shownAt=Date.now();
      setProgress(node,.12);
    }else if(delay<=0){
      // show() requires a currently outstanding request
      count=1;show();count=0;
    }else startTimer=setTimeout(show,delay);
  }
  count++;
  let ended=false;
  return()=>{
    if(ended)return;
    ended=true;
    count=Math.max(0,count-1);
    if(!count)complete();
  };
}
export function trackTopLoading(task,options){
  const done=beginTopLoading(options);
  return Promise.resolve(task).finally(done);
}
export function pulseTopLoading(){
  if(!el())return;
  const done=beginTopLoading({delay:0});
  if(typeof requestAnimationFrame==='function')
    requestAnimationFrame(()=>requestAnimationFrame(done));
  else setTimeout(done,34);
}
