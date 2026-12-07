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
- [Sprite Catalog & Visual Reference](#sprite-catalog--visual-reference)
- [Project Architecture](#project-architecture)
- [Getting Started](#getting-started)
- [Automated Test Suite](#automated-test-suite)
- [Tech Stack & License](#tech-stack--license)

---

## Core Features

- **Forged Draconic Metallurgy & Jousting Heraldry UI/UX (`index.css`, `LairDashboard.tsx`, `WorldHexMap.tsx`, `MatrixInspector.tsx`, `TitleScreen.tsx`):**
  - Locked `100vh` 16:9 **Stage-and-Ledger** layout inspired by *Unicorn Overlord*'s structural discipline, replacing generic fantasy/neon defaults with forged gold (`#FCE49C` → `#D49B2A` → `#8C6216`), blackened iron (`#171513`), `#070605` ink outlines, a storm-charcoal to hearth-bronze backdrop (`#0E1318` → `#151210` → `#2B150E`) layered with a 4% overlapping dragon-scale watermark, and `Cinzel` / `Marcellus` / `Alegreya` (`tabular-nums`) typography.
  - **Open Left Basalt Cliff Formation Dais & Element-Reactive Lighting:** The left ~48% of the Lair Command remains free of outer card frames so a carved isometric **2×4 stepped basalt cliff dais** with inlaid brass flight-rings sits directly on the backdrop, illuminated by an **element-reactive spotlight cone** (storm-gold/slate crackle for Lightning, forge-amber/white-gold rim for Metal, ember-crimson for Fire, frost-slate for Ice).
  - **Tactile Lance Pennants & Brass Ribcage Gauges:** Replaces native HTML `<select>` dropdowns and pill badges with 45° chamfered iron plates (`.dj-plate-notched`), asymmetric spear-tipped lance pennants (`.dj-pennant-spear`), a **Top-Right Lance Tab Rail** with `LB`/`RB` diamond shoulder bumpers, a **12-segment brass ribcage Belly Hoard weight gauge**, and a full-width bottom **Treasury Footer Bar**.
  - **PixelFX-Animated Title Screen (`titleScreenPixelFx.ts`):** Full-bleed illustrated title artwork brought to life with landmark-aligned procedural PixelFX fire plumes, elemental breath roars, magical star bursts, and heat-shimmer border slices—launching directly into **Campaign**, **Infinite Dragons**, and the **Matrix Inspector**.
- **Real-Time Aerial Jousting Arena (`1200×680` canvas):**
  - Dual flight kinematics: **Flap-and-Glide** physics for Common winged dragons (`X-C01`–`X-C04`) and **360° Serpentine Loop** path-following (`snake.io`-style articulated spine) for Noble dragons (`X-N01`–`X-N04`).
  - **Articulated Separated Wing Flapping (`dragonBaseSprites.ts`, `dragonRig.ts`):** The 4 Common dragon bodies (`X-C01`–`X-C04`) and the West Feathered Serpent (`X-N03`) dynamically separate their wing sprites from their torso templates so both near and far wings pivot around the shoulder socket through a full `-65°` upstroke to `+55°` downstroke flap cycle with vertical stretch/foreshortening.
  - **Continuous `snake.io` Serpentine Spine Flow (`drawNobleSerpentine4GreySprite`):** All 4 Noble bodies (`X-N01` East Lung, `X-N02` South Sea Dragon, `X-N03` West Feathered Serpent, `X-N04` North Thick Linnorm) and their 4 matching Noble heads uncurl along an arc-length parameterized centerline and deform smoothly along the live `SerpentineHistory` trail (`snake.io` motion) while preserving 4-colour grey Matrix element recovery and physical Dragon Sand collision masks.
  - **Distinct Common Dragon Anatomy & Signature Attacks:** **Drake (`X-C01`)** stands on 2 heavy legs with compact armored pinion wings; **Dragon (`X-C02`)** stands grounded on 4 legs with broad royal bat wings; **Wyvern (`X-C03`)** rides on 2 legs with wide swept wing-arms and a long trailing **barbed stinger tail** that auto-lashes opponents behind it; and **Rampant (`X-C04`)** rears upright on 2 hind legs with tall heraldic mantle wings while raking enemies ahead with its **front-leg claw slash**.
  - **Match Pacing Timers:** 3-second pre-joust countdown to position before combat starts and a 5-second post-victory loot collection timer after defeating all waves so you can scoop up remaining crowns, royals, bones, sheep, and metals.
  - **Hitbox-Locked PixelFX Breath Weapons & Left-Hand Relics** aligned to every dragon head/body rig—including upward and downward 360° Noble shots—depositing reactive cellular sand into the arena.
  - **Active Right-Hand Weapon Mechanics:**
    - **Ballistic Auto-Targeting Warbow (`WP-02`):** Automatically tracks the nearest active enemy and fires balanced miniature physical sand arrows stamped directly into `WorkbookSandMatrix` that arc naturally under **gravity**, **global wind drift**, and **local thermal updrafts** (with optional manual `[C]` / click shots).
    - **360° Returning Warhammer (`WP-03`):** Spins 360° around the knight, then launches as a short-range auto-targeting returning projectile that homes onto nearby enemies before arcing cleanly back to the knight's hand.
  - **Instant Single-Button Item Pickup:** Tap `[S]` / `[ArrowDown]` / `[E]` to swallow Floating Crowns, Dragon Eggs, Defending Royals, Gems, Live Sheep, Roast Lamb, Metals, Intact Dragon Bones, or stunned Monster Eggs directly into your dragon's biological Belly Hoard.
- **Elemental & Falling-Sand Chemistry Overhaul (`WorkbookSandMatrix` & `DRAGON_ELEMENTS`):**
  - Unified `Uint32Array` `300×170` cellular grid (`[8-bit MaterialID | 8-bit Owner | 8-bit Life | 1-bit Clock]`) synced 1:1 with the PixelFX framebuffer, supporting horizontal sand-column scrolling during side-scroll egg escapes and **22 interactive falling-sand materials** with a data-driven **Reaction LUT** centered on the **Water Hub**.
  - **14 Element-First Dragon Lineages & Procedural Scale Shaders:** Every dragon color (`Y-C01`–`Y-P02`) uses element-first naming (**Fire, Ice, Lightning, Acid, Holy, Dark, Arcane, Ghost, Skeleton, Star Void, Metal, Dual-Element, Angel, Demon**) with custom per-pixel scale shaders (`arcVeins`, `haloGlow`, `oilGlint`, `alphaDither`, `ribMask`, `starfield`, `specularSweep`, `tigerStripe`, `magmaCracks`) and 7 named **Dual-Element Combo** reactions.
  - **Density Stratification & Signature Alchemy:** Liquids, powders, and gases stratify cleanly by density (buoyant Shadow Pitch & Oil floating atop Water; heavy Molten Slag, Acid & Lava sinking below). Water acts as the elemental reaction hub (Fire boils Water to Steam; Ice freezes Water to Rime Ice; Lightning electrifies connected Water & Molten Slag pools; Brimstone Lava crusts Water into solid Obsidian; Arcane Aether suspends falling sand in zero-G and forks Lightning; Holy + Shadow Pitch detonates into Eclipse Flashes).
  - **Dragon Sand Sprites & Tuned Death Novas:** All 14 dragon elements are composed of element-specific Dragon Sand that resists its own breath weapon, takes heightened elemental damage from weaknesses without transmuting while alive, and triggers controlled post-mortem elemental reactions and Intact Bone drops on death.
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
| **Common Dragon Breath** | `Fire`, `CinderAsh`, `Frost`, `Lightning`, `VenomAcid` | Fire rises and boils Water/Ice; Frost sinks and freezes Water into Rime Ice; Lightning chains instantly through connected Water, Molten Slag, and conductive Bronze/Silver/Gold gear; Acid pools, corrodes poise, dissolves Timber Boughs, and releases flammable Toxic Vapor. |
| **Rare, Mythic & Planar Breath** | `HolyLight`, `DarkShadow` (Shadow Pitch), `ArcaneAether`, `GhostMist`, `BoneShrapnel`, `VoidMote`, `MoltenSlag`, `BrimstoneLava` | Holy purifies Dark Pitch into blinding **Eclipse Flashes**; Shadow Pitch floats atop Water and detonates on Fire/Spark; Arcane Aether suspends falling sand in **Zero-G** and forks Lightning into 3 refracted bolts; Ghost Mist phases through solid terrain; Bone Shrapnel smothers flames; Void Motes annihilate loose hazards; Molten Slag crushes flames and conducts Lightning; Brimstone Lava crusts Water into solid Obsidian. |
| **Water Hub & Density Layers** | `Oil`, `DarkShadow`, `SeaWater`, `Steam`, `ToxicVapor`, `Lava`, `Obsidian`, `VenomAcid`, `CloudMist` | 22-material Chemistry LUT centered on the **Water Hub**: density-stratified fluid mixing (Oil & Shadow Pitch float atop Water; Water, Acid, Slag & Lava layer cleanly by weight; Steam & Toxic Vapor rise) plus hitbox-locked reaction bursts (`EclipseFlash`, `FumeBurst`, `ThermalGeyser`, `PrismConduit`). |
| **Noble Aura Wakes** | `CloudMist`, `SeaWater`, `WindPlume`, `RimeAsh` | Buoyant cloud concealment (`W-A01`), fire-quenching water ribbons (`W-A02`), projectile-deflecting updraft slipstreams (`W-A03`), and dual frost/cinder wakes (`W-A04`). |
| **Sculpted Biome Terrain** | `Basalt`, `CrackedBasalt`, `RimeIce`, `PackedSnow`, `TimberBough`, `CloudLedge`, `Obsidian`, `Lava` | Multi-toned pixel-art ledges and animated biome floors; Cracked Basalt shatters under heavy dives, Timber Boughs occlude vertical Staff strikes (except Ghost), and Cloud Ledges phase on a timer. |
| **Dragon & Gear Masks** | `DragonSand*` (14 element types), `GearBronze`, `GearSilver`, `GearGold`, `GearDragonBone` | Stamped per-frame from PixelFX 3D IK skeletons; governs element-specific immunity/weakness, `MAT-03` Gold lightning `SUPER_STUN`, and `MAT-04` Dragon Bone insulation. |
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
| **Axis X — Body Chassis** | `X-C01`–`X-C04`<br>`X-N01`–`X-N04` | **Common:** Drake (2-leg armored pinion), Dragon (4-leg grounded broad bat), Wyvern (2-leg swept wing-arm + trailing stinger tail), Rampant (4-leg rearing on 2 hind legs + front-claw slash)<br>**Noble:** East (Asian Lung), South (Sea Dragon), West (Feathered Serpent), North (Thick Linnorm) | Determines leg count, wing silhouette, mass, hitbox capsule, stomach capacity, anatomical melee attacks, and Flap-vs-Serpentine flight kinematics. |
| **Axis Y — Element & Coat** | `Y-C01`–`Y-C04`<br>`Y-R01`–`Y-R04`<br>`Y-M01`–`Y-M04`<br>`Y-P01`–`Y-P02` | **Common:** Fire, Ice, Lightning, Acid<br>**Rare:** Holy, Dark, Arcane, Ghost<br>**Mythic:** Skeleton, Star Void, Metal, Dual-Element (Tiger Stripe)<br>**Planar:** Angel, Demon | Sets breath element, procedural scale shader, Dragon Sand resistance/weakness profile, post-mortem reaction, and breeding mutation paths. |
| **Axis Z — Head Geometry** | `Z-01`–`Z-04` | **Horned** (Cone), **Frilled** (Screen-Wrapping DDA Beam), **Heavy Maw** (Gravity Mortar Orb), **Armored Crest** (Lingering Cloud) | Controls breath weapon hitbox geometry, PixelFX emitter shape, and cellular sand deposition pattern. |
| **Axis W — Propulsion** | `W-W01`–`W-W04`<br>`W-A01`–`W-A04`<br>`W-P01`–`W-P02` | **Wings:** Bat, Feather, Spiked, Blade<br>**Noble Auras:** Cloud Mist, Sea Water, Wind Plume, Rime / Ash<br>**Planar Overrides:** Angelic (6-wing/Halo), Demonic (Jagged Brimstone) | Governs flap impulse, glide lift, turn rate, planar wing geometry, and Noble elemental wake trails. |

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

The **World Hex Map (`WorldHexMap.tsx` + `WorldHexCanvas.tsx`)** renders procedural PixelFX biome hex tiles with animated flying dragon sorties, clickable/zoomable realm cameras, Fog of War toggles, forged-gold return / storm-teal 2× ferry range rings, live Sand+PixelFX garrison dragon & treasury plates, and a top **Forged Lance Tab Rail** into the **Stage-and-Ledger Lair Command (`LairDashboard.tsx`)**:

1. **Tab 1 — Garrison Formation Dais, Belly Hoard & Sky Routes**
   - **Left ~48% Open Backdrop Stage:** Carved isometric **2×4 stepped basalt cliff formation dais** with inlaid brass flight-rings (4 front-row Dragon Wave perches `W1`–`W4` + 4 back-row Wingman Monster perches), an element-reactive spotlight cone, upright pixel-art sprites with grounded shadows, and tactile bottom prompts (`[X] Edit`, `↑ Wave Up`, `↓ Reposition`, `[Y] Inspect Next`).
   - **Upper-Right Unit Inspector & Belly Hoard Ledger:** Recessed `#0B0908` portrait alcove, `Cinzel` dragon title & level, shard gem pips, store feeding buttons, a **12-segment brass ribcage weight gauge**, and chamfered dark-slate cargo plates paired with `DIGEST` (ember-crimson spear pennant) and `REGURGITATE` / `INCUBATE` (storm-teal spear pennant) actions.
   - **Lower-Right Sky Routes Ledger:** Lists destinations as full-width asymmetric spear-tipped lance pennants (`.dj-pennant-spear`)—storm-teal `[FERRY]` pennants for one-click 2× one-way rebasing between owned roosts and ember-crimson `[SIEGE]` pennants for rival citadels—plus Wingman wave (`W1`–`W4`) notched plate assignment.
2. **Tab 2 — Hatchery Splice Altar, 4-Axis Genetic Locus Matrix & Crypt Ossuary**
   - **Left Stage:** Stepped basalt breeding dais showcasing the Sire perch, central Offspring Splice Altar under the element-reactive spotlight, Dam perch, and 4 lower-tier Egg & Ossuary Reliquary pedestals.
   - **Right Ledgers:** Chamfered iron Sire/Dam selector strips and Gem/Ingot catalyst feeders (zero native `<select>` dropdowns), deterministic 4-Axis Mendelian & Catalyst probability cards (`computeBreedingGeneticsOdds`), incubating egg timers, and Crypt Intact Bone reanimation & scratch Skeleton assembly.
3. **Tab 3 — Royal Pavilion, Hostage Dungeon, Draconic Armory & Hoard Vault**
   - **Left Stage:** Stepped basalt Royal Pavilion showcasing the selected Armory Recipient portrait, stationed Dragon Mount, live Forge Anvil weapon/relic `PixelFxStage`, and 4 Royal Court / Captive Dungeon perches.
   - **Right Ledgers:** 1:1 Arcane Gem Dragon-Bonding ritual plates, Hostage Dungeon action pennants (**Feed to Dragon for +450–650 XP**, Strip Regalia, Ransom, Force-Wed), unified **Right-Hand Weapon/Armour/Helmet Forge** + **Left-Hand Elemental Relic Forge** driven by chamfered iron selector plates, and the full-width bottom **Treasury Footer Bar** (`Silver`, `Gold`, `Sheep`, `Hoard Threat`, and `Incubation Bonus` / `Castle Tax`).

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

## Sprite Catalog & Visual Reference

All **113 sprites** below are exported directly from Dragon Joust's live procedural PixelFX 3D IK rigs, 4-colour grey base templates (`src/game/dragonBaseSprites.ts`), cellular `WorkbookSandMatrix` resource rasterizers, and world-map diorama modules via `src/game/spriteCatalogExporter.ts` into [`docs/sprites/`](docs/sprites/) so future visual iterations can be audited side by side.

### 1. Axis X — Common Winged Dragon Bodies, Wings & Anatomical Attacks (`src/game/dragonRig.ts`)

| Preview | ID & Name | Legs & Stance | Wing Archetype | Signature Combat Trait |
|---|---|---|---|---|
| ![X-C01 Drake](docs/sprites/body-X-C01.png) | `X-C01` **Drake** | **2 thick hind legs** (stocky bipedal stance) | `ARMORED_PINION` — compact armored wing pinions | Recovered from `96×51` 4-colour grey base template (`X-C01`); heavy knockback resistance & dive smashes `CrackedBasalt`. |
| ![X-C02 Dragon](docs/sprites/body-X-C02.png) | `X-C02` **Dragon** | **4 legs grounded** (classic quadruped stance) | `ROYAL_BROAD_BAT` — wide classic dragon bat wings | Recovered from `85×59` 4-colour grey base template (`X-C02`); balanced all-rounder. |
| ![X-C03 Wyvern](docs/sprites/body-X-C03.png) | `X-C03` **Wyvern** | **2 hind legs** + **curled scorpion-stinger tail** | `SWEPT_WING_ARM` — wide swept wing-arms | Recovered from `96×57` 4-colour grey base template (`X-C03`); highest Common agility & rear flank defense. |
| ![X-C03 Wyvern Stinger Attack](docs/sprites/body-X-C03-stinger-attack.png) | `X-C03` **Wyvern (Stinger Lash)** | Active rear scorpion-tail stinger lash pose | `SWEPT_WING_ARM` | Auto-triggered **rear tail-stinger lash** hits pursuing opponents behind the Wyvern. |
| ![X-C04 Rampant](docs/sprites/body-X-C04.png) | `X-C04` **Rampant** | **4 legs — rearing upright on 2 hind legs** | `HERALDIC_MANTLE` — tall, steeply flared heraldic wings | Recovered from `73×62` 4-colour grey base template (`X-C04`); elevated posture with raised slashing forelimbs. |
| ![X-C04 Rampant Claw Attack](docs/sprites/body-X-C04-claw-attack.png) | `X-C04` **Rampant (Front-Claw Slash)** | Upright hind-leg stance + slashing forelegs | `HERALDIC_MANTLE` | Auto-triggered **front-leg claw slash** rakes opponents directly ahead of the chest/jaw. |

### 2. Axis X — Wingless Noble Serpentine Dragon Bodies (`src/game/dragonExtendedSprites.ts` · 4-Colour Grey 2× Detail)

| `X-N01` East Lung (`209×114`) | `X-N02` South Sea Dragon (`213×116`) | `X-N03` West Feathered Serpent (`197×109`) | `X-N04` North Linnorm (`205×111`) |
|---|---|---|---|
| ![X-N01 East Lung](docs/sprites/body-X-N01.png) | ![X-N02 South Sea Dragon](docs/sprites/body-X-N02.png) | ![X-N03 West Feathered Serpent](docs/sprites/body-X-N03.png) | ![X-N04 North Thick Linnorm](docs/sprites/body-X-N04.png) |
| Tightest 360° loop turn radius · paired with Noble Horned Lung (`Z-01`) | Low dive drag · aquatic fins · paired with Noble Frilled Sea (`Z-02`) | Highest loop speed · plumed crest · paired with Noble Plumed Crest (`Z-04`) | Heaviest Noble hauler · thick coiled armor · paired with Noble Heavy Maw (`Z-03`) |

### 3. Axis Y — Dragon Elements, Coats & Procedural Scale Shaders (`src/game/catalogs.ts` · `DRAGON_ELEMENTS`)

| Common Tier | | | |
|---|---|---|---|
| ![Y-C01 Fire](docs/sprites/color-Y-C01.png)<br>`Y-C01` **Fire** *(Crimson · `standard`)* | ![Y-C02 Ice](docs/sprites/color-Y-C02.png)<br>`Y-C02` **Ice** *(Glacier Cyan · `standard`)* | ![Y-C03 Lightning](docs/sprites/color-Y-C03.png)<br>`Y-C03` **Lightning** *(Storm Slate · `arcVeins`)* | ![Y-C04 Acid](docs/sprites/color-Y-C04.png)<br>`Y-C04` **Acid** *(Blight Lime · `standard`)* |

| Rare Tier | | | |
|---|---|---|---|
| ![Y-R01 Holy](docs/sprites/color-Y-R01.png)<br>`Y-R01` **Holy** *(Sun-Gold · `haloGlow`)* | ![Y-R02 Dark](docs/sprites/color-Y-R02.png)<br>`Y-R02` **Dark** *(Umbral Pitch · `oilGlint`)* | ![Y-R03 Arcane](docs/sprites/color-Y-R03.png)<br>`Y-R03` **Arcane** *(Aether Magenta · `standard`)* | ![Y-R04 Ghost](docs/sprites/color-Y-R04.png)<br>`Y-R04` **Ghost** *(Spectral Mint · `alphaDither`)* |

| Mythic Tier | | | |
|---|---|---|---|
| ![Y-M01 Skeleton](docs/sprites/color-Y-M01.png)<br>`Y-M01` **Skeleton** *(Ash-Ivory · `ribMask`)* | ![Y-M02 Star Void](docs/sprites/color-Y-M02.png)<br>`Y-M02` **Star Void** *(Cosmic Indigo · `starfield`)* | ![Y-M03 Metal](docs/sprites/color-Y-M03.png)<br>`Y-M03` **Metal** *(Chrome-Steel · `specularSweep`)* | ![Y-M04 Dual-Element](docs/sprites/color-Y-M04.png)<br>`Y-M04` **Dual-Element** *(Tiger Stripe · `tigerStripe`)* |

| Planar Tier | |
|---|---|
| ![Y-P01 Angel](docs/sprites/color-Y-P01.png)<br>`Y-P01` **Angel** *(Alabaster · `haloGlow` + Celestial Halo)* | ![Y-P02 Demon](docs/sprites/color-Y-P02.png)<br>`Y-P02` **Demon** *(Obsidian Magma · `magmaCracks` + Demon Horns)* |

### 4. Axis Z — Dragon Heads, 4-Colour Grey Base Templates (`src/game/dragonBaseSprites.ts` & `src/game/dragonExtendedSprites.ts`) & Axis W — Wing Overrides

> All **8 Dragon Bodies** (`X-C01`–`X-C04` Common, `X-N01`–`X-N04` Noble) and **8 Interchangeable Axis-Z Heads** (4 Common `Z-01`–`Z-04` + 4 matching Noble `Z-01`–`Z-04`) are stored in strictly 4-colour grey (`#242424`, `#6b6b6b`, `#adadad`, `#f0f0f0`) and dynamically recovered across all 14 Axis-Y elemental palettes and scale shaders by the 4-Axis Dragon Matrix.

| 4-Colour Grey Base Body (`X-C02`) | `Z-01` Base Grey (`24×20`) | `Z-02` Base Grey (`26×30`) | `Z-03` Base Grey (`25×18`) | `Z-04` Base Grey (`26×22`) |
|---|---|---|---|---|
| ![4-Grey Base Body](docs/sprites/base-grey-body-X-C02.png) | ![Z-01 4-Grey](docs/sprites/base-grey-head-Z-01.png) | ![Z-02 4-Grey](docs/sprites/base-grey-head-Z-02.png) | ![Z-03 4-Grey](docs/sprites/base-grey-head-Z-03.png) | ![Z-04 4-Grey](docs/sprites/base-grey-head-Z-04.png) |
| Tone `0..3`: `#242424` · `#6b6b6b` · `#adadad` · `#f0f0f0` | `Z-01` **Horned (Cone)** | `Z-02` **Frilled (Beam)** | `Z-03` **Heavy Maw (Mortar Orb)** | `Z-04` **Armored Crest (Cloud)** |

| `Z-01` Horned (Matrix Recovered) | `Z-02` Frilled (Matrix Recovered) | `Z-03` Heavy Maw (Matrix Recovered) | `Z-04` Armored Crest (Matrix Recovered) |
|---|---|---|---|
| ![Z-01 Horned](docs/sprites/head-Z-01.png) | ![Z-02 Frilled](docs/sprites/head-Z-02.png) | ![Z-03 Heavy Maw](docs/sprites/head-Z-03.png) | ![Z-04 Armored Crest](docs/sprites/head-Z-04.png) |

| `W-W01` Bat Wings (Base) | `W-W04` Blade / Bone Wings | `W-P01` Angelic Override | `W-P02` Demonic Override |
|---|---|---|---|
| ![W-W01 Bat](docs/sprites/propulsion-W-W01.png) | ![W-W04 Blade](docs/sprites/propulsion-W-W04.png) | ![W-P01 Angelic](docs/sprites/propulsion-W-P01.png) | ![W-P02 Demonic](docs/sprites/propulsion-W-P02.png) |

### 5. Mounted Rider Weapons, Metallurgy & Crowns (`src/game/dragonRig.ts`)

| `WP-01` Sky-Lance | `WP-02` Warbow | `WP-03` Warhammer / Flail | `WP-04` Sword |
|---|---|---|---|
| ![WP-01 Lance](docs/sprites/rider-weapon-WP-01.png) | ![WP-02 Warbow](docs/sprites/rider-weapon-WP-02.png) | ![WP-03 Warhammer](docs/sprites/rider-weapon-WP-03.png) | ![WP-04 Sword](docs/sprites/rider-weapon-WP-04.png) |

| `MAT-01` Bronze | `MAT-02` Silver + Relic Ward | `MAT-03` Gold + Sovereign Crown | `MAT-04` Dragon Bone |
|---|---|---|---|
| ![MAT-01 Bronze](docs/sprites/rider-material-MAT-01.png) | ![MAT-02 Silver](docs/sprites/rider-material-MAT-02.png) | ![MAT-03 Gold Crown](docs/sprites/rider-material-MAT-03.png) | ![MAT-04 Dragon Bone](docs/sprites/rider-material-MAT-04.png) |

### 6. Wingman Monsters, Biome Bosses & Stunned Egg (`src/game/dragonRig.ts` · `drawModularMonsterRigged`)

> **Sprite Iteration Note:** All 16 monster types (`M-T01`–`M-T08` Regulars, `M-B01`–`M-B08` Biome Bosses) currently render through the shared volumetric winged rig in `drawModularMonsterRigged` differentiated by scale (`1.55×` Regular vs. `2.1×` Boss), elemental coat palette, and faction banner pennant—making per-species monster silhouettes a prime target for future visual upgrades.

| Regular Samples (`M-T01`–`M-T04`) | | | |
|---|---|---|---|
| ![M-T01 Pterodactyl](docs/sprites/monster-regular-M-T01.png)<br>`M-T01` **Pterodactyl** | ![M-T02 Buzzard Knight](docs/sprites/monster-regular-M-T02.png)<br>`M-T02` **Buzzard Knight** | ![M-T03 Giant Eagle](docs/sprites/monster-regular-M-T03.png)<br>`M-T03` **Giant Eagle** | ![M-T04 Seraph](docs/sprites/monster-regular-M-T04.png)<br>`M-T04` **Seraph** |

| Boss Samples & Stunned Egg | | | | |
|---|---|---|---|---|
| ![M-B01 Magma Phoenix](docs/sprites/monster-boss-M-B01.png)<br>`M-B01` **Magma Phoenix** | ![M-B02 Frost Roc](docs/sprites/monster-boss-M-B02.png)<br>`M-B02` **Frost Roc** | ![M-B07 Ophanim](docs/sprites/monster-boss-M-B07.png)<br>`M-B07` **Ophanim** | ![M-B08 Pit Fiend](docs/sprites/monster-boss-M-B08.png)<br>`M-B08` **Pit Fiend** | ![Stunned Monster Egg](docs/sprites/monster-stunned-egg.png)<br>**Stunned Monster Egg** |

### 7. Arena Resource, Royal & Pickup Sand Sprites (`src/game/resourceSprites.ts`)

| Royals, Livestock & Regalia | | | | | |
|---|---|---|---|---|---|
| ![Walking Royal](docs/sprites/resource-royal-walking.png)<br>**Defending Royal** *(Walking)* | ![Shielded Royal](docs/sprites/resource-royal-shielded.png)<br>**Defending Royal** *(Golden Shield)* | ![Live Wool Sheep](docs/sprites/resource-sheep.png)<br>**Live Wool Sheep** | ![Roast Lamb](docs/sprites/resource-roast-lamb.png)<br>**Roast Lamb** | ![Sovereign Crown](docs/sprites/resource-crown.png)<br>**Sovereign Crown** | ![Dragon Bones](docs/sprites/resource-bone.png)<br>**Intact / Bulk Bone** |

| Dragon Eggs (4 Rarities) | | | |
|---|---|---|---|
| ![Common Egg](docs/sprites/resource-egg-common.png)<br>**Common Egg** | ![Rare Egg](docs/sprites/resource-egg-rare.png)<br>**Rare Egg** | ![Mythic Egg](docs/sprites/resource-egg-mythic.png)<br>**Mythic Egg** | ![Planar Egg](docs/sprites/resource-egg-planar.png)<br>**Planar Egg** |

| Magic Gems (`GEM-01`–`GEM-08`) | | | |
|---|---|---|---|
| ![GEM-01 Fire](docs/sprites/resource-GEM-01.png)<br>`GEM-01` **Fire Gem** | ![GEM-02 Ice](docs/sprites/resource-GEM-02.png)<br>`GEM-02` **Ice Gem** | ![GEM-03 Lightning](docs/sprites/resource-GEM-03.png)<br>`GEM-03` **Lightning Gem** | ![GEM-04 Acid](docs/sprites/resource-GEM-04.png)<br>`GEM-04` **Acid Gem** |
| ![GEM-05 Holy](docs/sprites/resource-GEM-05.png)<br>`GEM-05` **Holy Gem** | ![GEM-06 Darkness](docs/sprites/resource-GEM-06.png)<br>`GEM-06` **Darkness Gem** | ![GEM-07 Arcane](docs/sprites/resource-GEM-07.png)<br>`GEM-07` **Arcane Gem** | ![GEM-08 Ghost](docs/sprites/resource-GEM-08.png)<br>`GEM-08` **Ghost Gem** |

| Metals (`MET-01`–`MET-06`) & Forge Ingredients (`ING-01`–`ING-04`) | | | | |
|---|---|---|---|---|
| ![MET-01 Bronze Coins](docs/sprites/resource-MET-01.png)<br>`MET-01` **Bronze Coins** | ![MET-02 Silver Coins](docs/sprites/resource-MET-02.png)<br>`MET-02` **Silver Coins** | ![MET-03 Gold Coins](docs/sprites/resource-MET-03.png)<br>`MET-03` **Gold Coins** | ![MET-04 Bronze Ingot](docs/sprites/resource-MET-04.png)<br>`MET-04` **Bronze Ingot** | ![MET-05 Silver Ingot](docs/sprites/resource-MET-05.png)<br>`MET-05` **Silver Ingot** |
| ![MET-06 Gold Ingot](docs/sprites/resource-MET-06.png)<br>`MET-06` **Gold Ingot** | ![ING-01 Heartwood](docs/sprites/resource-ING-01.png)<br>`ING-01` **Heartwood** | ![ING-02 Dragon Scale](docs/sprites/resource-ING-02.png)<br>`ING-02` **Dragon Scale** | ![ING-03 Quicksilver](docs/sprites/resource-ING-03.png)<br>`ING-03` **Quicksilver** | ![ING-04 Wool / Hide](docs/sprites/resource-ING-04.png)<br>`ING-04` **Wool / Hide** |

### 8. World Map Biome Hex Tiles (`src/game/hexTilePixelFx.ts`)

| `ENV-01` Volcanic Caldera | `ENV-02` Alpine Glacier | `ENV-03` Storm Peaks | `ENV-04` Acid Canopy | `ENV-05` Pastoral Heartland |
|---|---|---|---|---|
| ![ENV-01](docs/sprites/hex-ENV-01.png) | ![ENV-02](docs/sprites/hex-ENV-02.png) | ![ENV-03](docs/sprites/hex-ENV-03.png) | ![ENV-04](docs/sprites/hex-ENV-04.png) | ![ENV-05](docs/sprites/hex-ENV-05.png) |

| `ENV-06` Dragon Graveyard | `ENV-P01` Celestial Spire | `ENV-P02` Brimstone Abyss | `SEA` Open Ocean |
|---|---|---|---|
| ![ENV-06](docs/sprites/hex-ENV-06.png) | ![ENV-P01](docs/sprites/hex-ENV-P01.png) | ![ENV-P02](docs/sprites/hex-ENV-P02.png) | ![SEA](docs/sprites/hex-SEA.png) |

### 9. World Map POI Dioramas (`src/game/poiSpritePixelFx.ts`)

| `POI-01` Pastoral Village | `POI-02` Elemental Gem Vein | `POI-03` Wild Dragon Roost | `POI-04` Holy Shrine |
|---|---|---|---|
| ![POI-01](docs/sprites/poi-POI-01.png) | ![POI-02](docs/sprites/poi-POI-02.png) | ![POI-03](docs/sprites/poi-POI-03.png) | ![POI-04](docs/sprites/poi-POI-04.png) |

| `POI-05` Unholy Altar / Rift | `POI-06` Dragon Graveyard | `POI-07` Mid-Sea Island | `POI-08` Planar Vault |
|---|---|---|---|
| ![POI-05](docs/sprites/poi-POI-05.png) | ![POI-06](docs/sprites/poi-POI-06.png) | ![POI-07](docs/sprites/poi-POI-07.png) | ![POI-08](docs/sprites/poi-POI-08.png) |

| `POI-09` Egg Nest (Common) | `POI-09` Egg Nest (Rare) | `POI-09` Egg Nest (Mythic) | `POI-09` Egg Nest (Planar) |
|---|---|---|---|
| ![POI-09 Common](docs/sprites/poi-POI-09-common.png) | ![POI-09 Rare](docs/sprites/poi-POI-09-rare.png) | ![POI-09 Mythic](docs/sprites/poi-POI-09-mythic.png) | ![POI-09 Planar](docs/sprites/poi-POI-09-planar.png) |

### 10. World Map Castle & Lair Fortress Dioramas (`src/game/lairSpritePixelFx.ts`)

| `LAIR-01` Highland Roost | `LAIR-02` Forge Cavern | `LAIR-03` Crypt Hollow | `LAIR-04` Coastal Aerie | `LAIR-05` Mortal Royal Castle |
|---|---|---|---|---|
| ![LAIR-01](docs/sprites/lair-LAIR-01.png) | ![LAIR-02](docs/sprites/lair-LAIR-02.png) | ![LAIR-03](docs/sprites/lair-LAIR-03.png) | ![LAIR-04](docs/sprites/lair-LAIR-04.png) | ![LAIR-05](docs/sprites/lair-LAIR-05.png) |

| `LAIR-06` Noble Breeding Lair | `LAIR-07` Noble Realm Castle | `LAIR-M01` Mid-Sea Mini-Lair | `LAIR-P01` Kingdom of Heaven | `LAIR-P02` Kingdom of Hell |
|---|---|---|---|---|
| ![LAIR-06](docs/sprites/lair-LAIR-06.png) | ![LAIR-07](docs/sprites/lair-LAIR-07.png) | ![LAIR-M01](docs/sprites/lair-LAIR-M01.png) | ![LAIR-P01](docs/sprites/lair-LAIR-P01.png) | ![LAIR-P02](docs/sprites/lair-LAIR-P02.png) |

> **Regenerating the Sprite Catalog:** After editing any procedural renderer (`dragonRig.ts`, `resourceSprites.ts`, `hexTilePixelFx.ts`, `poiSpritePixelFx.ts`, or `lairSpritePixelFx.ts`), call `exportAllSpriteCatalogPngs()` from `src/game/spriteCatalogExporter.ts` in a running browser session to re-export all 113 PNGs into `docs/sprites/`.

---

## Project Architecture

```text
├── docs/sprites/                     # 113 exported PNG sprite snapshots for README visual reference
├── index.html                        # HTML entry point & Cinzel / Marcellus / Alegreya fonts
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
│   │   ├── JoustArena.tsx            # 60fps aerial jousting, Egg Escape side-scroller, anatomical claw/stinger attacks & Sand+PixelFX
│   │   ├── MatrixInspector.tsx       # Live 4-Axis Dragon & Rider sandbox configurator + physics tuning sliders
│   │   ├── SandSpriteStage.tsx       # Reusable 60fps Sand+PixelFX preview stages & computeBreedingGeneticsOdds
│   │   └── PixelFxStage.tsx          # Reusable 60fps PixelFX canvas wrapper with palette recoloring & auto-replay
│   ├── simulation/
│   │   └── WorkbookSandMatrix.ts     # 300×170 Uint32Array falling-sand engine, 22-material chemistry LUT, Water Hub & scrolling
│   ├── game/
│   │   ├── types.ts                  # Locked domain types (Dragons, Riders, Settlements, Crowns, Cargo, WorldState)
│   │   ├── catalogs.ts               # All Dragon (X/Y/Z/W + DRAGON_ELEMENTS), Rider (A/WP/LH/H/MAT), Biome, Lair & Gem catalogs
│   │   ├── rules.ts                  # Pure domain rules & Prism invariants (P1–P13), breeding, bonding & auto-battle
│   │   ├── worldInit.ts              # Initial multi-plane world state, factions, settlements, POIs & turn advancement
│   │   ├── dragonBaseSprites.ts      # 4-colour grey base templates (X-C02 + 4 Common Z-heads), unified registries & Matrix recovery
│   │   ├── dragonExtendedSprites.ts  # 4-colour grey RLE templates for X-C01/C03/C04, X-N01..N04 Noble bodies & 4 Noble Z-heads
│   │   ├── dragonRig.ts              # PixelFX 3D IK rig rendering all 8 4-grey bodies + 8 heads, claw/stinger attacks & Noble 360° loops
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
│   │   ├── spriteCatalogExporter.ts  # Automated PNG sprite catalog exporter backing README.md's Sprite Catalog
│   │   └── rules.test.ts             # 31 automated test suites covering all invariants, chemistry, 4-grey sprites, royals & dioramas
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
| `npx tsx --test src/game/rules.test.ts` | Runs all 31 automated domain, physics, chemistry, 4-grey sprite matrix, anatomy, PixelFX, and gameplay test suites. |

> **Tip:** Append `?autostart=1` to the dev URL (`http://localhost:3000/?autostart=1`) to jump straight past the Title Screen onto the World Hex Map.

---

## Automated Test Suite

The test suite (`src/game/rules.test.ts`) verifies **31 end-to-end suites** covering core invariants and simulation guarantees:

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
11. PixelFX Domain Mapping across all 14 Dragon Elements, 8 Biomes, POIs, Lairs & Weapons
12. PixelFX 3D IK Rigging & Snake.io Serpentine Loop Path-Following Continuity
13. `WorkbookSandMatrix` Cellular Falling-Sand, Metallurgy Reactions, DDA Wrap & Protected Tokens
14. Custom Hitbox-Locked Breath & Relic PixelFX Modules, Sand Deposition & Elemental Damage
15. Dragon Sand Sprites: Element-Specific Immunity, Weakness, No Living Melt & Post-Mortem Reaction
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
29. Elemental Overhaul: 14 Element-First Palettes & Scale Shaders, 22-Material Chemistry LUT, Water Hub, Zero-G Arcane & Dual-Element Combos
30. Common Dragon Body & Wing Refinements: Distinct 2-Leg/4-Leg Silhouettes, Wing Profiles, Rampant Front-Claw Slash & Wyvern Rear Stinger Lash
31. 4-Colour Grey Dragon Base Sprites (All 4 Common Bodies + All 4 Noble Bodies + 4 Common Heads + 4 Noble Heads) & 4-Axis Dragon Matrix Color Recovery across all 14 Elements

---

## Tech Stack & License

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, Lucide Icons, Motion
- **Procedural VFX & Rigging:** [`patch-gg/pixelfx`](https://github.com/patch-gg/pixelfx) + custom cellular `WorkbookSandMatrix` engine
- **License:** [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
