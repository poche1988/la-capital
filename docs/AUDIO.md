# Sound

What the game sounds like, where the recordings come from and how to rebuild them.

## Files

- `client/public/audio/fx.mp3`: one file with every short sound (crashes, blows, shots, barks, horns, doors, steps, screams). `loops.mp3`: the ones that go on (tyres, siren, market, crowd). `voz/*.mp3`: one file per sentence, or per conversation (`chat*.mp3`), fetched the first time somebody says it.
- `client/src/game/audio/bank.json`: where each sound is and how long it lasts. Written by the build; `bank.test.ts` checks it against the files.
- `tools/assets/audio/sources.py` lists every recording and `lines.py` every sentence and chant; `build.py` cuts, levels and packs them, and `voices.py` makes the voices. The command is at the top of `build.py`, and `fx`, `loops` or `voices` after it rebuilds one part only. Freesound clips are downloaded when missing; for the voices, these go in `tools/worldgen/cache/audio`: the Piper model in `piper/v.onnx` (with its `.json`), the OpenSLR sentences in `slr/`, and in `ov/` the `openvoice` folder of [OpenVoice](https://github.com/myshell-ai/OpenVoice) with `config.json` and `checkpoint.pth` of its [V2 converter](https://huggingface.co/myshell-ai/OpenVoiceV2). Takes already chosen are kept in `takes/`.
- `tools/assets/audio/acted.py` adds the lines acted by real people. Run it after `build.py voices`, which does not know about them. It needs the original recordings, which are private and are not in the repository.

## In the game

| File | What it does |
|---|---|
| `bank.ts` | loads, picks a take that was not the last one, places it left or right and by distance, Doppler |
| `sfx.ts` | the sounds of the game by name; if the bank is not there yet, the old synthesised ones |
| `voices.ts` | `shout(words, at, who)`: the same person always has the same voice, and nobody repeats themselves at once |
| `chats.ts` | conversations between people standing together: who speaks, when they answer, and when they stop |
| `mix.ts`, `Acoustics.tsx` | the mixing desk: see below |
| `streetVoices.ts` | small talk, greetings, sellers, near misses, supporters; `rough(person)` says who talks like the street |
| `playerVoice.ts` | what Logo and Chori say, when something has just happened to them |
| `engine.ts`, `Soundscape.tsx` | engines built from their firing frequency, for the player and the four closest cars; tyres, wind, rain and the sound of the place |

## Voices

- **Acted lines**: Logo, Chori, the thugs, the motochorros and the conversations. One actor makes several characters, with another pitch and another length of throat. Chori also has the timbre of a second person, who gave permission. The player talks like an easy-going lad of the city; "gato" and "guacho" are for thugs.
- **Conversations** (`CHATS` in `acted.py`): the pauses are played by the game, about a fifth of a second for an answer and below zero when somebody jumps in. They stop when the player draws a gun, fights, speeds past or leaves, and none is heard again for three minutes. For now they are only between two men who do not talk like the street.
- **Small talk** is real people of Argentina reading sentences: the [OpenSLR 61](https://www.openslr.org/61/) corpus (© Google, CC BY-SA 4.0). They are only played as they were recorded. Nobody's voice was cloned to say something else.
- **The rest** is synthetic. The Argentinian voice of [Piper](https://huggingface.co/rhasspy/piper-voices) says the sentence a few times and the take a speech recogniser understands best stays. For the men, its pitch and its vocal tract are brought down to a man's and OpenVoice's converter gives it the average timbre of several Argentinian men of the corpus, so it is nobody's voice in particular.
- **Two ways of speaking**: well-dressed people, sellers and the police say "¿cómo le va?" (groups ending in M and F); the lads, supporters, robbers, and most people in the settlements talk like the street in Rosario, without the final s (Q, P and R for three men, C for a woman). L is Logo and K is Chori.
- **Chants**: groups beside their ground sing now and then. The words are the ones heard in any ground; the tunes were written for the game, because the real ones are sung to pop songs that belong to somebody. Every syllable is put on its note and nine voices sing it, not quite together, over a drum.

## The mix

- **Room for voices**: city, crowds, engines and radio go down up to 7 dB while somebody near is talking, fast at the start and slowly back. A pause between two turns does not bring them up.
- **Place**: `Acoustics.tsx` feels the walls around the player with one ray at a time. Between façades voices, shots, barks and horns get a short echo; in a park, hardly any. The echo fades slower than the voice, which is how distance is heard.
- **In between**: a wall leaves only the low part of a voice, and so do the windows of a car.
- **Effort**: over engines, rain or a crowd people speak up, by 5 dB at most.

## Limits

- Logo and Chori say nothing yet in fights, when painting, stealing a car, getting help or meeting a rival: those lines have to be acted first.
- The two clubs' supporters use nicknames and colours only.
- Chants sound like a crowd, not like singers.
- Synthetic shouts do not have the anger of an actor. Recording a few people from Rosario, with their written permission, would be the next step up.
- The mix was checked with spectrograms and speech recognition, not by ear.
