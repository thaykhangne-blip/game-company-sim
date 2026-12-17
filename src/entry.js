// Keep this entry independent of the simulation and its dependency graph.
import { cloudSessionToken, preloadAccount, guestRemembered } from './cloud-transport.js';
import { showLoadingScreen } from './loading-screen.js';

const token=cloudSessionToken();
try {
  if(sessionStorage.getItem('gcs-appearance')==='light')
    document.documentElement.dataset.appearance='light';
} catch {}
if(token || guestRemembered()) {
  showLoadingScreen('Restoring your studio…');
  if(token)preloadAccount(token);
} else {
  const art=new Image();
  art.src=new URL('./studio-dusk.webp',import.meta.url).href;
}
