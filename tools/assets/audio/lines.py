"""
What people say (docs/AUDIO.md). Two ways of speaking: `calle`, the kids of the neighbourhoods, the lads and the player
(they drop the final s, as people do in Rosario), and `prolijo`, everybody else and the police, who mind their manners.
"""
# group: (calle, prolijo)
SHOUTS = {
    'crash': (['Eh, gil, ¿qué hacé? ¡Mirá cómo me dejaste el auto!', '¡Aprendé a manejar, pancho!', '¡Eh, guacho, me lo rompiste todo!', '¿Vo so loco, o te hacé?'],
              ['¡Pero, señor! ¡Fíjese por dónde va!', '¡Qué barbaridad! Mire lo que me hizo.', 'Me va a tener que dar los datos del seguro.', '¡Tenga más cuidado, por favor!']),
    'near': (['¡Eh, guacho, que me pisá!', '¡Frená, loco, frená!', '¡Bajá un cambio, gil!'],
             ['¡Cuidado, que hay gente!', '¡Más despacio, por favor!', '¡Por Dios, casi me atropella!']),
    'hey': (['¿Qué te pasa, gato?', 'Eh, guacho, ¿qué onda?', '¡Eh, ñeri, pará la mano!'],
            ['Disculpe, ¿qué hace?', '¡Oiga, tranquilícese!', '¡No me toque, por favor!']),
    'flee': (['¡Rajemo, rajemo, que está re loco!', '¡Tiene un fierro, guacho, corré!'],
             ['¡Tiene un arma! ¡Corran!', '¡Llamen a la policía, por favor!', '¡Dios mío, ayuda!']),
    'fight': (['¿Qué mirá, gato?', '¡Vení, guacho, parate de mano!', '¡Ahora vas a cobrar, gil!', '¡Dale, si so tan guapo, vení!'],
              ['¡Déjeme en paz!', '¡Ahora me va a escuchar!']),
    'rob': (['¡Dame el teléfono, guacho, rapidito!', 'Quedate piola, que no pasa nada.', '¡Largá todo, gato, dale!'], []),
    'police': ([], ['¡Alto! ¡Policía!', '¡No se mueva de ahí!', '¡Manos arriba!', '¡Quieto! ¡Al piso!']),
    'jam': (['¡Movete, pancho, dale!', '¡Dale, guacho, que se hace de noche!', '¿Te dormiste, gil?'],
            ['¿Puede avanzar, por favor?', '¡Vamos, que ya está en verde!', '¿Qué pasa ahí adelante?']),
    'robbed': (['¡Eh, guacho, largá el auto!', '¡Me afanaron el auto!'], ['¡Mi auto! ¡Me robaron el auto!', '¡Ladrón! ¡Bájese de ahí!']),
    'hello': (['¿Qué hacé, guacho? ¿Todo piola?', '¿Todo bien, ñeri?', 'Eh, ¿qué onda, papá?'],
              ['Buen día, ¿cómo le va?', 'Buenas tardes.', 'Que tenga un buen día.']),
    # The third is the goal.
    'football': (['¡Pasala, guacho, pasala!', '¡Acá, acá, estoy solo!', '¡Gooool! ¡Vamo, carajo!', '¡Uy, casi entra!'], []),
    'seller': ([], ['¡Churros! ¡Hay churros calentitos!', '¡Chipá, chipá! ¡Calentito el chipá!']),
    'chat': (['Y le dije: guacho, vo no existí.', 'El domingo nos juntamo a comer un carlito.', 'Estaba re piola la joda anoche.', 'Dejá, ñeri, mañana vemo.',
              'Había una bocha de gente, no sabé.', 'Vamo para la costa, que hace un calor bárbaro.'], []),
    'red': (['¡Vamo Ñúbel, carajo!', '¡Vamo la lepra, guacho!', '¡Aguante Ñúbel, papá!'], []),
    'redBad': (['¿Qué hacé acá, sin aliento?', '¡Rajá de acá, secanuca!', '¡Canalla, tomátela de acá!', '¡Este barrio es de Ñúbel, gil!'], []),
    'blue': (['¡Vamo canalla, carajo!', '¡Vamo la Academia, guacho!', '¡Aguante el canalla, papá!'], []),
    'blueBad': (['¿Qué hacé acá, pecho frío?', '¡Leproso, rajá de acá!', '¡Hijo nuestro, tomátela de acá!', '¡Este barrio es canalla, gil!'], []),
    'paint': (['¡Eh, guacho, largá ese aerosol!', '¡Acá no pintá nada, gil!'], []),
    'allyCop': (['¡Eh, yuta, dejalo al pibe!', '¡Soltalo, botón, que es amigo nuestro!', '¡Aguantá, guacho, que acá estamo!'], []),
    'allyRed': (['¡Con la lepra no te metá!', '¡Aguantá, guacho, que vamo todo!'], []),
    'allyBlue': (['¡Con el canalla no te metá!', '¡Aguantá, guacho, que vamo todo!'], []),
}
# The player: Logo and Chori say the same, except where the club comes into it.
PLAYER = {
    'meStart': (['¡Vamo Ñúbel, carajo!'], ['¡Vamo canalla, carajo!']),
    'meFight': ['¡Vení, gil, vení!', '¿Qué te pasa a vo, gato?', '¡Dale, parate de mano!'],
    'meWin': ['¡Tomá, gato!', '¡Sentate, guacho!', '¡Andá a llorar a otro lado, gil!'],
    'meHurt': ['¡Uh, la puta madre!', '¡Eh, pará, guacho!'],
    'meDown': ['Uh, me cagaron a palo.'],
    'mePaint': (['Acá manda Ñúbel, papá.', 'Mirá qué pintada, guacho.'], ['Acá manda el canalla, papá.', 'Mirá qué pintada, guacho.']),
    'meCar': ['¡Bajate, gato, que me lo llevo!', '¡Prestame el auto, guacho!'],
    'meCop': ['¡Uh, la yuta! ¡Rajemo!', '¡Eh, la gorra, la gorra!'],
    'meThanks': ['¡Bien ahí, guacho!', '¡Eso, papá, vamo todo!'],
    'meHi': (['¡Vamo Ñúbel!', '¿Qué hacé, ñeri? ¿Todo piola?', '¡Aguante la lepra, guacho!'], ['¡Vamo canalla!', '¿Qué hacé, ñeri? ¿Todo piola?', '¡Aguante la Academia, guacho!']),
    'meRival': (['¡Chau, sin aliento!', '¡Secanuca!'], ['¡Chau, pecho frío!', '¡Hijo nuestro!']),
    'meCrash': ['¡Uh, lo hice mierda!', '¡Correte, gil!'],
    'meDrive': ['¡Cómo camina este fierro, guacho!', 'Vamo a dar una vuelta por la costa.'],
}
# Chants: (word, [(semitones over the tonic, beats) per syllable]). The words are the ones of any ground; the tunes were made up here.
def _verse(club, sung):
    return [
        [('va', [(0, .5)]), ('mo', [(0, .5)]), ('va', [(4, .5)]), ('mo', [(4, .5)]), ('va', [(7, .5)]), ('mo', [(7, .5)]), *club,
         ('va', [(9, .5)]), ('mo', [(9, .5)]), ('va', [(7, .5)]), ('mo', [(5, .5)]), ('a', [(4, .5)]), ('ganar', [(2, .5), (4, 2)]),
         ('que', [(0, .5)]), ('la', [(0, .5)]), ('hinchada', [(4, .5), (4, .5), (7, .5)]), *sung,
         ('no', [(9, .5)]), ('te', [(7, .5)]), ('deja', [(5, .5), (4, .5)]), ('de', [(2, .5)]), ('alentar', [(2, .5), (-1, .5), (0, 2)])],
    ]
def _dale(club):
    return [('y', [(7, .5)]), ('dale', [(7, .5), (4, .5)]), ('y', [(7, .5)]), ('dale', [(7, .5), (4, .5)]), ('y', [(7, .5)]), ('dale', [(9, .5), (7, .5)]), *club, ('dale', [(4, .5), (0, 1.5)])] * 2
def _feel(club):
    return [('soy', [(0, .5)]), *club, ('es', [(7, .5)]), ('un', [(7, .5)]), ('sentimiento', [(9, .5), (9, .5), (7, 1), (5, 1)]), ('no', [(5, .5)]), ('puedo', [(4, .5), (2, .5)]), ('parar', [(-1, .5), (0, 2)])] * 2
CHANTS = {
    'chantRed': [*_verse([('Ñúbel', [(9, 1), (7, 1)])], [('leprosa', [(9, .5), (9, 1), (7, .5)])]), _dale([('lepra', [(5, .5), (5, .5)])]), _feel([('leproso', [(4, .5), (4, .5), (4, 1)])])],
    'chantBlue': [*_verse([('canalla', [(9, .5), (9, .5), (7, 1)])], [('canalla', [(9, .5), (9, 1), (7, .5)])]), _dale([('canalla', [(5, .25), (5, .5), (5, .25)])]), _feel([('canalla', [(4, .5), (4, .5), (4, 1)])])],
}
