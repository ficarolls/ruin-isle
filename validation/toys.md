VERDICT: REFINE

### 1. The integration contract has no owner — High

`build.md:9-13,26-29,42`, `src/sim.js:416-501,631-691`

`isle-toys` depends only on `isle-ground`. However, the old sword calls `level.contact()`, the Keeper's new attacks bypass it, and enemy attacks only process hero damage. Environmental damage also needs access to the private `hurt()` function.

**Change:** Make `isle-toys` depend on `isle-powers`. Assign explicit owners for connecting hero attacks, enemy attacks, environmental damage, collision updates and the toy tick. Define their execution order, including simultaneous impacts and death. Enable these hooks only for the island.

### 2. Permanent destruction can block story progression — High

`design.md:76`, `world.md:84,94,220-232`, `tasks.md:51`

Testing each destruction separately and all destruction together misses combinations. Two fallen trees could block alternative exits, while destroying a third opens another exit. The Stone Watcher can also lose the column needed for its second phase before the fight starts.

**Change:** Guarantee a protected route in both directions, with protected progression objects and recovery positions. Mandatory puzzles and guardian transitions must accept previously destroyed objects or have a resettable mechanism. Validate reachability with the actual collision and movement rules, available powers and fall directions. Move the generic reachability check into `isle-toys`. Keep whole-island validation in `isle-hearth`. Twenty seeded `wrecker` runs alone cannot prove the invariant.

### 3. Permanent state cannot reconstruct fallen geometry — High

`design.md:72,116,135-136`, `island-save`, `src/sim.js:28-78`, `src/app/save.js:9-22`

A destruction bit cannot reconstruct a column that fell in one of 16 directions. Loading could remove a bridge the player created or restore an obstacle incorrectly. Permanent destruction between autosave triggers can also be lost upon closing the tab.

**Change:** Define persistence per toy kind, including trees, and retain orientation and any permanent outcome needed to reconstruct collision. Six thousand destruction bits require 750 bytes. Packed directions require another 3,000 bytes at worst, comfortably within the existing 64 KiB save limit. Specify atomic checkpoint writes on permanent changes and how unfinished falls resolve on load. `isle-talk` owns storage, while the simulation and toy owners provide serialization, validation and restoration.

### 4. Collision and damage need a vertical contract — High

`src/geometry.js:32-109`, `src/enemies.js:25-45,59-65,123-133`, `design.md:50,68-72`

Current contact and ray tests operate in X/Z. Enemies lack simulated Y coordinates. Dynamic ray tests assume circular solids. A fire beneath a platform could hurt someone above it. A tilted trunk cannot be represented correctly as an existing collider.

**Change:** Have `isle-ground` define height-aware collision, ray queries and support footprints before the toy implementation. Include oriented fallen bodies, finite height, enemy support and falling. Fires need a surface identifier where platforms overlap terrain. Determine safe recovery positions against current geometry. Test walking across, beneath and beside fallen objects, including an enemy pushed off a trunk.

### 5. Fire propagation lacks termination and boundary rules — High

`design.md:70`, `breakable-world`, `world.md:84,190`

The 48-cell cap limits simultaneous fire but does not guarantee that it stops. Expired fuel could reignite, chains could restart the 30 m radius, and enemy-carried fire could bypass it. Random propagation also cannot guarantee the required 10 m grass-fire scenario.

**Change:** Define fuel consumption, ignition origin, propagation ownership, deterministic tie-breaking and extinction. Carry the original fire origin through secondary ignitions. Explicit player ignition may establish a new origin. Use deterministic guaranteed propagation where puzzles require it. Apply the cap island-wide and keep simulation independent of rendered part loading. Test narrow streams, overlapping fires, unloaded neighbouring parts and extinction without player input.

### 6. Hit and hazard states are underspecified — Medium

`design.md:68`, `build.md:42,45-46`, `src/sim.js:427-442,457-500,555-598`

Four sword hits per tree and two hammer hits per column require accumulated damage and per-attack deduplication. Toy IDs overlap enemy IDs. Moreover, a flaming hammer combines two effects despite the proposed singular `power` argument. Immediate gourd explosions conflict with the 30-tick warning requirement in `falls`.

**Change:** Supply typed target IDs, attack identity, source, weapon, flame and direction. Define separate durability, ignition and scheduled-impact data. Reuse existing enemy damage, burn and attack cancellation logic. Schedule each explosion once with a warning and stable causal identity, retained through knockback and falling for the death book.

### 7. Performance checks miss the combined worst case — Medium

`design.md:62,74`, `tasks.md:25-27`, `src/view/view.js:350-367,505-512`

The draw allocation already totals 120. Two visible full parts, shadow passes, fire and falling objects can exceed it. Existing memory estimates also need refreshing when streamed assets change.

**Change:** Batch toys by shared material and geometry. Reuse the existing particle pool and grass texture machinery (`src/view/effects.js:18-31`, `src/view/stages/meadow/grass.js:292-370`). Derive grass appearance from authoritative simulation data. Index toys spatially, process only scheduled hazards and benchmark peak rule cost. Add a combined boundary, fire and guardian benchmark covering all three phone limits.

### Order of work

1. `isle-ground` — vertical collision, support, edge and recovery tests.
2. `isle-powers` — attack deduplication and environmental damage hooks.
3. `isle-toys` — material matrix, mixed destruction reachability, fire termination, chain scheduling, save restoration and replay from mid-hazard snapshots.
4. `isle-talk` — death attribution, reset rules and immediate-save round trips.
5. Place slices and `isle-hearth` — puzzle recovery, six progression orders and combined performance tests.

This was a read-only design review. Runtime performance and gameplay were not measured.