// Plain-language text for roster creation and production. All source IDs,
// cost values, work multipliers, quality modifiers and saved choices remain intact.
const ROSTER_STAGE_COPY = {
  character: [
    {
      brief: 'What makes this hero special, and why will players remember them?',
      options: {
        'character-brief': ['Keep the original idea', 'Stick to the hero’s planned personality, job in battle and extra features.'],
        'personal-origin': ['Give them a personal story', 'Make the hero feel real with a strong goal, an emotional past and reasons to fight.'],
        'role-specialist': ['Make their battle role stand out', 'Give the hero a clear job on the team instead of focusing on extra decoration.'],
        'iconic-persona': ['Make them unforgettable', 'Give the hero a striking look and personality, even if their fighting style is simpler.'],
        'team-partner': ['Make them work well with others', 'Design the hero around clever team combinations and useful friendships.'],
        'archetype-library': ['Use a familiar hero idea', 'Create the hero faster from a common pattern, with fewer unique touches.']
      }
    },
    {
      brief: 'What should players notice when they first see this hero?',
      options: {
        'approved-style': ['Follow the planned look', 'Create the hero using the style and character idea you already approved.'],
        'signature-silhouette': ['Make them easy to recognize', 'Give the hero a distinctive shape and pose, even from far away.'],
        'combat-readability': ['Make their moves easier to see', 'Use clearer shapes and fewer distractions during busy battles.'],
        'story-costume': ['Tell their story through clothes', 'Use outfits and small details to show where the hero comes from.'],
        'showcase-outfit': ['Give them a spectacular outfit', 'Make the hero look amazing in banners, even if fights become more visually busy.'],
        'costume-template': ['Start with a simple outfit', 'Reuse a familiar costume base to save time, but make the hero less unique.']
      }
    },
    {
      brief: 'How detailed should this hero look inside the game?',
      options: {
        'production-model': ['Build the standard hero', 'Make a complete playable hero with the usual level of detail.'],
        'portrait-detail': ['Improve the face and hair', 'Make the hero look especially good in close-up portraits and collection screens.'],
        'performance-budget': ['Keep battles running smoothly', 'Use simpler details so this hero does not slow the game during big fights.'],
        'rig-deformation': ['Fix awkward character movement', 'Make sure clothes and body parts move naturally without looking broken.'],
        'material-signature': ['Give them special visual details', 'Add distinctive fabrics, metals and finishes to help the hero stand out.'],
        'shared-body': ['Use a ready-made body base', 'Finish the hero faster with a familiar base, at the cost of some originality.']
      }
    },
    {
      brief: 'How should this hero feel when players use them in battle?',
      options: {
        'role-kit': ['Use their planned abilities', 'Give the hero the attacks and skills already included in their design.'],
        'team-synergy': ['Make teamwork more rewarding', 'Create satisfying combos with other heroes instead of just bigger damage.'],
        'accessible-rotation': ['Make abilities easy to use', 'Let casual players use the hero well without memorizing complicated combos.'],
        'skill-expression': ['Reward skilled play', 'Give experienced players powerful moves that take good timing and practice.'],
        'spectacle-kit': ['Make their attacks spectacular', 'Give the hero dramatic abilities that look great, even if fighting feels less consistent.'],
        'proven-rotation': ['Use a familiar skill pattern', 'Make abilities faster from a proven pattern, with less unique personality.']
      }
    },
    {
      brief: 'How should the hero move and show off their powers?',
      options: {
        'scope-animation': ['Make the planned animations', 'Finish the movements and special effects included in the hero’s original plan.'],
        'personality-motion': ['Show their personality in motion', 'Give the hero expressive poses, reactions and movements that match who they are.'],
        'hit-feedback': ['Make attacks feel satisfying', 'Help players feel each hit with clear, responsive movement and effects.'],
        'showcase-timing': ['Make ultimate moves dramatic', 'Add exciting pauses and camera moments, even if some moves feel slower to use.'],
        'transition-cleanup': ['Make animations flow better', 'Stop awkward jumps when the hero changes from one move to another.'],
        'motion-library': ['Reuse common animations', 'Finish movement faster with shared animations, but lose some individuality.']
      }
    },
    {
      brief: 'What should players hear when they use this hero?',
      options: {
        'scope-recording': ['Record the planned sounds', 'Finish the voices and battle sounds included in the hero’s original plan.'],
        'performance-direction': ['Give them a memorable voice', 'Make their lines or battle sounds show more personality.'],
        'combat-cues': ['Make battle sounds clearer', 'Help players hear when attacks and abilities happen.'],
        'signature-mix': ['Give them a signature sound', 'Make their voice and abilities sound unique, even if some sounds are less clear.'],
        'recording-cleanup': ['Make every sound cleaner', 'Remove noisy or uneven audio so sounds are comfortable to hear repeatedly.'],
        'rapid-session': ['Record quickly', 'Finish the planned audio faster, with fewer takes and less polish.']
      }
    },
    {
      brief: 'How can you make this hero useful without making battles unfair?',
      options: {
        'role-benchmark': ['Check their normal strength', 'Make sure the hero performs properly in their planned team role.'],
        'team-matrix': ['Try many team combinations', 'Test the hero with lots of teammates to catch weak or overpowered combos.'],
        'floor-ceiling': ['Make beginners and experts happy', 'Keep the hero easy to start using while rewarding players who master them.'],
        'niche-protection': ['Protect what makes them unique', 'Keep the hero’s special strength useful without making everyone else irrelevant.'],
        'highlight-numbers': ['Make showcase battles impressive', 'Tune the hero for exciting demonstrations, with less attention to everyday balance.'],
        'benchmark-script': ['Run a quick strength check', 'Save time with basic numbers instead of testing lots of real battles.']
      }
    },
    {
      brief: 'What should you double-check before releasing this hero?',
      options: {
        'release-checklist': ['Check the basics', 'Make sure the hero’s main abilities, appearance and sounds work before launch.'],
        'interaction-regression': ['Test all their ability combinations', 'Look for bugs when abilities, teammates and equipment work together.'],
        'device-sweep': ['Check on different devices', 'Make sure the hero’s movement, controls and sounds work across common devices.'],
        'presentation-audit': ['Make their look feel consistent', 'Check that portraits, animations and sounds match the hero’s character.'],
        'player-trial': ['Watch real players try them', 'Find confusing abilities by watching players use the hero for the first time.'],
        'smoke-test': ['Do a quick final check', 'Check only the most obvious problems to finish faster, but risk missing others.']
      }
    }
  ],
  weapon: [
    {
      brief: 'Why would players want to equip or collect this weapon?',
      options: {
        'weapon-brief': ['Stick to the original weapon idea', 'Give the weapon the look and abilities already planned.'],
        'artifact-history': ['Give the weapon a legend', 'Make the weapon memorable with a story behind its powers.'],
        'function-first': ['Make its purpose clear', 'Focus on helping its wielder in battle rather than on extra decoration.'],
        'collector-relic': ['Make it feel rare and special', 'Give the weapon an eye-catching look that collectors will want.'],
        'build-enabler': ['Make it useful in new teams', 'Give players more ways to build heroes without replacing every other weapon.'],
        'armory-template': ['Use a familiar weapon idea', 'Finish the weapon faster with a common design and fewer unique details.']
      }
    },
    {
      brief: 'How should this weapon look to players?',
      options: {
        'weapon-style-sheet': ['Follow the planned weapon look', 'Make the weapon’s appearance match its original idea.'],
        'recognizable-profile': ['Make its shape easy to spot', 'Give the weapon a distinctive outline that stands out in menus and fights.'],
        'functional-readability': ['Show how it works', 'Use clear shapes so players can understand the weapon’s purpose.'],
        'engraved-history': ['Tell its story with details', 'Add markings and decorations that reveal where the weapon came from.'],
        'ornate-finish': ['Give it an elaborate appearance', 'Make the weapon beautiful up close, even if its shape becomes busy in battle.'],
        'armory-reskin': ['Reuse a weapon appearance', 'Create the weapon faster from an existing look, with fewer unique details.']
      }
    },
    {
      brief: 'How detailed and comfortable to use should the finished weapon be?',
      options: {
        'weapon-production-asset': ['Make the standard weapon', 'Create the complete weapon at the planned level of detail.'],
        'inspection-detail': ['Add beautiful close-up details', 'Make the weapon more satisfying to inspect in collection menus.'],
        'grip-fit': ['Make it fit heroes properly', 'Stop the weapon from clipping through hands and bodies during attacks.'],
        'asset-efficiency': ['Keep battles running smoothly', 'Make the weapon lighter on devices while keeping its main look.'],
        'material-craft': ['Use special materials', 'Give the weapon memorable surfaces and finishes that stand out.'],
        'modular-parts': ['Use ready-made weapon parts', 'Put the weapon together faster, but with fewer original touches.']
      }
    },
    {
      brief: 'What should happen when players equip and use this weapon?',
      options: {
        'function-contract': ['Use its planned effect', 'Make the weapon do what its original design promises.'],
        'reliable-trigger': ['Make its ability reliable', 'Ensure its special effect activates and ends when players expect it to.'],
        'build-interactions': ['Create new team combos', 'Make the weapon work in interesting ways with different heroes and abilities.'],
        'clear-feedback': ['Show when its power activates', 'Give players obvious sounds and effects when the weapon does something special.'],
        'showcase-proc': ['Make special effects spectacular', 'Show off its power with exciting effects, even if rare problems get less testing.'],
        'stock-function': ['Reuse an existing ability', 'Create the weapon effect faster, with less unique behavior and polish.']
      }
    },
    {
      brief: 'How strong and useful should the weapon feel with different heroes?',
      options: {
        'function-benchmark': ['Check its normal strength', 'Make sure the weapon does its intended job in everyday battles.'],
        'compatibility-matrix': ['Test it with many heroes', 'Check that the weapon works fairly with different characters and team builds.'],
        'build-parity': ['Keep different builds useful', 'Make sure players still have good alternatives to this weapon.'],
        'specialist-niche': ['Give it a special purpose', 'Make the weapon excellent at one job without dominating everything.'],
        'showcase-benchmark': ['Make showcase damage look impressive', 'Tune for dramatic test battles, with less attention to common situations.'],
        'spreadsheet-shortcut': ['Use a quick number check', 'Finish faster with basic calculations instead of testing many real fights.']
      }
    },
    {
      brief: 'What should you check before putting this weapon on a banner?',
      options: {
        'weapon-release-check': ['Check the basics', 'Make sure the weapon looks right and its main ability works.'],
        'trigger-regression': ['Check special ability bugs', 'Test how the weapon activates, ends and works when switching heroes.'],
        'equipment-compatibility': ['Try it with different characters', 'Check its appearance, sounds and effects across compatible heroes.'],
        'collection-audit': ['Make its collection page look right', 'Ensure the model and description match the weapon players expect.'],
        'build-trial': ['Watch players try it', 'Fix confusing effects after seeing players equip and use the weapon.'],
        'weapon-smoke-test': ['Do a quick final check', 'Check common uses quickly, but risk missing unusual problems.']
      }
    }
  ]
};
const ROSTER_PRIORITY_COPY = {
  balanced: ['Balanced', 'Use the normal schedule and budget.'],
  'quality-focus': ['Make it feel better to play', 'Spend a little more time improving controls, combat and reliability.'],
  'collector-focus': ['Make it more collectible', 'Spend a little more time on appearance and personality instead of combat polish.'],
  'fast-delivery': ['Finish it sooner', 'Speed up this step, but accept less polished results.']
};
const ROSTER_FEATURE_COPY = {
  'Unique animation': ['Unique animation', 'Give this character or weapon a memorable special movement.'],
  'Voice acting': ['Voice acting', 'Include character dialogue or voiced moments in the production plan.'],
  'Signature mechanic': ['Special ability', 'Add a distinctive gameplay feature to make this creation stand out.'],
  'Personal story / lore': ['Personal story', 'Give this character or weapon a story that players can discover.'],
  'Premium effects': ['Extra visual effects', 'Add more spectacular effects to abilities and showcase scenes.']
};
const ROSTER_DETAIL_OPTIONS = [
  { value: 0, label: 'Standard', description: 'A complete creation with the normal cost and schedule.' },
  { value: 1, label: 'Detailed', description: 'Extra polish and appeal. Adds half the base cost and work.' },
  { value: 2, label: 'Showpiece', description: 'The most ambitious look and feel. Doubles the base cost and work.' }
];

function rosterStageBrief(kind, index, fallback) {
  return ROSTER_STAGE_COPY[kind]?.[index]?.brief || fallback;
}
function friendlyRosterOption(kind, index, option) {
  if (!option) return option;
  const copy = ROSTER_STAGE_COPY[kind]?.[index]?.options?.[option.id];
  return copy ? { ...option, label: copy[0], description: copy[1] } : option;
}
function friendlyRosterPriority(option) {
  if (!option) return option;
  const copy = ROSTER_PRIORITY_COPY[option.id];
  return copy ? { ...option, label: copy[0], description: copy[1] } : option;
}
function friendlyRosterFeature(feature) {
  const copy = ROSTER_FEATURE_COPY[feature?.[0]];
  return copy ? { name: copy[0], description: copy[1] } :
    { name: feature?.[0] || '', description: 'An optional extra for this creation.' };
}
function rosterQuickOptions(options) {
  const ranked = [
    [...options].sort((a, b) => a.cost - b.cost || a.work - b.work),
    [...options].sort((a, b) =>
      (b.quality.combat || 0) + (b.quality.polish || 0) -
      (a.quality.combat || 0) - (a.quality.polish || 0) || a.cost - b.cost),
    [...options].sort((a, b) =>
      (b.quality.visuals || 0) + (b.quality.identity || 0) -
      (a.quality.visuals || 0) - (a.quality.identity || 0) || a.cost - b.cost)
  ];
  const featured = [];
  for (const rank of ranked) {
    const item = rank.find(option => !featured.some(pick => pick.id === option.id));
    if (item) featured.push(item);
  }
  return { featured, other: options.filter(option => !featured.some(pick => pick.id === option.id)) };
}
function rosterCopyCoverage(pipelines, priorities, features) {
  const missing = [];
  for (const [kind, stages] of Object.entries(pipelines)) {
    stages.forEach((stage, index) => {
      const text = ROSTER_STAGE_COPY[kind]?.[index];
      if (!text?.brief) missing.push(kind + ':' + index + ':brief');
      stage.options.forEach(option => {
        if (!text?.options?.[option.id]) missing.push(kind + ':' + index + ':' + option.id);
      });
      for (const id of Object.keys(text?.options || {})) {
        if (!stage.options.some(option => option.id === id)) missing.push(kind + ':' + index + ':unknown:' + id);
      }
    });
  }
  for (const option of priorities) if (!ROSTER_PRIORITY_COPY[option.id]) missing.push('priority:' + option.id);
  for (const feature of features) if (!ROSTER_FEATURE_COPY[feature[0]]) missing.push('feature:' + feature[0]);
  return missing;
}
export { ROSTER_STAGE_COPY, ROSTER_PRIORITY_COPY, ROSTER_FEATURE_COPY, ROSTER_DETAIL_OPTIONS,
  rosterStageBrief, friendlyRosterOption, friendlyRosterPriority, friendlyRosterFeature,
  rosterQuickOptions, rosterCopyCoverage };
