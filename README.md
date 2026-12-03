# Dragon Joust

> **Strategic aerial dragon-jousting, falling-sand elemental physics, 4-axis Mendelian dragon genetics, and dynastic hex-map warfare.**

Dragon Joust combines classic arcade aerial jousting with a strategic multi-plane hex campaign, cellular falling-sand physics, and procedural [PixelFX](https://github.com/patch-gg/pixelfx) visual effects. Every dragon, rider, breath stream, relic, resource, and biome hazard in combat is rendered and simulated as interactive physical sand pixels paired with hitbox-locked PixelFX animations.

---

## Table of Contents

- [Core Features](#core-features)
- [Falling-Sand & PixelFX Combat Engine](#falling-sand--pixelfx-combat-engine)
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

- **Real-Time Aerial Jousting Arena (`1200×680` wrapping canvas):**
  - Dual flight kinematics: **Flap-and-Glide** physics for Common winged dragons (`X-C01`–`X-C04`) and **360° Serpentine Loop** path-following (Snake.io-style articulated spine) for Noble dragons (`X-N01`–`X-N04`).
  - **Hitbox-locked PixelFX breath weapons & left-hand relics** that align accurately with every dragon head/body rig—including upward and downward 360° Noble shots—and deposit reactive cellular sand into the battlefield.
  - **Active 4-State Chain Hook (`WP-02`):** Fires, latches onto enemy dragons, monsters, terrain, or loose loot, applies mass-weighted reeling + Hard Yank bursts, and reels pickups straight into the mount.
  - **Instant Single-Button Item Pickup:** Tap `[S]` / `[ArrowDown]` / `[E]` to grab Floating Crowns, Gems, Live Sheep, Roast Lamb, Metals, Intact Dragon Bones, or stunned Monster Eggs directly into your dragon's biological stomach cargo.
- **Physical Falling-Sand World (`WorkbookSandMatrix`):**
  - Unified `Uint32Array` `300×170` cellular grid (`[8-bit MaterialID | 8-bit Owner | 8-bit Life | 1-bit Clock]`) synced 1:1 with the PixelFX framebuffer.
  - **Dragon Sand Sprites:** All 14 dragon colors are composed of color-specific Dragon Sand that resists its own breath weapon, takes heightened elemental damage from weaknesses without transmuting while alive, and triggers post-mortem elemental reactions on death (e.g., a Cobalt dragon slain by Fire melts into falling water sand and drops its Intact Bone pickup).
  - **Interactive Resource Sand Sprites:**
    - **Magic Gems (`GEM-01`–`GEM-08`):** Explode into elemental **Energy Novas** when swallowed and jettisoned mid-joust.
    - **Live Wool Sheep:** Wander, reverse at ledge edges, and hop across platforms—contact with Fire or Lightning sand cooks them into eat-only **Roast Lamb**.
    - **Coins & Ingots (`MET-01`–`MET-06`):** Invulnerable metal sand sprites that resist Fire, Lava, Acid, and Lightning while reacting physically to dragon kicks and explosions.
- **Strategic Multi-Plane Hex Campaign:**
  - Explore the **Mortal Realm** (Central Mainland, Open Sea Channels, and the 4 Cardinal Noble Realms: North, East, South, West) plus **Heaven** and **Hell** planar maps unlocked via Shrine/Rift rituals.
  - **Return Flight & 2× One-Way Ferry Rings:** Real-time hex range projections based on mount level, rider gear, stomach weight penalties, and Sovereign Crown bonuses.
  - **Two-Key Crown + Castle Sovereignty:** Weekly castle taxation requires holding both the fortified Castle and its linked Sovereign Crown; unclaimed crowns on the arena floor are stolen by wild dragon roosts for Crown-Recovery Sorties.
  - **3-Tab Sand + PixelFX Lair & Royal Court Command:** Dedicated management tabs for Garrison/Monsters/Ferrying, 4-Axis Dragon Breeding/Genetics/Crypt, and Royal Captives/Dynasty/Weapon Forging/Treasury Inventory.

---

## Falling-Sand & PixelFX Combat Engine

### Unified Cellular Material Grid (`src/simulation/WorkbookSandMatrix.ts`)

| Category | Materials | Cellular & Combat Behavior |
|---|---|---|
| **Common Dragon Breath** | `Fire`, `CinderAsh`, `Frost`, `Lightning`, `VenomAcid` | Fire rises and melts ice/snow; Frost sinks and freezes water; Lightning chains through water, steam, and conductive bronze/silver/gold gear; Venom corrodes poise and dissolves timber canopies. |
| **Rare & Planar Breath** | `HolyLight`, `DarkShadow`, `ArcaneAether`, `GhostMist` | Holy deals bonus damage vs. Dark/Ghost/Skeleton/Demon; Dark drains Focus; Arcane suspends in zero-gravity and phases through ledges via `LH-04`; Ghost ignores solid terrain masks entirely. |
| **Noble Aura Wakes** | `CloudMist`, `SeaWater`, `WindPlume`, `RimeAsh` | Buoyant cloud concealment (`W-A01`), fire-quenching water ribbons (`W-A02`), projectile-deflecting updraft slipstreams (`W-A03`), and dual frost/cinder wakes (`W-A04`). |
| **Sculpted Biome Terrain** | `Basalt`, `CrackedBasalt`, `RimeIce`, `PackedSnow`, `TimberBough`, `CloudLedge`, `Obsidian`, `Lava` | Multi-toned pixel-art ledges and animated biome floors; Cracked Basalt shatters under heavy dives, Timber Boughs occlude vertical Staff strikes (except Ghost), and Cloud Ledges phase on a timer. |
| **Dragon & Gear Masks** | `DragonSand*` (14 color types), `GearBronze`, `GearSilver`, `GearGold`, `GearDragonBone` | Stamped per-frame from PixelFX 3D IK skeletons; governs color-specific immunity/weakness, `MAT-03` Gold lightning `SUPER_STUN`, and `MAT-04` Dragon Bone insulation. |
| **Protected & Physical Pickups** | `CrownToken`, `BoneToken`, `GemCrystal`, `SheepWool`, `RoastLamb`, `InvulnMetal` | Invulnerable entity anchors (`CrownToken`, `BoneToken`, `InvulnMetal`) cannot be overwritten by hazards; `SheepWool` triggers Fire/Lightning roast events; `GemCrystal` triggers jettison Energy Novas. |

### Custom Hitbox-Locked PixelFX Modules (`src/game/customJoustPixelFx.ts`)

Every breath weapon (`Z-01`–`Z-04` × 14 colors), left-hand relic (`LH-01`–`LH-04`), noble aura (`W-A01`–`W-A04`), melee weapon clash (`WP-01`–`WP-04`), and full-screen biome weather effect (`joust-weather/ENV-01`–`ENV-P02`) uses custom PixelFX modules synchronized with exact collision geometry evaluators and cellular sand deposition.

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
| **Right-Hand Weapon (`WP`)** | `WP-01` Jousting Lance · `WP-02` Chain Hook · `WP-03` Warhammer · `WP-04` Twin Sabres | Reach, active grapple/reel (`WP-02`), armor-shattering shockwaves, and rapid clash parry speed. |
| **Left-Hand Relic (`LH`)** | `LH-01` Shield · `LH-02` Orbiting Orb · `LH-03` Vertical Staff · `LH-04` Wrapping Javelin | Powered by Rider Focus; socketed with any of the 8 Magic Gems (`GEM-01`–`GEM-08`) for elemental effects. |
| **Armour (`A`) & Helmet (`H`)** | `A-01`–`A-04` (Plate, Scale, Brigandine, Runic Mantle) · `H-01`–`H-03` + Sovereign Crowns (`H-REG-02`, `H-REG-03`) | Modifies Poise, Focus gain on hit, vision radius, and Sovereign Crown command buffs. |
| **Metallurgy (`MAT`)** | `MAT-01` Bronze · `MAT-02` Silver · `MAT-03` Gold · `MAT-04` Dragon Bone | Governs cellular thermal/electrical conductivity (Gold triggers `SUPER_STUN` on Lightning; Dragon Bone insulates against Lightning and resists Acid). |

---

## Biome Environments & Planar Escalation

| ID | Biome | Arena Hazard & Original Full-Screen Weather PixelFX |
|---|---|---|
| `ENV-01` | **Volcanic Caldera** | Animated molten `Lava` floor, thermal updraft vents, `CrackedBasalt` ledges, and drifting ash/ember storms. |
| `ENV-02` | **Alpine Glacier** | Slippery `RimeIce` & `PackedSnow` surfaces, falling icicle shards, and horizontal blizzard gusts. |
| `ENV-03` | **Storm Peaks** | Conductive rain, jagged lightning arcs across clouds, and high-altitude gale drafts. |
| `ENV-04` | **Acid Canopy & Marsh** | Corrosive acid pools, organic `TimberBough` canopy ledges (occluding vertical Staff strikes), and acid rain. |
| `ENV-05` | **Pastoral Heartland** | Sunlit meadow ledges, drifting pollen motes, and wandering live wool sheep pastures. |
| `ENV-06` | **Dragon Graveyard** | Rib-arch ossuary ledges, ghostly wisps, and crypt bone recovery sites. |
| `ENV-P01` | **Celestial Spire (Heaven)** | Phasing `CloudLedge` platforms, golden light shafts, and dynamic Top-4 Angelic roster led by the Dragon God. |
| `ENV-P02` | **Brimstone Abyss (Hell)** | Crumbling `Obsidian` ledges, rising brimstone cinders, and dynamic Top-4 Demonic roster led by Draco Diablo. |

---

## Strategic Hex World & 3-Tab Lair Command

The **World Hex Map (`WorldHexMap.tsx`)** features live PixelFX tile previews, clickable/zoomable realm cameras, Fog of War toggles, return/ferry range rings, live Sand+PixelFX garrison dragon & treasury cards, and direct quick-launch buttons into the **3-Tab Lair & Royal Court Command (`LairDashboard.tsx`)**:

1. **Tab 1 — Lair Slots, Captured Monsters & 2× Dragon Ferrying**
   - Live Sand+PixelFX dragon & monster wingman stages, garrison wave-slot ordering (Waves 1–4), monster wave assignment (`P13` atomic banner flip & even spread), stomach cargo tray (Regurgitate to stores vs. Digest for XP/Heal/Catalysts), and one-click **2× One-Way Ferry Rebase** controls between owned Lairs and Castles.
2. **Tab 2 — Dragon Breeding, 4-Axis Genetics & Crypt**
   - Deterministic Mendelian & Catalyst probability calculator (`computeBreedingGeneticsOdds`) displaying active vs. dormant alleles, pre-breeding catalyst feeding (Magic Gems & Bronze Ingots), dual-ingot **Metal Dragon (`Y-M03`)**, Rare×Rare **Star Void (`Y-M02`)**, **Tiger Stripe (`Y-M04`)**, and Noble Realm resonance odds, live incubating voxel eggs, plus Crypt Intact Bone reanimation & scratch Skeleton assembly.
3. **Tab 3 — Royal Captives, Faction Dynasty, Left & Right-Hand Forge & Lair Inventory**
   - Dungeon hostage portraits behind iron sand bars (Ransom, Strip Regalia, Forced Wedding), Sovereign Dragon Knight & Royal Court portraits with **1:1 Dragon-Bonding**, unified **Right-Hand Weapon/Armour/Helmet Forge** + **Left-Hand Elemental Relic Forge** with recipient selector and live PixelFX previews, and a full **Lair Treasury Inventory** with live sand sprites for Coins, Ingots, Sheep, Bulk Bone, all 8 Magic Gems, Ingredients, and Sovereign Crowns.

---

## Arena Controls

| Action | Keyboard | Arena HUD / Touch |
|---|---|---|
| **Steer Left / Right** (Common) or **Turn CCW / CW** (Noble) | `A` / `D` or `←` / `→` | On-screen Left / Right buttons |
| **Flap Wings** (Common) or **Forward Boost** (Noble) | `W`, `↑`, or `Space` | `Flap / Thrust [Space]` button |
| **Instant Item Pickup / Grab Floating Crown** | `S`, `↓`, or `E` | `Pickup [S]` button |
| **Trigger Breath Weapon** (Manual override) | `F` | `Breath [F]` button |
| **Activate Left-Hand Elemental Relic** | `Shift` or `J` | `Left-Hand Relic [Shift / J]` button |
| **Fire / Yank Chain Hook (`WP-02`)** | `C` or `K` | `Chain Hook [C]` button |
| **Jettison Stomach Cargo (Triggers Gem Energy Nova)** | `Q` | `Jettison [Q]` button |
| **Pause / Resume** | `Esc` or `P` | Top HUD Pause button |

---

## Project Architecture

```text
├── index.html                        # HTML entry point & fonts
├── metadata.json                     # App title & description metadata
├── package.json                      # Scripts & dependencies (React 19, Vite 8, Tailwind 4, pixelfx)
├── src/
│   ├── App.tsx                       # Top-level state machine (Title, World Map, 3-Tab Lair, Matrix Inspector, Arena)
│   ├── components/
│   │   ├── TitleScreen.tsx           # Live PixelFX animated title showcase
│   │   ├── WorldHexMap.tsx           # Interactive multi-plane SVG hex grid, range rings & Sand+PixelFX sidebar
│   │   ├── LairDashboard.tsx         # 3-Tab Lair & Royal Court Command (Slots/Ferry, Breeding/Genetics, Captives/Forge/Hoard)
│   │   ├── JoustArena.tsx            # 60fps real-time aerial jousting, physics, combat, HUD & Sand+PixelFX compositing
│   │   ├── MatrixInspector.tsx       # Live 4-Axis Dragon & Rider sandbox configurator + physics tuning sliders
│   │   ├── SandSpriteStage.tsx       # Reusable 60fps Sand+PixelFX preview stages & computeBreedingGeneticsOdds
│   │   └── PixelFxStage.tsx          # Reusable 60fps PixelFX canvas wrapper with palette recoloring & auto-replay
│   ├── simulation/
│   │   └── WorkbookSandMatrix.ts     # 300×170 Uint32Array falling-sand engine, Dragon Sand profiles, reactions & sculpted biomes
│   ├── game/
│   │   ├── types.ts                  # Locked domain types (Dragons, Riders, Settlements, Crowns, Cargo, WorldState)
│   │   ├── catalogs.ts               # All Dragon (X/Y/Z/W), Rider (A/WP/LH/H/MAT), Biome, Lair & Gem catalogs
│   │   ├── rules.ts                  # Pure domain rules & Prism invariants (P1–P13), breeding, bonding & auto-battle
│   │   ├── worldInit.ts              # Initial multi-plane world state, factions, settlements, POIs & turn advancement
│   │   ├── dragonRig.ts              # PixelFX 3D IK skeleton rigging, exact mouth poses & Snake.io serpentine history
│   │   ├── renderSprites.ts          # Physical sand pixel dragon, rider & monster rasterization
│   │   ├── resourceSprites.ts        # Sand sprites for Gems, Wool Sheep, Roast Lamb, Metals, Bones & instant pickup targeting
│   │   ├── chainHook.ts              # 4-state WP-02 Chain Hook physics, reeling, Hard Yank & sand link stamping
│   │   ├── customJoustPixelFx.ts     # Hitbox-locked breath, relic, aura, weapon & 8 full-screen biome weather PixelFX modules
│   │   ├── pixelfxMaps.ts            # Unified registry mapping workbook entities to stock & custom PixelFX modules
│   │   └── rules.test.ts             # 19 automated test suites covering all invariants, physics & UI calculators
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
| `npx tsx --test src/game/rules.test.ts` | Runs all 19 automated domain, physics, PixelFX, and falling-sand test suites. |

> **Tip:** Append `?autostart=1` to the dev URL (`http://localhost:3000/?autostart=1`) to jump straight past the Title Screen onto the World Hex Map.

---

## Automated Test Suite

The test suite (`src/game/rules.test.ts`) verifies **19 end-to-end suites** covering core invariants and simulation guarantees:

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
18. Instant Pickup, Full-Screen Biome Weather PixelFX, Sculpted Ledges/Lava & Active `WP-02` Chain Hook
19. 3-Tab Lair Breeding Genetics Calculator: Mendelian Inheritance, Gem/Ingot Catalysts & Noble Realm Resonance

---

## Tech Stack & License

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, Lucide Icons, Motion
- **Procedural VFX & Rigging:** [`patch-gg/pixelfx`](https://github.com/patch-gg/pixelfx) + custom cellular `WorkbookSandMatrix` engine
- **License:** [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
