// Fictional production balance. Costs are additional dollars, work is a
// workload multiplier, and quality values change this item only.
const option = (id, label, description, cost, work, quality = {}) => ({
  id, label, description, cost, work, quality
});

export const ROSTER_QUALITIES = {
  visuals: 'Visual appeal',
  identity: 'Identity',
  combat: 'Combat quality',
  polish: 'Polish'
};

export const ROSTER_PRIORITIES = [
  option('balanced', 'Balanced delivery', 'Use the approach at its listed cost and workload.', 0, 1),
  option('quality-focus', 'Quality focus', 'Add a review pass for combat consistency and dependable finishing.', 500, 1.15, { combat: 1, polish: 2 }),
  option('collector-focus', 'Collector focus', 'Spend extra time on presentation and personality, with less emphasis on combat refinement.', 500, 1.15, { visuals: 2, identity: 1, combat: -1 }),
  option('fast-delivery', 'Fast delivery', 'Shorten the finishing pass to free staff sooner, accepting rougher combat and polish.', 0, 0.8, { polish: -2, combat: -1 })
];

export const ROSTER_PIPELINES = {
  character: [
    {
      id: 'concept', name: 'Character concept', role: 'des', weight: 10,
      brief: 'Decide what makes this character memorable and why the roster needs them.',
      options: [
        option('character-brief', 'Complete character brief', 'Document the commissioned identity, combat role and existing feature scope.', 0, 1),
        option('personal-origin', 'Personal origin story', 'Connect a clear motivation to the character’s role, giving their identity more depth.', 1500, 1.25, { identity: 6, polish: 2 }),
        option('role-specialist', 'Role specialist', 'Build the concept around a precise combat purpose with fewer decorative hooks.', 1000, 1.15, { combat: 6, identity: 2, visuals: -2 }),
        option('iconic-persona', 'Iconic persona', 'Lead with a recognizable personality and striking look, leaving less room for combat exploration.', 2000, 1.35, { visuals: 4, identity: 6, combat: -2 }),
        option('team-partner', 'Team partnership concept', 'Design a distinct relationship to existing roles and a useful place in team combinations.', 1250, 1.25, { combat: 5, identity: 3 }),
        option('archetype-library', 'Licensed archetype template', 'Adapt a familiar concept template quickly, at the expense of originality and presentation.', 500, 0.75, { identity: -4, visuals: -2 })
      ]
    },
    {
      id: 'visual', name: 'Visual design', role: 'art', weight: 15,
      brief: 'Choose the silhouette, costume and visual cues that identify the character.',
      options: [
        option('approved-style', 'Studio style sheet', 'Create a complete design using the chosen style and approved concept.', 0, 1),
        option('signature-silhouette', 'Signature silhouette', 'Explore distinctive shapes and poses that remain recognizable in collection screens.', 1800, 1.3, { visuals: 7, identity: 3 }),
        option('combat-readability', 'Combat readability study', 'Separate important shapes and attack cues clearly, keeping ornamental detail restrained.', 1000, 1.2, { combat: 5, polish: 3, visuals: -2 }),
        option('story-costume', 'Story-led costume', 'Use clothing and small details to express the character’s history and personality.', 1500, 1.3, { identity: 6, visuals: 4 }),
        option('showcase-outfit', 'Showcase outfit', 'Emphasize elaborate costume details for promotional art, accepting busier combat visuals.', 2500, 1.45, { visuals: 8, identity: 2, combat: -3 }),
        option('costume-template', 'Costume template adaptation', 'License an established costume base and make a short adaptation pass.', 500, 0.8, { visuals: -3, identity: -3 })
      ]
    },
    {
      id: 'model', name: 'Model creation', role: 'art', weight: 15,
      brief: 'Turn the approved design into a playable asset with an appropriate level of detail.',
      options: [
        option('production-model', 'Production-ready model', 'Build the model to the studio’s normal asset and rig requirements.', 0, 1),
        option('portrait-detail', 'Portrait detail pass', 'Refine the face, hair and materials seen in close-up collection views.', 2000, 1.35, { visuals: 7, identity: 2 }),
        option('performance-budget', 'Performance budget pass', 'Simplify expensive details and verify dependable rendering during busy combat.', 1200, 1.2, { polish: 6, combat: 3, visuals: -2 }),
        option('rig-deformation', 'Rig and deformation study', 'Test demanding poses to reduce clipping and preserve clear movement.', 1500, 1.3, { polish: 6, combat: 3, visuals: 2 }),
        option('material-signature', 'Signature material treatment', 'Develop distinctive surfaces that support the design, with a more demanding asset budget.', 2200, 1.4, { visuals: 6, identity: 4, polish: -2 }),
        option('shared-body', 'Shared body template', 'Adapt a licensed compatible body and rig with fewer bespoke proportions.', 500, 0.75, { visuals: -4, identity: -2 })
      ]
    },
    {
      id: 'kit', name: 'Combat kit design', role: 'des', weight: 20,
      brief: 'Define how the character’s attacks, skills and team role work together.',
      options: [
        option('role-kit', 'Complete role kit', 'Deliver the commissioned combat role and any signature mechanic already in scope.', 0, 1),
        option('team-synergy', 'Team synergy kit', 'Build satisfying interactions with other roles, without relying on raw power alone.', 1800, 1.35, { combat: 7, identity: 3 }),
        option('accessible-rotation', 'Accessible rotation', 'Make the core skill sequence forgiving and its feedback clear for everyday play.', 1000, 1.15, { combat: 5, polish: 5, identity: -2 }),
        option('skill-expression', 'Skill expression kit', 'Reward timing and mastery with distinctive interactions that require extra testing.', 2200, 1.4, { combat: 7, identity: 5, polish: -3 }),
        option('spectacle-kit', 'Spectacle-led kit', 'Emphasize dramatic skill moments and collectible appeal over a consistent combat rhythm.', 2000, 1.3, { visuals: 5, identity: 5, combat: -4 }),
        option('proven-rotation', 'Licensed rotation template', 'Adapt a familiar sequence quickly, sacrificing some character-specific depth.', 500, 0.8, { identity: -4, combat: -2 })
      ]
    },
    {
      id: 'animation', name: 'Animation and effects', role: 'art', weight: 15,
      brief: 'Give the playable kit clear motion, timing and visual feedback.',
      options: [
        option('scope-animation', 'Scope-matched animation', 'Deliver core motion and the unique animation or premium effects commissioned for this item.', 0, 1),
        option('personality-motion', 'Personality in motion', 'Refine acting, poses and transitions so the existing moves express the character’s identity.', 1800, 1.3, { visuals: 5, identity: 6 }),
        option('hit-feedback', 'Hit feedback pass', 'Tune impact timing and readable attack cues for responsive combat.', 1200, 1.2, { combat: 6, polish: 4 }),
        option('showcase-timing', 'Showcase timing pass', 'Polish dramatic pauses and camera-friendly poses, accepting less immediate combat flow.', 2000, 1.35, { visuals: 8, identity: 2, combat: -3 }),
        option('transition-cleanup', 'Transition cleanup', 'Check blends, interruption points and effects timing across the commissioned moves.', 1500, 1.3, { polish: 7, combat: 3 }),
        option('motion-library', 'Motion library adaptation', 'License compatible base motion and use a shorter finishing pass for the agreed scope.', 500, 0.75, { visuals: -3, identity: -2, polish: -2 })
      ]
    },
    {
      id: 'voice', name: 'Voice and audio recording', role: 'art', weight: 10,
      brief: 'Record voice lines when Voice acting was commissioned; otherwise produce core character sounds. Every approach respects that scope.',
      options: [
        option('scope-recording', 'Scope-matched recording', 'Record the commissioned voice lines when included; otherwise finish the required core sounds.', 0, 1),
        option('performance-direction', 'Performance direction', 'Give scoped voice delivery or nonverbal sound cues a more distinctive character identity.', 1800, 1.3, { identity: 7, polish: 2 }),
        option('combat-cues', 'Combat cue clarity', 'Separate the timing and frequency of existing cues so important actions are easy to hear.', 1000, 1.2, { combat: 5, polish: 4 }),
        option('signature-mix', 'Signature sound mix', 'Create a memorable sonic texture for the existing recordings, at some cost to mix clarity.', 1500, 1.25, { identity: 6, polish: -2 }),
        option('recording-cleanup', 'Recording cleanup and mix', 'Remove noise, normalize levels and check repeat playback across all sounds in scope.', 1500, 1.3, { polish: 7, combat: 2 }),
        option('rapid-session', 'Rapid recording session', 'Use a booked template session with fewer retakes; it adds no uncommissioned dialogue.', 500, 0.8, { identity: -3, polish: -4 })
      ]
    },
    {
      id: 'balance', name: 'Combat balancing', role: 'des', weight: 10,
      brief: 'Check whether the finished character is useful, fair and consistent across teams.',
      options: [
        option('role-benchmark', 'Role benchmark pass', 'Tune the character against standard encounters and the intended combat role.', 0, 1),
        option('team-matrix', 'Team matchup matrix', 'Test a broad set of partners and opponents to catch weak interactions and runaway combinations.', 2000, 1.4, { combat: 8, polish: 3 }),
        option('floor-ceiling', 'Skill floor and ceiling', 'Tune both basic and expert play so effort pays off without making everyday use frustrating.', 1500, 1.3, { combat: 7, polish: 3 }),
        option('niche-protection', 'Protect the unique niche', 'Keep the character’s specialty distinct while checking its limits against the wider roster.', 1500, 1.25, { identity: 5, combat: 5 }),
        option('highlight-numbers', 'Highlight encounter tuning', 'Tune around impressive showcase encounters; broader matchup consistency receives less attention.', 1000, 1.15, { identity: 4, combat: -6, polish: -2 }),
        option('benchmark-script', 'Automated benchmark shortcut', 'License a quick numerical test suite and reduce hands-on matchup coverage.', 500, 0.75, { combat: -5, polish: -3 })
      ]
    },
    {
      id: 'qa', name: 'Character quality assurance', role: 'eng', weight: 5,
      brief: 'Verify the complete character before marking it ready for a banner.',
      options: [
        option('release-checklist', 'Release checklist', 'Check the finished character against the studio’s normal release requirements.', 0, 1),
        option('interaction-regression', 'Interaction regression suite', 'Repeat skill, equipment and team interactions to catch failures introduced during production.', 2000, 1.4, { polish: 8, combat: 4 }),
        option('device-sweep', 'Device and performance sweep', 'Verify animation, sound and controls under several performance budgets.', 1500, 1.3, { polish: 7, combat: 2 }),
        option('presentation-audit', 'Presentation continuity audit', 'Check portraits, models, motion and sound against the approved character identity.', 1500, 1.25, { visuals: 4, identity: 3, polish: 4 }),
        option('player-trial', 'Observed player trial', 'Watch representative players use the completed kit and fix confusing interactions.', 2000, 1.4, { combat: 7, polish: 5 }),
        option('smoke-test', 'Contracted smoke test', 'Use a brief external check of the main path with limited edge-case coverage.', 500, 0.75, { polish: -6, combat: -3 })
      ]
    }
  ],
  weapon: [
    {
      id: 'concept', name: 'Weapon concept', role: 'des', weight: 15,
      brief: 'Define the weapon’s identity around its function and weapon type.',
      options: [
        option('weapon-brief', 'Complete weapon brief', 'Document the commissioned weapon type, function and feature scope.', 0, 1),
        option('artifact-history', 'Artifact history', 'Give the weapon a memorable origin and details that reinforce its intended function.', 1500, 1.25, { identity: 7, visuals: 2 }),
        option('function-first', 'Function-first concept', 'Focus the design on a clear practical use with restrained decorative treatment.', 1000, 1.15, { combat: 6, polish: 2, visuals: -2 }),
        option('collector-relic', 'Collector relic concept', 'Develop a striking relic identity for collection appeal, with less emphasis on combat clarity.', 2000, 1.35, { visuals: 5, identity: 6, combat: -2 }),
        option('build-enabler', 'Build-enabling concept', 'Give the weapon a defined place in a useful build without replacing every alternative.', 1500, 1.25, { combat: 6, identity: 4 }),
        option('armory-template', 'Licensed armory template', 'Adapt a familiar weapon concept quickly with fewer distinctive details.', 500, 0.75, { identity: -4, visuals: -2 })
      ]
    },
    {
      id: 'visual', name: 'Weapon visual design', role: 'art', weight: 20,
      brief: 'Choose a recognizable profile and surface language for this weapon type.',
      options: [
        option('weapon-style-sheet', 'Weapon style sheet', 'Develop a complete visual design from the approved weapon concept.', 0, 1),
        option('recognizable-profile', 'Recognizable profile', 'Explore a silhouette that is distinct both in a collection view and during play.', 1800, 1.3, { visuals: 7, identity: 3 }),
        option('functional-readability', 'Functional readability', 'Make the working parts and intended use obvious, keeping embellishment modest.', 1000, 1.2, { combat: 5, polish: 3, visuals: -2 }),
        option('engraved-history', 'History in the details', 'Use engravings and construction details to express the weapon’s origin.', 1500, 1.3, { identity: 6, visuals: 4 }),
        option('ornate-finish', 'Ornate collector finish', 'Emphasize intricate details for close-up presentation, accepting a busier combat silhouette.', 2500, 1.45, { visuals: 8, identity: 3, combat: -3 }),
        option('armory-reskin', 'Armory template adaptation', 'License an existing visual base and make a concise style adaptation.', 500, 0.8, { visuals: -4, identity: -3 })
      ]
    },
    {
      id: 'model', name: 'Weapon asset creation', role: 'art', weight: 20,
      brief: 'Build the weapon asset, attachments and commissioned presentation features.',
      options: [
        option('weapon-production-asset', 'Production-ready asset', 'Build the standard weapon asset and presentation features already in scope.', 0, 1),
        option('inspection-detail', 'Inspection detail pass', 'Refine surfaces and small details that players see while inspecting their collection.', 2000, 1.35, { visuals: 7, identity: 2 }),
        option('grip-fit', 'Grip and attachment fitting', 'Check contact points, mounting and motion to reduce clipping during combat.', 1500, 1.25, { polish: 6, combat: 4 }),
        option('asset-efficiency', 'Efficient asset build', 'Optimize geometry and material use while retaining the weapon’s essential silhouette.', 1200, 1.2, { polish: 6, combat: 2, visuals: -2 }),
        option('material-craft', 'Distinctive material craft', 'Develop memorable finishes and surface contrast with a more demanding asset budget.', 2200, 1.4, { visuals: 6, identity: 5, polish: -2 }),
        option('modular-parts', 'Licensed modular parts', 'Assemble compatible stock components quickly with fewer bespoke details.', 500, 0.75, { visuals: -3, identity: -3, polish: -2 })
      ]
    },
    {
      id: 'function', name: 'Weapon function implementation', role: 'eng', weight: 20,
      brief: 'Implement the chosen weapon function and its interactions with character kits.',
      options: [
        option('function-contract', 'Complete function contract', 'Implement the commissioned function and any signature mechanic already in scope.', 0, 1),
        option('reliable-trigger', 'Reliable trigger rules', 'Make conditions, activation and expiration predictable across supported character kits.', 1500, 1.3, { combat: 6, polish: 5 }),
        option('build-interactions', 'Build interaction support', 'Support useful combinations with other systems without relying only on higher numbers.', 2000, 1.4, { combat: 7, identity: 4 }),
        option('clear-feedback', 'Clear function feedback', 'Explain activation with readable cues and consistent timing for everyday play.', 1200, 1.2, { combat: 4, polish: 6 }),
        option('showcase-proc', 'Showcase activation treatment', 'Emphasize dramatic activation moments, with less attention to edge-case consistency.', 1800, 1.3, { visuals: 5, identity: 5, combat: -3, polish: -2 }),
        option('stock-function', 'Licensed function module', 'Adapt a known module quickly with a shorter integration and edge-case pass.', 500, 0.75, { identity: -3, polish: -4, combat: -2 })
      ]
    },
    {
      id: 'balance', name: 'Weapon balancing', role: 'des', weight: 15,
      brief: 'Tune the weapon’s value across users, builds and encounter types.',
      options: [
        option('function-benchmark', 'Function benchmark pass', 'Tune the weapon against standard use cases for its declared function.', 0, 1),
        option('compatibility-matrix', 'User compatibility matrix', 'Test the function across many compatible characters to reduce weak or excessive pairings.', 2000, 1.4, { combat: 8, polish: 3 }),
        option('build-parity', 'Build parity review', 'Keep several viable build paths while preserving a useful reason to equip this weapon.', 1500, 1.3, { combat: 7, polish: 3 }),
        option('specialist-niche', 'Specialist niche tuning', 'Refine a distinctive use case and check that its strengths have understandable limits.', 1500, 1.25, { identity: 5, combat: 5 }),
        option('showcase-benchmark', 'Showcase benchmark tuning', 'Optimize for impressive demonstration results, with less coverage of ordinary builds.', 1000, 1.15, { identity: 4, combat: -6, polish: -2 }),
        option('spreadsheet-shortcut', 'Numerical audit shortcut', 'Buy a quick numerical audit and reduce hands-on testing of real combat interactions.', 500, 0.75, { combat: -5, polish: -3 })
      ]
    },
    {
      id: 'qa', name: 'Weapon quality assurance', role: 'eng', weight: 10,
      brief: 'Verify the complete weapon before making it available for banners.',
      options: [
        option('weapon-release-check', 'Weapon release checklist', 'Check the finished weapon against normal asset and function release requirements.', 0, 1),
        option('trigger-regression', 'Trigger regression suite', 'Repeat activation, switching and expiration cases to catch inconsistent behavior.', 2000, 1.4, { polish: 8, combat: 4 }),
        option('equipment-compatibility', 'Equipment compatibility sweep', 'Verify fitting, sound and behavior across supported character and weapon combinations.', 1500, 1.3, { polish: 7, combat: 3 }),
        option('collection-audit', 'Collection presentation audit', 'Check the model, description and inspection view against the approved identity.', 1500, 1.25, { visuals: 4, identity: 3, polish: 4 }),
        option('build-trial', 'Observed build trial', 'Watch players equip and use the weapon, then fix confusing function behavior.', 2000, 1.4, { combat: 7, polish: 5 }),
        option('weapon-smoke-test', 'Contracted weapon smoke test', 'Use a brief external check of standard use with limited interaction coverage.', 500, 0.75, { polish: -6, combat: -3 })
      ]
    }
  ]
};
