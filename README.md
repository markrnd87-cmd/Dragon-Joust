# Dragon Joust

> **Strategic aerial dragon-jousting, falling-sand elemental chemistry, 4-axis Mendelian dragon genetics, side-scrolling egg heists, and dynastic hex-map warfare.**

Dragon Joust combines classic arcade aerial jousting with a strategic multi-plane hex campaign, an endless **Infinite Dragons** gauntlet, cellular falling-sand alchemy, and procedural [PixelFX](https://github.com/patch-gg/pixelfx) visual effects. Every dragon, rider, breath stream, relic, resource, hex biome tile, and environmental hazard is simulated and rendered with interactive physical sand pixels paired with hitbox-locked PixelFX animations.

---

## Table of Contents

- [Core Features](#core-features)
- [Game Modes](#game-modes)
- [Falling-Sand Chemistry & PixelFX Combat Engine](#falling-sand-chemistry--pixelfx-combat-engine)
- [Egg-Stealing POI & Flappy Escape Gauntlet](#egg-stealing-poi--flappy-escape-gauntlet)
- [4-Axis Dragon Matrix & Dragon Sand Alchemy](#4-axis-dragon-matrix--dragon-sand-alchemy)
- [Rider Loadout & Metallurgy Matrix](#rider-loadout--metallurgy-matrix)
- [Biome Environments & Planar Escalation](#biome-environments--planar-escalation)
- [Strategic Hex World & 3-Tab Lair Command](#strategic-hex-world--3-tab-lair-command)
- [Arena Controls](#arena-controls)
- [Project Architecture](#project-architecture)
- [Getting Started](#getting-started)
- [Automated Test Suite](#automated-test-suite)
- [Tech Stack & License](#tech-stack--license)

---

## Core Features

- **16-Bit Fantasy Arcade Cabinet UI & PixelFX-Animated Title Screen (`titleScreenPixelFx.ts`):**
  - Classic fantasy arcade cabinet presentation with beveled gold/crimson/cobalt panels, tactile arcade buttons, crisp pixel typography, and full-bleed illustrated title artwork brought to life with landmark-aligned procedural PixelFX fire plumes, magical star bursts, floating embers, and atmospheric glow layers—launching directly into **Campaign**, **Infinite Dragons**, and the **Matrix Inspector**.
- **Real-Time Aerial Jousting Arena (`1200×680` canvas):**
  - Dual flight kinematics: **Flap-and-Glide** physics for Common winged dragons (`X-C01`–`X-C04`) and **360° Serpentine Loop** path-following (Snake.io-style articulated spine) for Noble dragons (`X-N01`–`X-N04`).
  - **Match Pacing Timers:** 3-second pre-joust countdown to position before combat starts and a 5-second post-victory loot collection timer after defeating all waves so you can scoop up remaining crowns, royals, bones, sheep, and metals.
  - **Hitbox-Locked PixelFX Breath Weapons & Left-Hand Relics** aligned to every dragon head/body rig—including upward and downward 360° Noble shots—depositing reactive cellular sand into the arena.
  - **Active Right-Hand Weapon Mechanics:**
    - **Ballistic Auto-Targeting Warbow (`WP-02`):** Automatically tracks the nearest active enemy and fires balanced miniature physical sand arrows stamped directly into `WorkbookSandMatrix` that arc naturally under **gravity**, **global wind drift**, and **local thermal updrafts** (with optional manual `[C]` / click shots).
    - **360° Returning Warhammer (`WP-03`):** Spins 360° around the knight, then launches as a short-range auto-targeting returning projectile that homes onto nearby enemies before arcing cleanly back to the knight's hand.
  - **Instant Single-Button Item Pickup:** Tap `[S]` / `[ArrowDown]` / `[E]` to swallow Floating Crowns, Dragon Eggs, Defending Royals, Gems, Live Sheep, Roast Lamb, Metals, Intact Dragon Bones, or stunned Monster Eggs directly into your dragon's biological stomach cargo.
- **Physical Falling-Sand Chemistry (`WorkbookSandMatrix`):**
  - Unified `Uint32Array` `300×170` cellular grid (`[8-bit MaterialID | 8-bit Owner | 8-bit Life | 1-bit Clock]`) synced 1:1 with the PixelFX framebuffer, with support for horizontal sand-column scrolling during side-scroll egg escapes.
  - **Density Stratification & Alchemical Reactions:** Liquids, powders, and gases naturally stratify by density as the arena fills (e.g., buoyant Oil & Cloud Mist floating atop Sea Water, dense Acid & Lava sinking beneath lighter fluids) and undergo cross-material phase transformations and detonations.
  - **Dragon Sand Sprites & Tuned Death Novas:** All 14 dragon colors are composed of color-specific Dragon Sand that resists its own breath weapon, takes heightened elemental damage from weaknesses without transmuting while alive, and triggers controlled post-mortem elemental reactions and Intact Bone drops on death.
  - **Interactive Resource & Royal Sand Sprites (`resourceSprites.ts`):**
    - **Castle Royal Families & Magic Royal Shield:** Every castle across the Mortal and Planar realms starts with a full **4-member Royal Family** (King, Queen, Prince, and Princess). During castle sieges, **1 defending royal spawns in Wave 1**, walking and hopping across ledges like sheep until damaged—at which point they enter a glowing **Golden Magic Royal Shield bubble topped with a floating crown** that protects them from kicks, blasts, and further hazards until swallowed and carried back to your lair. Captured royals can be **fed to dragons** (from stomach cargo or the Hostage Dungeon) for a **major XP reward** (`+450 XP` Heirs, `+650 XP` Sovereigns) + healing, or ransomed, stripped of regalia, or force-wed.
    - **Magic Gems (`GEM-01`–`GEM-08`):** Explode into elemental **Energy Novas** when swallowed and jettisoned mid-joust.
    - **Live Wool Sheep:** Wander, reverse at ledge edges, and hop across platforms—contact with Fire or Lightning sand cooks them into eat-only **Roast Lamb**.
    - **Coins & Ingots (`MET-01`–`MET-06`):** Invulnerable metal sand sprites that resist Fire, Lava, Acid, and Lightning while reacting physically to dragon kicks and explosions.
- **PixelFX World Hex Map, Animated POI & Fortress Dioramas (`WorldHexCanvas.tsx`, `hexTilePixelFx.ts`, `poiSpritePixelFx.ts`, `lairSpritePixelFx.ts`, `worldMapFlight.ts`):**
  - Every biome hex tile, all 9 **Point of Interest archetypes (`POI-01`–`POI-09`)**, and all 10 **Castle & Lair archetypes (`LAIR-01`–`LAIR-P02`)** render as animated procedural PixelFX falling-sand dioramas with flickering torches, faction banners, Two-Key Sovereign Crown crests, and atmospheric motion across the **Mortal Realm**, **Heaven**, and **Hell**.
  - Dragon sprites visibly launch, fly across the hex map along curved aerial trajectories, and return home during joust sorties and 2× ferry transfers.

---

## Game Modes

1. **Sovereign Hex Campaign:**
   - Conquer Castles, recover Sovereign Crowns, raid **Egg-Stealing Nest POIs (`POI-09`)**, breed 4-axis Noble/Mutation dragons across a 3-Tab Lair Command, unlock Heaven & Hell planar rifts, and manage royal captives and dynasties.
2. **Infinite Dragons (Endless Joust Mode — `src/game/infiniteDragons.ts`):**
   - A parallel arcade mode launchable directly from the Title Screen.
   - Start mounted on a randomly generated 4-axis dragon & rider (`P6`-compliant), battle through **4 consecutive waves** of random dragons, rotate to a brand-new biome arena every 4 waves forever, and immediately respawn on a fresh random dragon whenever defeated while tracking wave streaks and stage clears.
3. **4-Axis Matrix Inspector (`MatrixInspector.tsx`):**
   - Live sandbox configurator to preview any combination of Dragon Body, Color, Head, Propulsion, Rider Gear, and live arena physics tuning sliders.

---

## Falling-Sand Chemistry & PixelFX Combat Engine

### Unified Cellular Material Grid (`src/simulation/WorkbookSandMatrix.ts`)

| Category | Materials | Cellular & Combat Behavior |
|---|---|---|
| **Common Dragon Breath** | `Fire`, `CinderAsh`, `Frost`, `Lightning`, `VenomAcid` | Fire rises and melts ice/snow; Frost sinks and freezes water; Lightning chains through water, steam, and conductive bronze/silver/gold gear; Venom corrodes poise and dissolves timber canopies. |
| **Rare & Planar Breath** | `HolyLight`, `DarkShadow`, `ArcaneAether`, `GhostMist` | Holy deals bonus damage vs. Dark/Ghost/Skeleton/Demon; Dark drains Focus; Arcane suspends in zero-gravity and phases through ledges via `LH-04`; Ghost ignores solid terrain masks entirely. |
| **Chemistry & Density Layers** | `Oil`, `SeaWater`, `Steam`, `ToxicVapor`, `Lava`, `Obsidian`, `VenomAcid`, `CloudMist` | Density-stratified fluid mixing (Oil floats on Water; Water & Acid layer cleanly by weight; Steam & Toxic Vapor rise). Cross-material reactions transform or detonate on contact (e.g., Fire + Oil ignition, Lava + Water → Steam & Obsidian crust, Acid + Water exothermic bubbles, Frost + Water → Rime Ice, Lightning + conductive pools). |
| **Noble Aura Wakes** | `CloudMist`, `SeaWater`, `WindPlume`, `RimeAsh` | Buoyant cloud concealment (`W-A01`), fire-quenching water ribbons (`W-A02`), projectile-deflecting updraft slipstreams (`W-A03`), and dual frost/cinder wakes (`W-A04`). |
| **Sculpted Biome Terrain** | `Basalt`, `CrackedBasalt`, `RimeIce`, `PackedSnow`, `TimberBough`, `CloudLedge`, `Obsidian`, `Lava` | Multi-toned pixel-art ledges and animated biome floors; Cracked Basalt shatters under heavy dives, Timber Boughs occlude vertical Staff strikes (except Ghost), and Cloud Ledges phase on a timer. |
| **Dragon & Gear Masks** | `DragonSand*` (14 color types), `GearBronze`, `GearSilver`, `GearGold`, `GearDragonBone` | Stamped per-frame from PixelFX 3D IK skeletons; governs color-specific immunity/weakness, `MAT-03` Gold lightning `SUPER_STUN`, and `MAT-04` Dragon Bone insulation. |
| **Protected & Physical Pickups** | `CrownToken`, `BoneToken`, `GemCrystal`, `SheepWool`, `RoastLamb`, `InvulnMetal` | Invulnerable entity anchors (`CrownToken`, `BoneToken`, `InvulnMetal`) cannot be overwritten by hazards; `SheepWool` triggers Fire/Lightning roast events; `GemCrystal` triggers jettison Energy Novas. |

### Custom Hitbox-Locked PixelFX Modules (`src/game/customJoustPixelFx.ts`)

Every breath weapon (`Z-01`–`Z-04` × 14 colors), left-hand relic (`LH-01`–`LH-04`), noble aura (`W-A01`–`W-A04`), melee weapon effect (`WP-01`–`WP-04`), and full-screen biome weather effect (`joust-weather/ENV-01`–`ENV-P02`) uses custom PixelFX modules synchronized with exact collision geometry evaluators and cellular sand deposition.

---

## Egg-Stealing POI & Flappy Escape Gauntlet

The **Dragon Nest Egg Heist (`POI-09`, `src/game/eggStealing.ts`)** is a special multi-phase encounter with unique sculpted lair layouts, nest materials, and biome obstacle pillars across all 8 environments (`ENV-01`–`ENV-06`, `ENV-P01`, `ENV-P02`):

1. **Phase 1 — The Dragon Nest:** Enter a biome-tailored dragon lair guarding a prized **Dragon Egg** defended by a territorial **Mother Dragon**. You can either slay the Mother Dragon first for a clear getaway, or snatch the egg (`[S]` / `[E]`) and bolt immediately.
2. **Phase 2 — Side-Scrolling Flappy Escape:** Swallowing the egg clears the static nest ledges, grants a brief launch grace period + adrenaline rally heal, and shifts the arena into a continuous **side-scrolling escape corridor** complete with parallax cavern silhouettes, leftward-scrolling cellular sand, biome obstacle pillars, and tuned escape flight physics.
3. **Chasing Mother Dragon:** If you stole the egg without defeating her, the enraged Mother Dragon pursues you through the obstacle gaps with telegraphed lunges and chase breath until you burst through the Lair Exit Portal.

| Egg Rarity | Escape Length | Mother Level | Incubation | Bonus XP |
|---|---|---|---|---|
| **Common** | `180m` (`1800px`) | Lv. 3 | 2 Turns | `+55 XP` |
| **Rare** | `280m` (`2800px`) | Lv. 4 | 3 Turns | `+90 XP` |
| **Mythic** | `400m` (`4000px`) | Lv. 6 | 4 Turns | `+140 XP` |
| **Planar** | `520m` (`5200px`) | Lv. 7 | 4 Turns | `+200 XP` |

---

## 4-Axis Dragon Matrix & Dragon Sand Alchemy

Dragons are defined by four independent genetic axes (active + dormant alleles) and scale dynamically by level (`Scale(L) = 0.65 + 0.11 × (L - 1)`):

| Axis | Code | Variants | Role |
|---|---|---|---|
| **Axis X — Body Chassis** | `X-C01`–`X-C04`<br>`X-N01`–`X-N04` | **Common:** Drake, Dragon, Wyvern, Rampant<br>**Noble:** Imperial Lung, Sea Dragon, Feathered Serpent, Thick Linnorm | Determines mass, hitbox capsule, stomach capacity, and Flap-vs-Serpentine flight kinematics. |
| **Axis Y — Color & Element** | `Y-C01`–`Y-C04`<br>`Y-R01`–`Y-R04`<br>`Y-M01`–`Y-M04`<br>`Y-P01`–`Y-P02` | **Common:** Crimson, Cobalt, Gold, Emerald<br>**Rare:** Holy, Dark, Arcane, Ghost<br>**Mutation:** Skeleton, Star Void, Metal, Tiger Stripe<br>**Planar:** Angel, Demon | Sets breath element, Dragon Sand resistance/weakness profile, post-mortem melt/reaction, and breeding mutation paths. |
| **Axis Z — Head Geometry** | `Z-01`–`Z-04` | **Horned** (Cone), **Frilled** (Screen-Wrapping DDA Beam), **Heavy Maw** (Gravity Mortar Orb), **Armored Crest** (Lingering Cloud) | Controls breath weapon hitbox geometry, PixelFX emitter shape, and cellular sand deposition pattern. |
| **Axis W — Propulsion** | `W-W01`–`W-W04`<br>`W-A01`–`W-A04` | **Wings:** Leathery, Feathered, Membrane, Bone-Frame<br>**Noble Auras:** Cloud-Step, Sea-Ribbon, Wind-Plume, Rime-Ash | Governs flap impulse, glide lift, turn rate, and Noble elemental wake trails. |

---

## Rider Loadout & Metallurgy Matrix

| Slot | Options | Highlights |
|---|---|---|
| **Right-Hand Weapon (`WP`)** | `WP-01` Jousting Lance · `WP-02` Warbow · `WP-03` Warhammer · `WP-04` Twin Sabres | Lance reach, ballistic wind/gravity-affected auto-targeting sand arrows (`WP-02`), 360° spin + auto-targeting returning Warhammer throw (`WP-03`), and rapid clash parry speed (`WP-04`). |
| **Left-Hand Relic (`LH`)** | `LH-01` Shield · `LH-02` Orbiting Orb · `LH-03` Vertical Staff · `LH-04` Wrapping Javelin | Powered by Rider Focus; socketed with any of the 8 Magic Gems (`GEM-01`–`GEM-08`) for elemental effects. |
| **Armour (`A`) & Helmet (`H`)** | `A-01`–`A-04` (Plate, Scale, Brigandine, Runic Mantle) · `H-01`–`H-03` + Sovereign Crowns (`H-REG-02`, `H-REG-03`) | Modifies Poise, Focus gain on hit, vision radius, and Sovereign Crown command buffs. |
| **Metallurgy (`MAT`)** | `MAT-01` Bronze · `MAT-02` Silver · `MAT-03` Gold · `MAT-04` Dragon Bone | Governs cellular thermal/electrical conductivity (Gold triggers `SUPER_STUN` on Lightning; Dragon Bone insulates against Lightning and resists Acid). |

---

## Biome Environments & Planar Escalation

| ID | Biome | Arena Hazard, Full-Screen Weather PixelFX & Egg Lair Setup |
|---|---|---|
| `ENV-01` | **Volcanic Caldera** | Molten `Lava` floor, thermal updraft vents, `CrackedBasalt` ledges, drifting ash/ember storms, and Magma Vent Egg Lairs. |
| `ENV-02` | **Alpine Glacier** | Slippery `RimeIce` & `PackedSnow` surfaces, falling icicle shards, blizzard gusts, and Glacial Spire Egg Lairs. |
| `ENV-03` | **Storm Peaks** | Conductive rain, jagged lightning arcs across clouds, high-altitude gale drafts, and Thunder Crag Egg Lairs. |
| `ENV-04` | **Acid Canopy & Marsh** | Corrosive acid pools, `TimberBough` canopy ledges (occluding vertical Staff strikes), acid rain, and Venom Bog Egg Lairs. |
| `ENV-05` | **Pastoral Heartland** | Sunlit meadow ledges, drifting pollen motes, wandering live wool sheep pastures, and Sun-Meadow Aerie Egg Lairs. |
| `ENV-06` | **Dragon Graveyard** | Rib-arch ossuary ledges, ghostly wisps, crypt bone recovery sites, and Ossuary Rib-Nest Egg Lairs. |
| `ENV-P01` | **Celestial Spire (Heaven)** | Phasing `CloudLedge` platforms, golden light shafts, dynamic Top-4 Angelic roster led by the Dragon God, and Halo Sanctuary Egg Lairs. |
| `ENV-P02` | **Brimstone Abyss (Hell)** | Crumbling `Obsidian` ledges, rising brimstone cinders, dynamic Top-4 Demonic roster led by Draco Diablo, and Hellfire Rift Egg Lairs. |

---

## Strategic Hex World & 3-Tab Lair Command

The **World Hex Map (`WorldHexMap.tsx` + `WorldHexCanvas.tsx`)** renders procedural PixelFX biome hex tiles with animated flying dragon sorties, clickable/zoomable realm cameras, Fog of War toggles, return/2× ferry range rings, live Sand+PixelFX garrison dragon & treasury cards, and direct quick-launch buttons into the **3-Tab Lair & Royal Court Command (`LairDashboard.tsx`)**:

1. **Tab 1 — Lair Slots, Captured Monsters & 2× Dragon Ferrying**
   - Live Sand+PixelFX dragon & monster wingman stages, garrison wave-slot ordering (Waves 1–4), monster wave assignment (`P13` atomic banner flip & even spread), stomach cargo tray (Regurgitate to stores vs. Digest for XP/Heal/Catalysts, plus incubating stolen Dragon Eggs), and one-click **2× One-Way Ferry Rebase** controls with animated map flights between owned Lairs and Castles.
2. **Tab 2 — Dragon Breeding, 4-Axis Genetics & Crypt**
   - Deterministic Mendelian & Catalyst probability calculator (`computeBreedingGeneticsOdds`) displaying active vs. dormant alleles, pre-breeding catalyst feeding (Magic Gems & Bronze Ingots), dual-ingot **Metal Dragon (`Y-M03`)**, Rare×Rare **Star Void (`Y-M02`)**, **Tiger Stripe (`Y-M04`)**, and Noble Realm resonance odds, live incubating voxel eggs, plus Crypt Intact Bone reanimation & scratch Skeleton assembly.
3. **Tab 3 — Royal Captives, Faction Dynasty, Left & Right-Hand Forge & Lair Inventory**
   - Dungeon hostage portraits behind iron sand bars (**Feed to Dragon for +450–650 XP**, Ransom, Strip Regalia, Forced Wedding), Sovereign Dragon Knight & Royal Court portraits with **1:1 Dragon-Bonding**, unified **Right-Hand Weapon/Armour/Helmet Forge** + **Left-Hand Elemental Relic Forge** with recipient selector and live PixelFX previews, and a full **Lair Treasury Inventory** with live sand sprites for Coins, Ingots, Sheep, Bulk Bone, all 8 Magic Gems, Ingredients, and Sovereign Crowns.

---

## Arena Controls

| Action | Keyboard | Arena HUD / Touch |
|---|---|---|
| **Steer Left / Right** (Common) or **Turn CCW / CW** (Noble) | `A` / `D` or `←` / `→` | On-screen Left / Right buttons |
| **Flap Wings** (Common) or **Forward Boost** (Noble) | `W`, `↑`, or `Space` | `Flap / Thrust [Space]` button |
| **Instant Item Pickup / Snatch Egg / Grab Floating Crown** | `S`, `↓`, or `E` | `Pickup [S]` button |
| **Trigger Breath Weapon** (Manual override) | `F` | `Breath [F]` button |
| **Activate Left-Hand Elemental Relic** | `Shift` or `J` | `Left-Hand Relic [Shift / J]` button |
| **Fire Warbow Arrow (`WP-02`) / Throw Warhammer (`WP-03`)** | `Auto` or `C` / `K` | Weapon Active `[Auto / C]` button |
| **Jettison Stomach Cargo (Triggers Gem Energy Nova)** | `Q` | `Jettison [Q]` button |
| **Pause / Resume** | `Esc` or `P` | Top HUD Pause button |

---

## Project Architecture

```text
├── index.html                        # HTML entry point & fonts
├── metadata.json                     # App title & description metadata
├── package.json                      # Scripts & dependencies (React 19, Vite 8, Tailwind 4, pixelfx)
├── public/assets/aistudio/           # Title screen artwork asset
├── src/
│   ├── App.tsx                       # Top-level state machine (Title, Campaign, Infinite Dragons, Lair, Inspector, Arena)
│   ├── components/
│   │   ├── TitleScreen.tsx           # PixelFX-animated artwork title screen & mode launcher
│   │   ├── WorldHexMap.tsx           # Interactive multi-plane hex UI, range rings, controls & Sand+PixelFX sidebar
│   │   ├── WorldHexCanvas.tsx        # 60fps canvas rendering PixelFX biome hex tiles & animated flying dragon sprites
│   │   ├── LairDashboard.tsx         # 3-Tab Lair & Royal Court Command (Slots/Ferry, Breeding/Genetics, Captives/Forge/Hoard)
│   │   ├── JoustArena.tsx            # 60fps aerial jousting, Egg Escape side-scroller, timers, HUD & Sand+PixelFX compositing
│   │   ├── MatrixInspector.tsx       # Live 4-Axis Dragon & Rider sandbox configurator + physics tuning sliders
│   │   ├── SandSpriteStage.tsx       # Reusable 60fps Sand+PixelFX preview stages & computeBreedingGeneticsOdds
│   │   └── PixelFxStage.tsx          # Reusable 60fps PixelFX canvas wrapper with palette recoloring & auto-replay
│   ├── simulation/
│   │   └── WorkbookSandMatrix.ts     # 300×170 Uint32Array falling-sand engine, density chemistry, reactions, scrolling & biomes
│   ├── game/
│   │   ├── types.ts                  # Locked domain types (Dragons, Riders, Settlements, Crowns, Cargo, WorldState)
│   │   ├── catalogs.ts               # All Dragon (X/Y/Z/W), Rider (A/WP/LH/H/MAT), Biome, Lair & Gem catalogs
│   │   ├── rules.ts                  # Pure domain rules & Prism invariants (P1–P13), breeding, bonding & auto-battle
│   │   ├── worldInit.ts              # Initial multi-plane world state, factions, settlements, POIs & turn advancement
│   │   ├── dragonRig.ts              # PixelFX 3D IK skeleton rigging, exact mouth poses & Snake.io serpentine history
│   │   ├── renderSprites.ts          # Physical sand pixel dragon, rider & monster rasterization
│   │   ├── resourceSprites.ts        # Sand sprites for Royals + Magic Shield bubble, Gems, Wool Sheep, Roast Lamb, Metals, Bones & Eggs
│   │   ├── bow.ts                    # Balanced WP-02 Warbow auto-targeting & gravity/wind-affected sand arrow ballistics
│   │   ├── warhammer.ts              # WP-03 Warhammer 360° spin, short-range auto-targeting throw & return physics
│   │   ├── eggStealing.ts            # POI-09 Egg-Stealing biome lair setups, rarity escape configs, gates & Mother pursuit
│   │   ├── infiniteDragons.ts        # Infinite Dragons random 4-axis rider/dragon generator & 4-wave biome stage loop
│   │   ├── hexTilePixelFx.ts         # Procedural PixelFX biome terrain tile sprites & variations for WorldHexCanvas
│   │   ├── poiSpritePixelFx.ts       # Animated 48×48 PixelFX falling-sand World Map POI dioramas (POI-01..POI-09)
│   │   ├── lairSpritePixelFx.ts      # Animated 56×56 PixelFX Castle & Lair fortress dioramas (LAIR-01..LAIR-P02)
│   │   ├── worldMapFlight.ts         # Animated world-map dragon flight & ferry trajectory interpolation
│   │   ├── titleScreenPixelFx.ts     # Landmark-aligned PixelFX animator for the illustrated Title Screen
│   │   ├── customJoustPixelFx.ts     # Hitbox-locked breath, relic, aura, weapon & 8 full-screen biome weather PixelFX modules
│   │   ├── pixelfxMaps.ts            # Unified registry mapping workbook entities to stock & custom PixelFX modules
│   │   └── rules.test.ts             # 28 automated test suites covering all invariants, chemistry, royals, dioramas & UI systems
│   └── types/
│       └── pixelfx.d.ts              # TypeScript declarations for pixelfx
```

---

## Getting Started

### Prerequisites

- **Node.js** `>= 20`
- **npm** (or **bun**)

### Installation

```bash
npm install
```

### Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Starts the Vite development server on `http://localhost:3000`. |
| `npm run build` | Builds the production bundle into `dist/`. |
| `npm run preview` | Serves the production build locally for preview. |
| `npm run lint` | Runs strict TypeScript type-checking (`tsc --noEmit`). |
| `npx tsx --test src/game/rules.test.ts` | Runs all 28 automated domain, physics, chemistry, PixelFX, and gameplay test suites. |

> **Tip:** Append `?autostart=1` to the dev URL (`http://localhost:3000/?autostart=1`) to jump straight past the Title Screen onto the World Hex Map.

---

## Automated Test Suite

The test suite (`src/game/rules.test.ts`) verifies **28 end-to-end suites** covering core invariants and simulation guarantees:

1. Level-to-size scaling formulas (Scale, Stomach Capacity, Hex Range)
2. `P1`: Bone & Afterlife Conservation (living drops once; Skeleton/Angel/Demon drop 0)
3. `P2` & `P3`: Crown Uniqueness & Two-Key Castle Taxation
4. `P4`: Garrison Cap & Wave Slot Order with Stationed Dragon Knight
5. `P5` & `P6`: Castle No-Breeding Boundary, Afterlife Sterility & Noble Propulsion
6. `P7` & `P8`: Stomach Weight Penalty, Star Void Immunity & Hex Range Bounds
7. `P9`: 1:1 Dynasty Bond, Atomic Severance & Recapture Reversion
8. `P10`: Dynamic Planar Top-4 Roster (`Dragon God` / `Draco Diablo` Wave 4)
9. `P12`: Deterministic Auto-Battle Replay bit-identical outcomes
10. `P13`: Monster Cap, Atomic Banner Flip & Even Wave Spread
11. PixelFX Domain Mapping across all 14 Dragon Colors, 8 Biomes, POIs, Lairs & Weapons
12. PixelFX 3D IK Rigging & Snake.io Serpentine Loop Path-Following Continuity
13. `WorkbookSandMatrix` Cellular Falling-Sand, Metallurgy Reactions, DDA Wrap & Protected Tokens
14. Custom Hitbox-Locked Breath & Relic PixelFX Modules, Sand Deposition & Elemental Damage
15. Dragon Sand Sprites: Color-Specific Immunity, Weakness, No Living Melt & Post-Mortem Reaction
16. Dragon Mouth Alignment (all 8 bodies incl. Rampant) & Noble 360° Up/Down Breath Weapons
17. Resource & Gem Sand Sprites: Gem Energy Nova, Wandering/Roasting Sheep & Invulnerable Kickable Metals
18. Instant Pickup, Full-Screen Biome Weather PixelFX, Sculpted Ledges/Lava & Ballistic `WP-02` Warbow
19. 3-Tab Lair Breeding Genetics Calculator: Mendelian Inheritance, Gem/Ingot Catalysts & Noble Realm Resonance
20. PixelFX World Map Hex Terrain Tiles & Animated Dragon Flight / Ferry Trajectories
21. PixelFX Title Screen Artwork Animator: Landmark Alignment & Animated Frame Output
22. Infinite Dragons Mode: Random 4-Axis Dragon/Rider Generation (`P6` Compliance) & 4-Wave Rotating Biome Arena Stages
23. `WP-03` Warhammer: 360° Spin, Auto-Targeting Short-Range Projectile Throw & Return to Knight Hand
24. Falling-Sand Chemistry: Density Stratification (Oil/Water/Acid Layering), Phase Transforms & Alchemical Detonations
25. Egg-Stealing POI (`POI-09`): 8 Biome Lair Setups, Rarity Escape Lengths, Mother Dragon Pursuit & Flappy Side-Scroll Gauntlet
26. World Map PixelFX POI Dioramas (`POI-01`–`POI-09`): Registered, animated 48×48 sand sprites & egg-rarity variants
27. World Map PixelFX Castle & Lair Dioramas (`LAIR-01`–`LAIR-P02`): Registered, animated 56×56 sand fortresses, faction banners & crowns
28. Castle 4-Member Royal Families, Animated Royal Resource Sprites, Golden Magic Royal Shield Bubble & Feast XP

---

## Tech Stack & License

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, Lucide Icons, Motion
- **Procedural VFX & Rigging:** [`patch-gg/pixelfx`](https://github.com/patch-gg/pixelfx) + custom cellular `WorkbookSandMatrix` engine
- **License:** [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
