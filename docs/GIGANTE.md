# Gigante de Arroyito

Model of the stadium as it stood in December 2026, with the third tier of the river stand opened on 7 November 2026.

Code: `client/src/game/realWorld/gigante.ts` (plan, tiers, texts, geometry; pure), `giganteArt.ts` (texture atlas drawn on a canvas), `GiganteStadium.tsx` (materials, night lighting, close-up seats, collider). Checks: `gigante.test.ts` and `tools/screens/gigante.mjs`, which walks up the central stair tower to the third tier in the real game.

## Orientation and stands

The pitch (105 x 68 m) runs north to south, turned 1.85 degrees (OpenStreetMap survey).

| Side | Stand | In the model |
| --- | --- | --- |
| North | Popular Regatas | Two terraces with crush barriers. Crown: GIGANTE DE ARROYITO, blue on yellow |
| South | Popular Génova | Two terraces. Crown: CLUB ATLETICO + club name. Big screen on two blue pylons behind it |
| West | Platea Cordiviola | Lower tier: club name in blue seats on a yellow field. Upper tier: 1889 (south) and 2026 (north). White roof, press boxes |
| East | Platea Río | Upper tier: GIGANTE DE ARROYITO in yellow seats. Tunnel and benches. Third tier above, with the supporters' long banner |

Third tier: 116 x 16 m, 3,500 blue seats in 18 rows, 6 vomitories, 23 precast frames, 6 levels, 3 stair towers. All flights can be walked.

Exterior: stepped yellow soffit, blue frames and top band, blue and white ground floor with windows and yellow gates. The river building is bare precast, as it was at the opening.

## Published, measured, interpreted

- **Published:** length, depth and seats of the third tier, number of frames, levels and stair towers, opening date, seat colours, pitch size.
- **Surveyed (OpenStreetMap):** the outline of the four stands and the pitch.
- **Measured from photographs (about 10% error):** all heights, row counts, extent of the seat lettering, floodlight pylons (48 m), screen. No published section of the stands was found.
- **Interpreted:** interiors behind the stands, exact position of the gate arch on the river avenue, marked bays of the car park (planned, not confirmed as built), rhythm of windows and gates on the ground floor, advertising boards (they carry the game's own name).
- **Left out:** glass skin, escalator and boxes of the new building, unfinished at the opening.

## Names

The game uses fictional clubs and no crests (`GAME_DESIGN.md`). The club's name is replaced by `CLUB_LETTERS` (LOS GUERREROS) and the banner by `BANNER`, in the same place, size and colours. The stadium's name, 1889 and 2026 are real.

## Sources

Consulted in December 2026. Photographs were only looked at; none is in the repository or used as a texture.

- OpenStreetMap, way 73878564 and surrounding buildings (ODbL)
- rosario3.com: opening of the third tier (7 Nov 2026), visit to the works (13 Aug 2026), project details (11 Nov 2025)
- eldiariodecentral.com.ar (4 Feb 2026), versionrosario.com.ar, lacapital.com.ar
- rosariocentral.com: progress of the works, centenary, stadium page
- espn.com.ar, dobleamarilla.com.ar, rionegro.com.ar, elmonterizo.com, barrabrava.net
- Wikipedia (es, en) and Wikimedia Commons
