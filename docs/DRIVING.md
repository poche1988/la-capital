# Driving

How the player's car and everybody else's move.

## The car (`vehicle/dynamics.ts`, `vehicle/kinds.ts`)

A mass on two axles. Each axle pushes sideways as its slip angle grows, up to a peak, and less once it slides. Braking and power use up part of that grip, and weight moves forward or back with them. Drifts, wheelspin, understeer and spins come out of that rather than being scripted.

- `rear` says which wheels push: front-wheel drive runs wide, rear-wheel drive steps out under power.
- `tall`, `spring` and `damper` set how the body leans, dives and settles. The body moves on its suspension (`carParts.ts`).
- The handbrake locks the rear wheels. With the wheel turned, the car comes round.
- Rain lowers the grip, and the driving skill raises it.
- `FollowCamera.tsx` looks where the car is going, not where it points, and opens up with speed.

## The others (`vehicle/driver.ts`)

They hold a steering wheel instead of sliding along a line:

- **Steering**: pure pursuit. They aim at a point of their lane ahead, further away the faster they go.
- **Pedals**: the Intelligent Driver Model. A time gap to the car in front, soft braking when possible and hard when needed. The foot takes time to move.
- **Bends**: each driver has a sideways push they put up with, and slows down before the bend for it.
- **Corners**: they give way to whoever comes from the right, and use indicators and brake lights.
- **Character**: gap, pace, temper and horn come from one number per driver, so some are in a hurry and some are not.

Patrol cars use the streets to get close, go round obstacles and aim ahead of the player (`police/patrol.ts`).

## About GTA

Projects that rebuilt those games were looked at: gta-reversed, re3, [OpenRW](https://github.com/rwengine/openrw) and [MTA](https://github.com/multitheftauto/mtasa-blue). Their code is either derived from the original program or under the GPL, so **no code and no handling table was copied**. What was used is the public description of what each handling property does, and the literature below.

## Tests

`dynamics.test.ts` measures acceleration, braking, cornering grip and handbrake turns. `roadGraph.test.ts` covers the drivers.

## Sources

- [Handling properties, MTA wiki](https://wiki.multitheftauto.com/wiki/Template:Handling_Properties) and [GTA Wiki](https://www.grandtheftwiki.com/Handling)
- Intelligent Driver Model: [Treiber's simulator](https://github.com/movsim/traffic-simulation-de) and [Kesting, Treiber and Helbing](https://arxiv.org/pdf/0805.0300)
- [carphysics2d](https://github.com/spacejack/carphysics2d) (MIT), as a reference for the two-axle model
