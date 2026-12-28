# Sound

What the game sounds like, where the recordings come from and how to rebuild them.

## Files

- `client/public/audio/fx.mp3`: one file with every short sound (crashes, blows, shots, barks, horns, doors, steps, screams). `loops.mp3`: the ones that go on (tyres, siren, market, crowd). `voz/*.mp3`: one file per sentence, fetched the first time somebody says it.
- `client/src/game/audio/bank.json`: where each sound is and how long it lasts. Written by the build; `bank.test.ts` checks it against the files.
- `tools/assets/audio/sources.py` lists every recording and `lines.py` every sentence and chant; `build.py` cuts, levels and packs them, and `voices.py` makes the voices. The command is at the top of `build.py`, and `fx`, `loops` or `voices` after it rebuilds one part only. Freesound clips are downloaded when missing; for the voices, these go in `tools/worldgen/cache/audio`: the Piper model in `piper/v.onnx` (with its `.json`), the OpenSLR sentences in `slr/`, and in `ov/` the `openvoice` folder of [OpenVoice](https://github.com/myshell-ai/OpenVoice) with `config.json` and `checkpoint.pth` of its [V2 converter](https://huggingface.co/myshell-ai/OpenVoiceV2). Takes already chosen are kept in `takes/`.

## In the game

| File | What it does |
|---|---|
| `bank.ts` | loads, picks a take that was not the last one, places it left or right and by distance, Doppler |
| `sfx.ts` | the sounds of the game by name; if the bank is not there yet, the old synthesised ones |
| `voices.ts` | `shout(words, at, who)`: the same person always has the same voice, and nobody repeats themselves at once |
| `streetVoices.ts` | small talk, greetings, sellers, near misses, supporters; `rough(person)` says who talks like the street |
| `playerVoice.ts` | what Logo and Chori say, when something has just happened to them |
| `engine.ts`, `Soundscape.tsx` | engines built from their firing frequency, for the player and the four closest cars; tyres, wind, rain and the sound of the place |

## Voices

- **Small talk** is real people of Argentina reading sentences: the [OpenSLR 61](https://www.openslr.org/61/) corpus (© Google, CC BY-SA 4.0). They are only played as they were recorded. Nobody's voice was cloned to say something else.
- **Everything else** is synthetic. The Argentinian voice of [Piper](https://huggingface.co/rhasspy/piper-voices) says the sentence a few times and the take a speech recogniser understands best stays. For the men, its pitch and its vocal tract are brought down to a man's and OpenVoice's converter gives it the average timbre of several Argentinian men of the corpus, so it is nobody's voice in particular.
- **Two ways of speaking**: well-dressed people, sellers and the police say "¿cómo le va?" (groups ending in M and F); the lads, supporters, robbers, most people in the settlements and the player talk like the street in Rosario, without the final s (Q and P for two men, C for a woman, L for Logo and K for Chori).
- **Chants**: groups beside their ground sing now and then. The words are the ones heard in any ground; the tunes were written for the game, because the real ones are sung to pop songs that belong to somebody. Every syllable is put on its note and nine voices sing it, not quite together, over a drum.

## Limits

- The two clubs' supporters use nicknames and colours only.
- Chants sound like a crowd, not like singers.
- Synthetic shouts do not have the anger of an actor. Recording a few people from Rosario, with their written permission, would be the next step up.
- The mix was checked with spectrograms and speech recognition, not by ear.
