import { esc } from './utils.js';
function helpTip(text) {
  return '<span class="help-tooltip" tabindex="0" role="note" title="' +
    esc(text) + '" aria-label="' + esc(text) + '" data-help="' + esc(text) + '">?</span>';
}
export { helpTip };
