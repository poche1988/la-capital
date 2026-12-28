# Rosario lighting checks

Use the real map and reload with `?hora=22` on medium or high WebGL.
Street lamps share an instanced volume pass with ten density samples per ray.
The shafts fade between 44 and 78 metres and grow brighter on wet streets.
They use surface depth testing without per-sample shadowing. Low and Ultra
retain the lamp heads and pavement pools without the volume pass.

Compare with `?hora=12` near the Laguito. The WebGL shore reflection filters
three samples per water fragment. Check the shoreline while turning and
the directional shadow edges while walking. Inspect the packed galvanized
steel texture on poles and arms up close.

Medium, high and Ultra use cooler shadows and warmer highlights. Check
bright signs for bloom and the idle character for subtle chest motion.
The breathing overlay yields to aiming, hand constraints and recovery.
