import { COLOR_CATALOG } from './catalogs';
import {
  COMMON_BODY_4GREY_EXTRA,
  CommonBody4GreyTemplate,
  NOBLE_BODY_4GREY_SPRITES,
  NOBLE_HEAD_4GREY_SPRITES,
  NobleBody4GreyTemplate,
  NobleHead4GreyTemplate,
} from './dragonExtendedSprites';
import { ColorSlotId as ColorSubcategoryId, HeadSlotId as HeadSubcategoryId } from './types';

export {
  NOBLE_BODY_4GREY_SPRITES,
  NOBLE_HEAD_4GREY_SPRITES,
};
export type {
  CommonBody4GreyTemplate,
  NobleBody4GreyTemplate,
  NobleHead4GreyTemplate,
};

/**
 * 4-Colour Grey Base Palette used to store canonical pixel-art templates for
 * the Dragon Base Body (`X-C02`) and the 4 Axis-Z Dragon Heads (`Z-01`..`Z-04`).
 *
 * - Tone `'0'` (`#242424`): Dark outline & deep crease shadow -> Matrix `outlineHex` (`INK`)
 * - Tone `'1'` (`#6b6b6b`): Mid-dark shadow scales & wing membrane -> Matrix `primaryHex` (`SHELL[2]`)
 * - Tone `'2'` (`#adadad`): Mid-lit body scales & plates -> Matrix `highlightHex` (`SHELL[1]`)
 * - Tone `'3'` (`#f0f0f0`): Bright highlights, horns, spines, claws, eyes & teeth -> Matrix `accentHex` (`SHELL[0]`)
 * - `'.'`: Transparent background
 */
export const DRAGON_4GREY_PALETTE = [
  '#242424', // 0: Dark outline & deep shadow grey
  '#6b6b6b', // 1: Mid-dark body & membrane grey
  '#adadad', // 2: Mid-lit scale grey
  '#f0f0f0', // 3: Bright highlight, horn, spine & eye grey
] as const;

export type Dragon4GreyTone = 0 | 1 | 2 | 3;

/**
 * Center pivot on the 85x59 Dragon Base Body (`X-C02`) in rig world-space `(wx, wy)`.
 * - `BODY_ORIGIN_X = 56`, `BODY_ORIGIN_Y = 39` aligns:
 *   - Mouth emission point (`c = 82, r = 34`) to `wx = +26, wy = -5` (matching `computeDragonMouthPose`)
 *   - Saddle mount (`c = 49, r = 37`) to `wx = -7, wy = -2`
 *   - Four grounded feet (`r = 58`) to `wy = +19`
 */
export const DRAGON_BASE_BODY_WIDTH = 85;
export const DRAGON_BASE_BODY_HEIGHT = 59;
export const DRAGON_BASE_BODY_ORIGIN_X = 56;
export const DRAGON_BASE_BODY_ORIGIN_Y = 39;

/**
 * Full 85x59 4-Colour Grey Base Dragon Sprite (`X-C02` 4-legged grounded dragon with `Z-01` Horned head).
 */
export const DRAGON_BASE_BODY_4GREY: readonly string[] = [
  '.....................................22222222........................................',
  '...................................233333333322222...................................',
  '..................................200000000002333322.................................',
  '.....................................011111100002233222..............................',
  '......................................022111111000223332.............................',
  '......................................022222211111002223200..........................',
  '......................................0222222211111002223330.........................',
  '......................................02222221111332222221330........................',
  '......................................022221113332101122100020.......................',
  '.....................................02211132211100001210000110......................',
  '.....................................01132211100000002200011000......................',
  '....................................033100000000000002110010.........................',
  '...................................2311000000010000012100010.........................',
  '..................................32100000011111100022000010.........................',
  '.................................21000001111111110002010010..........................',
  '................................000001111212121110012000010..........................',
  '....................................01211111211110022000010..........................',
  '.....................................011111111110002110010...........................',
  '.....................................011111112110012100010...........................',
  '......................................01111121110022000110...........................',
  '......................................01111212100021100110...........................',
  '.......................................022212110002100010............................',
  '.......................................011121100012100110............................',
  '.......................................011111000022100110......00....................',
  '.......................................011111002122100110......030...................',
  '.......................................012110120122100110......023000................',
  '.......................................011101100022100010.......0233300..............',
  '......................................0111021000002100010........022333000...........',
  '......................................0110200000002100010.........0122333200000......',
  '......................................0011000000002100010..........0012233233330.....',
  '.....................................011000001110012000010......2200001222222233111..',
  '....................................0100000112120002100010......22110001221111233231.',
  '...................................00000011121211002200010....20211003322222331122131',
  '.........................................00112121001310000..2.22110333222332222223221',
  '...........................................0012121002300000.2032202221113331112333321',
  '.............................................01212002210000.232221000001122112123321.',
  '.......................................22..22.0121100221000032221211002211111111221..',
  '..............................330..330.2220220002210012200332221211001200311100011...',
  '.........................3300023300222033333322011100122101222121100000031000...0....',
  '.........................233333333323332222222201110012210222121100000.000...........',
  '....................3300033222323313322323232110111011112222121110000................',
  '....................233332232322222122323222221111112222222121110000.................',
  '.................33033223222222111012222222222222222222222211110000..................',
  '.................23322322211111110111223322212122222222223321110000..................',
  '.............33003323221110000000011213233202121121212122333100000...................',
  '.............23332222110000000000010232333300112212121102233100000...................',
  '...........0223222211000000000000000223133310011121211012233100000...................',
  '.0000000000332222110000000000000000012232333100111111101122310000....................',
  '033333333322222110000000........000011223233200011000001222100000....................',
  '.00112222221110000000............0000112232330000000000122210000.....................',
  '..00000000000000000................0001111323100000000011210000......................',
  '...000000000000000.................000011122110000000011111000.......................',
  '.....0000000000....................000001121110000000011100000.......................',
  '..................................00001111111000000000111110000......................',
  '.................................0000111000000.......0011111000000...................',
  '................................0000010000000..........011111000000..................',
  '................................0000121110..............011221200010.................',
  '................................00001230230..............01223030000.................',
  '.................................0000000000...............0000000....................',
];

/**
 * 85x59 Headless 4-Colour Grey Base Dragon Body (`X-C02`) with neck socket preserved
 * at `c = 60..67, r = 30..42` so any of the 4 modular heads (`Z-01`..`Z-04`) can mount seamlessly.
 */
export const DRAGON_HEADLESS_BODY_4GREY: readonly string[] = [
  '.....................................22222222........................................',
  '...................................233333333322222...................................',
  '..................................200000000002333322.................................',
  '.....................................011111100002233222..............................',
  '......................................022111111000223332.............................',
  '......................................022222211111002223200..........................',
  '......................................0222222211111002223330.........................',
  '......................................02222221111332222221330........................',
  '......................................022221113332101122100020.......................',
  '.....................................02211132211100001210000110......................',
  '.....................................01132211100000002200011000......................',
  '....................................033100000000000002110010.........................',
  '...................................2311000000010000012100010.........................',
  '..................................32100000011111100022000010.........................',
  '.................................21000001111111110002010010..........................',
  '................................000001111212121110012000010..........................',
  '....................................01211111211110022000010..........................',
  '.....................................011111111110002110010...........................',
  '.....................................011111112110012100010...........................',
  '......................................01111121110022000110...........................',
  '......................................01111212100021100110...........................',
  '.......................................022212110002100010............................',
  '.......................................011121100012100110............................',
  '.......................................011111000022100110............................',
  '.......................................011111002122100110............................',
  '.......................................012110120122100110............................',
  '.......................................011101100022100010............................',
  '......................................0111021000002100010............................',
  '......................................0110200000002100010............................',
  '......................................0011000000002100010............................',
  '.....................................011000001110012000010......22...................',
  '....................................0100000112120002100010......2211.................',
  '...................................00000011121211002200010....20211..................',
  '.........................................00112121001310000..2.221103.................',
  '...........................................0012121002300000.20322022.................',
  '.............................................01212002210000.23222100.................',
  '.......................................22..22.01211002210000322212110................',
  '..............................330..330.222022000221001220033222121100................',
  '.........................33000233002220333333220111001221012221211000................',
  '.........................233333333323332222222201110012210222121100000...............',
  '....................3300033222323313322323232110111011112222121110000................',
  '....................233332232322222122323222221111112222222121110000.................',
  '.................33033223222222111012222222222222222222222211110000..................',
  '.................23322322211111110111223322212122222222223321110000..................',
  '.............33003323221110000000011213233202121121212122333100000...................',
  '.............23332222110000000000010232333300112212121102233100000...................',
  '...........0223222211000000000000000223133310011121211012233100000...................',
  '.0000000000332222110000000000000000012232333100111111101122310000....................',
  '033333333322222110000000........000011223233200011000001222100000....................',
  '.00112222221110000000............0000112232330000000000122210000.....................',
  '..00000000000000000................0001111323100000000011210000......................',
  '...000000000000000.................000011122110000000011111000.......................',
  '.....0000000000....................000001121110000000011100000.......................',
  '..................................00001111111000000000111110000......................',
  '.................................0000111000000.......0011111000000...................',
  '................................0000010000000..........011111000000..................',
  '................................0000121110..............011221200010.................',
  '................................00001230230..............01223030000.................',
  '.................................0000000000...............0000000....................',
];

export interface DragonHead4GreyTemplate {
  id: HeadSubcategoryId;
  name: string;
  width: number;
  height: number;
  /** Top-left column offset when mounting onto `DRAGON_HEADLESS_BODY_4GREY` (85x59) */
  mountOx: number;
  /** Top-left row offset when mounting onto `DRAGON_HEADLESS_BODY_4GREY` (85x59) */
  mountOy: number;
  /** Local column of neck attachment anchor for 3D skeletal rigs (`X-C01`, `X-C03`, `X-C04`, `X-N01..04`) */
  neckPivotX: number;
  /** Local row of neck attachment anchor for 3D skeletal rigs */
  neckPivotY: number;
  /** Row index at and below which pixels belong to the lower jaw (for jaw opening animation) */
  jawSplitRow: number;
  /** Minimum column index for lower-jaw articulation (so rear neck/frill pixels stay anchored) */
  jawSplitMinCol: number;
  grid: readonly string[];
}

/**
 * The 4 Axis-Z Dragon Heads converted into 4-Colour Grey sprite matrices:
 * - `Z-01`: Horned (Cone) — 24x20
 * - `Z-02`: Frilled (Beam) — 26x30
 * - `Z-03`: Heavy Maw (Mortar Orb) — 25x18
 * - `Z-04`: Armored Crest (Cloud) — 26x22
 */
export const DRAGON_HEAD_4GREY_SPRITES: Record<HeadSubcategoryId, DragonHead4GreyTemplate> = {
  'Z-01': {
    id: 'Z-01',
    name: 'Z-01 HORNED (CONE)',
    width: 24,
    height: 20,
    mountOx: 61,
    mountOy: 20,
    neckPivotX: 10,
    neckPivotY: 12,
    jawSplitRow: 15,
    jawSplitMinCol: 12,
    grid: [
      '0.......................',
      '00......................',
      '030.....................',
      '02300...................',
      '.023300.................',
      '.022333000..............',
      '..0222333300............',
      '...0022233331...........',
      '....00122333311111......',
      '......0012233332331.....',
      '.....00001222222233111..',
      '.......0001221111232231.',
      '......003322222331122131',
      '.....0333222222222223221',
      '....02221112311112121221',
      '.....0000011221121312321',
      '........022111111112211.',
      '........02002001000111..',
      '........00021000...1....',
      '..........000...........',
    ],
  },
  'Z-02': {
    id: 'Z-02',
    name: 'Z-02 FRILLED (BEAM)',
    width: 26,
    height: 30,
    mountOx: 59,
    mountOy: 14,
    neckPivotX: 12,
    neckPivotY: 18,
    jawSplitRow: 20,
    jawSplitMinCol: 14,
    grid: [
      '.........0................',
      '.........00...............',
      '.........020..............',
      '.........0120.............',
      '........011020............',
      '......101221020...........',
      '.00000112122010...........',
      '.212001122121020..........',
      '..20121012212010..........',
      '...00012012221020.........',
      '...121101001120110........',
      '.00122110120111020........',
      '0222111210120010120.......',
      '.0001221110122000210......',
      '..0000012110122333331.....',
      '..0222100121122222233111..',
      '..011111000122211112322223',
      '.0022222111122222331122131',
      '00200000000012222222222221',
      '.0011111110012211122221111',
      '..001222101112221113112331',
      '...0121112100122111111221.',
      '....01121000010111100011..',
      '....012001102000000.......',
      '....020112202000..........',
      '....000012120001..........',
      '.......001210001..........',
      '........0020.00...........',
      '.........00..0............',
      '.........0................',
    ],
  },
  'Z-03': {
    id: 'Z-03',
    name: 'Z-03 HEAVY MAW (MORTAR ORB)',
    width: 25,
    height: 18,
    mountOx: 63,
    mountOy: 22,
    neckPivotX: 8,
    neckPivotY: 10,
    jawSplitRow: 10,
    jawSplitMinCol: 11,
    grid: [
      '......0000000000.........',
      '....0012122233330........',
      '...001221222223330.......',
      '..00112122222222301111...',
      '..000002221000021223331..',
      '..0012222221133112221231.',
      '000222221122111222222131.',
      '012111212212222221223231.',
      '1000001233312222131111121',
      '2222001333331231132333331',
      '2221012233330312333322221',
      '.21101222333012333322110.',
      '.12001122230222221333210.',
      '.11001112212222213332210.',
      '..000011111111112222210..',
      '..00000111100011111100...',
      '...00000000..00000000....',
      '....00000................',
    ],
  },
  'Z-04': {
    id: 'Z-04',
    name: 'Z-04 ARMORED CREST (CLOUD)',
    width: 26,
    height: 22,
    mountOx: 60,
    mountOy: 18,
    neckPivotX: 11,
    neckPivotY: 14,
    jawSplitRow: 16,
    jawSplitMinCol: 13,
    grid: [
      '.....000..................',
      '....02330.................',
      '....022330................',
      '...002223300..............',
      '.100212223330.............',
      '.123331122233000..........',
      '.1122332122230330.........',
      '..0222233112202330........',
      '...0222223212022330.......',
      '000011122222111222300.20..',
      '0333000122203331122330030.',
      '.022333001102233311113130.',
      '..022233300011222033212331',
      '...00222221100000002121231',
      '....0000111211100120001211',
      '......0032122222331112000.',
      '.....023311001122222222031',
      '.....032220010011112322331',
      '.....000000112212011200321',
      '........00330122111112200.',
      '........0330001100000000..',
      '.........00000000.........',
    ],
  },
};

/**
 * Unified 4-Colour Grey Templates for all 4 Common Winged Dragon Bodies:
 * - `X-C01` Drake (96x51, 2 hind legs)
 * - `X-C02` Dragon (85x59, 4 legs grounded)
 * - `X-C03` Wyvern (96x57, 2 hind legs + curled scorpion stinger tail)
 * - `X-C04` Rampant (73x62, 4 legs rearing upright on 2 hind legs + raised front claw legs)
 */
export const COMMON_BODY_4GREY_SPRITES: Record<
  'X-C01' | 'X-C02' | 'X-C03' | 'X-C04',
  CommonBody4GreyTemplate
> = {
  'X-C01': COMMON_BODY_4GREY_EXTRA['X-C01'],
  'X-C02': {
    id: 'X-C02',
    name: 'X-C02 DRAGON',
    width: DRAGON_BASE_BODY_WIDTH,
    height: DRAGON_BASE_BODY_HEIGHT,
    originX: DRAGON_BASE_BODY_ORIGIN_X,
    originY: DRAGON_BASE_BODY_ORIGIN_Y,
    neckSocketX: 71,
    neckSocketY: 32,
    saddleX: -5,
    saddleY: -4,
    fullGrid: DRAGON_BASE_BODY_4GREY,
    headlessGrid: DRAGON_HEADLESS_BODY_4GREY,
  },
  'X-C03': COMMON_BODY_4GREY_EXTRA['X-C03'],
  'X-C04': COMMON_BODY_4GREY_EXTRA['X-C04'],
};

/**
 * Exact per-pixel wing mask for all 5 winged dragon bodies:
 * - Common bodies: `X-C01` (Drake), `X-C02` (Dragon), `X-C03` (Wyvern), `X-C04` (Rampant)
 * - Noble body: `X-N03` (West Feathered Serpent)
 */
export function isWingPixelOnDragonBody(
  bodyId: 'X-C01' | 'X-C02' | 'X-C03' | 'X-C04' | 'X-N03',
  c: number,
  r: number
): boolean {
  if (bodyId === 'X-C01') {
    if (c < 20 || c > 71 || r > 21) return false;
    if (r >= 12 && c >= 69) return false; // Neck
    if (r === 17 && ((c > 24 && c < 33) || c > 68)) return false; // Tail & neck back
    if (r === 18 && (c < 49 || c > 67)) return false;
    if (r === 19 && (c < 51 || c > 66)) return false;
    if (r === 20 && (c < 52 || c > 65)) return false;
    if (r === 21 && (c < 58 || c > 64)) return false;
    return true;
  }
  if (bodyId === 'X-C02') {
    if (r <= 29) return true;
    if (r <= 35 && c <= 58) return true;
    if (r >= 36 && r <= 39 && c >= 46 && c <= 57) return true;
    return false;
  }
  if (bodyId === 'X-C03') {
    if (r < 3 || r > 34 || c < 18 || c > 85) return false;
    if (r <= 14 && c <= 26) return false; // Scorpion stinger & upper tail arch
    if (r >= 15 && r <= 19 && c <= 20) return false; // Left tail loop
    if (r >= 20 && c <= 17) return false; // Lower tail loop
    if (r >= 18 && c >= 70) return false; // Neck & chest
    if (c >= 34 && c <= 46 && r > 28) return false; // Rear back / hip
    if (c >= 47 && c <= 56 && r > 25) return false; // Upper hip
    if (c >= 57 && c <= 69 && r > 26) return false; // Shoulder / chest
    return true;
  }
  if (bodyId === 'X-C04') {
    if (r <= 25 && c <= 44) return true;
    if (r >= 26 && r <= 33 && c <= 41) return true;
    if (r >= 34 && r <= 36 && c <= 29) return true;
    return false;
  }
  if (bodyId === 'X-N03') {
    if (c < 64 || c > 152 || r > 84) return false;
    if (r <= 36) return true;
    if (r >= 37 && r <= 55) {
      const minC = Math.round(81 + (r - 37) * 1.25);
      return c >= minC;
    }
    if (r >= 56 && r <= 77) {
      return c >= 102 && c <= 151;
    }
    if (r >= 78 && r <= 84) {
      return c >= 120 + (r - 78) * 3 && c <= 150 - (r - 78);
    }
    return false;
  }
  return false;
}

export interface SeparatedWingedDragonTemplate {
  id: 'X-C01' | 'X-C02' | 'X-C03' | 'X-C04' | 'X-N03';
  width: number;
  height: number;
  wingPivotX: number;
  wingPivotY: number;
  wingGrid: readonly string[];
  winglessHeadlessGrid: readonly string[];
}

export interface WingFlapTransform {
  scaleY: number;
  rot: number;
  liftY: number;
}

/**
 * Pure kinematic mapping from `flapPhase` (radians) to a full up-to-down wing flap
 * around the shoulder hinge `(wingPivotX, wingPivotY)`:
 * - At `flapPhase = 0` (`u = 0`): `scaleY = +1.0, rot = 0, liftY = 0` (canonical full upstroke)
 * - At mid-stroke (`u ≈ 0.45`): `scaleY ≈ +0.35, rot = +0.16` (foreshortened horizontal wing sweep)
 * - At `flapPhase = ±π` (`u = 1`): `scaleY = -0.85, rot = -0.10, liftY = +2` (full downstroke below torso)
 */
export function computeWingFlapTransform(flapPhase: number): WingFlapTransform {
  if (flapPhase === 0) {
    return { scaleY: 1, rot: 0, liftY: 0 };
  }
  const c = Math.cos(flapPhase);
  const s = Math.sin(flapPhase);
  const u = (1 - c) * 0.5; // 0 at full upstroke, 1 at full downstroke
  let scaleY = 1.0 - u * 1.85;
  // Avoid a 1px vanish at the exact horizontal crossover
  if (Math.abs(scaleY) < 0.24) {
    scaleY = scaleY >= 0 ? 0.24 : -0.24;
  }
  const rot = s * 0.14 - u * 0.08;
  const liftY = Math.round(u * 1.5);
  return { scaleY, rot, liftY };
}

function buildSeparatedWingedDragonTemplate(
  id: 'X-C01' | 'X-C02' | 'X-C03' | 'X-C04' | 'X-N03'
): SeparatedWingedDragonTemplate {
  const src =
    id === 'X-N03'
      ? NOBLE_BODY_4GREY_SPRITES['X-N03']
      : COMMON_BODY_4GREY_SPRITES[id];
  const W = src.width;
  const H = src.height;
  const bodyRows = src.headlessGrid.map((r) => r.split(''));
  const wingRows = Array.from({ length: H }, () => Array(W).fill('.'));

  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const ch = bodyRows[r][c];
      if (ch === '.') continue;
      // Clear isolated 1-2px source compression specks around neck/tail edge
      if (id === 'X-C01' && r < 17 && c < 20) {
        bodyRows[r][c] = '.';
        continue;
      }
      if (id === 'X-C03' && c >= 69 && r >= 14 && r <= 17) {
        bodyRows[r][c] = '.';
        continue;
      }
      if (id === 'X-C03' && r === 25 && c >= 78) {
        bodyRows[r][c] = '.';
        continue;
      }
      if (id === 'X-C04' && c === 49 && r >= 4 && r <= 6) {
        bodyRows[r][c] = '.';
        continue;
      }
      if (id === 'X-N03' && c >= 184 && r === 53) {
        bodyRows[r][c] = '.';
        continue;
      }
      if (isWingPixelOnDragonBody(id, c, r)) {
        wingRows[r][c] = ch;
        bodyRows[r][c] = '.';
      }
    }
  }

  const setBody = (c: number, r: number, ch: string) => {
    if (r >= 0 && r < H && c >= 0 && c < W && bodyRows[r][c] === '.') {
      bodyRows[r][c] = ch;
    }
  };

  // Inpaint the dorsal back / shoulder socket / serpentine arch underneath the separated wing in 4-colour grey
  if (id === 'X-C01') {
    for (let c = 31; c <= 68; c++) {
      const topR = c < 46 ? 18 : c < 58 ? 19 : c < 65 ? 18 : 17;
      setBody(c, topR, '0');
      setBody(c, topR + 1, c % 3 === 0 ? '3' : '2');
      setBody(c, topR + 2, '2');
      setBody(c, topR + 3, '2');
    }
  } else if (id === 'X-C02') {
    for (let c = 45; c <= 58; c++) {
      setBody(c, 36, '0');
      setBody(c, 37, c % 2 === 0 ? '3' : '2');
      setBody(c, 38, '2');
      setBody(c, 39, '2');
      setBody(c, 40, '1');
    }
  } else if (id === 'X-C03') {
    for (let c = 38; c <= 69; c++) {
      const topR =
        c < 45
          ? Math.round(28 - (c - 38) * 0.4)
          : c <= 58
          ? 25
          : Math.round(25 + (c - 58) * 0.15);
      setBody(c, topR, '0');
      setBody(c, topR + 1, c % 2 === 0 ? '3' : '2');
      setBody(c, topR + 2, '2');
      setBody(c, topR + 3, '1');
    }
  } else if (id === 'X-C04') {
    for (let r = 24; r <= 36; r++) {
      const leftC = Math.round(44 - (r - 24) * 1.15);
      setBody(leftC, r, '0');
      setBody(leftC + 1, r, r % 2 === 0 ? '3' : '2');
      setBody(leftC + 2, r, '2');
      setBody(leftC + 3, r, '1');
    }
  } else if (id === 'X-N03') {
    // Reconstruct the occluded serpentine S-curve arch underneath X-N03's feathered wing in 4-colour grey
    const p0 = { x: 87, y: 52 };
    const p1 = { x: 102, y: 41 };
    const p2 = { x: 120, y: 56 };
    const p3 = { x: 135, y: 85 };
    const samples: { x: number; y: number; tx: number; ty: number }[] = [];
    const N = 100;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const u = 1 - t;
      const x =
        u * u * u * p0.x +
        3 * u * u * t * p1.x +
        3 * u * t * t * p2.x +
        t * t * t * p3.x;
      const y =
        u * u * u * p0.y +
        3 * u * u * t * p1.y +
        3 * u * t * t * p2.y +
        t * t * t * p3.y;
      const tx =
        3 * u * u * (p1.x - p0.x) +
        6 * u * t * (p2.x - p1.x) +
        3 * t * t * (p3.x - p2.x);
      const ty =
        3 * u * u * (p1.y - p0.y) +
        6 * u * t * (p2.y - p1.y) +
        3 * t * t * (p3.y - p2.y);
      const len = Math.hypot(tx, ty) || 1;
      samples.push({ x, y, tx: tx / len, ty: ty / len });
    }
    const radius = 7.4;
    for (let r = 34; r <= 90; r++) {
      for (let c = 80; c <= 144; c++) {
        if (bodyRows[r][c] !== '.') continue;
        let bestD = 999;
        let bestS = samples[0];
        for (const s of samples) {
          const d = Math.hypot(c - s.x, r - s.y);
          if (d < bestD) {
            bestD = d;
            bestS = s;
          }
        }
        if (bestD > radius) continue;
        // Normal pointing toward dorsal crest (up-right along the arch)
        const nx = bestS.ty;
        const ny = -bestS.tx;
        const signedN = ((c - bestS.x) * nx + (r - bestS.y) * ny) / radius;
        let tone = '1';
        if (bestD >= radius - 1.2) {
          tone = '0';
        } else if (signedN > 0.32) {
          tone = (c + r) % 2 === 0 ? '3' : '2';
        } else if (signedN > -0.28) {
          tone = (c * 3 + r * 5) % 4 === 0 ? '1' : '2';
        } else {
          tone = (c + r) % 3 === 0 ? '0' : '1';
        }
        bodyRows[r][c] = tone;
      }
    }
  }

  const pivots: Record<
    'X-C01' | 'X-C02' | 'X-C03' | 'X-C04' | 'X-N03',
    { x: number; y: number }
  > = {
    'X-C01': { x: 61, y: 20 },
    'X-C02': { x: 51, y: 38 },
    'X-C03': { x: 61, y: 24 },
    'X-C04': { x: 41, y: 28 },
    'X-N03': { x: 144, y: 76 },
  };

  return {
    id,
    width: W,
    height: H,
    wingPivotX: pivots[id].x,
    wingPivotY: pivots[id].y,
    wingGrid: wingRows.map((r) => r.join('')),
    winglessHeadlessGrid: bodyRows.map((r) => r.join('')),
  };
}

export const SEPARATED_WINGED_DRAGON_SPRITES: Record<
  'X-C01' | 'X-C02' | 'X-C03' | 'X-C04' | 'X-N03',
  SeparatedWingedDragonTemplate
> = {
  'X-C01': buildSeparatedWingedDragonTemplate('X-C01'),
  'X-C02': buildSeparatedWingedDragonTemplate('X-C02'),
  'X-C03': buildSeparatedWingedDragonTemplate('X-C03'),
  'X-C04': buildSeparatedWingedDragonTemplate('X-C04'),
  'X-N03': buildSeparatedWingedDragonTemplate('X-N03'),
};

/**
 * Classifies a pixel at `(c, r)` on any of the 4 Common Winged Dragon Bodies (`X-C01`..`X-C04`)
 * into its semantic rig `Part` ID so `inspectCommonDragonRigParts`, wing-flap articulation,
 * Rampant claw-slash / Wyvern stinger-lash animations, and procedural shaders identify:
 * Wing (`25`), Tail (`11`), Wyvern Stinger (`16`), Hind Legs (`20`), Forelegs (`22`), Neck (`15`), Torso (`12`).
 */
export function classifyCommonDragonBodyPart(
  bodyId: 'X-C01' | 'X-C02' | 'X-C03' | 'X-C04',
  c: number,
  r: number
): number {
  if (isWingPixelOnDragonBody(bodyId, c, r)) {
    return 25;
  }
  if (bodyId === 'X-C01') {
    // Drake (96x51): 2 thick bipedal hind legs (0 forelegs), streamlined wings, trailing tail
    if (c < 40 && r >= 18) return 11;
    if (c >= 40 && c <= 74 && r >= 33) return 20;
    if (c >= 68 && r <= 30) return 15;
    return 12;
  }
  if (bodyId === 'X-C03') {
    // Wyvern (96x57): 2 bipedal hind legs (0 forelegs), wide swept wing-arms, curled scorpion tail + stinger
    if (c >= 16 && c <= 33 && r <= 18) return 16;
    if ((c < 41 && r >= 27) || (c <= 22 && r <= 38)) return 11;
    if (c >= 39 && c <= 71 && r >= 38) return 20;
    if (c >= 72 && r <= 35) return 15;
    return 12;
  }
  if (bodyId === 'X-C04') {
    // Rampant (73x62): 4 legs — standing on 2 hind legs (r >= 48), 2 raised clawed front legs (c >= 52, r = 23..47)
    if (c <= 28 && r >= 35) return 11;
    if (c >= 52 && r >= 23 && r <= 47) return 22;
    if (c >= 29 && c <= 58 && r >= 48) return 20;
    if (c >= 45 && r <= 33) return 15;
    return 12;
  }
  return classifyDragonBodyPart(c, r);
}

/**
 * Classifies a pixel at `(c, r)` on the 85x59 Dragon Base Body (`X-C02`) into its
 * semantic rig `Part` ID so `inspectCommonDragonRigParts` and procedural part shaders
 * identify Wing (`25`), Tail (`11`), Hind Legs (`20`), Forelegs (`22`), and Torso/Neck (`12..15`).
 */
export function classifyDragonBodyPart(c: number, r: number): number {
  // 1. Wing canopy rising from the dorsal shoulder
  if (isWingPixelOnDragonBody('X-C02', c, r)) {
    return 25;
  }
  // 2. Spiked tail extending behind the pelvis (c < 31, r >= 36)
  if (c < 31 && r >= 36) {
    return 11;
  }
  // 3. Planted hind legs (c = 31..44, r >= 46)
  if (c >= 31 && c <= 44 && r >= 46) {
    return 20;
  }
  // 4. Planted forelegs (c = 47..59, r >= 46)
  if (c >= 47 && c <= 59 && r >= 46) {
    return 22;
  }
  // 5. Neck socket (c >= 57, r <= 42)
  if (c >= 57 && r <= 42) {
    return 15;
  }
  // 6. Torso & chest core
  return 12;
}

/**
 * Recovers an Axis-Y Elemental Matrix color hex from a 4-Colour Grey tone index (`0..3`).
 * - `0` -> `outlineHex` (or `#B8B5FF` starlight outline for `Y-M02` Star Void)
 * - `1` -> `primaryHex` (mid-dark body & membrane tone)
 * - `2` -> `highlightHex` (mid-lit scale tone)
 * - `3` -> `accentHex` (bright highlight, horn, spine, claw & eye tone)
 */

// ============================================================================
// 5. UNWRAPPED 4-COLOUR GREY NOBLE RIBBON & LIMB TEMPLATES (FOR SNAKE.IO FLOW)
// ============================================================================

export interface NobleLimbSubSprite {
  width: number;
  height: number;
  pivotX: number;
  pivotY: number;
  grid: readonly string[];
}

export interface UnwrappedNobleBodyTemplate {
  id: 'X-N01' | 'X-N02' | 'X-N03' | 'X-N04';
  ribbonLength: number; // Arc length L from neck socket (s=0) to tail tip (s=L-1)
  ribbonHeight: number; // Cross-section height (2 * halfSpan + 1 = 35, centerRow = 17)
  centerRow: number; // 17 (n = r - centerRow in [-17..+17], n < 0 dorsal, n > 0 ventral)
  ribbonGrid: readonly string[]; // ribbonHeight rows of length ribbonLength in 4-colour grey
  frontLeg: NobleLimbSubSprite | null;
  hindLeg: NobleLimbSubSprite | null;
  wingJointS: number; // Arc-length coordinate along ribbon for shoulder wing hinge (X-N03)
  frontLegJointS: number; // Arc-length coordinate along ribbon for front leg socket
  hindLegJointS: number; // Arc-length coordinate along ribbon for hind leg socket
  saddleJointS: number; // Arc-length coordinate along ribbon for rider saddle
}

interface NobleSplineSample {
  x: number;
  y: number;
  tx: number;
  ty: number;
  nx: number;
  ny: number;
}

const NOBLE_CENTERLINE_CONTROL_POINTS: Record<
  'X-N01' | 'X-N02' | 'X-N03' | 'X-N04',
  readonly (readonly [number, number])[]
> = {
  'X-N01': [
    [166, 50],
    [169, 64],
    [164, 77],
    [150, 79],
    [136, 62],
    [122, 41],
    [108, 34],
    [93, 47],
    [79, 69],
    [64, 86],
    [46, 86],
    [33, 68],
    [35, 46],
    [49, 27],
    [38, 13],
    [18, 15],
  ],
  'X-N02': [
    [168, 52],
    [171, 66],
    [165, 80],
    [150, 81],
    [136, 60],
    [122, 40],
    [108, 35],
    [93, 52],
    [79, 73],
    [64, 88],
    [46, 87],
    [34, 68],
    [37, 45],
    [50, 27],
    [43, 15],
    [22, 18],
  ],
  'X-N03': [
    [163, 55],
    [167, 72],
    [160, 88],
    [145, 92],
    [132, 79],
    [116, 58],
    [102, 49],
    [86, 61],
    [72, 82],
    [56, 95],
    [39, 90],
    [29, 71],
    [34, 50],
    [46, 30],
    [32, 18],
    [16, 28],
  ],
  'X-N04': [
    [166, 52],
    [168, 68],
    [160, 81],
    [145, 79],
    [130, 58],
    [114, 38],
    [98, 36],
    [84, 56],
    [70, 78],
    [52, 88],
    [32, 88],
    [16, 76],
    [24, 57],
    [46, 50],
    [56, 49],
  ],
};

function evalCatmullRom2D(
  p0: readonly [number, number],
  p1: readonly [number, number],
  p2: readonly [number, number],
  p3: readonly [number, number],
  t: number
): [number, number] {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

function buildNobleArcLengthSpline(
  pts: readonly (readonly [number, number])[]
): NobleSplineSample[] {
  const dense: [number, number][] = [];
  const n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(n - 1, i + 2)];
    const steps = 40;
    for (let k = 0; k < steps; k++) {
      dense.push(evalCatmullRom2D(p0, p1, p2, p3, k / steps));
    }
  }
  dense.push([pts[n - 1][0], pts[n - 1][1]]);

  const samples: NobleSplineSample[] = [];
  let acc = 0;
  let nextS = 0;
  samples.push({ x: dense[0][0], y: dense[0][1], tx: 0, ty: 1, nx: 1, ny: 0 });
  nextS = 1.0;

  for (let i = 1; i < dense.length; i++) {
    const [x0, y0] = dense[i - 1];
    const [x1, y1] = dense[i];
    const ds = Math.hypot(x1 - x0, y1 - y0);
    if (ds < 1e-6) continue;
    while (acc + ds >= nextS) {
      const u = (nextS - acc) / ds;
      samples.push({
        x: x0 + (x1 - x0) * u,
        y: y0 + (y1 - y0) * u,
        tx: 0,
        ty: 1,
        nx: 1,
        ny: 0,
      });
      nextS += 1.0;
    }
    acc += ds;
  }

  for (let i = 0; i < samples.length; i++) {
    const i0 = Math.max(0, i - 2);
    const i1 = Math.min(samples.length - 1, i + 2);
    const dx = samples[i1].x - samples[i0].x;
    const dy = samples[i1].y - samples[i0].y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    // Left-hand normal ofneck->tail tangent points to the belly/ventral side; -N is dorsal crest
    samples[i].tx = tx;
    samples[i].ty = ty;
    samples[i].nx = ty;
    samples[i].ny = -tx;
  }
  return samples;
}

function unwrapNobleBodyTo4GreyRibbon(
  id: 'X-N01' | 'X-N02' | 'X-N03' | 'X-N04',
  grid: readonly string[],
  spline: readonly NobleSplineSample[],
  halfSpan = 17
): string[] {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  const L = spline.length;
  const rows: string[][] = Array.from({ length: halfSpan * 2 + 1 }, () =>
    Array(L).fill('.')
  );

  for (let s = 0; s < L; s++) {
    const sp = spline[s];
    const cx = Math.round(sp.x);
    const cy = Math.round(sp.y);
    if (cx >= 0 && cx < w && cy >= 0 && cy < h) {
      rows[halfSpan][s] = grid[cy][cx];
    }

    const isTailPlume = s > L - 48;
    const maxDorsalSpan = isTailPlume ? halfSpan : 12;
    const maxVentralSpan = isTailPlume ? halfSpan : 10;

    for (const dir of [-1, 1] as const) {
      const dirLimit = dir < 0 ? maxDorsalSpan : maxVentralSpan;
      let seenZeroAfterBody = false;
      let zeroRun = 0;
      let bodyEnded = false;

      for (let step = 1; step <= halfSpan; step++) {
        const n = dir * step;
        const rIdx = halfSpan + n;
        if (step > dirLimit || bodyEnded) {
          rows[rIdx][s] = '.';
          continue;
        }
        const sx = Math.round(sp.x + sp.nx * n);
        const sy = Math.round(sp.y + sp.ny * n);
        if (sx < 0 || sx >= w || sy < 0 || sy >= h) {
          bodyEnded = true;
          rows[rIdx][s] = '.';
          continue;
        }
        const ch = grid[sy][sx];
        if (ch === '.') {
          bodyEnded = true;
          rows[rIdx][s] = '.';
          continue;
        }
        rows[rIdx][s] = ch;

        if (!isTailPlume && step >= 5) {
          if (ch === '0') {
            seenZeroAfterBody = true;
            zeroRun++;
            const nextX = Math.round(sp.x + sp.nx * (dir * (step + 1)));
            const nextY = Math.round(sp.y + sp.ny * (dir * (step + 1)));
            const nextCh =
              nextX >= 0 && nextX < w && nextY >= 0 && nextY < h
                ? grid[nextY][nextX]
                : '.';
            if (nextCh === '.' || zeroRun >= 2) {
              bodyEnded = true;
            }
          } else if (seenZeroAfterBody) {
            rows[rIdx][s] = '.';
            bodyEnded = true;
          }
        }
      }

      if (!isTailPlume) {
        let lastNonDot = 0;
        for (let step = 1; step <= dirLimit; step++) {
          if (rows[halfSpan + dir * step][s] !== '.') {
            lastNonDot = step;
          }
        }
        if (lastNonDot >= 4 && rows[halfSpan + dir * lastNonDot][s] !== '0') {
          rows[halfSpan + dir * lastNonDot][s] = '0';
        }
      }
    }
  }

  // Reconstruct clean dorsal feather crest along X-N03's wing-cutout span (s = 26..122)
  // from its intact mid-posterior feathered trunk (s = 122..138)
  if (id === 'X-N03') {
    for (let s = 26; s < 122 && s < L; s++) {
      const refS = 122 + ((s - 26) % 16);
      if (refS < L) {
        for (let r = 0; r < rows.length; r++) {
          rows[r][s] = rows[r][refS];
        }
      }
    }
  }

  // Clean X-N04's ventral cave-shadow pocket under the first arch (s = 40..136)
  if (id === 'X-N04') {
    for (let s = 40; s <= 136 && s < L; s++) {
      for (let step = 8; step <= halfSpan; step++) {
        rows[halfSpan + step][s] = '.';
      }
      rows[halfSpan + 5][s] = '2';
      rows[halfSpan + 6][s] = '1';
      rows[halfSpan + 7][s] = '0';
    }
  }

  return rows.map((r) => r.join(''));
}

function extractCleanNobleLimbSubSprite(
  grid: readonly string[],
  c0: number,
  r0: number,
  c1: number,
  r1: number,
  pivotC: number,
  pivotR: number,
  isN04Hind = false
): NobleLimbSubSprite {
  const w = c1 - c0 + 1;
  const h = r1 - r0 + 1;
  const rows: string[] = [];
  for (let r = r0; r <= r1; r++) {
    let line = '';
    const dy = r - r0;
    for (let c = c0; c <= c1; c++) {
      const dx = c - c0;
      let keep = true;
      if (isN04Hind) {
        if (dy < 8 && dx < 6) keep = false;
        if (dy < 14 && dx < 3) keep = false;
      } else {
        if (dy < 4 && (dx < 4 || dx > w - 5)) keep = false;
      }
      line += keep ? (grid[r]?.[c] ?? '.') : '.';
    }
    rows.push(line);
  }
  return {
    width: w,
    height: h,
    pivotX: pivotC - c0,
    pivotY: pivotR - r0,
    grid: rows,
  };
}

function buildUnwrappedNobleTemplate(
  id: 'X-N01' | 'X-N02' | 'X-N03' | 'X-N04'
): UnwrappedNobleBodyTemplate {
  const baseGrid =
    id === 'X-N03'
      ? SEPARATED_WINGED_DRAGON_SPRITES['X-N03'].winglessHeadlessGrid
      : NOBLE_BODY_4GREY_SPRITES[id].headlessGrid;
  const spline = buildNobleArcLengthSpline(NOBLE_CENTERLINE_CONTROL_POINTS[id]);
  const halfSpan = 17;
  const ribbonGrid = unwrapNobleBodyTo4GreyRibbon(id, baseGrid, spline, halfSpan);

  let frontLeg: NobleLimbSubSprite | null = null;
  let hindLeg: NobleLimbSubSprite | null = null;
  if (id === 'X-N01') {
    frontLeg = extractCleanNobleLimbSubSprite(baseGrid, 134, 84, 162, 113, 146, 86);
    hindLeg = extractCleanNobleLimbSubSprite(baseGrid, 32, 86, 56, 113, 46, 88);
  } else if (id === 'X-N02') {
    frontLeg = extractCleanNobleLimbSubSprite(baseGrid, 132, 84, 164, 115, 146, 86);
    hindLeg = extractCleanNobleLimbSubSprite(baseGrid, 32, 86, 56, 115, 46, 88);
  } else if (id === 'X-N04') {
    frontLeg = extractCleanNobleLimbSubSprite(baseGrid, 138, 82, 162, 110, 146, 84);
    hindLeg = extractCleanNobleLimbSubSprite(baseGrid, 62, 76, 81, 108, 72, 78, true);
  }

  return {
    id,
    ribbonLength: spline.length,
    ribbonHeight: halfSpan * 2 + 1,
    centerRow: halfSpan,
    ribbonGrid,
    frontLeg,
    hindLeg,
    wingJointS: 38,
    frontLegJointS: 34,
    hindLegJointS: 138,
    saddleJointS: 42,
  };
}

export const UNWRAPPED_NOBLE_BODY_4GREY_SPRITES: Record<
  'X-N01' | 'X-N02' | 'X-N03' | 'X-N04',
  UnwrappedNobleBodyTemplate
> = {
  'X-N01': buildUnwrappedNobleTemplate('X-N01'),
  'X-N02': buildUnwrappedNobleTemplate('X-N02'),
  'X-N03': buildUnwrappedNobleTemplate('X-N03'),
  'X-N04': buildUnwrappedNobleTemplate('X-N04'),
};
export function recoverDragonColorFrom4Grey(
  tone: Dragon4GreyTone,
  colorId: ColorSubcategoryId
): string {
  const spec = COLOR_CATALOG[colorId];
  switch (tone) {
    case 0:
      return colorId === 'Y-M02' ? '#B8B5FF' : spec.outlineHex;
    case 1:
      return spec.primaryHex;
    case 2:
      return spec.highlightHex;
    case 3:
      return spec.accentHex;
  }
}

/**
 * Parses a character from a 4-colour grey grid (`'0'`, `'1'`, `'2'`, `'3'`, or `'.'`)
 * into a `Dragon4GreyTone` (`0..3`) or `null` for transparent background.
 */
export function parse4GreyChar(ch: string): Dragon4GreyTone | null {
  if (ch === '0') return 0;
  if (ch === '1') return 1;
  if (ch === '2') return 2;
  if (ch === '3') return 3;
  return null;
}

/**
 * Composites any of the 4 Axis-Z Common Head 4-colour grey templates (`Z-01`..`Z-04`) onto
 * any of the 4 Common headless bodies (`X-C01`..`X-C04`) and returns a complete 4-colour grey grid.
 */
export function composeCommonDragonBodyWithHead4Grey(
  bodyId: 'X-C01' | 'X-C02' | 'X-C03' | 'X-C04',
  headId: HeadSubcategoryId
): string[] {
  const body = COMMON_BODY_4GREY_SPRITES[bodyId];
  const head = DRAGON_HEAD_4GREY_SPRITES[headId];
  const ox = body.neckSocketX - head.neckPivotX;
  const oy = body.neckSocketY - head.neckPivotY;
  const rows = body.headlessGrid.map((line) => line.split(''));
  for (let hr = 0; hr < head.height; hr++) {
    const by = oy + hr;
    if (by < 0 || by >= body.height) continue;
    const hLine = head.grid[hr];
    for (let hc = 0; hc < head.width; hc++) {
      const ch = hLine[hc];
      if (ch === '.') continue;
      const bx = ox + hc;
      if (bx < 0 || bx >= body.width) continue;
      rows[by][bx] = ch;
    }
  }
  return rows.map((r) => r.join(''));
}

/**
 * Composites any of the 4 Axis-Z Noble Head 4-colour grey templates (`Z-01`..`Z-04`) onto
 * any of the 4 Noble headless bodies (`X-N01`..`X-N04`) and returns a complete 4-colour grey grid.
 */
export function composeNobleDragonBodyWithHead4Grey(
  bodyId: 'X-N01' | 'X-N02' | 'X-N03' | 'X-N04',
  headId: HeadSubcategoryId
): string[] {
  const body = NOBLE_BODY_4GREY_SPRITES[bodyId];
  const head = NOBLE_HEAD_4GREY_SPRITES[headId];
  const ox = body.neckSocketX - head.neckPivotX;
  const oy = body.neckSocketY - head.neckPivotY;
  const rows = body.headlessGrid.map((line) => line.split(''));
  for (let hr = 0; hr < head.height; hr++) {
    const by = oy + hr;
    if (by < 0 || by >= body.height) continue;
    const hLine = head.grid[hr];
    for (let hc = 0; hc < head.width; hc++) {
      const ch = hLine[hc];
      if (ch === '.') continue;
      const bx = ox + hc;
      if (bx < 0 || bx >= body.width) continue;
      rows[by][bx] = ch;
    }
  }
  return rows.map((r) => r.join(''));
}

/**
 * Composites any of the 4 Axis-Z Head 4-colour grey templates (`Z-01`..`Z-04`) onto
 * `DRAGON_HEADLESS_BODY_4GREY` (`X-C02`) and returns a complete 85x59 4-colour grey string grid.
 */
export function composeDragonBodyWithHead4Grey(headId: HeadSubcategoryId): string[] {
  return composeCommonDragonBodyWithHead4Grey('X-C02', headId);
}

/**
 * Renders a 4-colour grey sprite grid either in its raw 4-colour grey palette
 * (`DRAGON_4GREY_PALETTE`) or recovered through the 4-Axis Dragon Matrix (`colorId`)
 * onto an HTMLCanvasElement.
 */
export function render4GreySpriteToCanvas(params: {
  grid: readonly string[];
  scale?: number;
  padding?: number;
  colorId?: ColorSubcategoryId;
}): HTMLCanvasElement {
  const { grid, scale = 4, padding = 2, colorId } = params;
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  const canvas = document.createElement('canvas');
  canvas.width = (w + padding * 2) * scale;
  canvas.height = (h + padding * 2) * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.imageSmoothingEnabled = false;

  for (let r = 0; r < h; r++) {
    const line = grid[r];
    for (let c = 0; c < w; c++) {
      const tone = parse4GreyChar(line[c]);
      if (tone === null) continue;
      ctx.fillStyle = colorId
        ? recoverDragonColorFrom4Grey(tone, colorId)
        : DRAGON_4GREY_PALETTE[tone];
      ctx.fillRect((c + padding) * scale, (r + padding) * scale, scale, scale);
    }
  }
  return canvas;
}
