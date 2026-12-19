import { PHASES } from './config.js';
import { marketingHype } from './marketing-activities.js';
import { currentGameVersion } from './releases.js';
import { esc, n } from './utils.js';

const metrics = [
  ['👥','Players','players'], ['😊','Satisfaction','satisfaction'], ['✨','Hype','hype']
];

// An unreleased title has publicity, but no player population to sample.
export function gameMetrics(game) {
  return {
    players: game.ph === 3 ? Math.max(0,game.mau || 0) : null,
    satisfaction: game.ph === 3 ? game.sat ?? 0 : null,
    hype: marketingHype(game)
  };
}

export function metricText(key, value, exact = false) {
  if (value == null) return '—';
  if (key === 'players') return exact ? Math.round(value).toLocaleString('en-US') : n(value);
  return key === 'hype' ? Math.round(value) + '/100' : Math.trunc(value) + '%';
}

export function metricTiles(state) {
  const values = gameMetrics(state);
  return metrics.map(([icon,label,key]) => [icon, label, metricText(key, values[key]), key]);
}

export function metricButton([icon,label,value,key]) {
  return '<button type="button" class="st game-metric" data-stat="' + key +
    '" aria-expanded="false" aria-controls="game-metrics" title="Show ' + label.toLowerCase() + ' by game">' +
    '<span>' + icon + ' ' + label + '</span><b>' + value + '</b></button>';
}

export function metricBreakdown(state, key) {
  return [state,state.otherGame].filter(game => game?.g).sort((a,b) => a.gameId - b.gameId)
    .map(game => {
      const values = gameMetrics(game);
      return '<div class="metric-game"' + (game === state ? ' aria-current="true"' : '') + '><div><strong>' +
        esc(game.g.logo || '🎮') + ' ' + esc(game.g.n) + '</strong><small>' +
        (game.ph === 3 ? 'Live · v' + esc(currentGameVersion(game)) : esc(PHASES[game.ph])) +
        '</small></div>' + metrics.map(([,title,id]) =>
          '<div' + (key === id ? ' class="metric-selected"' : '') + '><small>' + title + '</small><strong>' +
            metricText(id,values[id],true) + '</strong></div>').join('') + '</div>';
    }).join('');
}

// This disclosure belongs to the current browser view, never to the save.
let expanded = null;
export function refreshMetricPanel(state) {
  const panel = document.querySelector('#game-metrics');
  if (!panel) return;
  if (expanded?.state !== state) expanded = null;
  panel.hidden = !expanded;
  for (const button of document.querySelectorAll('#top .game-metric')) {
    const next = String(expanded?.key === button.dataset.stat);
    if (button.getAttribute('aria-expanded') !== next) button.setAttribute('aria-expanded',next);
  }
  if (expanded) panel.innerHTML = metricBreakdown(state,expanded.key);
}

export function bindMetricPanel(runtime) {
  document.addEventListener?.('click', event => {
    const button = event.target.closest?.('#top .game-metric');
    if (!button && (!expanded || event.target.closest?.('#game-metrics'))) return;
    expanded = button && button.dataset.stat !== expanded?.key ?
      {state:runtime.S,key:button.dataset.stat} : null;
    if (runtime.S?.g) refreshMetricPanel(runtime.S);
  });
  document.addEventListener?.('keydown',event => {
    if (!expanded || event.key !== 'Escape') return;
    const button = document.querySelector('#top .game-metric[aria-expanded="true"]');
    expanded = null;
    refreshMetricPanel(runtime.S);
    button?.focus();
  });
}
