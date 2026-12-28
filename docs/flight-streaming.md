# Rosario from the paramotor

Run `node tools/worldgen/flight.mjs` at the repository root after regenerating
the complete local world. Ship both `client/public/rosario-flight.png` and
`client/public/rosario-flight.json` with the client. The generator reads the
same map sources as the detailed world. Preserve the world attribution.

Equipping the paramotor loads the aerial atlas. The clip distance increases
from 600 m to 22 km between 3 and 148 m above ground. Fog still responds to
rain. The atlas shows roads, roof footprints, water and parks. Distant taller
buildings use approximate square footprints and a shared facade. Beyond
the survey the ground is generic. Only local chunks provide collision.
Each mounted detail mesh masks its tile in the aerial layer.

For a manual check, take off near the lake and cross several 250 m tile
boundaries toward the river. Check that streets replace the atlas on descent.
On foot, keep a pedestrian in sight across a tile boundary. Routes are owned
by one tile and cached while it remains loaded. Walking actors switch to
instanced poses at distance. Combat still has priority over civilian movement.
