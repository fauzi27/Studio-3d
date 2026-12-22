# Cinematic Studio

Browser-based 3D cinematic animation production studio built with **Three.js**, **WebGL 2**, **Vite**, **React**, and **TypeScript**. Designed mobile-first for Android Chrome and desktop browsers with zero mandatory backend.

## Completed Features (Phases 1–5)

- **Three.js WebGL 2 Viewport**: ACESFilmic tone mapping, sRGB color pipeline, procedural `RoomEnvironment` PBR reflections, adaptive pixel ratio, software-WebGL performance safeguard, and `webglcontextlost` recovery handling.
- **GLB / GLTF Asset Import & Dynamic Inspection**:
  - Android Chrome storage file picker, drag-and-drop import, direct URL loader, Character/Environment slots, and full GPU disposal.
  - Dynamically detects embedded animation clips, durations, tracks, meshes, skinned meshes, bones, triangles, dimensions, and generator info.
  - Gracefully handles static GLBs with zero embedded animations.
- **Built-in Studio Stand-in (Demo)**: Articulated procedural mannequin with `Idle`, `Walk`, `Run`, and `Wave` clips on a grounded soundstage.
- **Character Controller & Locomotion (Phase 2)**:
  - Position X/Y/Z, Rotation Y, Uniform Scale, and Reset.
  - Deterministic `moveTo(x, z)` travel with smooth acceleration/deceleration, shortest-angle auto-rotation toward movement direction, arrival easing, and a visual stage target marker.
  - Direct `Idle`, `Walk`, `Run`, and `Stop` controls, quick stage waypoints, custom coordinate input, and **Tap Stage to Move** raycasting (single-mesh floor pick).
  - Independent `Walk Speed`, `Run Speed`, `Blend Duration`, and `Auto-Rotate` controls synced to the master timeline clock.
- **Animation Blending (Phase 2)**:
  - Weighted multi-clip crossfade blending via `THREE.AnimationMixer` with speed-proportional animation cadence.
  - Live **Active Blend Weights** meters inside the Clips inspector.
  - Dynamic **State Clip Mapping** (`Idle`, `Walk`, `Run` dropdown selectors populated from the loaded GLB's actual clips — zero hardcoded animation names).
- **Cinematic Camera Director (Phase 3)**:
  - All 12 cinematic camera presets: Establishing, Wide Shot, Medium Shot, Close-up, Extreme CU, Front Shot, Side Shot, Back Track, Front Track, Orbit Shot, Low Angle, and High Angle.
  - Smooth cubic ease-in-out transitions vs. instant hard cuts with configurable transition duration (`0.2–2.5 s`).
  - Independent tracking modes (`Free`, `Follow`, `Back Track`, `Front Track`, `Orbit`), Look At Character toggle, Follow Distance, Camera Height, Look-At Offset Y, and Orbit Speed controls.
  - 35mm equivalent focal length (`24mm`, `35mm`, `50mm`, `85mm` primes) synchronized with FOV slider and Move Camera To coordinate controls.
  - Dragging OrbitControls manually releases preset and tracking lock cleanly.
- **JSON Scene Script Engine & Audio Sync (Phase 4)**:
  - Multi-scene JSON scripting supporting `camera`, `character`, `lighting`, and `audio` events with alias normalization, schema validation, and conflict resolution warnings.
  - Deterministic `ScriptPlayer` synced strictly to `MasterTimeline` with smooth dip-to-black scene transitions, scrubber scene boundary markers, and instant seek catch-up.
  - `AudioManager` supporting BGM, SFX, and Dialogue track imports (`MP3`/`WAV`/`OGG`), master/per-track volume, mute, start-time offset, and playback-speed synchronization.
- **Video Export, Project Save/Load & Adaptive Quality (Phase 5)**:
  - `VideoRecorder` using `HTMLCanvasElement.captureStream()` + `MediaRecorder` with automatic codec detection (`WebM VP9`/`VP8`/`MP4`), FPS & bitrate controls, **Record Full Script** auto-stop mode, and instant file download.
  - Full project persistence in **IndexedDB** (`v2` `projects` store) plus `.cinematic.json` import/export capturing lighting, camera rig, transform, locomotion config/role mapping, script, playback speed/loop, and quality preset.
  - **Mobile Adaptive Quality** (`Auto`, `Perf`, `Balanced`, `High`) tuning pixel ratio cap and shadows cleanly for Android Chrome and desktop GPUs.
- **Centralized Playback Transport & Cinema Mode**: Single master clock switching seamlessly between **Clip Mode** and **Script Mode**, plus fullscreen Cinema Mode.

## Project Structure

```text
src/
├── core/
│   ├── Engine.ts            # Main orchestrator, software-WebGL-safe frame loop
│   ├── Renderer.ts          # WebGL2 renderer, color pipeline, context-loss handler
│   ├── SceneManager.ts      # RoomEnvironment, 3-point lighting, cyclorama stage
│   ├── Timeline.ts          # Centralized deterministic master clock
│   └── Timeline.test.ts     # Unit tests for MasterTimeline
├── assets/
│   ├── GLBLoader.ts         # GLTFLoader wrapper + dynamic metadata extraction
│   ├── AssetManager.ts      # Scene library, activation, and GPU disposal
│   ├── assetUtils.ts        # Pure validation & bounding-box normalization math
│   └── assetUtils.test.ts   # Unit tests for validation/normalization
├── character/
│   ├── CharacterLoader.ts   # Built-in articulated demo stand-in + real clips
│   ├── CharacterController.ts # Transform, grounding, contact shadow, skeleton
│   ├── locomotionMath.ts    # Pure auto-role mapping and locomotion step math
│   └── locomotionMath.test.ts # Unit tests for locomotion and blending
├── camera/
│   ├── CameraDirector.ts    # OrbitControls + tracking, orbit, lens, transitions
│   ├── CameraPresets.ts     # 12 shot definitions, 35mm lens & pose math
│   ├── CameraTransitions.ts # Smooth cubic easing and hard-cut transition engine
│   └── cameraMath.test.ts   # Unit tests for presets, lens, tracking, transitions
├── script/
│   ├── ScriptParser.ts      # Pure JSON parser, validator, conflict resolver
│   ├── ScriptPlayer.ts      # Deterministic MasterTimeline scene event executor
│   └── ScriptParser.test.ts # Unit tests for script parsing & timing
├── audio/
│   └── AudioManager.ts      # BGM/SFX/Dialogue playback synced to master clock
├── export/
│   └── VideoRecorder.ts     # captureStream() + MediaRecorder video export
├── storage/
│   ├── IndexedDBManager.ts  # Local IndexedDB asset history & project saves (v2)
│   ├── projectSerializer.ts # Pure project JSON validation & quality presets
│   └── projectSerializer.test.ts # Unit tests for serializer & quality math
├── ui/
│   ├── StudioUI.tsx         # Responsive shell, keyboard shortcuts, drawers
│   ├── ViewportCanvas.tsx   # Isolated WebGL mount, dropzone, fade overlay
│   ├── AssetPanel.tsx       # GLB import, URL loader, library, model specs
│   ├── PropertyPanel.tsx    # Clips, motion, camera, script, and lighting tabs
│   ├── ScriptPanel.tsx      # Scene list, JSON script editor, audio tracks
│   ├── ExportProjectModal.tsx # Video recording, project save/load, quality UI
│   ├── TimelineBar.tsx      # Master playback transport with scene ticks
│   └── CinemaUI.tsx         # Fullscreen distraction-free Cinema Mode HUD
├── types/
│   └── studio.ts            # Shared TypeScript interfaces
└── utils/
    ├── disposal.ts          # Recursive GPU resource disposal
    └── format.ts            # Timecode, byte size, count, and dimension formatters
```

## Scripts

- `npm run dev` — Start Vite development server on port 3000.
- `npm run build` — Build production bundle into `dist/`.
- `npm run lint` — Type-check with TypeScript (`tsc --noEmit`).
- `npx tsx --test src/assets/assetUtils.test.ts src/camera/cameraMath.test.ts src/core/Timeline.test.ts src/character/locomotionMath.test.ts src/script/ScriptParser.test.ts src/storage/projectSerializer.test.ts` — Run unit tests.
