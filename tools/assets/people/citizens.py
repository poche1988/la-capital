"""The people of the street: twelve neighbours who share the skeleton, the clips and the look of the playable characters.

Built by citizen_atlas.py (uv python) and citizen_build.py (Blender), see docs/CHARACTER_SYSTEM.md. The game dyes the
tops, trousers and hair, so each of them can be met many times without looking the same.
"""
M = 'macrodetails/'


def figure(sex, age, muscle=0.0, weight=0.0, **face):
    """MakeHuman targets. age: 0 young .. 1 old; muscle: 0 .. 1; weight: -1 thinnest .. 1 heaviest."""
    shape = {}
    far = 'maxweight' if weight > 0 else 'minweight'
    w = abs(weight)
    for years, a in (('young', 1 - age), ('old', age)):
        if not a:
            continue
        shape[f'{M}caucasian-{sex}-{years}'] = a
        for mus, m in (('averagemuscle', 1 - muscle), ('maxmuscle', muscle)):
            for wei, k in (('averageweight', 1 - w), (far, w)):
                if a * m * k:
                    shape[f'{M}universal-{sex}-{years}-{mus}-{wei}'] = a * m * k
        shape[f'{M}proportions/{sex}-{years}-averagemuscle-averageweight-idealproportions'] = 0.55 * a
    shape.update({k.replace('__', '/').replace('_', '-'): v for k, v in face.items()})
    return shape


BLACK, BROWN, CHESTNUT, GREY, BLOND = (0.1, 0.085, 0.08), (0.25, 0.165, 0.11), (0.36, 0.22, 0.13), (0.62, 0.6, 0.58), (0.78, 0.62, 0.4)
STUBBLE = dict(ink=0.4, moustache=1, grey=0)

# suit: MakeHuman outfit. plain: the print of the top is left out. dye: whether the game colours the top and the trousers.
CITIZENS = {
    'nico': dict(sex='male', shape=figure('male', 0, 0.25, -0.2, head__head_oval=0.6, nose__nose_scale_vert_incr=0.3, chin__chin_prominent_incr=0.2),
                 skin='young_caucasian_male', tone=(0.95, 0.85, 0.78), suit='male_casualsuit02', plain=True, hair='short01', hair_colour=BLACK, brow='004', shoes='shoes02', beard=STUBBLE),
    'dario': dict(sex='male', shape=figure('male', 0.15, 0.45, 0.25, head__head_square=0.5, nose__nose_width2_incr=0.35, chin__chin_width_incr=0.4),
                  skin='young_caucasian_male2', tone=(0.82, 0.68, 0.58), suit='male_casualsuit06', plain=True, hair='short02', hair_colour=BLACK, brow='012', shoes='shoes05', beard=dict(ink=0.75, moustache=1.1, grey=0)),
    'hugo': dict(sex='male', shape=figure('male', 0.45, 0.1, 0.45, head__head_round=0.5, nose__nose_width1_incr=0.4, neck__neck_scale_horiz_incr=0.4),
                 skin='middleage_caucasian_male', tone=(0.93, 0.8, 0.72), suit='male_casualsuit03', plain=False, hair='short04', hair_colour=BROWN, brow='009', shoes='shoes01', beard=dict(ink=0.3, moustache=1.6, grey=0.3)),
    'ruben': dict(sex='male', shape=figure('male', 0.95, 0, 0.1, nose__nose_scale_vert_incr=0.4, ears__l_ear_scale_incr=0.4, ears__r_ear_scale_incr=0.4),
                  skin='old_caucasian_male', tone=(0.98, 0.88, 0.82), suit='male_casualsuit05', plain=False, hair='short04', hair_colour=GREY, brow='003', shoes='shoes04', beard=None, bright=1.25),
    'martin': dict(sex='male', shape=figure('male', 0.3, 0.2, 0, head__head_rectangular=0.4, chin__chin_bones_incr=0.2),
                   skin='middleage_caucasian_male', tone=(1.0, 0.9, 0.84), suit='male_elegantsuit01', plain=False, dye=(0, 0), hair='short02', hair_colour=CHESTNUT, brow='008', shoes='shoes01', beard=None),
    'beto': dict(sex='male', shape=figure('male', 0.35, 0.5, 0.35, head__head_square=0.4, nose__nose_width3_incr=0.3, neck__neck_scale_horiz_incr=0.5),
                 skin='middleage_asian_male', tone=(0.78, 0.6, 0.48), suit='male_worksuit01', plain=False, dye=(1, 1), hair='short01', hair_colour=BLACK, brow='001', shoes='shoes06', beard=STUBBLE),
    'sofi': dict(sex='female', shape=figure('female', 0, 0.1, -0.2, head__head_oval=0.6, nose__nose_scale_vert_decr=0.2, mouth__mouth_scale_vert_incr=0.2),
                 skin='young_caucasian_female', tone=(0.97, 0.88, 0.82), suit='female_casualsuit01', plain=True, hair='ponytail01', hair_colour=CHESTNUT, brow='010', shoes='shoes02'),
    'cami': dict(sex='female', shape=figure('female', 0, 0.2, 0.15, head__head_round=0.4, nose__nose_width2_incr=0.2),
                 skin='young_caucasian_female2', tone=(0.82, 0.68, 0.58), suit='female_casualsuit02', plain=True, hair='long01', hair_colour=BLACK, brow='002', shoes='shoes05'),
    'paula': dict(sex='female', shape=figure('female', 0.25, 0, -0.1, head__head_diamond=0.4, nose__nose_scale_vert_incr=0.2),
                  skin='middleage_caucasian_female', tone=(1.0, 0.92, 0.87), suit='female_elegantsuit01', plain=False, hair='long01', hair_colour=BROWN, brow='011', shoes='shoes04'),
    'juli': dict(sex='female', shape=figure('female', 0, 0.45, -0.1, head__head_oval=0.3, chin__chin_width_decr=0.3),
                 skin='young_asian_female', tone=(0.86, 0.72, 0.6), suit='female_sportsuit01', plain=True, hair='braid01', hair_colour=BROWN, brow='010', shoes='shoes02'),
    'marta': dict(sex='female', shape=figure('female', 0.5, 0, 0.45, head__head_round=0.5, nose__nose_width1_incr=0.3),
                  skin='middleage_caucasian_female', tone=(0.92, 0.79, 0.7), suit='female_casualsuit01', plain=True, hair='ponytail01', hair_colour=BLOND, brow='005', shoes='shoes06'),
    'elsa': dict(sex='female', shape=figure('female', 0.95, 0, 0.2, nose__nose_scale_vert_incr=0.3),
                 skin='old_caucasian_female', tone=(1.0, 0.92, 0.87), suit='female_elegantsuit01', plain=False, hair='short04', hair_colour=GREY, brow='011', shoes='shoes04', bright=1.2),
}

# Where each source picture goes in the atlas: x, y, width, height in pixels, from the top left.
ATLAS = (2048, 1024)
RECTS = {
    'suit': (0, 0, 1024, 1024),
    'head': (1024, 0, 512, 768),
    'body': (1536, 0, 512, 512),
    'hair': (1536, 512, 512, 512),
    'shoes': (1024, 768, 256, 256),
    'eyes': (1280, 768, 128, 128),
    'brow': (1408, 768, 128, 128),
    'lash': (1280, 896, 256, 128),
}
# The part of the skin picture that holds the head: u from, to; and from the top, to.
HEAD = (0.62, 1.0, 0.15, 0.93)
