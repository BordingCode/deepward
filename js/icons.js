// Little 12×12 pixel icons for the upgrade tree. Drawn once, cached as data URLs.
import { ORES } from './data.js?v=30';

const PAL = {
  k: '#1a1210', w: '#fff6dc', g: '#c8d0d8', G: '#7a8490', b: '#9a6a38', B: '#5a3a1e',
  y: '#ffd23a', Y: '#c4921c', o: '#ff8a2a', r: '#e04848', R: '#8a2028', p: '#ff8ab8',
  c: '#8ae0ff', C: '#3a8ab8', n: '#6ac04a', N: '#3a7a2a', v: '#b08ae8',
  s: '#f0b48a', S: '#c98a63', h: '#e8e4dc',
};
const I = {
  pick: ['..AAAAAAAA..', '.AAaaaaaaAA.', 'AAa..bb..aAA', 'Aa...bb...aA', 'A....bb....A', '.....bb.....', '.....bb.....', '.....bb.....', '.....bb.....', '.....BB.....'],
  blade: ['.........w..', '........wAw.', '.......AAw..', '......AAa...', '.....AAa....', '....AAa.....', '...AAa......', '..yYa.......', '.yY.........', 'bB..........', 'B...........'],
  speed: ['.yy..yy.....', '..yy..yy....', '...yy..yy...', '....yy..yy..', '.....yy..yy.', '....yy..yy..', '...yy..yy...', '..yy..yy....', '.yy..yy.....'],
  star: ['.....y......', '.....y......', '.y...y...y..', '..y..y..y...', '...yywyy....', 'yyyywwwyyyy.', '...yywyy....', '..y..y..y...', '.y...y...y..', '.....y......', '.....y......'],
  bolt: ['.......yyy..', '......yyy...', '.....yyy....', '....yyy.....', '...yyyyyyy..', '......yyy...', '.....yyy....', '....yyy.....', '...yy.......', '..yy........', '..y.........'],
  target: ['....rrrr....', '..rrwwwwrr..', '.rww....wwr.', '.rw.rrrr.wr.', 'rw.r....r.wr', 'rw.r.ww.r.wr', 'rw.r.ww.r.wr', 'rw.r....r.wr', '.rw.rrrr.wr.', '.rww....wwr.', '..rrwwwwrr..', '....rrrr....'],
  gem: ['...wAAAAa...', '..wAAAAAAa..', '.wAAAAAAAAa.', '.aaaaaaaaaa.', '..aAAAAAAa..', '...aAAAAa...', '....aAAa....', '.....aa.....'],
  heart: ['.AAA...AAA..', 'AwwAA.AAAAA.', 'AwAAAAAAAAA.', 'AAAAAAAAAAA.', 'AAAAAAAAAAA.', '.AAAAAAAAA..', '..AAAAAAA...', '...AAAAA....', '....AAA.....', '.....A......'],
  broken: ['.AAA...AAA..', 'AwwAA.kAAAA.', 'AwAAAAkAAAA.', 'AAAAAkAAAAA.', 'AAAAAAkAAAA.', '.AAAAkAAAA..', '..AAAAkAA...', '...AAkAA....', '....AkA.....', '.....A......'],
  can: ['...GGGG.....', '...G..G.....', '.AAAAAAAA...', '.AwAAAAAAG..', '.AwAAAAAA.G.', '.AwAAAAAA.G.', '.AwAAAAAA.G.', '.AwAAAAAAG..', '.AAAAAAAA...', '.aaaaaaaa...'],
  sun: ['.....y......', '..y..y..y...', '...y...y....', '....yyy.....', 'y..yywyy..y.', '..yywwwyy...', 'y..yywyy..y.', '....yyy.....', '...y...y....', '..y..y..y...', '.....y......'],
  eye: ['...wwwwww...', '.wwwCCCCwww.', 'ww.CCkkCC.ww', 'w..CkkwkC..w', 'ww.CCkkCC.ww', '.wwwCCCCwww.', '...wwwwww...'],
  drop: ['.....o......', '.....o......', '....ooo.....', '....ooo.....', '...ooooo....', '..ooowooo...', '..oowoooo...', '..oowoooo...', '..ooooooo...', '...ooooo....', '....ooo.....'],
  flame: ['.....r......', '....rr......', '....ror.....', '...roor.r...', '..rooooorr..', '..rooyyoor..', '.rooyyyyor..', '.roywwwyor..', '.roywwwyor..', '..ryyyyyr...', '...rrrrr....'],
  candle: ['.....y......', '....yoy.....', '....yoy.....', '.....y......', '.....k......', '....wwww....', '....wwgw....', '....wwgw....', '....wwww....', '....wwww....', '..GGGGGGGG..', '...GGGGGG...'],
  lantern: ['.....GG.....', '....G..G....', '...GGGGGG...', '...G.yy.G...', '...GyyyyG...', '...GywwyG...', '...GywwyG...', '...GyyyyG...', '...GGGGGG...', '....GGGG....'],
  cage: ['.....GG.....', '....G..G....', '...GGGGGG...', '...GkyykG...', '...GykykG...', '...GkwwkG...', '...GywkyG...', '...GkyykG...', '...GGGGGG...', '....GGGG....'],
  shield: ['.GGGGGGGGG..', '.GAAAAAAaG..', '.GAAwAAAaG..', '.GAwAAAAaG..', '.GAAAAAaaG..', '.GAAAAaaaG..', '..GAAaaaG...', '...GAaaG....', '....GaG.....', '.....G......'],
  bag: ['....bbbb....', '.....bb.....', '....bbbb....', '...bAAAAb...', '..bAAAAAAb..', '.bAAwAAAAAb.', '.bAAwAAAAAb.', '.bAAAAAAAAb.', '.bAAAAAAAab.', '..bbbbbbbb..'],
  clover: ['...nn..nn...', '..nnnnnnnn..', '..nnnnnnnn..', '...nnnnnn...', '.nnn.nn.nnn.', 'nnnnnnnnnnnn', 'nnnnnnnnnnnn', '.nnn.NN.nnn.', '.....NN.....', '....NN......', '...NN.......'],
  magnet: ['.ww......ww.', '.ww......ww.', '.rr......rr.', '.rr......rr.', '.rr......rr.', '.rrr....rrr.', '..rrr..rrr..', '...rrrrrr...', '....rrrr....'],
  furnace: ['...GG.......', '...GG.......', '.GGGGGGGGG..', '.GkkkkkkkG..', '.GkoooookG..', '.GkoyyyokG..', '.GkoyyyokG..', '.GkkkkkkkG..', '.GGGGGGGGG..', '.GG.....GG..'],
  drill: ['.....bb.....', '....bbbb....', '....b..b....', '...bb..bb...', '...b.bb.b...', '..bb....bb..', '..b.bbbb.b..', '.bb......bb.', '.bbbbbbbbbb.', '.....gg.....', '.....gg.....', '......g.....'],
  boot: ['..AAAA......', '..AAAA......', '..AAAA......', '..AAAA......', '..AAAA......', '..AAAAAAA...', '..AAAAAAAAA.', '..AAAAAAAAA.', '..aaaaaaaaa.'],
  helmet: ['....GGGG....', '..GGggggGG..', '.GggwgggggG.', '.GgwggggggG.', '.GgggyyyggG.', 'GGGGGGGGGGGG', '.kk......kk.'],
  beacon: ['.c........c.', 'c..c....c..c', 'c.c......c.c', 'c.c..y...c.c', '.c..yyy...c.', '.....y......', '.....y......', '....GGG.....', '....GgG.....', '...GGGGG....', '..GGGGGGG...'],
  spikes: ['..g...g...g.', '..g...g...g.', '.ggg.ggg.ggg', '.ggg.ggg.ggg', 'GGGGGGGGGGGG', 'GbbbbbbbbbbG', 'GGGGGGGGGGGG'],
  cross: ['.wwwwwwwwww.', '.wwwwrrwwww.', '.wwwwrrwwww.', '.wwrrrrrrww.', '.wwrrrrrrww.', '.wwwwrrwwww.', '.wwwwrrwwww.', '.wwwwwwwwww.'],
  wave: ['.....y......', '....y.y.....', 'y...y.y...y.', '.y.y...y.y.y', '..y.....y...', '............', 'GGGGGGGGGGGG', 'GgGGgGGGgGGG'],
  obelisk: ['.....AA.....', '....AwAA....', '....AwAa....', '....AAAa....', '....AwAa....', '....AAAa....', '...AAAAAa...', '...AAAAAa...', '..GGGGGGGG..', '.GGGGGGGGGG.'],
  die: ['.wwwwwwwwww.', '.wkkwwwwkkw.', '.wkkwwwwkkw.', '.wwwwwwwwww.', '.wwwwkkwwww.', '.wwwwkkwwww.', '.wwwwwwwwww.', '.wkkwwwwkkw.', '.wkkwwwwkkw.', '.wwwwwwwwww.', '.GGGGGGGGGG.'],
  rock: ['....GGGG....', '..GGgggGGG..', '.GgggwggGGG.', '.GgggggGGGG.', 'GggggGGGGGGG', 'GGgGGGGGGGGG', 'GGGGGGGGGGGG', '.GGGGGGGGGG.'],
  wind: ['.cccccccc...', '.........c..', '.........c..', 'cccccccccc..', '............', '...ccccccccc', '...........c', '..........c.'],
  map: ['.bbbbbbbbbb.', '.bwwwwwwwwb.', '.bwwkwwwwwb.', '.bwkwkwwrwb.', '.bwwwwkrwwb.', '.bwwwwwrwwb.', '.bwwwwrwrwb.', '.bwwwwwwwwb.', '.bbbbbbbbbb.'],
  cards: ['.vv.oo.cc.nn', '.vv.oo.cc.nn', '.vv.oo.cc.nn', '.vv.oo.cc.nn', '.vv.oo.cc.nn', '.vv.oo.cc.nn', '.vv.oo.cc.nn'],
  sparkle: ['.....w......', '.....w......', '....ywy.....', '.wwyyyyyww..', '....ywy.....', '.....w....w.', '.....w...wyw', '..........w.', '..w.........', '.wyw........', '..w.........'],
  skull: ['...wwwwww...', '..wwwwwwww..', '.wwwwwwwwww.', '.wkkwwwwkkw.', '.wkkwwwwkkw.', '.wwwwkkwwww.', '..wwwwwwww..', '...wkwkwk...', '...wwwwww...'],
  // villagers
  tobb: ['....ssss....', '..ssssssss..', '.hskksskksh.', '.hsskssksssh', '.hssssssssh.', '..sssSSsss..', '..hhhhhhhh..', '.hhhhkkhhhh.', '.hhhhhhhhhh.', '..hhhhhhhh..', '...hhhhhh...', '....hhhh....'],
  brann: ['...BBBBBB...', '..rrrrrrrr..', '..ssssssss..', '..skssssks..', '..ssssssss..', '..BsssSssB..', '..BBBBBBBB..', '..BBBrrBBB..', '..BBBBBBBB..', '...BBBBBB...', '....BBBB....'],
  pip: ['..o.oooo.o..', '..oooooooo..', '.oossssssoo.', '..ssssssss..', '..skssssks..', '..sossssos..', '..ssssssss..', '...ssrrss...', '....ssss....', '...nnnnnn...', '..nnnnnnnn..', '..nnnnnnnn..'],
  cat: ['.o........o.', '.oo......oo.', '.ooo....ooo.', '.oooooooooo.', '.onkoooonko.', '.oooooooooo.', '.ooooppoooo.', 'w.oooooooo.w', '.oooowwoooo.', '..oooooooo..', '...oooooo...'],
  orla: ['....hhhh....', '...hhhhhh...', '..hhsssshh..', '..hsssssssh.', '..hskssksh..', '..hssssssh..', '..hsssrssh..', '...ssssss...', '..AAAAAAAA..', '.AAAAAAAAAA.', '.AAAAAAAAAA.'],
  gate: ['...GGGGGG...', '..GGkkkkGG..', '.GGkkkkkkGG.', '.GkkkyykkkG.', '.GkkyyyykkG.', '.GkkyyyykkG.', '.GkkyyyykkG.', '.GkkyyyykkG.', '.GGGGGGGGGG.'],
};

const ore = (k) => ORES[k].color;
// node id -> [icon, accent colour]
const MAP = {
  sharp1: ['blade', '#c8d0d8'], swing1: ['speed'], head1: ['pick', ore('copper')], crit: ['star'], head2: ['pick', ore('iron')],
  sharp2: ['blade', ore('iron')], opening: ['bolt'], splitter: ['gem', ore('silver')], head3: ['pick', ore('crystal')],
  sharp3: ['blade', ore('crystal')], swing2: ['speed'], weak: ['target'], head4: ['pick', ore('ember')], sharp4: ['blade', ore('heart')],
  heartbreaker: ['broken', '#ff8ab8'],
  tank: ['can', '#d08a3a'], bright: ['sun'], eye: ['eye'], finder: ['drop'], reserve: ['flame'], wick: ['candle'], cage: ['cage'],
  shield: ['shield', '#ff8a2a'], trail: ['lantern'], deeptank: ['can', '#c0503a'],
  pockets: ['bag', '#b07a3c'], lucky: ['clover'], seams: ['gem', ore('copper')], sacks: ['bag', '#8a8a5a'], magnet: ['magnet'],
  smelter: ['furnace'], rig: ['drill'], bag: ['bag', '#9a6ad8'],
  coat: ['heart', '#e04848'], boots: ['boot', '#9a6a38'], helmet: ['helmet'], beacon: ['beacon'], spikes: ['spikes'], kit: ['cross'],
  firewalk: ['boot', '#ff8a2a'], charm: ['heart', '#ff8ab8'], sense: ['wave'],
  way1: ['obelisk', ore('silver')], way2: ['obelisk', ore('crystal')], way3: ['obelisk', ore('ember')], way4: ['obelisk', ore('heart')],
  reroll: ['die'], fire: ['flame'], stone: ['rock'], light: ['sun'], plenty: ['gem', '#ffd23a'], wind: ['wind'], relic: ['map'],
  wide: ['cards'], blessed: ['sparkle'], altar: ['skull'], gateboon: ['gate'],
};

function darken(hex, f = 0.62) {
  const n = parseInt(hex.slice(1), 16);
  const c = (s) => Math.round(((n >> s) & 255) * f);
  return `rgb(${c(16)},${c(8)},${c(0)})`;
}

const cache = {};
export const personIcon = (id) => nodeIcon('@' + id);
export function nodeIcon(id) {
  if (cache[id]) return cache[id];
  const [name, acc = '#ffb84a'] = id[0] === '@' ? [id.slice(1)] : MAP[id] || ['star'];
  const rows = I[name];
  const cv = document.createElement('canvas'); cv.width = 12; cv.height = 12;
  const g = cv.getContext('2d');
  const oy = Math.floor((12 - rows.length) / 2);
  const ox = Math.floor((12 - Math.max(...rows.map((r) => r.length))) / 2);
  const pal = { ...PAL, A: acc, a: darken(acc) };
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const k = row[x]; if (k !== '.') { g.fillStyle = pal[k]; g.fillRect(ox + x, oy + y, 1, 1); } } });
  return (cache[id] = cv.toDataURL());
}
