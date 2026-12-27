import { $ } from './utils.js';
import { runtime } from './state.js';
import { guidedStudio } from './tutorial-model.js';
import { mc } from './ui.js';

export function bindStudioDialog(cancelIndex = 0) {
  if (guidedStudio(runtime.S)) return;
  const dialog = $('#md [role="dialog"]');
  if (!dialog?.addEventListener) return;
  const title = dialog.querySelector('h2');
  title.tabIndex = -1;
  title.focus({preventScroll:true});
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault();
      mc(cancelIndex);
    }
  });
}
