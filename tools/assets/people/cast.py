"""The playable characters, the street thug, the police officer and the robbers on motorbikes. Add an entry here, then see docs/CHARACTER_SYSTEM.md."""

M = 'macrodetails/'
U = M + 'universal-male-young-'


def body(muscle, weight, **extra):
    """Mix of the four male presets. muscle, weight: 0 average .. 1 maximum (weight may go to -1, the thinnest)."""
    m, w = muscle, abs(weight)
    far = 'maxweight' if weight > 0 else 'minweight'
    shape = {
        M + 'caucasian-male-young': 1,
        U + 'averagemuscle-averageweight': (1 - m) * (1 - w),
        U + 'maxmuscle-averageweight': m * (1 - w),
        U + 'averagemuscle-' + far: (1 - m) * w,
        U + 'maxmuscle-' + far: m * w,
    }
    p = M + 'proportions/male-young-'
    shape[p + 'averagemuscle-averageweight-idealproportions'] = 0.6 * (1 - m)
    shape[p + 'maxmuscle-averageweight-idealproportions'] = 0.6 * m
    shape.update({k.replace('__', '/').replace('_', '-'): v for k, v in extra.items()})
    return shape


CAST = {
    'logo': dict(
        shape=body(0.35, -0.35, head__head_oval=0.6, head__head_fat_decr=0.5, chin__chin_prominent_incr=0.35, chin__chin_height_incr=0.3,
                   nose__nose_scale_vert_incr=0.35, nose__nose_width2_decr=0.3, mouth__mouth_angles_up=0.35),
        skin='young_caucasian_male', tone=(0.98, 0.9, 0.85), eyes='brownlight',
        hair='hair/long01', hair_dark=(0.23, 0.16, 0.09), hair_light=(0.84, 0.7, 0.49), wavy=True,
        brows=(0.2, 0.13, 0.08), scalp=(0.42, 0.31, 0.2),
        beard=dict(ink=0.34, moustache=1.3, colour=(0.33, 0.23, 0.15), grey=0),
        ink=[('left_arm', 'storm_sleeve', 1.32)],
        shirt='halves', number='10', shorts=(0.42, 0.58, 0.67), necklace=True,
    ),
    'chori': dict(
        shape=body(0.55, -0.3, head__head_rectangular=0.5, head__head_fat_decr=0.45, chin__chin_width_incr=0.35, chin__chin_bones_incr=0.3,
                   nose__nose_width3_incr=0.25, nose__nose_scale_vert_incr=0.2, mouth__mouth_angles_up=0.6, mouth__mouth_scale_horiz_incr=0.35,
                   ears__l_ear_wing_incr=0.6, ears__r_ear_wing_incr=0.6),
        skin='middleage_caucasian_male', tone=(0.76, 0.62, 0.52), eyes='brown',
        hair='hair/short01', hair_dark=(0.015, 0.014, 0.014), hair_light=(0.2, 0.19, 0.19),
        brows=(0.05, 0.04, 0.035), scalp=(0.1, 0.09, 0.08),
        beard=dict(ink=0.8, moustache=1, colour=(0.12, 0.1, 0.09), grey=0.4),
        ink=[('left_chest', 'warrior_chest', 0), ('left_arm', 'wave_sleeve', 1.93)],
        shirt='stripes', number='9', shorts=(0.035, 0.035, 0.04),
    ),
    'thug': dict(
        shape=body(0.75, 0.3, head__head_square=0.6, chin__chin_width_incr=0.6, nose__nose_width2_incr=0.5, neck__neck_scale_horiz_incr=0.6,
                   mouth__mouth_angles_down=0.6),
        skin='middleage_caucasian_male', tone=(0.84, 0.72, 0.62), eyes='brown',
        hair=None, brows=(0.05, 0.04, 0.035), scalp=(0.16, 0.14, 0.13),
        beard=dict(ink=1.0, moustache=1, colour=(0.07, 0.055, 0.05), grey=0),
        ink=[('left_arm', 'wave_sleeve', 1.93), ('right_arm', 'storm_sleeve', 1.5)],
        shirt='vest', shorts=None, necklace=True, small=True,
    ),
    'cop': dict(
        shape=body(0.6, 0.15, head__head_square=0.35, chin__chin_width_incr=0.3, neck__neck_scale_horiz_incr=0.25),
        skin='middleage_caucasian_male', tone=(0.86, 0.74, 0.64), eyes='brown',
        hair=None, brows=(0.06, 0.045, 0.035), scalp=(0.1, 0.08, 0.065),
        beard=dict(ink=0.3, moustache=1, colour=(0.12, 0.1, 0.09), grey=0), ink=[],
        shirt='uniform', shorts=None, jeans=(0.1, 0.13, 0.24), cap=(0.012, 0.02, 0.055), small=True,
    ),
    # Thirty-something, in the usual outfit: peaked cap, sports shirt, tracksuit trousers and white trainers. No brands.
    'chorro': dict(
        shape=body(0.25, -0.55, head__head_oval=0.5, head__head_fat_decr=0.7, chin__chin_width_decr=0.4, chin__chin_prominent_incr=0.3,
                   nose__nose_scale_vert_incr=0.45, nose__nose_width1_decr=0.2, mouth__mouth_angles_down=0.3, ears__l_ear_wing_incr=0.4, ears__r_ear_wing_incr=0.4),
        skin='middleage_caucasian_male', tone=(0.72, 0.58, 0.47), eyes='brown',
        hair=None, brows=(0.045, 0.035, 0.03), scalp=(0.09, 0.075, 0.065),
        beard=dict(ink=0.55, moustache=1.3, colour=(0.09, 0.07, 0.06), grey=0),
        ink=[('left_arm', 'wave_sleeve', 1.93)],
        shirt='sport', shorts=None, jogging=(0.012, 0.014, 0.022), shoes=1.2, cap=(0.8, 0.8, 0.79), visor='long', necklace=True, small=True,
    ),
}
