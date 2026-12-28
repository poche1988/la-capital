# Sound

What the game sounds like, where the recordings come from and how to rebuild them.

## Files

- `client/public/audio/fx.mp3`: one file with every short sound (crashes, blows, shots, barks, horns, doors, steps, screams). `loops.mp3`: the ones that go on (tyres, siren, market, crowd). `voz/*.mp3`: one file per sentence, fetched the first time somebody says it.
- `client/src/game/audio/bank.json`: where each sound is and how long it lasts. Written by the build; `bank.test.ts` checks it against the files.
- `tools/assets/audio/sources.py` lists every recording and every sentence; `build.py` cuts, levels and packs them. The command is at the top of `build.py`, and `fx`, `loops` or `voices` after it rebuilds one part only. Freesound clips are downloaded when missing; for the voices, the Piper model goes in `tools/worldgen/cache/audio/piper/v.onnx` (with its `.json`) and the OpenSLR sentences in `slr/`.

## In the game

| File | What it does |
|---|---|
| `bank.ts` | loads, picks a take that was not the last one, places it left or right and by distance, Doppler |
| `sfx.ts` | the sounds of the game by name; if the bank is not there yet, the old synthesised ones |
| `voices.ts` | `shout(words, at, who)`: the same person always has the same voice, and nobody repeats themselves at once |
| `streetVoices.ts` | small talk, greetings, sellers, near misses, supporters |
| `engine.ts`, `Soundscape.tsx` | engines built from their firing frequency, for the player and the four closest cars; tyres, wind, rain and the sound of the place |

## Voices

- **Small talk** is real people of Argentina reading sentences: the [OpenSLR 61](https://www.openslr.org/61/) corpus (© Google, CC BY-SA 4.0). They are only played as they were recorded. Nobody's voice was cloned to say something else.
- **Shouts** are synthetic: the Argentinian voice of [Piper](https://huggingface.co/rhasspy/piper-voices). Men are the same voice lowered. For each sentence the build makes up to six attempts and keeps the one a speech recogniser understands best.

## Limits

- The two clubs' supporters use nicknames and colours only.
- Synthetic shouts do not have the anger of an actor. Recording a few people from Rosario, with their written permission, would be the next step up.
- The mix was checked with spectrograms and speech recognition, not by ear.
