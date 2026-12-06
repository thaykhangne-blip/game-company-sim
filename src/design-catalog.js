// Fictional balance values: extra dollars, workload multiplier,
// satisfaction points and banner-sales percentage points.
const option = (id, label, description, cost, work, satisfaction, sales) => ({
  id, label, description, cost, work, satisfaction, sales
});

export const DESIGN_PRIORITIES = [
  option('balanced', 'Balanced delivery', 'Keep the selected approach at its listed budget and workload.', 0, 1, 0, 0),
  option('player-care', 'Player care', 'Spend extra time on clarity and comfort, giving up some sales emphasis.', 750, 1.1, 0.35, -0.4),
  option('collector-focus', 'Collector appeal', 'Polish the character and collection hooks, with less attention to everyday convenience.', 1000, 1.15, -0.15, 0.8),
  option('fast-delivery', 'Fast delivery', 'Reduce the finishing pass to ship sooner, at a cost to reception and sales appeal.', 0, 0.8, -0.35, -0.3)
];

export const STAGE_DESIGNS = {
  'gameplay:0': {
    brief: 'Choose the combat loop players will return to and the reason they will want new units.',
    options: [
      option('action-combat', 'Action combat', 'Responsive dodges and skill combos make new movesets attractive, with extra implementation work.', 1000, 1.15, 0.45, 1.4),
      option('turn-based', 'Turn-based combat', 'Readable turns make team planning comfortable and give new roles a clear purpose.', 750, 1.1, 0.65, 0.9),
      option('tactical-grid', 'Tactical grid', 'Positioning and terrain reward careful play, while characters share more interchangeable roles.', 1500, 1.25, 0.7, 0.6),
      option('auto-battle', 'Auto battle', 'A quick-to-build team loop puts collection up front, with less direct player control.', 0, 0.8, -0.2, 0.8),
      option('element-reactions', 'Elemental reactions', 'Element combinations encourage roster experimentation and valuable team pairings.', 2000, 1.3, 0.5, 1.8),
      option('rhythm-combos', 'Rhythm combos', 'Timing-based attacks give featured units memorable showcases but demand more tuning.', 2500, 1.35, 0.3, 2.1)
    ]
  },
  'gameplay:1': {
    brief: 'Decide which part of the playable prototype gets the most evidence and polish.',
    options: [
      option('combat-sandbox', 'Combat sandbox', 'Test a small repeatable arena to establish the core feel without expensive presentation.', 0, 0.9, 0.3, 0.2),
      option('vertical-slice', 'Polished vertical slice', 'Build one complete mission that connects combat, characters and rewards.', 1800, 1.3, 0.45, 1.4),
      option('first-hour', 'First-hour tutorial', 'Test onboarding and early victories so new players understand the game quickly.', 1200, 1.15, 0.85, 0.1),
      option('character-trial', 'Character trial room', 'Give each prototype unit a focused trial that highlights its collection appeal.', 2000, 1.2, 0.3, 1.8),
      option('device-proof', 'Device feasibility build', 'Validate controls and performance on modest hardware before expanding the experience.', 900, 1.1, 0.8, -0.1),
      option('pitch-demo', 'Showcase demo', 'Prioritize a short impressive demonstration over a thoroughly tested play session.', 0, 0.8, -0.45, 1.2)
    ]
  },
  'gameplay:2': {
    brief: 'Choose how players progress and how much a growing collection matters.',
    options: [
      option('team-synergy', 'Team synergy paths', 'Reward complementary roles so a new unit can open another viable team.', 1200, 1.1, 0.45, 1.5),
      option('horizontal-builds', 'Horizontal build variety', 'Expand playstyles without making old favorites obsolete, reducing pressure to replace them.', 1800, 1.25, 0.9, 0.2),
      option('weapon-mastery', 'Weapon mastery tracks', 'Give weapon families distinct mastery rewards and more prominent roster value.', 1200, 1.15, 0.35, 1.6),
      option('gear-grind', 'Deep gear grind', 'Use a repeatable upgrade chase with stronger purchase pressure and a heavier daily burden.', 0, 0.9, -0.5, 1.4),
      option('catch-up', 'Catch-up progression', 'Help returning players bring a favorite team up to speed without constant new acquisitions.', 1500, 1.2, 0.9, -0.4),
      option('collection-milestones', 'Collection milestones', 'Celebrate roster breadth with curated milestones and prominent collection goals.', 2200, 1.25, 0.25, 2)
    ]
  },
  'gameplay:3': {
    brief: 'Choose how the combat design becomes a dependable, repeatable game mode.',
    options: [
      option('solo-campaign', 'Solo campaign foundation', 'Keep implementation focused on reliable personal progress and a simple mode structure.', 0, 1, 0.45, 0.25),
      option('co-op-raids', 'Co-op raid framework', 'Make complementary team roles visible in shared challenges at a higher integration cost.', 2200, 1.35, 0.6, 1.3),
      option('async-challenges', 'Asynchronous challenges', 'Let players compare team results without the full cost of live multiplayer.', 1000, 1.1, 0.25, 1.25),
      option('boss-rotation', 'Rotating boss encounters', 'Create repeatable matchups that make several roster specialities useful.', 1500, 1.2, 0.35, 1.65),
      option('exploration', 'Exploration and discovery', 'Favor relaxed exploration and reusable traversal over frequent combat showcases.', 1800, 1.3, 0.85, 0.1),
      option('ranked-ladder', 'Ranked competition', 'Emphasize competitive team optimization, increasing acquisition pressure and frustration.', 800, 1.15, -0.55, 2.1)
    ]
  },
  'gameplay:4': {
    brief: 'Decide which player experience receives the strongest final balance pass.',
    options: [
      option('difficulty-sweep', 'Difficulty sweep', 'Tune obvious spikes across the existing encounters with a focused review.', 0, 0.9, 0.45, 0.1),
      option('accessibility', 'Accessibility playtests', 'Review timing, input and readability barriers so more players can enjoy their teams.', 1300, 1.2, 1, -0.15),
      option('roster-parity', 'Roster parity testing', 'Keep older and lower-rarity units useful, easing pressure to buy replacements.', 1500, 1.25, 0.9, -0.45),
      option('featured-showcase', 'Featured-unit tuning', 'Make new units feel impressive in showcase encounters, with less attention to roster parity.', 900, 1.1, -0.45, 2),
      option('new-player-lab', 'New-player observation', 'Watch fresh players learn the combat loop and repair confusing early decisions.', 1000, 1.15, 0.85, 0.25),
      option('endgame-lab', 'Endgame strategy lab', 'Test demanding team combinations that reward mastery and specialized collections.', 1700, 1.3, 0.5, 1.2)
    ]
  },
  'story:0': {
    brief: 'Choose a world foundation that gives players a reason to care about the roster.',
    options: [
      option('high-fantasy', 'High-fantasy kingdoms', 'Use a familiar adventure setting with clear factions and straightforward character hooks.', 0, 1, 0.35, 0.6),
      option('space-frontier', 'Space frontier', 'Build rival colonies and exploration mysteries around a varied cast.', 1300, 1.2, 0.45, 1.3),
      option('urban-mystery', 'Urban supernatural mystery', 'Tie intimate character secrets to a modern city and recurring investigations.', 1000, 1.15, 0.7, 0.9),
      option('mythic-generations', 'Mythic generations', 'Develop intersecting legends that give each faction a rich history.', 1800, 1.3, 0.9, 0.7),
      option('faction-war', 'Faction rivalry', 'Give opposing factions strong identities and clear reasons to collect their representatives.', 1600, 1.2, 0.35, 1.8),
      option('character-anthology', 'Character anthology', 'Build flexible self-contained backgrounds quickly, sacrificing some world cohesion.', 0, 0.8, -0.25, 1.05)
    ]
  },
  'story:1': {
    brief: 'Set the narrative structure and how characters enter the ongoing story.',
    options: [
      option('linear-campaign', 'Linear campaign', 'Deliver a coherent main adventure with a predictable writing workload.', 0, 1, 0.5, 0.35),
      option('branching-paths', 'Branching character paths', 'Let players spend more time with chosen characters through meaningful route variations.', 2200, 1.4, 0.85, 1.1),
      option('episodic-arcs', 'Episodic arcs', 'Give each release a focused story arc and a natural featured-character spotlight.', 1400, 1.2, 0.45, 1.55),
      option('ensemble-story', 'Ensemble narrative', 'Share the story across the cast, supporting attachment to a broad collection.', 1700, 1.3, 0.7, 1.3),
      option('mystery-seasons', 'Seasonal mystery', 'Use carefully planned clues and reveals to sustain interest between updates.', 1800, 1.3, 0.9, 0.65),
      option('banner-vignettes', 'Banner vignettes', 'Write short promotional appearances quickly, with less narrative depth.', 0, 0.8, -0.5, 1.65)
    ]
  },
  'story:2': {
    brief: 'Choose the quest content that will build attachment or keep the schedule lean.',
    options: [
      option('main-quest', 'Main-quest focus', 'Concentrate writing on the central adventure and avoid an oversized quest list.', 0, 0.95, 0.5, 0.35),
      option('bond-episodes', 'Character bond episodes', 'Develop personal conflicts and relationships that give featured units emotional value.', 1800, 1.25, 0.65, 1.85),
      option('world-sidequests', 'World sidequests', 'Show ordinary lives and consequences beyond the playable cast.', 1200, 1.2, 0.9, 0.2),
      option('choice-quests', 'Choice-driven quests', 'Give players branching resolutions and room to express their preferred role.', 2000, 1.4, 0.95, 0.65),
      option('faction-contracts', 'Faction contracts', 'Connect repeatable missions to faction loyalty and collection identity.', 900, 1.1, 0.3, 1.3),
      option('repeatable-dialogue', 'Reusable mission scripts', 'Reuse short quest templates to deliver content faster, with less memorable writing.', 0, 0.8, -0.4, 0.15)
    ]
  },
  'story:3': {
    brief: 'Decide how the written story is presented inside the game.',
    options: [
      option('text-portraits', 'Text and portraits', 'Use a readable dialogue presentation that is straightforward to integrate.', 0, 0.9, 0.3, 0.3),
      option('cinematic-scenes', 'Cinematic scenes', 'Stage dramatic character moments that double as strong promotional material.', 2400, 1.4, 0.65, 1.75),
      option('interactive-dialogue', 'Interactive dialogue', 'Let players choose responses and feel involved in the conversation.', 1400, 1.25, 0.85, 0.7),
      option('voice-first', 'Voice-led presentation', 'Give character performances priority through paced scenes and expressive delivery.', 2000, 1.3, 0.55, 1.7),
      option('skip-and-recap', 'Skip, backlog and recap', 'Respect different reading speeds while making missed story easy to revisit.', 900, 1.1, 1, -0.1),
      option('ambient-story', 'Ambient world dialogue', 'Spread story through exploration chatter and environmental encounters.', 1600, 1.3, 0.85, 0.45)
    ]
  },
  'story:4': {
    brief: 'Choose the strongest editorial check before the narrative ships.',
    options: [
      option('continuity', 'Continuity review', 'Catch contradictions in the main plot and character history.', 0, 1, 0.5, 0.25),
      option('localization', 'Localization review', 'Review tone, terminology and cultural clarity across the supported text.', 1600, 1.25, 0.95, 0.5),
      option('pacing', 'Pacing and length review', 'Trim repetitive scenes and make major story beats easier to enjoy.', 1000, 1.15, 0.85, 0.3),
      option('character-consistency', 'Character voice review', 'Keep the cast recognizable so personal stories reinforce collection appeal.', 1400, 1.2, 0.65, 1.45),
      option('emotional-readthrough', 'Emotional read-through', 'Refine the scenes that establish attachment to the featured cast.', 1700, 1.3, 0.75, 1.55),
      option('light-proofread', 'Essential proofreading', 'Fix obvious mistakes quickly while leaving deeper narrative issues for later.', 0, 0.8, -0.35, -0.1)
    ]
  },
  'art:0': {
    brief: 'Choose an art direction that the team can sustain across future roster releases.',
    options: [
      option('clean-anime', 'Clean anime style', 'Use clear silhouettes and consistent rendering for a manageable character pipeline.', 0, 1, 0.35, 0.85),
      option('painterly-fantasy', 'Painterly fantasy', 'Invest in rich atmosphere and distinctive illustrated characters.', 1800, 1.3, 0.7, 1.5),
      option('stylized-3d', 'Stylized 3D', 'Build expressive models designed for attractive animation and rotation views.', 2000, 1.35, 0.55, 1.85),
      option('pixel-craft', 'Detailed pixel art', 'Create readable, lightweight assets with a carefully authored visual identity.', 1200, 1.2, 0.9, 0.5),
      option('fashion-editorial', 'Fashion-led character art', 'Put costumes and character individuality at the center of the visual identity.', 1700, 1.25, 0.3, 2.2),
      option('minimal-flat', 'Minimal flat style', 'Use simple shapes to keep the pipeline fast, with fewer premium presentation hooks.', 0, 0.8, 0.1, -0.35)
    ]
  },
  'art:1': {
    brief: 'Choose where concept art spends its exploration budget.',
    options: [
      option('character-sheets', 'Character turnarounds', 'Give production clear views and proportions for each planned unit.', 0, 1, 0.35, 0.65),
      option('silhouette-lab', 'Silhouette exploration', 'Make characters recognizable in combat and collection screens.', 1100, 1.15, 0.65, 1.4),
      option('environment-boards', 'Environment concept boards', 'Strengthen location identity and the sense of exploring a coherent world.', 1300, 1.2, 0.9, 0.25),
      option('costume-variants', 'Costume and accessory studies', 'Explore memorable details that make featured characters feel collectible.', 1700, 1.3, 0.35, 2),
      option('expression-sheets', 'Expression and personality sheets', 'Give artists a shared language for the cast’s emotions and mannerisms.', 1500, 1.25, 0.75, 1.25),
      option('shared-moodboard', 'Shared visual moodboard', 'Align the team quickly around a limited set of references and motifs.', 0, 0.8, -0.15, 0.25)
    ]
  },
  'art:2': {
    brief: 'Choose the asset pipeline and where the final detail budget goes.',
    options: [
      option('reusable-sprites', 'Reusable 2D sprites', 'Build a consistent sprite pipeline with controlled detail and predictable workload.', 0, 0.95, 0.3, 0.55),
      option('detailed-models', 'Detailed 3D models', 'Give featured units high-detail models that reward close inspection.', 2300, 1.4, 0.5, 2.1),
      option('hybrid-assets', 'Hybrid 2D and 3D', 'Combine expressive portraits with practical combat models.', 1600, 1.25, 0.7, 1.5),
      option('environment-detail', 'Environment detail pass', 'Spend the asset budget on richer spaces and more varied exploration.', 1700, 1.3, 1, 0.2),
      option('character-detail', 'Character detail pass', 'Prioritize faces, outfits and signature equipment over background variety.', 1800, 1.3, 0.3, 2.25),
      option('shared-kits', 'Shared modular kits', 'Reuse more components to finish quickly, making some assets feel familiar.', 0, 0.8, -0.25, -0.1)
    ]
  },
  'art:3': {
    brief: 'Choose the animation and effects work players will notice most often.',
    options: [
      option('skeletal-motion', 'Efficient skeletal animation', 'Use a consistent reusable rig with clear action timing.', 0, 0.95, 0.35, 0.45),
      option('signature-ultimates', 'Signature ultimate sequences', 'Give featured characters memorable high-impact showcase moments.', 2200, 1.4, 0.45, 2.3),
      option('combat-readability', 'Readable combat effects', 'Make attack cues and enemy threats easy to distinguish in busy fights.', 1200, 1.15, 1, 0.2),
      option('personality-idles', 'Personality and idle animations', 'Add small character-specific performances that strengthen attachment.', 1600, 1.25, 0.6, 1.8),
      option('hand-drawn-motion', 'Hand-drawn animation accents', 'Give key attacks and reactions a distinctive authored look.', 2100, 1.35, 0.7, 1.4),
      option('shared-effects', 'Shared effects library', 'Finish with reusable effects that communicate actions but offer fewer unique hooks.', 0, 0.8, -0.2, -0.2)
    ]
  },
  'art:4': {
    brief: 'Choose how assets reach players’ devices without losing their appeal.',
    options: [
      option('texture-atlases', 'Texture atlas pipeline', 'Pack assets efficiently using a straightforward integration process.', 0, 0.95, 0.4, 0.2),
      option('streaming', 'Seamless asset streaming', 'Reduce visible loading interruptions when players move through the game.', 1800, 1.3, 1, 0.4),
      option('adaptive-detail', 'Adaptive detail levels', 'Keep presentation responsive across a wider range of devices.', 1500, 1.25, 1, 0.3),
      option('showcase-cache', 'Character showcase caching', 'Make model previews and featured-character screens load with fewer interruptions.', 1200, 1.15, 0.4, 1.55),
      option('premium-textures', 'High-resolution character packs', 'Offer a richer close-up roster presentation at a larger content and testing cost.', 1700, 1.3, 0.2, 1.9),
      option('compact-download', 'Compact download package', 'Reduce the initial content footprint and make the first session easier to start.', 900, 1.1, 0.85, -0.1)
    ]
  },
  'audio:0': {
    brief: 'Choose an audio identity and the role music plays in character attachment.',
    options: [
      option('ambient-score', 'Ambient score', 'Use a restrained sound palette that supports long, relaxed sessions.', 0, 0.95, 0.6, 0.15),
      option('orchestral', 'Orchestral adventure', 'Build a grand musical identity around important battles and story moments.', 1700, 1.25, 0.65, 1.1),
      option('electronic', 'Electronic energy', 'Give combat and promotional sequences a strong rhythmic identity.', 1200, 1.15, 0.4, 1.35),
      option('character-themes', 'Character theme identity', 'Let recurring motifs make featured characters easy to recognize and remember.', 1800, 1.3, 0.6, 1.8),
      option('regional-palettes', 'Regional sound palettes', 'Make each setting feel distinct through instruments and atmosphere.', 1600, 1.3, 0.95, 0.3),
      option('compact-library', 'Compact sound library', 'Ship a small reusable musical set quickly, accepting more repetition.', 0, 0.8, -0.4, -0.2)
    ]
  },
  'audio:1': {
    brief: 'Choose where the music composition schedule spends its effort.',
    options: [
      option('core-loops', 'Core gameplay loops', 'Compose a focused set of tracks for the most common activities.', 0, 1, 0.35, 0.3),
      option('adaptive-score', 'Adaptive combat score', 'Layer music around combat intensity so encounters feel more responsive.', 2000, 1.35, 0.95, 0.65),
      option('character-singles', 'Character spotlight tracks', 'Compose memorable themes for featured-unit introductions and trailers.', 1900, 1.3, 0.45, 2),
      option('story-suite', 'Narrative music suite', 'Support the main emotional beats with distinct scene-specific arrangements.', 1600, 1.25, 0.9, 0.7),
      option('boss-anthems', 'Boss battle anthems', 'Make major encounters stand out with dramatic, replayable tracks.', 1800, 1.3, 0.75, 1.15),
      option('library-arrangements', 'Library arrangements', 'Adapt a small existing-style music library to keep composition time low.', 0, 0.8, -0.2, 0.1)
    ]
  },
  'audio:2': {
    brief: 'Choose the sound-effect detail that makes play feel clear or collectible.',
    options: [
      option('combat-basics', 'Core combat effects', 'Give common attacks, hits and rewards a clear basic sound set.', 0, 0.95, 0.4, 0.25),
      option('weapon-signatures', 'Signature weapon sounds', 'Make weapon families and featured equipment recognizable by ear.', 1400, 1.2, 0.5, 1.65),
      option('world-foley', 'Environmental foley', 'Add detailed movement and location sounds that make exploration feel grounded.', 1500, 1.25, 0.95, 0.1),
      option('readable-cues', 'Accessible combat cues', 'Separate danger, ability and status cues so important information is easier to hear.', 1200, 1.2, 1, 0.15),
      option('reward-sounds', 'Reward and collection stingers', 'Make reveals and collection milestones feel more celebratory.', 900, 1.1, 0.2, 1.75),
      option('shared-effects', 'Shared sound bank', 'Reuse a compact sound bank to finish quickly, accepting less character distinction.', 0, 0.8, -0.3, -0.1)
    ]
  },
  'audio:3': {
    brief: 'Choose how audio reacts to play and how much control players receive.',
    options: [
      option('stereo-mix', 'Reliable stereo mix', 'Integrate a consistent mix without complex runtime audio behavior.', 0, 0.95, 0.4, 0.2),
      option('spatial-audio', 'Spatial audio', 'Improve positional clarity and the sense of space during exploration and combat.', 1600, 1.3, 0.9, 0.45),
      option('adaptive-transitions', 'Adaptive music transitions', 'Move smoothly between exploration, combat and character highlights.', 1800, 1.3, 0.75, 1.1),
      option('voice-priority', 'Voice priority mixing', 'Keep character performances clear even during busy scenes and abilities.', 1400, 1.2, 0.65, 1.5),
      option('player-controls', 'Detailed audio controls', 'Offer separate mix controls and useful defaults for different listening preferences.', 900, 1.15, 1, -0.15),
      option('simple-triggers', 'Simple audio triggers', 'Use direct event-to-sound hookups for a faster integration pass.', 0, 0.8, -0.25, 0.1)
    ]
  },
  'audio:4': {
    brief: 'Choose the listening conditions and presentation moments to verify most closely.',
    options: [
      option('loudness', 'Loudness consistency', 'Normalize abrupt level differences across the core content.', 0, 0.95, 0.5, 0.15),
      option('device-matrix', 'Device listening matrix', 'Check small speakers, headphones and common playback conditions.', 1400, 1.25, 1, 0.3),
      option('accessibility-review', 'Audio accessibility review', 'Review alternate cues and settings for players who cannot rely on every sound.', 1500, 1.3, 1, -0.1),
      option('showcase-mastering', 'Character showcase mastering', 'Polish the musical and vocal moments used to introduce the roster.', 1200, 1.2, 0.35, 1.7),
      option('fatigue-testing', 'Long-session listening test', 'Reduce repetitive or harsh sounds that become tiring over extended play.', 1100, 1.2, 0.95, 0.1),
      option('essential-pass', 'Essential mix pass', 'Check the most obvious issues quickly and leave deeper mix polish for later.', 0, 0.8, -0.3, -0.15)
    ]
  },
  'tech:0': {
    brief: 'Choose the architecture emphasis that supports the game and its sales flow.',
    options: [
      option('single-region', 'Focused single-region stack', 'Use a simple initial architecture with a limited deployment footprint.', 0, 0.9, 0.15, 0.25),
      option('regional-services', 'Regional service architecture', 'Design around shorter service paths and smoother sessions across supported regions.', 2100, 1.35, 1, 0.65),
      option('managed-backend', 'Managed backend', 'Trade extra budget for dependable common services and a shorter implementation path.', 2300, 0.95, 0.7, 0.55),
      option('resilient-services', 'Resilient service boundaries', 'Isolate failures so one troubled system is less likely to disrupt the entire session.', 1800, 1.3, 1, 0.45),
      option('commerce-isolation', 'Isolated commerce services', 'Give banner and purchase traffic dedicated capacity and recovery paths.', 1700, 1.25, 0.4, 1.8),
      option('rapid-monolith', 'Rapid monolithic build', 'Build a compact service quickly, accepting more pressure during busy periods.', 0, 0.8, -0.55, 0.15)
    ]
  },
  'tech:1': {
    brief: 'Choose which core system receives the strongest implementation guarantees.',
    options: [
      option('inventory-baseline', 'Inventory and progression baseline', 'Prioritize the essential ownership and progression flows for the initial release.', 0, 1, 0.4, 0.4),
      option('account-recovery', 'Account and recovery tools', 'Make it easier for players to preserve and regain access to their progress.', 1600, 1.25, 1, 0.4),
      option('combat-consistency', 'Deterministic combat systems', 'Focus on consistent combat outcomes and reproducible gameplay issues.', 1500, 1.25, 0.9, 0.5),
      option('collection-index', 'Collection index and previews', 'Make owned and upcoming characters easy to compare and explore.', 1400, 1.2, 0.5, 1.8),
      option('loadout-tools', 'Loadout and team tools', 'Reduce repetitive setup while helping players experiment with their roster.', 1700, 1.3, 0.9, 1),
      option('minimal-systems', 'Minimal core services', 'Deliver the essential paths rapidly with fewer convenience tools.', 0, 0.8, -0.35, 0.1)
    ]
  },
  'tech:2': {
    brief: 'Choose the server investment that protects sessions or high-traffic banner moments.',
    options: [
      option('fixed-capacity', 'Planned fixed capacity', 'Allocate a practical launch budget and monitor the initial load closely.', 0, 1, 0.3, 0.3),
      option('regional-capacity', 'Regional capacity pools', 'Spread capacity to make supported regions feel more responsive.', 2000, 1.3, 1, 0.65),
      option('elastic-scaling', 'Elastic traffic scaling', 'Prepare for fluctuating player demand without relying on one fixed server target.', 2200, 1.3, 0.9, 1.1),
      option('banner-headroom', 'Banner traffic headroom', 'Reserve extra capacity for release-day collection and purchase screens.', 1600, 1.15, 0.35, 2),
      option('recovery-replicas', 'Recovery and replication', 'Invest in recovery paths that keep progress interruptions shorter.', 1800, 1.3, 1, 0.45),
      option('small-server-pool', 'Compact server pool', 'Keep the initial setup quick and inexpensive, accepting a tighter traffic ceiling.', 0, 0.8, -0.65, -0.25)
    ]
  },
  'tech:3': {
    brief: 'Choose the performance bottlenecks the team resolves before release.',
    options: [
      option('frame-budget', 'Core frame-budget pass', 'Reduce the most visible frame-time spikes in common play.', 0, 0.95, 0.55, 0.2),
      option('low-end-mobile', 'Low-end mobile optimization', 'Make the core experience comfortable on a wider range of mobile hardware.', 1700, 1.3, 1, 0.45),
      option('battery-data', 'Battery and data efficiency', 'Reduce session friction caused by power use and repeated downloads.', 1400, 1.25, 1, 0.1),
      option('pc-high-refresh', 'High-refresh PC polish', 'Refine smooth controls and presentation for demanding desktop players.', 1600, 1.25, 0.65, 1.1),
      option('banner-loading', 'Fast roster and banner screens', 'Make character previews and purchase flows feel immediate.', 1200, 1.15, 0.4, 1.85),
      option('quick-hotspots', 'Critical hotspots only', 'Fix the largest performance problems quickly and postpone the broad optimization pass.', 0, 0.8, -0.25, 0.05)
    ]
  },
  'tech:4': {
    brief: 'Choose the failures the stability team works hardest to prevent.',
    options: [
      option('crash-sweep', 'Crash sweep', 'Run a focused crash and hang review across common play sessions.', 0, 1, 0.55, 0.2),
      option('soak-tests', 'Long-session soak tests', 'Expose memory leaks and degradation that appear after extended play.', 1500, 1.3, 1, 0.35),
      option('load-tests', 'Launch load testing', 'Exercise the service under a release-sized player rush.', 1800, 1.3, 0.8, 1.3),
      option('transaction-tests', 'Purchase and reward recovery', 'Verify that interrupted purchases and rewards recover cleanly.', 1600, 1.25, 0.65, 1.65),
      option('security-review', 'Account integrity review', 'Review account boundaries and ownership checks to protect players’ collections.', 1900, 1.35, 1, 0.7),
      option('smoke-tests', 'Essential smoke tests', 'Verify the shortest critical paths and finish the testing stage quickly.', 0, 0.8, -0.6, -0.2)
    ]
  },
  'comm:0': {
    brief: 'Choose whose expectations guide the community and support plan.',
    options: [
      option('broad-survey', 'Broad player survey', 'Gather a balanced overview of common expectations with a focused research effort.', 0, 1, 0.4, 0.35),
      option('new-player-panel', 'New-player panel', 'Prioritize clarity, onboarding questions and common early frustrations.', 1000, 1.15, 0.95, 0.1),
      option('core-rpg-panel', 'Core RPG panel', 'Study long-term team building and the needs of players who master the systems.', 1300, 1.2, 0.7, 1.1),
      option('collector-panel', 'Collector research panel', 'Study character appeal, collection goals and featured-release expectations.', 1500, 1.2, 0.35, 2.1),
      option('regional-interviews', 'Regional player interviews', 'Explore language, scheduling and support needs across different audiences.', 1800, 1.3, 1, 0.55),
      option('trend-scan', 'Fast trend scan', 'Use a quick audience snapshot to guide promotion, with less direct player input.', 0, 0.8, -0.35, 1.1)
    ]
  },
  'comm:1': {
    brief: 'Choose how players gather, find answers and discuss the roster.',
    options: [
      option('official-forum', 'Official discussion forum', 'Create a searchable home for feedback and long-form player discussion.', 0, 1, 0.55, 0.25),
      option('moderated-chat', 'Moderated community chat', 'Invest in timely conversation and visible moderation around regular play.', 1500, 1.25, 0.85, 0.75),
      option('creator-hub', 'Creator and guide hub', 'Help players discover team guides and character demonstrations.', 1700, 1.25, 0.55, 1.65),
      option('in-game-bulletin', 'In-game news and help hub', 'Put useful information close to the moment players need it.', 1300, 1.2, 1, 0.4),
      option('character-fan-spaces', 'Character fan spaces', 'Create organized spaces for fan discussion and featured-character excitement.', 1200, 1.15, 0.35, 2),
      option('broadcast-channel', 'Announcement channel', 'Keep communications quick and centralized with limited two-way conversation.', 0, 0.8, -0.4, 0.65)
    ]
  },
  'comm:2': {
    brief: 'Choose which support problems receive the quickest and clearest help.',
    options: [
      option('ticket-queue', 'Structured ticket queue', 'Organize common issues into a dependable support process.', 0, 1, 0.55, 0.25),
      option('self-service', 'Searchable knowledge base', 'Give players clear answers without requiring a support conversation.', 1100, 1.15, 0.9, 0.2),
      option('human-escalation', 'Human escalation paths', 'Make complex account and progression problems easier to resolve.', 1700, 1.3, 1, 0.45),
      option('purchase-desk', 'Purchase and reward help desk', 'Prioritize quick resolution of banner, payment and delivery questions.', 1400, 1.2, 0.5, 1.8),
      option('multilingual-support', 'Multilingual support workflow', 'Make support understandable across the game’s supported languages.', 2000, 1.35, 1, 0.65),
      option('template-replies', 'Template response library', 'Handle common tickets rapidly with less room for individual explanations.', 0, 0.8, -0.45, 0.1)
    ]
  },
  'comm:3': {
    brief: 'Choose what the launch campaign promises and demonstrates.',
    options: [
      option('gameplay-trailer', 'Gameplay overview trailer', 'Present a clear picture of the actual game loop and main features.', 0, 1, 0.4, 0.65),
      option('creator-previews', 'Hands-on creator previews', 'Let early demonstrations explain how the game and roster work.', 1800, 1.25, 0.65, 1.6),
      option('developer-diaries', 'Developer diaries', 'Explain design decisions and set expectations through regular team communication.', 1100, 1.15, 1, 0.3),
      option('character-reveals', 'Character reveal campaign', 'Build the campaign around individual personalities, abilities and collection appeal.', 1700, 1.25, 0.3, 2.3),
      option('launch-guides', 'Launch guides and schedules', 'Make the first week easy to understand with useful guides and clear timings.', 1000, 1.15, 0.95, 0.55),
      option('teaser-blitz', 'Short teaser campaign', 'Generate fast attention with punchy previews and fewer detailed explanations.', 0, 0.8, -0.35, 1.4)
    ]
  },
  'comm:4': {
    brief: 'Choose which launch-day communication risks the team rehearses.',
    options: [
      option('launch-faq', 'Launch FAQ review', 'Check that the most common launch questions have clear public answers.', 0, 0.95, 0.55, 0.25),
      option('moderation-drills', 'Moderation drills', 'Prepare consistent responses to disputes, misinformation and crowded discussions.', 1300, 1.2, 0.95, 0.35),
      option('support-drills', 'Support response drills', 'Rehearse escalation and handoff paths before the first player rush.', 1500, 1.25, 1, 0.45),
      option('banner-briefing', 'Banner clarity briefing', 'Ensure staff can explain the configured rates, rewards and purchase flow accurately.', 1200, 1.15, 0.65, 1.55),
      option('incident-plan', 'Incident communication plan', 'Prepare prompt, consistent status messages when something goes wrong.', 1600, 1.3, 1, 0.6),
      option('announcement-check', 'Announcement checklist', 'Verify the basic launch posts quickly while leaving fewer rehearsed contingencies.', 0, 0.8, -0.35, 0.2)
    ]
  },
  'gacha:0': {
    brief: 'Choose how players understand the configured currency and the ways they can acquire it.',
    options: [
      option('source-map', 'Currency source map', 'Clearly list the acquisition routes enabled by the chosen access model.', 0, 1, 0.55, 0.25),
      option('earning-guide', 'Earning and saving guide', 'Help players plan available rewards and save toward their preferred characters.', 1100, 1.2, 1, -0.4),
      option('value-guide', 'Acquisition value guide', 'Explain the configured pull cost and available acquisition choices in one place.', 1400, 1.2, 0.5, 1.65),
      option('goal-planner', 'Collection goal planner', 'Let players connect currency planning with the characters they want to collect.', 1700, 1.3, 0.75, 1.2),
      option('reward-calendar', 'Reward availability calendar', 'Show when the game’s available currency sources can be claimed or revisited.', 1500, 1.25, 0.9, 0.35),
      option('quick-introduction', 'Brief currency introduction', 'Explain only the essential acquisition and pull-cost information to keep the step short.', 0, 0.8, -0.3, 0.3)
    ]
  },
  'gacha:1': {
    brief: 'Choose how to explain the existing rates and guarantees without changing their configured values.',
    options: [
      option('odds-table', 'Clear odds table', 'Present the configured rarity rates and featured share in a readable reference.', 0, 1, 0.6, 0.2),
      option('pity-timeline', 'Guarantee progress explanation', 'Explain the configured pity and carryover rules, including when a guarantee is disabled.', 1500, 1.25, 0.95, 0.7),
      option('featured-explainer', 'Featured reward explainer', 'Make the selected featured share and possible rewards easy to understand.', 1200, 1.15, 0.6, 1.5),
      option('worked-examples', 'Worked probability examples', 'Use clear examples to communicate uncertainty and avoid exaggerated expectations.', 1700, 1.3, 1, -0.25),
      option('rule-comparison', 'Banner rule comparison', 'Let players compare displayed rules across banners before choosing where to spend.', 1600, 1.25, 0.85, 0.95),
      option('concise-rules', 'Concise rule summary', 'Provide the essential configured rules in a compact panel with less explanatory depth.', 0, 0.8, -0.25, 0.45)
    ]
  },
  'gacha:2': {
    brief: 'Choose the pull-screen presentation and the balance between spectacle and convenience.',
    options: [
      option('simple-reveal', 'Simple reward reveal', 'Use a quick, clear reveal with a predictable presentation cost.', 0, 0.9, 0.4, 0.45),
      option('cinematic-reveal', 'Cinematic character reveal', 'Give featured results a memorable presentation that emphasizes character appeal.', 2200, 1.4, 0.3, 2.3),
      option('skip-controls', 'Fast reveal and skip controls', 'Let players choose how quickly results appear and avoid repeated waiting.', 1000, 1.15, 1, -0.1),
      option('collection-preview', 'Collection preview panel', 'Show character details and collection context before the player commits currency.', 1700, 1.25, 0.65, 1.8),
      option('accessible-reveal', 'Accessible reveal presentation', 'Keep text, motion and result hierarchy understandable across player preferences.', 1500, 1.3, 1, 0.35),
      option('history-first', 'History and receipt panel', 'Make recent outcomes and recorded costs easy to inspect from the pull screen.', 1300, 1.2, 0.9, 0.6)
    ]
  },
  'gacha:3': {
    brief: 'Choose how rewards are delivered, understood and connected to the player’s collection.',
    options: [
      option('direct-delivery', 'Direct reward delivery', 'Grant rewards through a straightforward ownership flow with clear confirmation.', 0, 1, 0.5, 0.35),
      option('recovery-receipts', 'Recoverable reward receipts', 'Make interrupted delivery easier to reconcile through clear ownership records.', 1800, 1.3, 1, 0.8),
      option('roster-handoff', 'Immediate roster handoff', 'Guide players from a new reward to its character or weapon details.', 1400, 1.2, 0.6, 1.65),
      option('duplicate-explainer', 'Duplicate reward explanation', 'Explain the game’s duplicate handling clearly without changing the configured odds.', 1300, 1.2, 0.95, 0.4),
      option('collection-celebration', 'Collection milestone celebration', 'Give newly filled collection slots and notable rewards a stronger sense of occasion.', 1600, 1.25, 0.4, 2),
      option('batch-summary', 'Compact batch summary', 'Group reward information into a fast-to-build results view with fewer presentation flourishes.', 0, 0.8, 0.15, 0.1)
    ]
  },
  'gacha:4': {
    brief: 'Choose the verification emphasis for the configured gacha rules and reward experience.',
    options: [
      option('configuration-audit', 'Configuration audit', 'Review that displayed costs, rates and access labels match the selected settings.', 0, 1, 0.6, 0.35),
      option('guarantee-boundaries', 'Guarantee boundary review', 'Review the configured pity and carryover edge cases, including disabled guarantees.', 1700, 1.3, 1, 0.7),
      option('odds-consistency', 'Probability consistency review', 'Review probability totals and the clarity of the published rule explanations.', 1500, 1.25, 0.95, 0.45),
      option('delivery-recovery', 'Interrupted delivery checks', 'Exercise the reward delivery and receipt paths around interrupted sessions.', 1800, 1.3, 0.9, 1.25),
      option('banner-flow', 'Banner journey review', 'Review the complete path from character preview to the final reward confirmation.', 1400, 1.2, 0.65, 1.65),
      option('essential-checks', 'Essential rule checklist', 'Check only the basic configured values and shortest reward path to finish sooner.', 0, 0.8, -0.55, -0.15)
    ]
  },
  'qa:0': {
    brief: 'Choose the final release-readiness focus before the game can launch.',
    options: [
      option('release-checklist', 'Release checklist', 'Verify the core journey, critical settings and essential launch content.', 0, 1, 0.6, 0.3),
      option('full-journey', 'Full player journey', 'Test a new player’s route from first launch through progression and roster growth.', 2300, 1.4, 1, 0.85),
      option('device-coverage', 'Device and accessibility coverage', 'Review readable UI, input and performance across representative player setups.', 2100, 1.35, 1, 0.35),
      option('commerce-readiness', 'Banner and reward readiness', 'Give previews, currency spending and reward delivery the deepest release review.', 1800, 1.25, 0.6, 1.9),
      option('community-beta', 'Community beta review', 'Use structured player feedback to resolve confusing or frustrating release behavior.', 2000, 1.4, 1, 0.65),
      option('critical-only', 'Critical-path sign-off', 'Verify blockers quickly and accept more minor issues in the initial release.', 0, 0.8, -0.65, -0.25)
    ]
  },
  'update:event:0': {
    brief: 'Choose the event’s main activity and the reason players will return for it.',
    options: [
      option('story-festival', 'Story festival', 'Build a compact festival around familiar characters and approachable activities.', 0, 1, 0.55, 0.7),
      option('boss-gauntlet', 'Boss gauntlet', 'Give specialized teams a sequence of challenges and visible moments to shine.', 1300, 1.2, 0.5, 1.7),
      option('exploration-trail', 'Exploration trail', 'Reward discovery and relaxed participation instead of demanding a narrow roster.', 1600, 1.3, 1, 0.15),
      option('co-op-celebration', 'Co-op celebration', 'Design activities that let players share the event and compare team roles.', 1800, 1.35, 0.85, 0.95),
      option('character-showcase', 'Featured-character showcase', 'Center the event on memorable trials and appearances for the promoted roster.', 1500, 1.25, 0.3, 2.2),
      option('task-sprint', 'Repeatable task sprint', 'Repackage familiar objectives for a fast release, accepting more repetition.', 0, 0.8, -0.5, 0.65)
    ]
  },
  'update:event:1': {
    brief: 'Choose the event assets that carry its identity and collection appeal.',
    options: [
      option('seasonal-remix', 'Seasonal asset remix', 'Rework existing assets into a coherent event theme with a manageable workload.', 0, 0.95, 0.3, 0.5),
      option('new-location', 'Dedicated event location', 'Create a fresh setting that makes the event feel like a substantial visit.', 2100, 1.4, 1, 0.55),
      option('character-illustrations', 'Character event illustrations', 'Create memorable character art for the event story and promotional screens.', 1800, 1.3, 0.55, 1.95),
      option('costume-showcase', 'Outfit and equipment showcase', 'Put the featured roster’s visual identity at the center of the event assets.', 1700, 1.25, 0.3, 2.2),
      option('readable-effects', 'Readable event effects', 'Give event mechanics distinctive cues without overwhelming the screen.', 1300, 1.2, 0.95, 0.4),
      option('light-reskin', 'Light seasonal reskin', 'Use a few themed decorations and icons to finish the asset stage quickly.', 0, 0.8, -0.4, 0.1)
    ]
  },
  'update:event:2': {
    brief: 'Choose how the event’s activities fit into players’ existing routines.',
    options: [
      option('standard-missions', 'Standard event missions', 'Integrate familiar mission rules and a clear event entry point.', 0, 1, 0.4, 0.45),
      option('flexible-schedule', 'Flexible participation schedule', 'Let players complete activities in larger sessions rather than demanding daily attendance.', 1400, 1.2, 1, -0.35),
      option('team-trials', 'Team trial encounters', 'Build clear opportunities to try roster combinations relevant to the event.', 1600, 1.25, 0.65, 1.8),
      option('shared-progress', 'Shared community progress', 'Make collective participation visible through a common event progress goal.', 1900, 1.35, 0.9, 0.7),
      option('preview-integration', 'Featured roster integration', 'Connect event scenes and encounters to useful character previews.', 1500, 1.2, 0.3, 2.05),
      option('daily-checklist', 'Daily checklist structure', 'Reuse a compact set of daily objectives, creating more attendance pressure.', 0, 0.8, -0.6, 0.9)
    ]
  },
  'update:event:3': {
    brief: 'Choose which event risks get the strongest release check.',
    options: [
      option('completion-pass', 'Event completion pass', 'Confirm the main activity and reward path can be completed.', 0, 1, 0.5, 0.3),
      option('casual-schedule', 'Casual schedule testing', 'Check that players with limited time can understand and finish the event.', 1200, 1.2, 1, -0.15),
      option('team-variety', 'Team variety testing', 'Check that the event remains comfortable with a range of existing rosters.', 1500, 1.25, 0.95, -0.3),
      option('showcase-review', 'Showcase and preview review', 'Polish the event encounters and screens that introduce promoted characters.', 1300, 1.2, 0.4, 1.75),
      option('load-and-recovery', 'Event load and recovery tests', 'Review busy event launches and recovery from interrupted participation.', 1800, 1.3, 0.9, 1.05),
      option('quick-smoke', 'Quick event smoke test', 'Check the shortest activity route and release the event sooner.', 0, 0.8, -0.55, -0.1)
    ]
  },
  'update:chapter:0': {
    brief: 'Choose what the chapter adds to the story and the player’s relationship with the cast.',
    options: [
      option('main-plot', 'Main-plot continuation', 'Advance the central story through a focused, coherent chapter.', 0, 1, 0.6, 0.5),
      option('companion-arc', 'Companion character arc', 'Give a featured character an emotional conflict and memorable resolution.', 1700, 1.25, 0.8, 1.85),
      option('world-reveal', 'Major world reveal', 'Expand the setting with discoveries that reward invested story players.', 1900, 1.35, 1, 0.65),
      option('faction-ensemble', 'Faction ensemble chapter', 'Give several connected characters meaningful roles in one shared story.', 1800, 1.3, 0.65, 1.65),
      option('branching-outcomes', 'Branching chapter outcomes', 'Add meaningful response paths and replay value around the chapter’s conflict.', 2300, 1.4, 1, 0.9),
      option('brief-interlude', 'Brief promotional interlude', 'Deliver a short cast appearance quickly with less narrative development.', 0, 0.8, -0.4, 1.2)
    ]
  },
  'update:chapter:1': {
    brief: 'Choose the visual moments that make the chapter feel new.',
    options: [
      option('reused-location', 'Existing-location expansion', 'Add focused details to a familiar setting and keep the art schedule controlled.', 0, 0.95, 0.35, 0.45),
      option('new-region', 'New regional environment', 'Create a distinct location with stronger exploration and atmosphere.', 2300, 1.4, 1, 0.6),
      option('hero-scenes', 'Character hero scenes', 'Give the central cast attractive, memorable story illustrations.', 1800, 1.3, 0.55, 2.05),
      option('expressive-portraits', 'Expressive dialogue portraits', 'Expand the cast’s expressions to support personal and emotional scenes.', 1400, 1.2, 0.8, 1.2),
      option('cinematic-setpieces', 'Cinematic set pieces', 'Build dramatic visual moments for major story turns and character reveals.', 2200, 1.4, 0.65, 1.8),
      option('minimal-illustrations', 'Minimal illustration pass', 'Use a small set of visuals to ship the written chapter quickly.', 0, 0.8, -0.3, 0.05)
    ]
  },
  'update:chapter:2': {
    brief: 'Choose how the chapter connects to play, pacing and the roster.',
    options: [
      option('linear-missions', 'Linear story missions', 'Integrate the chapter as a clear sequence using existing mission tools.', 0, 1, 0.5, 0.35),
      option('playable-character-moments', 'Playable character moments', 'Let players experience featured characters through meaningful story encounters.', 1700, 1.25, 0.65, 1.95),
      option('exploration-story', 'Exploration-led storytelling', 'Connect story beats to discovery and optional world interactions.', 1900, 1.35, 1, 0.5),
      option('replay-archive', 'Chapter replay archive', 'Make scenes and choices easy to revisit without repeating every mission.', 1200, 1.2, 0.95, 0.4),
      option('branching-scripting', 'Branching scene integration', 'Support different responses and outcomes while keeping the chapter coherent.', 2100, 1.4, 0.9, 0.9),
      option('dialogue-only', 'Dialogue-led interlude', 'Use straightforward scene playback for a faster integration schedule.', 0, 0.8, -0.2, 0.4)
    ]
  },
  'update:chapter:3': {
    brief: 'Choose the chapter checks that protect story quality or character presentation.',
    options: [
      option('story-completion', 'Story completion review', 'Check that missions, dialogue and chapter progress connect correctly.', 0, 1, 0.55, 0.25),
      option('continuity-localization', 'Continuity and localization', 'Review story consistency and clear writing across supported languages.', 1700, 1.3, 1, 0.45),
      option('emotional-pacing', 'Emotional pacing review', 'Refine the length and rhythm of the chapter’s key scenes.', 1500, 1.25, 0.95, 0.7),
      option('character-showcase', 'Character showcase review', 'Review the scenes and encounters that establish the featured cast’s appeal.', 1400, 1.2, 0.55, 1.85),
      option('choice-coverage', 'Choice and replay coverage', 'Verify alternate scene paths and replay behavior before release.', 1900, 1.35, 1, 0.65),
      option('critical-scenes', 'Critical scenes only', 'Verify the central plot route quickly and defer secondary scene polish.', 0, 0.8, -0.45, 0.05)
    ]
  },
  'update:feature:0': {
    brief: 'Define what the selected feature should help players do, and which audience it serves first.',
    options: [
      option('focused-scope', 'Focused player need', 'Solve one clear player problem with a small, understandable feature.', 0, 1, 0.6, 0.25),
      option('community-brief', 'Community-informed specification', 'Use recurring player requests to define acceptance criteria and useful defaults.', 1400, 1.2, 1, 0.4),
      option('collection-depth', 'Collection-driven design', 'Give existing and future roster members distinct reasons to participate.', 1800, 1.3, 0.6, 1.8),
      option('accessible-rules', 'Accessible feature rules', 'Define clear onboarding, readable controls and low-friction participation.', 1300, 1.15, 1, 0.2),
      option('replay-value', 'Long-term replay value', 'Plan repeatable goals and variety that reward continued play.', 2000, 1.35, 0.8, 1),
      option('showcase-first', 'Showcase-first scope', 'Prioritize a striking feature announcement with a narrower everyday use case.', 0, 0.8, -0.35, 1.1)
    ]
  },
  'update:feature:1': {
    brief: 'Choose the evidence the prototype must provide before full implementation starts.',
    options: [
      option('working-loop', 'Working feature loop', 'Prove that the main action works from entry to reward or completion.', 0, 1, 0.55, 0.2),
      option('player-playtest', 'Player usability sessions', 'Test whether players understand the new feature and its value.', 1500, 1.25, 1, 0.4),
      option('roster-sandbox', 'Roster compatibility sandbox', 'Try the feature with varied characters, weapons and collection sizes.', 1800, 1.3, 0.7, 1.6),
      option('device-prototype', 'Device performance prototype', 'Validate the feature on modest hardware and weak connections.', 1400, 1.2, 1, 0.3),
      option('complete-slice', 'Complete feature slice', 'Connect interface, gameplay, presentation and rewards in one polished sample.', 2200, 1.4, 0.8, 1.2),
      option('guided-demo', 'Guided demonstration', 'Test a narrow showcase path to accelerate production.', 0, 0.8, -0.4, 0.5)
    ]
  },
  'update:feature:2': {
    brief: 'Choose the implementation investment that will shape the released feature.',
    options: [
      option('reliable-core', 'Reliable core implementation', 'Build the agreed scope with clear navigation and dependable state changes.', 0, 1, 0.6, 0.25),
      option('comfort-tools', 'Player comfort tools', 'Add sensible defaults, shortcuts and recovery for interrupted sessions.', 1700, 1.25, 1, 0.3),
      option('roster-hooks', 'Deep roster integration', 'Connect the feature to character identities, team roles and collection goals.', 2300, 1.4, 0.7, 1.9),
      option('social-sharing', 'Sharing and community tools', 'Let players celebrate progress and exchange useful feature outcomes.', 1900, 1.3, 0.8, 1),
      option('durable-systems', 'Durable feature systems', 'Invest in responsive performance and reliable recovery as usage grows.', 2100, 1.35, 1, 0.6),
      option('minimal-build', 'Minimum viable implementation', 'Ship the essential path with fewer comfort and presentation passes.', 0, 0.8, -0.45, 0.15)
    ]
  },
  'update:feature:3': {
    brief: 'Decide how the team verifies the new feature before publishing its release.',
    options: [
      option('acceptance-check', 'Acceptance checklist', 'Verify the agreed feature goals and the complete primary path.', 0, 1, 0.55, 0.2),
      option('cross-system-test', 'Cross-system regression', 'Test existing progression, saves and roster behavior alongside the new feature.', 1900, 1.35, 1, 0.6),
      option('new-player-review', 'New-player onboarding review', 'Check that new and returning players can discover and understand the feature.', 1400, 1.2, 1, 0.35),
      option('collection-coverage', 'Collection and reward coverage', 'Verify varied rosters, unlock conditions and feature rewards.', 1800, 1.3, 0.75, 1.65),
      option('staged-rollout', 'Staged rollout rehearsal', 'Validate high traffic, interrupted sessions and recovery before release.', 2300, 1.4, 1, 0.8),
      option('smoke-test', 'Focused smoke test', 'Confirm the main feature path with a shorter test window.', 0, 0.8, -0.5, -0.1)
    ]
  },
  'update:patch:0': {
    brief: 'Choose which reported issues the patch team addresses first.',
    options: [
      option('common-reports', 'Common player reports', 'Prioritize frequently reported problems with a clear triage process.', 0, 1, 0.6, 0.2),
      option('player-blockers', 'Progress and access blockers', 'Focus on problems that prevent players from using their accounts or continuing play.', 1300, 1.2, 1, 0.4),
      option('performance-pain', 'Performance complaints', 'Prioritize repeated reports of lag, stutter and loading interruptions.', 1200, 1.2, 1, 0.3),
      option('banner-friction', 'Banner and reward friction', 'Prioritize confusion and failures around previews, acquisition and reward delivery.', 1100, 1.15, 0.65, 1.7),
      option('community-vote', 'Structured community priorities', 'Use organized player feedback to identify the most disruptive recurring problems.', 1500, 1.3, 1, 0.55),
      option('quick-wins', 'Quick-win shortlist', 'Select the easiest visible fixes to keep the triage and delivery schedule short.', 0, 0.8, 0.1, 0.1)
    ]
  },
  'update:patch:1': {
    brief: 'Choose the depth and focus of the patch’s implementation work.',
    options: [
      option('targeted-fixes', 'Targeted defect fixes', 'Resolve the selected issues through a focused set of changes.', 0, 1, 0.6, 0.2),
      option('root-causes', 'Root-cause repairs', 'Spend more effort removing the underlying causes of recurring defects.', 1800, 1.4, 1, 0.6),
      option('quality-of-life', 'Quality-of-life improvements', 'Reduce repetitive friction while repairing the related interface and workflow issues.', 1400, 1.25, 1, 0.25),
      option('commerce-reliability', 'Acquisition and delivery fixes', 'Strengthen banner navigation and reward reliability where problems were reported.', 1500, 1.25, 0.7, 1.8),
      option('device-performance', 'Device performance fixes', 'Repair bottlenecks that make common play sessions feel slow or unstable.', 1700, 1.35, 1, 0.45),
      option('temporary-workarounds', 'Temporary workarounds', 'Restore the most important paths quickly while accepting unfinished underlying work.', 0, 0.8, -0.35, 0.1)
    ]
  },
  'update:patch:2': {
    brief: 'Choose how broadly to verify the patch before it reaches players.',
    options: [
      option('fix-confirmation', 'Reported-fix confirmation', 'Recheck the specific cases that the patch was intended to resolve.', 0, 1, 0.55, 0.2),
      option('regression-suite', 'Broad regression pass', 'Review related systems so fixes are less likely to introduce new player problems.', 1700, 1.35, 1, 0.55),
      option('player-reproduction', 'Player scenario reproduction', 'Verify the original player-reported conditions and the repaired experience.', 1300, 1.25, 1, 0.3),
      option('commerce-retest', 'Banner and reward retest', 'Verify purchase-related navigation and reward recovery after the patch changes.', 1400, 1.25, 0.7, 1.65),
      option('device-rollout', 'Device and rollout review', 'Check representative hardware and recovery behavior before broad release.', 1800, 1.35, 1, 0.7),
      option('quick-signoff', 'Quick repair sign-off', 'Confirm the shortest repaired paths and release with a smaller coverage window.', 0, 0.8, -0.5, -0.1)
    ]
  }
};
