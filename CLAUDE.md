# La Capital

Browser-based 3D open-world multiplayer game inspired by Rosario, Argentina. See docs/ROADMAP.md for the plan.

## Layout

- server/ — ASP.NET Core modular monolith (Api, Domain, Application, Infrastructure + tests). Currently net11.0 (pin to .NET 10 LTS later).
- client/ — React + TypeScript (strict) + Three.js/R3F + Rapier + Zustand (Vite).
- admin/ — separate React admin portal (not started).
- tools/worldgen/ — OSM → 250 m chunk pipeline. Generated data lives on gh-pages.
- docs/ — keep in sync with the code.

## Commands

- Server: `cd server; dotnet build; dotnet test`
- Client: `cd client; npm run build; npm run lint; npm test; npm run dev` (http://localhost:5180)
- World generator: `cd tools/worldgen; npm test`
- Database: `docker compose up -d db`

## Rules

- Clean Architecture: Domain has no deps; Application depends on Domain; Infrastructure/Api depend inward.
- Server is authoritative for economy, movement, paint, missions. Never trust the client.
- Run build + tests + lint after significant changes. Do not claim a feature works unless verified.
- No paid services/assets or recurring costs without explicit approval. Payments: sandbox only.
- Use fictional club names; no official logos/branding.
- NuGet is restricted to nuget.org by server/nuget.config (user-level config has unrelated private feeds).

## Client notes

- Windows is case-insensitive: never have two files differing only by case (e.g. neighborhoodData.ts vs Neighborhood.tsx).
- Headless fps is software rendering; do not report it as performance.

## Arquitectura y reglas del proyecto (R3F + Rapier + SignalR)

### 1. Rendimiento crítico en React Three Fiber (60 FPS)

- **PROHIBIDO** usar `useState` o actualizaciones de Zustand que disparen re-renders de React dentro de `useFrame`.
- Mutá posiciones, rotaciones y uniforms de shaders directamente mediante `useRef` o `useStore.getState()`.
- Usá `<InstancedMesh>` o `@react-three/drei` `<Instances>` para vegetación, edificios de OpenStreetMap, partículas o props repetitivos.
- Comprimí modelos `.glb` con Draco / Meshopt y cargalos con `useGLTF.preload()`.

### 2. Calidad visual y atmósfera

- Implementá `@react-three/postprocessing` (`EffectComposer`, `Bloom`, `N8AO` / `SSAO`, `ToneMapping`) y `<Environment>` con mapas HDRI (Poly Haven) para reflejos PBR reales.
- Usá sombras en cascada (`CascadedShadowMaps` o `DirectionalLight` con `shadow-mapSize={[2048, 2048]}`) ajustadas al frustum de la cámara para mapas grandes basados en OpenStreetMap.
- Agregá niebla atmosférica (`<fogExp2>`) que integre el horizonte del mapa con el skybox.

### 3. Físicas (Rapier) y multijugador (ASP.NET Core + SignalR)

- Mantené el estado autoritativo de posiciones, colisiones críticas y validación en el backend C# (`.NET`).
- En el cliente R3F, aplicá **interpolación de entidades remotas** (buffer de estados por timestamp) y **predicción del lado del cliente** para el jugador local usando `@react-three/rapier`.
- Nunca confíes en el cliente para daño, economía o teletransportación.

### 4. Pipeline de assets y geo-datos (OpenStreetMap)

- Separá la generación de geometría procedural de OpenStreetMap en Web Workers o chunks para no congelar el hilo principal al cargar zonas nuevas.
- Usá materiales atlas o triplanar mapping en shaders GLSL para terrenos y edificios generados por datos geográficos.

### 5. Flujo de trabajo y verificación

- Antes de modificar código, leé los archivos relacionados en frontend (`client/src/`) y backend (`server/`).
- Ejecutá `npm run build` (TypeScript) y `dotnet build` (C#) después de cada cambio estructural.

## MCP del proyecto

- `.mcp.json` declara `playwright` (`@playwright/mcp`) y `blender` (`blender-mcp`, requiere `uv`, Blender y su addon).

## 6. Dirección de Arte y Mundo Abierto: "Rosario Vice"

- **Atmósfera Visual:** Estética cálida de atardecer sobre el río Paraná (hora dorada / neón nocturno húmedo). Cielos naranjas/magenta intensos, reflejos especulares en el asfalto y en el agua del río, y luces cálidas de sodio en el alumbrado público mezcladas con carteles de neón de comercios locales.
- **Generación Urbana (OpenStreetMap):**
  - Nunca renderices edificios como cubos lisos. Generá fachadas procedurales con **shaders GLSL o atlas de texturas**: basamentos comerciales en planta baja (persianas metálicas, vidrieras iluminadas), balcones extruidos en edificios de altura (típicos de Rosario) y techos con tanques de agua/antenas.
  - Diferenciá zonas por etiquetas de OSM: zona céntrica/Pellegrini (edificios altos, luces densas), Costanera/Paraná (agua con shader de olas/reflejos, parques verdes, luminarias) y barrios (casas bajas, veredas anchas con arbolado urbano instanciado).
- **Streaming por Chunks:** Dividí el mapa de Rosario en celdas (chunks de 250x250m). Cargá/descargá mallas visuales y colliders de Rapier dinámicamente según la distancia al jugador para mantener 60 FPS constantes.
- **Vehículos y Física Arcade-Realista:** Configurá los vehículos en Rapier con raycast suspension (o ruedas físicas bien amortiguadas), centro de gravedad bajo para derrapes controlados estilo Vice City, luces delanteras volumétricas/proyectadas y estelas de freno.
