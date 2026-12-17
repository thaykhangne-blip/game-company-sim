export const accountSyncIcon='<svg class="account-button-icon account-button-sync-icon" viewBox="0 0 24 24" '+
  'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" '+
  'aria-hidden="true">'+
  '<path d="M3 12a9 9 0 0 1 15.4-6.4L21 8"/><path d="M21 3v5h-5"/>'+
  '<path d="M21 12a9 9 0 0 1-15.4 6.4L3 16"/><path d="M3 21v-5h5"/></svg>';

// Keep the original button and form in place. Avoid focus resets on errors.
export function buttonActivity(button, scope) {
  if(!button?.setAttribute)return ()=>{};
  const controls=scope?.querySelectorAll?.('input:enabled,button:enabled') || [button];
  const original=button.innerHTML;
  button.setAttribute('aria-busy','true');
  button.insertAdjacentHTML('afterbegin',accountSyncIcon);
  for(const control of controls)control.disabled=true;
  return ()=>{
    button.innerHTML=original;
    button.removeAttribute('aria-busy');
    for(const control of controls)control.disabled=false;
  };
}
