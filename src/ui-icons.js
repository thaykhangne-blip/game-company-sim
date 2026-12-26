// Decorative glyphs use the control's own color so focus, disabled and theme
// states stay legible. Visible text or the control's aria-label provides its name.
const paths = {
  book: 'M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14',
  art: 'M12 22a10 10 0 1 1 10-10c0 3-2 4-4 4h-3q-2 0-1.3 2.1Q15 22 12 22ZM7 10h.5M11 6.8h.5M16 8h.5M18 12h.5',
  music: 'M9 18V5l12-3v13M9 9l12-3M9 18a3.5 2.8 0 1 1-7 0 3.5 2.8 0 1 1 7 0ZM21 15a3.5 2.8 0 1 1-7 0 3.5 2.8 0 1 1 7 0Z',
  headphones: 'M3 16v-4a9 9 0 0 1 18 0v4M3 13h3a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM21 13h-3a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2Z',
  server: 'M4 3h16q2 0 2 2v3q0 2-2 2H4q-2 0-2-2V5q0-2 2-2ZM4 14h16q2 0 2 2v3q0 2-2 2H4q-2 0-2-2v-3q0-2 2-2ZM6 6.5h.1M6 17.5h.1M12 6.5h6M12 17.5h6',
  sliders: 'M3 7h4m6 0h8M3 17h9m6 0h3M7 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0ZM12 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0Z',
  office: 'M4 7h16q2 0 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9q0-2 2-2ZM8 7V5q0-2 2-2h4q2 0 2 2v2M2 12q10 4 20 0M12 13v3',
  launch: 'M7 7h10c3 0 4 3 5 10 .4 4-3 4-5.5.5L15 16h-6l-1.5 1.5C5 21 1.6 21 2 17 3 10 4 7 7 7ZM6 12h4m-2-2v4m7-2h.1m2.6-2h.1',
  update: 'M3 7l9-5 9 5v10l-9 5-9-5V7Zm0 0 9 5 9-5M12 12v10M7.5 4.5l9 5',
  departments: 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4',
  settings: 'm9.5 4 .7-2h3.6l.7 2 2.8 1.6 2.1-.4 1.8 3.1-1.4 1.6v4.2l1.4 1.6-1.8 3.1-2.1-.4-2.8 1.6-.7 2h-3.6l-.7-2-2.8-1.6-2.1.4-1.8-3.1 1.4-1.6V9.9L2.8 8.3l1.8-3.1 2.1.4L9.5 4ZM8.5 12a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0',
  chat: 'M7 4h10a5 5 0 0 1 5 5v4a5 5 0 0 1-5 5h-6l-6 4v-4.5A5 5 0 0 1 2 13V9a5 5 0 0 1 5-5ZM8 11h.1m3.9 0h.1m3.9 0h.1',
  pause: 'M8 5v14M16 5v14',
  brief: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Zm0 0v6h6M8 12h8m-8 4h6',
  planner: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2Zm2-2v4m10-4v4M3 10h18m-13 4h4m0 3h4',
  production: 'M3 7l9-5 9 5-9 5ZM3 12l9 5 9-5M3 17l9 5 9-5',
  catalog: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  people: 'M5 8a4 4 0 1 0 8 0 4 4 0 0 0-8 0ZM2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M16 4a4 4 0 0 1 0 8m2 2a5 5 0 0 1 4 5v2',
  marketing: 'M3 10h5l12-6v16L8 14H3Z M8 10v4l2 6H6l-2-6',
  banners: 'M5 22V3m0 1c5-5 9 5 15 0v10c-6 5-10-5-15 0',
  promotions: 'M3 3h10l9 9-10 10-9-9ZM8 8h.2',
  improve: 'M12 21V4M5 11l7-7 7 7',
  research: 'M8 3h8m-6 0v6L3 20q0 1 2 1h14q2 0 2-1L14 9V3M7 14h10',
  star: 'm12 2 3.1 6.6 7.1.8-5.2 5 1.3 7.1-6.3-3.6-6.3 3.6 1.3-7.1-5.2-5 7.1-.8Z',
  trophy: 'M7 3h10v7a5 5 0 0 1-10 0V3ZM7 5H2q0 7 6 7m9-7h5q0 7-6 7M12 15v6m-5 0h10',
  check: 'M4 12l5 5L20 6',
  qa: 'M12 2 3 6v5q0 7 9 11 9-4 9-11V6l-9-4ZM8 12l3 3 5-6',
  lock: 'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM7 10V7a5 5 0 0 1 10 0v3M12 14v3',
  chart: 'M4 3v17h17M8 15l5-6 3 3 5-7m-5 0h5v5',
  bars: 'M4 20v-7h3v7zM11 20V4h3v16zM18 20V9h3v11z',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
  budget: 'M20 8H5a2.5 2.5 0 0 1 0-5h13v5M2.5 5.5V18a3 3 0 0 0 3 3H20V8m1 4h-5a2.5 2.5 0 0 0 0 5h5Z',
  download: 'M12 3v12m-5-5 5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4',
  upload: 'M12 15V3M7 8l5-5 5 5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4',
  reset: 'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  display: 'M4 4h16a2 2 0 0 1 2 2v10H2V6a2 2 0 0 1 2-2ZM12 16v4m-5 0h10',
  sound: 'M3 9h4l6-5v16l-6-5H3ZM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  globe: 'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0ZM2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20Z',
  menu: 'M3 5h18M3 12h18M3 19h18',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  plus: 'M12 4v16M4 12h16',
  left: 'M20 12H4m7-7-7 7 7 7',
  right: 'M4 12h16m-7-7 7 7-7 7',
  play: 'M6 3v18l15-9Z',
  action: 'M5 4h14v17H5zM9 3h6v4H9zM9 13l2 2 4-4',
  hire: 'M5 8a4 4 0 1 0 8 0 4 4 0 0 0-8 0ZM2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M19 7v6m-3-3h6',
  building: 'M2 21h20M5 21V3h10v18m0-13h5v13M9 7h2m-2 4h2m-2 4h2',
  heart: 'M12 21 4 13C-3 5 7 0 12 7c5-7 15-2 8 6Z',
  inbox: 'M3 13 6 4h12l3 9v7H3Zm0 0h5l2 3h4l2-3h5',
  news: 'M4 3h13v16a2 2 0 0 0 4 0V7h-4M19 21H5a2 2 0 0 1-2-2V3h1M7 8h6M7 12h6m-6 4h4'
};

export function uiIcon(name) {
  if (!Object.hasOwn(paths, name)) return '';
  return '<svg class="ui-icon ui-icon-' + name + '" width="18" height="18" viewBox="0 0 24 24" ' +
    'fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" ' +
    'stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="' + paths[name] + '"/></svg>';
}
