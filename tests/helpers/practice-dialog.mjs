// Expose the parent side of the practice window without running a second game.
export function practiceDialog() {
  const status={}, retry={focus(){}}, leave={};
  const loading={querySelector:key=>({'p':status,button:leave,'[data-practice-retry]':retry})[key]};
  let frame;
  document.body ||= {};
  document.body.append=()=>{};
  document.createElement=tag=>tag==='dialog' ? {
    firstElementChild:loading, showModal(){this.open=true;}, close(){this.open=false;},
    setAttribute(){},remove(){},addEventListener(){},append(child){frame=child;}
  } : Object.assign(new EventTarget(),{dataset:{},remove(){this.removed=true;},focus(){}});
  return {
    get frame(){return frame;},loading,retry,leave,status,
    send(detail,source=frame){source.dispatchEvent(new CustomEvent('practice-action',{detail}));}
  };
}
