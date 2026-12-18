// Display-only icons for roster framework categories. Keys remain the original
// category names, so commissions, coverage, saves and market rules are unchanged.
const ICON_FIELDS = Object.freeze(['elements', 'roles', 'types']);
const DEFAULT_ICONS = {
  elements: {
    flame:'🔥',fire:'🔥',pyro:'🔥',fusion:'🔥',
    tide:'💧',water:'💧',hydro:'💧',
    nature:'🌿',dendro:'🌿',
    storm:'⚡',lightning:'⚡',electro:'⚡',
    wind:'🌪️',anemo:'🌪️',aero:'🌪️',
    ice:'❄️',cryo:'❄️',glacio:'❄️',
    light:'✨',spectro:'✨',imaginary:'✨',
    shadow:'🌙',havoc:'🌙',dark:'🌙',
    geo:'🪨',earth:'🪨',
    physical:'👊',quantum:'🌀',neutral:'◇'
  },
  roles: {
    'main dps':'⚔️',damage:'⚔️',destruction:'⚔️',
    'sub dps':'🏹',hunt:'🏹',erudition:'🎯',
    support:'✨',harmony:'✨',buffing:'✨',
    healer:'💚',healing:'💚',abundance:'💚',
    shielder:'🛡️',preservation:'🛡️',tank:'🛡️',
    nihility:'🌀',debuffer:'🌀',remembrance:'💠'
  },
  functions: {
    damage:'⚔️',attack:'⚔️',crit:'🎯',support:'✨',buffing:'✨',debuffing:'🌀',
    healing:'💚',defense:'🛡️',protection:'🛡️',energy:'⚡',
    'energy recharge':'⚡','energy regeneration':'⚡'
  },
  types: {
    sword:'🗡️',claymore:'⚔️',greatsword:'⚔️',broadblade:'⚔️',
    bow:'🏹',polearm:'🔱',spear:'🔱',
    catalyst:'📖',rectifier:'🔮', 'light cone':'💠',
    pistols:'🔫',gun:'🔫',gauntlets:'🥊',staff:'🪄'
  }
};

function defaultFrameworkIcon(kind, name) {
  const normalized = typeof name === 'string' ? name.trim().toLowerCase() : '';
  return DEFAULT_ICONS[kind]?.[normalized] || (kind === 'types' ? '⚔️' : '✦');
}
function frameworkIcon(framework, kind, name) {
  if (kind==='functions') return defaultFrameworkIcon(kind,name);
  if (!ICON_FIELDS.includes(kind)) return '✦';
  const icon = framework?.icons?.[kind]?.[name];
  return typeof icon === 'string' && icon.trim() && icon.length <= 16 ?
    icon.trim() : defaultFrameworkIcon(kind, name);
}
function frameworkIconLabel(framework, kind, name) {
  return frameworkIcon(framework, kind, name) + ' ' + name;
}
function weaponProfileLabel(framework,profile) {
  return [['types',profile.type],['functions',profile.role]]
    .filter(([,value])=>value).map(([group,value])=>frameworkIconLabel(framework,group,value)).join(' · ');
}
function combatProfileLabel(framework,profile) {
  return [['roles',profile.role],['elements',profile.element],['types',profile.type]]
    .filter(([,value])=>value).map(([group,value])=>frameworkIconLabel(framework,group,value)).join(' · ');
}
function buildFrameworkIconMap(framework, values = {}) {
  const result = {};
  for (const kind of ICON_FIELDS) {
    result[kind] = {};
    for (const name of framework?.[kind] || []) {
      const value = values?.[kind]?.[name] ?? framework?.icons?.[kind]?.[name];
      if (value != null && (typeof value !== 'string' || value.trim().length > 16 ||
          /[\u0000-\u001f\u007f]/.test(value))) return null;
      Object.defineProperty(result[kind], name, {
        value: typeof value === 'string' && value.trim() ?
          value.trim() : defaultFrameworkIcon(kind, name),
        enumerable: true, configurable: true, writable: true
      });
    }
  }
  return result;
}
function validFrameworkIcons(framework) {
  if (framework?.iconEditUsed != null && typeof framework.iconEditUsed !== 'boolean') return false;
  if (framework?.icons == null) return true;
  if (!framework.icons || typeof framework.icons !== 'object' || Array.isArray(framework.icons)) return false;
  return ICON_FIELDS.every(kind => {
    const icons = framework.icons[kind];
    return icons == null || (!!icons && typeof icons === 'object' && !Array.isArray(icons) &&
      Object.entries(icons).every(([name, icon]) => name.length <= 40 &&
        typeof icon === 'string' && icon.length <= 16 && !/[\u0000-\u001f\u007f]/.test(icon)));
  });
}

// A legacy framework gets one optional cosmetic edit. New games explicitly mark
// their original configuration as complete, so the unlock cannot recur on reload.
function migrateFrameworkIcons(state) {
  const framework = state?.framework;
  if (!framework || typeof framework !== 'object') return false;
  if (typeof framework.iconEditUsed !== 'boolean') framework.iconEditUsed = false;
  framework.icons = buildFrameworkIconMap(framework) || {};
  return true;
}
function applyLegacyFrameworkIcons(state, values) {
  const framework = state?.framework;
  if (!framework || framework.iconEditUsed !== false) return false;
  const icons = buildFrameworkIconMap(framework, values);
  if (!icons) return false;
  framework.icons = icons;
  framework.iconEditUsed = true;
  // Refresh only the cached presentation emoji, never identities or production.
  for (const item of state.items || []) {
    if (item?.t?.endsWith('c') && framework.elements?.includes(item.element))
      item.e = frameworkIcon(framework, 'elements', item.element);
    if (item?.t?.endsWith('w') && framework.types?.includes(item.type))
      item.e = frameworkIcon(framework, 'types', item.type);
  }
  return true;
}

export { combatProfileLabel, weaponProfileLabel, ICON_FIELDS, defaultFrameworkIcon, frameworkIcon, frameworkIconLabel,
  buildFrameworkIconMap, validFrameworkIcons, migrateFrameworkIcons, applyLegacyFrameworkIcons };
