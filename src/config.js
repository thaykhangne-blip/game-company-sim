import { ADVANCED_FEATURES } from './research-progression.js';

const C={cash:10_000_000,sal:800,fee:2000,pts:4,maxRole:5,server:.2,lose:-2e4,bannerCost:3e3,tick:[0,1500,500]};
const ASP=[['gameplay','Gameplay','🎮','des'],['story','Story','📖','des'],['art','Art and animation','🎨','art'],['audio','Audio and music','🎵','art'],['tech','Game technology','🖥','eng'],['comm','Community and support','💬','cm']];
const ASPECT_STAGES={"gameplay":[["Core mechanics","des",20],["Playable prototype","eng",20],["Combat and progression","des",30],["Implementation","eng",20],["Playtesting and balance","des",10]],"story":[["World and lore","des",20],["Narrative outline","des",20],["Dialogue and quests","des",35],["Script integration","eng",15],["Narrative review","des",10]],"art":[["Visual direction","art",15],["Concept art","art",20],["Asset production","art",35],["Animation and effects","art",20],["Asset integration","eng",10]],"audio":[["Sound direction","art",15],["Music composition","art",30],["Sound effects","art",25],["Audio integration","eng",20],["Mix and review","art",10]],"tech":[["Online game setup","eng",15],["Player features","eng",30],["Launch servers","eng",25],["Smooth gameplay","eng",20],["Safety and stability","eng",10]],"comm":[["Audience research","cm",20],["Community channels","cm",20],["Support workflows","cm",25],["Launch communications","cm",25],["Readiness review","cm",10]]};
const ROLE={des:'Designer',art:'Artist',eng:'Engineer',cm:'Community manager'};
const RD={des:'gameplay, story, roster design',art:'art, audio, roster design',eng:'tech, QA and polish',cm:'community and support'};
const INV=[['None',0,0,0],['Low',15e3,20,1.5],['Medium',40e3,40,3],['High',80e3,70,4.5]]; // name, cost, work points, resulting quality (0-5)
const MK=[['None',0,0],['Low',15e3,3e3],['Medium',40e3,8e3],['High',9e4,18e3]]; // name, cost, launch players
const RO={'4c':['4★ character',4,6e3,8],'5c':['5★ character',5,14e3,16],'4w':['4★ weapon',4,3e3,5],'5w':['5★ weapon',5,8e3,10]}; // label, rarity, cost, work points
const PHASES=['Pre-production','Production','Post-production','Live'];
const MON=[['Fair',.85,0,'Lower revenue, happier players'],['Standard',1,0,'Balanced'],['Greedy',1.25,8,'More revenue, unhappier players']];
const GENRES=['Fantasy RPG','Sci-fi','Idol','School life','Cyberpunk','Mythology'];
const LOGOS=['🐉','🦊','⚔️','🌸','🚀','👑','🔮','🐺','⭐','🎭','🌙','🔥'],COLS=['#7c5cff','#ff7ab8','#ffc861','#4fd1c5','#ff6b6b','#68b3ff'];
const BAD={gameplay:'combat feels clunky and repetitive',story:'the story is shallow, I skip every cutscene',art:'the art looks cheap and unfinished',audio:'the music loops and sounds flat',tech:'constant lag and disconnects',comm:'support never replies to my tickets'};
const GOOD={gameplay:'combat is so satisfying',story:'the story had me in tears',art:'gorgeous art and animations',audio:'the soundtrack is a banger',tech:'smooth even on my old phone',comm:'the devs actually listen to feedback'};
const NM=['pulladdict','moonlit_fox','nightowl','dailydolphin','f2p_andy','whalewatcher','sakura_main','critic_kai'];
const ELEMENTS=['Flame','Tide','Nature','Storm','Light','Shadow','Neutral'],ICONS=['🔥','💧','🌿','⚡','✨','🌙','◇'];
const TYPES=['Sword','Bow','Polearm','Catalyst','Greatsword','Gauntlets'];
const PACKAGES={
 genshin:{label:'Genshin Impact inspired',elements:['Pyro','Hydro','Anemo','Electro','Dendro','Cryo','Geo'],roles:['Main DPS','Sub DPS','Support','Healer','Shielder'],types:['Sword','Claymore','Polearm','Bow','Catalyst'],functions:['Damage','Energy recharge','Support','Healing','Defense']},
 starrail:{label:'Honkai: Star Rail inspired',elements:['Physical','Fire','Ice','Lightning','Wind','Quantum','Imaginary'],roles:['Destruction','Hunt','Erudition','Harmony','Nihility','Preservation','Abundance','Remembrance'],types:['Light Cone'],functions:['Damage','Buffing','Debuffing','Protection','Healing','Energy']},
 wuthering:{label:'Wuthering Waves inspired',elements:['Aero','Glacio','Fusion','Electro','Spectro','Havoc'],roles:['Main DPS','Sub DPS','Support','Healer'],types:['Broadblade','Sword','Pistols','Gauntlets','Rectifier'],functions:['Damage','Energy regeneration','Support','Healing']},
 custom:{label:'Original framework',elements:[],roles:[],types:[],functions:[]}};
const FRAME_FIELDS={elements:'Character elements',roles:'Character combat roles',types:'Weapon types (shared)',functions:'Weapon functions'};
const STYLES=['Elegant','Heroic','Cute','Mysterious','Futuristic','Traditional'];
const FEATURES=[['Unique animation',2000,2,3],['Voice acting',3000,3,4],['Signature mechanic',4000,4,5],['Personal story / lore',2000,2,3],['Premium effects',3000,3,4]];
const GACHA_STAGES=[['Currency and acquisition','des',20],['Probability and guarantees','des',25],['Pull interface','art',20],['Reward implementation','eng',25],['Probability verification','eng',10]];
const UPDATE_TYPES={event:{name:'Seasonal event',cost:18000,need:24,bonus:5,stages:[['Event design','des',25],['Assets','art',30],['Implementation','eng',30],['Testing','eng',15]]},cosmetic:{name:'Cosmetics',cost:12000,need:18,bonus:2,stages:[['Concept art','art',30],['Asset creation','art',45],['QA and integration','eng',25]]},chapter:{name:'Story chapter',cost:25000,need:36,bonus:7,stages:[['Narrative','des',30],['Art production','art',30],['Integration','eng',25],['Testing','eng',15]]},patch:{name:'Quality patch',cost:8000,need:16,bonus:3,stages:[['Issue triage','cm',20],['Fixes','eng',55],['Verification','eng',25]]},feature:{name:'Feature update',cost:32000,need:40,bonus:6,stages:[['Feature specification','des',20],['Playable prototype','eng',25],['Feature implementation','eng',35],['Release verification','eng',20]]}};
const LIVE_FEATURES=[
 {id:'team-loadouts',name:'Team loadouts',description:'Let players save teams and equipment sets for different challenges.'},
 {id:'challenge-tower',name:'Challenge tower',description:'Add a repeatable ladder of encounters that rewards different team strategies.'},
 {id:'photo-mode',name:'Photo mode',description:'Give players tools to pose, capture and share their favorite characters.'},
 {id:'guild-missions',name:'Guild missions',description:'Introduce shared goals that let a community contribute over several sessions.'},
 ...ADVANCED_FEATURES
];

export { C, ASP, ASPECT_STAGES, ROLE, RD, INV, MK, RO, PHASES, MON, GENRES, LOGOS, BAD, GOOD, NM, ELEMENTS, ICONS, TYPES, PACKAGES, FRAME_FIELDS, STYLES, FEATURES, GACHA_STAGES, UPDATE_TYPES, LIVE_FEATURES, COLS };
