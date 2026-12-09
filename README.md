# Glacier Gyroscope

A 2D atmospheric HTML5 Canvas puzzle-platformer built with vanilla JavaScript and ES modules. Navigate treacherous alpine chasms by rotating dual-gimbal gyroscope assemblies to stabilize tilting ice bridges against seismic jolts, wind gusts, and shearing snow cornices while tracking objectives under a moving spotlight cone.

---

## Key Features

- **Seven-Level Campaign Progression**:
  - **Level 01 — Gyroscope Fundamentals**: Interactive 5-step tutorial introducing gimbal precession, safe tilt locking, stability limits, spotlight visibility, and checkpoint recovery.
  - **Level 02 — Dual-Lane Crevasse Challenge**: Dual-lane abyss requiring independent stabilization of two gyroscope nodes (`Tab` / `1` / `2` or click), wind gusts, shearing cornices, and a player-mounted rotating spotlight.
  - **Level 03 — Shattered Ice Bridge**: Narrow glacial footholds paired with progressive breakaway ice sections (`cracking -> fallen -> regenerating`) and a central gimbal bridge.
  - **Level 04 — Blizzard Observatory**: Intense gale winds and reduced ambient visibility under a tight rotating spotlight cone.
  - **Level 05 — The Shearing Cornice**: Multi-rim overhanging snow cornices delivering frequent directional torque surges with clear warning telegraphs.
  - **Level 06 — Twin Gyroscope Gauntlet**: Three staggered ascending bridges governed by three independent gyroscope nodes (`Tab` or `1` / `2` / `3`).
  - **Level 07 — The Frozen Summit**: Final ascent combining breakaway ledges, twin high-altitude gimbal bridges, blizzard winds, and four active shearing cornices.
- **Dual-Gimbal Physics & Precession**: Rotate outer and inner rings independently with smooth angular inertia, viscous damping, gyroscopic precession coupling, alignment target brackets, and velocity trails.
- **Dynamic Environmental Hazards**: Telegraph warnings before seismic jolts and snow-cornice shearing events, paired with wind gusts and debris particle bursts.
- **Checkpoints & Recovery Transitions**: Activate mid-level ice anchors to restore player position and bridge/gyroscope state smoothly without restarting from scratch.
- **Three Difficulty Presets**: *Expedition*, *Standard*, and *Alpine Pro* persisted automatically via `localStorage`.
- **Achievements & Mastery Rewards**: Seven unlockable milestones with queued toast notifications, mastery reward points, explorer ranks, and a dedicated Achievements menu.
- **Procedural Web Audio Soundscape**: Synthesized alpine wind, snowfall, mechanical gimbal hum, hazard warnings, footsteps, chimes, and master/SFX volume + mute controls.
- **Accessibility & Responsive Design**: `16:9` responsive Canvas scaling for desktop, tablet, and mobile viewports, touch-drag support, configurable gimbal sensitivity (`50%`–`180%`), screen-shake intensity (`Off` / `Reduced` / `Full`), Reduced Motion mode (honors `prefers-reduced-motion`), high-contrast HUD tokens, and full keyboard menu navigation.

---

## Controls

### Movement
- **Move Left / Right**: `A` / `D` or `←` / `→`
- **Jump**: `W`, `↑`, or `Space`

### Gyroscope Manipulation
- **Rotate Outer Gimbal Ring**: `Q` / `E`
- **Rotate Inner Gimbal Ring**: `Z` / `C` (or `J` / `L`)
- **Mouse / Touch**: Click or touch-drag directly on a gimbal ring (`Mouse Wheel` also rotates hovered/active rings)
- **Precision Mode**: Hold `Shift` while rotating for fine alignment
- **Switch Active Gyroscope**: `Tab`, `1` / `2` / `3`, or click directly on a gyroscope assembly

### System & Accessibility Shortcuts
- **Pause / Close Modal**: `P` or `Esc`
- **Instant Restart**: `R`
- **Controls Reference**: `H`
- **Mute / Unmute Audio**: `M`
- **Keyboard Menu Navigation**: `Tab` / `Shift+Tab` to move focus, `Enter` / `Space` to activate buttons, arrow keys for sliders

---

## How to Play

1. **Stabilize the Bridge**: Align both the outer and inner gimbal ring markers into their target brackets (`SYNC 100%` / `LOCKED`). Once aligned and level within safe tilt limits, the ice bridge unlocks (`SAFE`).
2. **Counter Hazards**: Watch HUD and arena warnings for incoming **Seismic Jolts** and **Cornice Shears**. Keeping gimbal rings aligned absorbs external torque and prevents critical collapse.
3. **Cross & Activate Checkpoints**: Traverse safely onto checkpoints (`CP SAVED`) and climb toward the glowing cyan **Extraction Beacon**—even when the rotating spotlight leaves distant shelves in shadow, follow off-cone telemetry pings and the directional beacon arrow.
4. **Mastery & Replay**: Unlock Levels 02–07 sequentially by clearing each prior sector, aim for zero-fall clears, high stability (`>= 80%`), and fast target times to earn all achievements and climb the Mastery Ranks.

---

## Running Locally

Because Glacier Gyroscope uses native ES modules (`<script type="module" src="src/main.js">`), browsers require serving the files over a local HTTP server rather than opening `index.html` directly via `file://`.

Choose any static server from the project root (`Glacier Gyroscope/`):

### Option 1: Python 3
```bash
python -m http.server 8080
```
Then open `http://localhost:8080` in your browser.

### Option 2: Node.js
```bash
npx serve .
```
Or:
```bash
npx http-server -p 8080
```

### Option 3: VS Code
Install the **Live Server** extension, right-click `index.html`, and select **Open with Live Server**.

---

## Project Structure

```text
Glacier Gyroscope/
├── index.html              # Game viewport, HUD, overlays, and dialog modals
├── styles.css              # Icy UI styling, responsive breakpoints, reduced motion
├── README.md               # Game guide and local run instructions
└── src/
    ├── main.js             # Bootstrap, DOM bindings, UI sync, and resize/focus handling
    ├── config.js           # Game constants, presets, achievements, and Levels 01–07
    ├── state.js            # Centralized GameState, save persistence, and checkpoints
    ├── game.js             # RequestAnimationFrame loop, physics, collisions, win/lose
    ├── renderer.js         # Layered Canvas2D scene, spotlight masking, FX, and transitions
    ├── input.js            # Keyboard, mouse, wheel, and touch input mapping
    ├── gyroscope.js        # Dual-gimbal kinematics, precession coupling, and trails
    ├── platform.js         # Tilting bridge equilibrium, torque shielding, and critical limits
    ├── environment.js      # Seismic jolts, wind gusts, and shearing snow cornices
    ├── spotlight.js        # Sweeping/rotating spotlight cone and illumination queries
    ├── achievements.js     # Unlockable milestones, rewards, toast queue, and persistence
    └── audio.js            # Procedural Web Audio synthesizer and volume settings
```

---

## Persistence Keys (`localStorage`)

- `glacier_gyroscope_campaign_v1` / `glacier_gyroscope_unlocked_level`: Campaign unlocks, best scores, best times, and completions.
- `glacier_gyroscope_achievements_v1`: Unlocked achievements and mastery reward points.
- `glacier_gyroscope_difficulty_v1`: Selected difficulty preset.
- `glacier_gyroscope_audio_v1`: Master volume, SFX volume, and mute state.
- `glacier_gyroscope_visual_v1`: Screen shake intensity, control sensitivity, and reduced-motion preference.

Use **Reset Progress** on the Title Screen (with confirmation prompt) to clear campaign progression and achievements while preserving audio and accessibility settings.
