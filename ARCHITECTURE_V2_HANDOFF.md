# DRAGON-JOUST V2: FALLING-SAND ENGINE ARCHITECTURE & HANDOFF SPECIFICATION

## 1. Executive Summary & Architectural Goals
This document defines the ground-up architectural overhaul for the **Dragon-Joust** engine (`https://github.com/markrnd87-cmd/Dragon-Joust`). The objective is to replace the ad-hoc packed `Uint32Array` matrix (`WorkbookSandMatrix.ts`) with a purpose-built, cache-friendly, multi-genre 2D cellular automata & kinematics engine in **TypeScript + HTML5 Canvas**.

The engine must simultaneously support four arcade/action gameplay paradigms on a unified pixel grid at a locked 60 FPS:
1. **Arena Wrap-Around Jousting (*Dragon Joust*):** Flap-and-glide aerial combat, height-based lance superiority, and left-to-right toroidal screen wrapping.
2. **One-Way Side-Scrolling Gauntlets (*Flappy Bird* Egg-Escape):** Continuous horizontal terrain streaming using a zero-copy ring buffer with an off-screen staging zone.
3. **360° Articulated Serpents (*Snake.io* / Noble Dragons):** Fixed-arc-length serpentine spines (`SerpentineHistory`) with pixel eating, growth, and body-segment severing.
4. **Grounded Action Platforming (*Mega Man* / *Sonic*):** Raycast foot sensors, 3px auto-step-up over jagged sand terrain, slope-angle calculation, and hot-swapping between aerial flight and grounded walking/skidding (classic *Joust* mount landing behavior).

---

## 2. Target File & Directory Structure
Refactor/scaffold the core simulation under `src/engine/` with zero React coupling so the simulation loop runs deterministically:

```text
src/
└── engine/
    ├── core/
    │   ├── SandWorld.ts            # SoA TypedArrays, Ring-Buffer indexing, 16x16 Chunk sleep manager
    │   ├── MaterialRegistry.ts     # Data-driven material definitions & 4 movement archetype solvers
    │   ├── ReactionLUT.ts          # Pre-compiled 1D 65,536-entry (256x256) alchemical lookup table
    │   └── OffscreenRenderer.ts    # 300x170 ImageData compositor (World + EntityMask) -> 1200x680 Canvas
    ├── entities/
    │   ├── EntityManager.ts        # Entity registry, Layer-2 EntityMask stamper, corpse-to-sand baker
    │   ├── ProjectileSystem.ts     # Sub-pixel Bresenham raycasting ballistics (arrows, blasts, shrapnel)
    │   └── SpriteMaskStamp.ts      # Rotated/articulated pixel-mask stamping & velocity displacement
    ├── kinematics/
    │   ├── KinematicsController.ts # Hot-swappable state machine interface (Aerial <-> Serpentine <-> Grounded)
    │   ├── FlapGlideKinematics.ts  # Joust / Flappy impulse flap, glide drag, and height-joust resolution
    │   ├── SerpentineKinematics.ts # Fixed-distance arc-length spine solver, sand eating, segment severing
    │   └── GroundedKinematics.ts   # 5-sensor raycast rig, 3px auto-step-up, Sonic slope angles, skid physics
    └── scrolling/
        └── LevelStreamer.ts        # Spawns pipes, caverns, and platforms into the 36px off-screen buffer
```

---

## 3. Core Grid, Ring Buffer & Memory Layout (`SandWorld.ts`)

### 3.1 Dimensions & Off-Screen Buffer
- **Visible Viewport:** `300 × 170` cells.
- **Display Canvas:** `1200 × 680` pixels (exact `4×` integer scale).
- **Internal Memory Grid:** `336 × 170` (`57,120` total cells).
- **Rationale:** `336` provides a `300px` visible arena plus a `36px` off-screen staging buffer on the right for side-scrolling obstacle generation. `336` is cleanly divisible by `16` (`21 × 11` chunks of `16 × 16` cells), enabling hardware-speed bitwise chunk lookups (`x >> 4`, `y >> 4`).

### 3.2 Structure of Arrays (SoA) Memory Layout
Eliminate bit-packing overhead in favor of flat, parallel TypedArrays totaling ~680 KB (fits entirely in L2 CPU cache):
- `material: Uint8Array` (Layer 1 material ID `0..255`)
- `color: Uint32Array` (Layer 1 ABGR color)
- `vx: Float32Array` / `vy: Float32Array` (Sub-pixel velocity per cell)
- `life: Uint8Array` (Remaining ticks / fuel / phase counter)
- `flags: Uint8Array` (Bitflags: `UPDATED_TICK`, `INERT`, `SUSPENDED`, `ELECTRIFIED`, `OWNER`)
- `entityMask: Uint16Array` (Layer 2 living entity silhouette: `(entityId << 8) | bodyMaterial`)
- `entityColor: Uint32Array` (Layer 2 living entity ABGR color)

### 3.3 Zero-Copy Toroidal Ring-Buffer Indexing
Never shift array columns in memory when scrolling. Map logical/screen coordinates `(x, y)` to memory index `i`:

```ts
public getIndex(logicalX: number, y: number): number {
  if (y < 0 || y >= this.memHeight) return -1;
  const wrapSpan = this.scrollMode === 'WRAP_ARENA' ? this.viewWidth : this.memWidth;
  const wrappedX = ((logicalX + this.cameraX) % wrapSpan + wrapSpan) % wrapSpan;
  return y * this.memWidth + wrappedX;
}
```

### 3.4 Bitwise 16×16 Chunk Sleeping & Inert Piles
```ts
public wakeCell(mx: number, my: number): void {
  const cx = mx >> 4;
  const cy = my >> 4;
  this.chunkActiveNextTick[cy * this.chunksX + cx] = 1;
  if ((mx & 15) === 0 && cx > 0) this.chunkActiveNextTick[cy * this.chunksX + (cx - 1)] = 1;
  if ((mx & 15) === 15 && cx < 20) this.chunkActiveNextTick[cy * this.chunksX + (cx + 1)] = 1;
  if ((my & 15) === 0 && cy > 0) this.chunkActiveNextTick[(cy - 1) * this.chunksX + cx] = 1;
  if ((my & 15) === 15 && cy < 10) this.chunkActiveNextTick[(cy + 1) * this.chunksX + cx] = 1;
}
```

---

## 4. The Two-Layer "Dragon Sand" Entity & Projectile System
- **Layer 1 (`material`, `color`)** holds world terrain, liquids, gases, fire, and dead/dissolving corpses.
- **Layer 2 (`entityMask`, `entityColor`)** is cleared at the start of every frame (`entityMask.fill(0)`) and re-stamped with all living entity silhouettes.
- **Two-Way Coupling:**
  1. Entity Displacement of World Sand (Splashing / Wakes).
  2. Alchemical Breath & Hazard Reactions Against Entities via `REACTION_LUT[(worldMat << 8) | targetBodyMat]`.
  3. Corpse Dissolution on Death (`bakeEntityToWorldSand`).
  4. Sub-Pixel Ballistic Projectiles (`ProjectileSystem.ts`) with Bresenham raycasting and wall-sticking.

---

## 5. Data-Driven Material & 64K Reaction LUT (`ReactionLUT.ts`)
- `MoveArchetype`: `AIR = 0`, `STATIC = 1`, `POWDER = 2`, `LIQUID = 3`, `GAS_ENERGY = 4`.
- `REACTION_LUT: Uint16Array(65536)` indexed by `(matA << 8) | matB`.

---

## 6. Hot-Swappable Kinematics & Sensor Suite (`src/engine/kinematics/`)
- `FlapGlideKinematics.ts`: Impulse flap, glide drag, height-based joust lancing resolution, automatic ledge landing hot-swap to `GROUNDED`.
- `SerpentineKinematics.ts`: Fixed-arc-length spine (`SerpentineHistory`), Layer-2 stamping, Snake.io sand eating (`growthPoints`), tail bisection into Layer-1 world sand.
- `GroundedKinematics.ts`: 5-sensor raycast rig, 3px auto-step-up, Sonic slope angle calculation & slope gravity momentum, hot-swap back to `FLAP_GLIDE`.

---

## 7. Fast Offscreen ImageData Renderer (`OffscreenRenderer.ts`)
Compositing `300×170` `ImageData` (Layer 1 `color` + Layer 2 `entityColor`) and scaling `4×` nearest-neighbor to the `1200×680` display canvas.

---

## 8. LevelStreamer & Side-Scroll Mode (`LevelStreamer.ts`)
Spawns procedural pipes, caverns, and ledges into the `36px` off-screen buffer (`logicalX = 300..335`) as `cameraX` advances in `SIDE_SCROLL` mode.
