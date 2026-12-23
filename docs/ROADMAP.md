# La Capital — Execution Roadmap

Each step ends with a working, verified result (build + tests + manual check). No step starts until the previous one is green.

## Current milestone
The single-player prototype streams Rosario from GitHub Pages. Start the local client with `npm run dev` from `client/` and open [localhost:5180](http://localhost:5180). See [world generation](WORLD_GENERATION.md) for data sources, controls and the optional offline generator. The backend currently exposes a health endpoint. Accounts and multiplayer remain planned.

## Key risks and decisions
1. **Scope.** The full spec is a multi-year project. Strategy: vertical slices, with the prototype first.
2. **Stadium accuracy** needs Blender work and reference photos. Start with blockout meshes (correct footprint, stand heights, colours) and refine later.
3. **OSM data.** The Node/TypeScript generator produces 250 m JSON chunks, a city index and a simplified overview. Retain the OpenStreetMap credit and ODbL notice.
4. **SignalR at 20 Hz** for movement is fine for 20–50 players. Keep the networking layer behind an interface (`IGameTransport`) so it can be swapped later.
5. **Server-authoritative movement** requires a deterministic shared movement model. Use a simple kinematic controller (not full Rapier) server-side; Rapier is client-side only.
6. **Painting at scale:** a surface stores `{ownerFaction, paintLiters, patternId, colorParams}` and is rendered as an instanced decal or shader parameter. No per-wall textures.
7. **Radio:** ship disabled by default; stations are admin-configured with a licence status flag.
8. **Payments:** Mercado Pago sandbox only, idempotent webhooks, server-side verification.
9. **Hosting.** The static game and world share the `gh-pages` branch. A server deployment for multiplayer requires a separate decision.

## Repository layout
```
la-capital/
  AGENTS.md  CLAUDE.md  README.md  docker-compose.yml
  docs/            ARCHITECTURE, GAME_DESIGN, ROADMAP, DATABASE, WORLD_GENERATION, PERFORMANCE, SECURITY, ASSET_LICENSES
  server/
    src/LaCapital.{Api,Domain,Application,Infrastructure}
    tests/LaCapital.{UnitTests,IntegrationTests}
  client/          React + R3F game (Vite, strict TS)
    src/{game,ui,world}
  admin/           planned React admin portal
  tools/worldgen/  OSM → chunk pipeline
  .github/workflows/
```

## Steps

### Phase 0 — Foundations
- 0.1 Use Node 22.18+ for the client and generator. The server currently targets .NET 11. Pin .NET 10 LTS before beta.
- 0.2 Write CLAUDE.md, README.md, docs/ARCHITECTURE.md (short, accurate, kept in sync).
- 0.3 Scaffold the backend solution (4 projects + 2 test projects), health endpoint, Serilog, global exception handler. **Done when:** `dotnet test` passes and `/health` responds.
- 0.4 Docker Compose with Postgres, EF Core initial migration. **Done when:** API starts against the container DB.
- 0.5 Scaffold the client (Vite + React + strict TS + R3F + Zustand + Oxlint + Vitest). **Done when:** `npm run build`, `lint` and `test` pass and an empty 3D scene renders.
- 0.6 GitHub Actions CI (build and test both sides).

### Phase 1 — First playable prototype (IMPLEMENTED; 60 fps on a real GPU not yet measured)
- 1.1 Third-person character controller (WASD, sprint, jump), follow camera, Rapier collisions.
- 1.2 Test neighbourhood, hand-blocked and procedural: a few streets, Rosario-style low-rise buildings, a plaza, a boulevard with palms, a sidewalk and kerbs. Stylised look: flat-shaded materials, a shared texture atlas, a warm sky and fog.
- 1.3 Graphics quality settings (low/med/high: shadows, draw distance, pixel ratio) and an FPS counter.
- 1.4 Minimal HUD.
**Done when:** you can walk through the neighbourhood at 60 fps on integrated graphics (verified in-browser).

The original procedural neighbourhood remains available through `?map=demo`. Measure frame rates on a real GPU.

### Phase 2 — World pipeline and streaming
- The first full Rosario extract contains 2,438 chunks. The client streams nearby chunks and opens a citywide map with **M**.
- The game includes procedural infill, facade lighting, parks, river water, a day/night cycle, El Coloso and two additional stadium models. A parked car and one moving car are available near spawn.
- Low quality uses a 3×3 window and medium/high use 5×5. The HUD tracks chunk build time.
- Next, measure performance on real hardware, move terrain and prop placement into per-chunk workers, simplify building colliders and add distant silhouettes. Improve river islands and vehicle handling.

### Phase 3 — Accounts and multiplayer
- 3.1 Identity (ASP.NET Identity + JWT), Players, Characters, persistence.
- 3.2 SignalR game hub: authoritative tick loop, interest management by chunk, interpolation, prediction and reconciliation, rate limits.
- 3.3 Character customisation.

### Phase 4 — Gameplay systems
Vehicles → Factions → Inventory → Economy (ledger, atomic ops) → Missions.

### Phase 5 — Painting and territory
Paintable surfaces, paint resource, cooldowns and daily caps, territory stats, seasons, rankings, events.

### Phase 6 — Platform
Store, Mercado Pago sandbox, Radio module, Advertising module, Admin portal, moderation.

### Phase 7 — Hardening and launch
Profiling, security review, load tests, CD to the VPS, closed beta, public beta.

## Working rules
- One focused module per session; run build, test and lint after each change.
- Nothing is called "working" until verified.
- No paid services or assets without explicit approval.
