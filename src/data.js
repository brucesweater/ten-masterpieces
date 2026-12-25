/* TEN — the ten paintings: catalogue data, depth maps drawn by hand as soft shapes,
   focal points, hotspots and film shots. All coordinates are (u, v) in the image,
   origin top-left, 0..1. */
(function () {
'use strict';
const TEN = window.TEN = window.TEN || {};

/* shape helpers:  E = soft ellipse, P = soft polygon, Gd = linear depth ramp inside a polygon
   v = depth value 0 (far) .. 1 (near), f = feather as a fraction of the image */
const E = (cx, cy, rx, ry, v, f, add) => ({ e: [cx, cy, rx, ry], v, f: f || 0.03, add: !!add });
const P = (pts, v, f) => ({ p: pts, v, f: f || 0.03 });
const Gd = (x0, y0, x1, y1, a, b, pts, f) => ({ g: [x0, y0, x1, y1], v: [a, b], p: pts, f: f || 0.02 });
const ALL = [[0, 0], [1, 0], [1, 1], [0, 1]];

/* ---- shared outlines ---- */
const monaTorso = [[0.02, 1], [0.06, 0.74], [0.16, 0.6], [0.33, 0.5], [0.4, 0.44], [0.56, 0.44], [0.66, 0.5], [0.84, 0.58], [0.95, 0.72], [1, 1]];
const cypress = [[0.193, 0.063], [0.214, 0.27], [0.241, 0.45], [0.286, 0.61], [0.357, 0.745], [0.42, 1], [0.116, 1], [0.125, 0.81], [0.152, 0.565], [0.152, 0.34], [0.179, 0.18]];
const starHills = [[0, 0.70], [0.3, 0.69], [0.45, 0.66], [0.6, 0.64], [0.75, 0.6], [0.88, 0.52], [1, 0.5], [1, 1], [0, 1]];
const screamBody = [[0.443, 0.68], [0.6, 0.68], [0.63, 0.84], [0.62, 1], [0.4, 1], [0.4, 0.8]];
const adamBody = [[0.02, 0.5], [0.08, 0.32], [0.14, 0.33], [0.2, 0.45], [0.36, 0.40], [0.38, 0.47], [0.3, 0.56], [0.3, 0.7], [0.43, 0.96], [0.3, 0.98], [0.1, 0.78], [0.02, 0.72]];
const godBody = [[0.41, 0.47], [0.5, 0.38], [0.58, 0.2], [0.66, 0.2], [0.78, 0.45], [0.98, 0.58], [0.98, 0.66], [0.75, 0.6], [0.62, 0.55], [0.5, 0.47]];
const bigWave = [[0, 0.38], [0.1, 0.3], [0.22, 0.15], [0.36, 0.08], [0.5, 0.13], [0.59, 0.3], [0.55, 0.42], [0.45, 0.38], [0.4, 0.5], [0.45, 0.68], [0.5, 0.75], [0.3, 0.8], [0, 0.75]];
const nearWave = [[0, 0.72], [0.2, 0.62], [0.33, 0.56], [0.45, 0.7], [0.6, 0.86], [1, 0.9], [1, 1], [0, 1]];
const rightSwell = [[0.55, 0.75], [0.85, 0.62], [1, 0.42], [1, 1], [0.5, 1]];
const venusBody = [[0.5, 0.08], [0.58, 0.1], [0.62, 0.3], [0.6, 0.5], [0.55, 0.62], [0.5, 0.86], [0.42, 0.86], [0.45, 0.6], [0.45, 0.35], [0.47, 0.2]];
const zephyrs = [[0.0, 0.05], [0.2, 0.0], [0.42, 0.1], [0.4, 0.3], [0.28, 0.42], [0.12, 0.62], [0.03, 0.72], [0.0, 0.6], [0.07, 0.4]];
const hora = [[0.6, 0.12], [0.72, 0.14], [0.82, 0.12], [0.93, 0.4], [0.97, 0.8], [0.9, 0.92], [0.75, 0.9], [0.7, 0.6], [0.64, 0.3]];
const kissCouple = [[0.4, 0.03], [0.56, 0.01], [0.66, 0.08], [0.68, 0.2], [0.72, 0.4], [0.75, 0.62], [0.72, 0.75], [0.6, 0.8], [0.5, 0.82], [0.32, 0.8], [0.27, 0.6], [0.27, 0.35], [0.29, 0.12]];
const captain = [[0.43, 0.47], [0.52, 0.47], [0.55, 0.7], [0.53, 0.95], [0.41, 0.95], [0.4, 0.7]];
const lieutenant = [[0.56, 0.5], [0.66, 0.5], [0.69, 0.75], [0.66, 0.95], [0.55, 0.95], [0.55, 0.7]];

TEN.ART = [
  {
    id: 'mona', file: '01-mona.jpg', title: 'Mona Lisa', artist: 'Leonardo da Vinci', year: 'c. 1503–1519',
    medium: 'Oil on poplar panel', cm: [53, 77], where: 'Musée du Louvre, Paris',
    blurb: 'Leonardo built this face from dozens of translucent glazes with no hard outline anywhere. He called the effect sfumato, smoke. It is why the smile seems to shift when you look away.',
    accent: '#d2ab63', style: 0, pivot: [0.455, 0.312], micro: 0.22, dissolve: 'rises as smoke',
    depth: [
      Gd(0, 0.2, 0, 0.72, 0.02, 0.2, ALL, 0.02),
      P(monaTorso, 0.55, 0.05), E(0.48, 0.27, 0.2, 0.19, 0.6, 0.04), E(0.48, 0.47, 0.14, 0.1, 0.62, 0.04),
      E(0.475, 0.25, 0.12, 0.125, 0.78, 0.04), E(0.455, 0.265, 0.03, 0.05, 0.08, 0.02, true),
      E(0.5, 0.79, 0.42, 0.14, 0.72, 0.05), E(0.44, 0.81, 0.24, 0.085, 0.9, 0.04)
    ],
    mask: [P(ALL, 1, 0.01), P(monaTorso, 0, 0.03), E(0.48, 0.27, 0.21, 0.2, 0, 0.03)],
    spots: [
      { uv: [0.455, 0.312], name: 'The smile', text: 'No line defines her mouth, only shadow. Look at her eyes and the smile deepens at the edge of your vision.' },
      { uv: [0.43, 0.81], name: 'The hands', text: 'Right hand resting over left, relaxed. Portrait painters copied this pose of quiet composure for centuries.' },
      { uv: [0.8, 0.385], name: 'The bridge', text: 'An imaginary landscape. The horizon on the left sits lower than on the right, and a small stone bridge crosses behind her shoulder.' }
    ],
    shot: { a: [-0.42, 0.06, 1.12, 0.5, 0.45, 0], b: [0.14, 0.0, 0.40, 0.46, 0.29, 0] }, chord: 0
  },
  {
    id: 'starry', file: '02-starry.jpg', title: 'The Starry Night', artist: 'Vincent van Gogh', year: 'June 1889',
    medium: 'Oil on canvas', cm: [92.1, 73.7], where: 'Museum of Modern Art, New York',
    blurb: 'Painted in daylight, from memory, in the asylum at Saint-Rémy-de-Provence. The hills are the view from his east-facing window. The village below them is invented.',
    accent: '#7fa9ee', style: 1, pivot: [0.518, 0.339], micro: 0.5, dissolve: 'unwinds into its own spirals',
    depth: [
      E(0.518, 0.339, 0.2, 0.17, 0.2, 0.06), E(0.696, 0.485, 0.1, 0.1, 0.18, 0.05), E(0.902, 0.18, 0.07, 0.085, 0.3, 0.03),
      E(0.352, 0.535, 0.05, 0.06, 0.24, 0.03), E(0.2375, 0.17, 0.035, 0.045, 0.2, 0.02), E(0.705, 0.226, 0.04, 0.05, 0.2, 0.02), E(0.607, 0.09, 0.04, 0.05, 0.2, 0.02),
      P(starHills, 0.3, 0.025), P([[0.36, 0.8], [0.5, 0.76], [0.7, 0.78], [1, 0.8], [1, 1], [0.36, 1]], 0.48, 0.03),
      P([[0.553, 0.8], [0.567, 0.63], [0.582, 0.8]], 0.62, 0.012), P(cypress, 1.0, 0.022)
    ],
    mask: [P(ALL, 1, 0.01), P(starHills, 0, 0.02), P(cypress, 0, 0.015)],
    spots: [
      { uv: [0.352, 0.535], name: 'The morning star', text: 'The brightest light, just right of the cypress, is Venus. It really was shining before dawn in Provence that spring.' },
      { uv: [0.21, 0.4], name: 'The cypress', text: 'A graveyard tree in Provence. Here it rises like a dark flame and joins the earth to the sky.' },
      { uv: [0.567, 0.72], name: 'The steeple', text: 'The church spire looks more Dutch than Provençal. A memory of home, placed under a French sky.' }
    ],
    shot: { a: [0.5, -0.12, 0.62, 0.52, 0.36, 0.05], b: [-0.34, 0.1, 0.92, 0.5, 0.5, -0.03] }, chord: 1
  },
  {
    id: 'supper', file: '03-supper.jpg', title: 'The Last Supper', artist: 'Leonardo da Vinci', year: 'c. 1495–1498',
    medium: 'Tempera and oil on plaster', cm: [880, 460], where: 'Santa Maria delle Grazie, Milan',
    blurb: 'The second after the words “one of you will betray me.” Leonardo painted on a dry wall instead of wet plaster so he could work slowly. It began to flake within his lifetime.',
    accent: '#d49a72', style: 2, pivot: [0.505, 0.5], micro: 0.2, dissolve: 'flies out along its own perspective',
    depth: [
      P(ALL, 0.35, 0.01),
      Gd(0.03, 0, 0.34, 0, 0.6, 0.03, [[0.03, 0.08], [0.34, 0.25], [0.34, 0.72], [0.03, 0.9]], 0.01),
      Gd(0.66, 0, 0.97, 0, 0.03, 0.6, [[0.66, 0.25], [0.97, 0.08], [0.97, 0.9], [0.66, 0.72]], 0.01),
      Gd(0, 0.25, 0, 0.08, 0.03, 0.55, [[0.03, 0.08], [0.97, 0.08], [0.66, 0.25], [0.34, 0.25]], 0.01),
      Gd(0, 0.72, 0, 1, 0.1, 0.62, [[0.03, 0.9], [0.34, 0.72], [0.66, 0.72], [0.97, 0.9], [1, 1], [0, 1]], 0.01),
      P([[0.34, 0.25], [0.66, 0.25], [0.66, 0.72], [0.34, 0.72]], 0.0, 0.012),
      P([[0, 0], [1, 0], [1, 0.085], [0, 0.085]], 0.8, 0.01),
      P([[0.06, 0.6], [0.1, 0.5], [0.2, 0.47], [0.42, 0.5], [0.47, 0.5], [0.51, 0.46], [0.55, 0.5], [0.62, 0.47], [0.8, 0.47], [0.93, 0.5], [0.96, 0.62], [0.96, 0.74], [0.06, 0.74]], 0.7, 0.025),
      P([[0.07, 0.7], [0.94, 0.7], [0.95, 0.84], [0.06, 0.84]], 0.86, 0.015)
    ],
    mask: [],
    spots: [
      { uv: [0.505, 0.5], name: 'The vanishing point', text: 'Every line of the room meets at Christ’s right temple. Leonardo drove a nail there and stretched strings from it to rule the perspective.' },
      { uv: [0.325, 0.57], name: 'Judas', text: 'He leans back into shadow, clutching a purse, and his elbow knocks over the salt.' },
      { uv: [0.6, 0.5], name: 'Groups of three', text: 'The twelve react in four groups of three, like a wave spreading out from the calm figure at the centre.' }
    ],
    shot: { a: [0.0, 0.0, 0.26, 0.505, 0.52, 0], b: [0.16, 0.03, 1.02, 0.5, 0.5, 0] }, chord: 2
  },
  {
    id: 'scream', file: '04-scream.jpg', title: 'The Scream', artist: 'Edvard Munch', year: '1893',
    medium: 'Oil, tempera and pastel on cardboard', cm: [73.5, 91], where: 'National Museum, Oslo',
    blurb: 'Munch described a sunset walk when the sky turned blood red and he felt a scream pass through nature. The figure is not screaming. It is trying to block the sound out.',
    accent: '#f29446', style: 3, pivot: [0.525, 0.61], micro: 0.35, dissolve: 'melts in waves',
    depth: [
      P([[0.1, 0.42], [0.3, 0.33], [1, 0.28], [1, 0.9], [0.6, 0.7]], 0.2, 0.04),
      Gd(0.05, 0.4, 0.6, 1.0, 0.25, 0.95, [[0, 0.4], [0.12, 0.42], [0.97, 0.86], [0.97, 1], [0, 1]], 0.02),
      Gd(0.05, 0.4, 0.6, 1.0, 0.32, 1.0, [[0, 0.37], [0.12, 0.4], [0.97, 0.82], [0.97, 0.9], [0.1, 0.46], [0, 0.44]], 0.012),
      E(0.04, 0.42, 0.025, 0.09, 0.42, 0.015), E(0.093, 0.45, 0.025, 0.09, 0.45, 0.015),
      P(screamBody, 0.9, 0.025), E(0.525, 0.6, 0.085, 0.1, 1.0, 0.025)
    ],
    mask: [P([[0, 0], [1, 0], [1, 0.3], [0.94, 0.6], [0.6, 0.7], [0.12, 0.4], [0, 0.36]], 1, 0.03), E(0.525, 0.6, 0.1, 0.11, 0, 0.02), P(screamBody, 0, 0.02)],
    spots: [
      { uv: [0.525, 0.59], name: 'The figure', text: 'Hands pressed over the ears, mouth open. A face reduced to almost a skull, with no age and no gender.' },
      { uv: [0.45, 0.12], name: 'The sky', text: 'A faint pencil line in the red reads “can only have been painted by a madman.” In 2021 the museum confirmed the handwriting is Munch’s own.' },
      { uv: [0.066, 0.42], name: 'Two walkers', text: 'His two friends keep walking along the railing. Whatever is happening, only one person on the bridge can hear it.' }
    ],
    shot: { a: [-0.5, 0.05, 1.0, 0.5, 0.5, 0.14], b: [0.26, -0.04, 0.42, 0.525, 0.6, -0.10] }, chord: 3
  },
  {
    id: 'pearl', file: '05-pearl.jpg', title: 'Girl with a Pearl Earring', artist: 'Johannes Vermeer', year: 'c. 1665',
    medium: 'Oil on canvas', cm: [39, 44.5], where: 'Mauritshuis, The Hague',
    blurb: 'This is a tronie, a study of a character, and nobody sat for it as a portrait. No one knows who she was. She turns out of the dark as if you had just said her name.',
    accent: '#8ab8ea', style: 4, pivot: [0.628, 0.536], micro: 0.15, dissolve: 'falls into the pearl',
    depth: [
      P([[0.3, 1], [0.42, 0.78], [0.47, 0.66], [0.56, 0.6], [0.72, 0.58], [0.85, 0.78], [0.9, 1]], 0.5, 0.04),
      P([[0.55, 0.12], [0.72, 0.14], [0.8, 0.3], [0.93, 0.7], [0.9, 0.8], [0.78, 0.8], [0.72, 0.5], [0.66, 0.3]], 0.55, 0.03),
      E(0.54, 0.27, 0.22, 0.15, 0.68, 0.04), E(0.6, 0.61, 0.12, 0.04, 0.6, 0.02),
      E(0.42, 0.42, 0.14, 0.17, 0.8, 0.04), E(0.345, 0.44, 0.03, 0.05, 0.08, 0.02, true),
      E(0.628, 0.536, 0.022, 0.028, 0.95, 0.01)
    ],
    mask: [],
    spots: [
      { uv: [0.628, 0.536], name: 'The pearl', text: 'Two strokes of paint: one bright highlight and one soft reflection of her collar. It has no hook, and it may not be a pearl at all.' },
      { uv: [0.56, 0.26], name: 'The turban', text: 'Natural ultramarine, ground from lapis lazuli. In Vermeer’s day the pigment cost more than gold.' },
      { uv: [0.38, 0.523], name: 'The lips', text: 'A few pale dots make the mouth look wet. Vermeer painted light itself more than the thing it falls on.' }
    ],
    shot: { a: [0.1, 0.0, 0.2, 0.628, 0.536, 0], b: [0.34, 0.03, 0.98, 0.5, 0.5, 0] }, chord: 4
  },
  {
    id: 'adam', file: '06-adam.jpg', title: 'The Creation of Adam', artist: 'Michelangelo', year: 'c. 1508–1512',
    medium: 'Fresco', cm: [570, 280], where: 'Sistine Chapel, Vatican City',
    blurb: 'Painted on wet plaster twenty metres above the chapel floor, by a sculptor who insisted he was no painter. The whole image hangs on the small gap between two fingers.',
    accent: '#e8b999', style: 5, pivot: [0.386, 0.453], micro: 0.2, dissolve: 'bursts from the gap between the fingers',
    depth: [
      P([[0, 0.27], [0.15, 0.3], [0.3, 0.55], [0.5, 1], [0, 1]], 0.3, 0.03),
      E(0.74, 0.47, 0.25, 0.46, 0.5, 0.04), E(0.72, 0.5, 0.2, 0.33, 0.62, 0.04),
      P(adamBody, 0.72, 0.03), P(godBody, 0.78, 0.03),
      P([[0.2, 0.45], [0.36, 0.4], [0.385, 0.45], [0.3, 0.52]], 0.84, 0.015),
      P([[0.4, 0.47], [0.5, 0.38], [0.57, 0.42], [0.5, 0.5]], 0.9, 0.015)
    ],
    mask: [],
    spots: [
      { uv: [0.386, 0.453], name: 'The gap', text: 'The fingers never touch. God’s is taut and reaching. Adam’s hangs limp, waiting for the spark. Click here and see.' },
      { uv: [0.74, 0.3], name: 'The cloak', text: 'In 1990 a physician pointed out that the billowing red cloak and its figures trace the outline of a human brain.' },
      { uv: [0.11, 0.38], name: 'Adam', text: 'His pose mirrors God’s almost exactly, one concave and one convex. Made in his image, as the verse says.' }
    ],
    shot: { a: [-0.5, 0.08, 0.62, 0.2, 0.5, 0], b: [0.2, 0.0, 0.36, 0.39, 0.45, 0] }, chord: 5
  },
  {
    id: 'wave', file: '07-wave.jpg', title: 'The Great Wave off Kanagawa', artist: 'Katsushika Hokusai', year: 'c. 1831',
    medium: 'Woodblock print, ink and colour on paper', cm: [37.9, 25.7], where: 'Impressions in many museums',
    blurb: 'A print, made when Hokusai was about seventy, for the series Thirty-Six Views of Mount Fuji. Thousands were pulled from the blocks and sold for roughly the price of a bowl of noodles.',
    accent: '#86acdc', style: 6, pivot: [0.5, 0.3], micro: 0.25, dissolve: 'breaks like surf',
    depth: [
      P([[0.57, 0.72], [0.634, 0.65], [0.7, 0.72]], 0.18, 0.015),
      P(rightSwell, 0.55, 0.04), E(0.79, 0.66, 0.1, 0.04, 0.5, 0.02),
      P(bigWave, 0.8, 0.035), E(0.5, 0.25, 0.1, 0.12, 0.15, 0.04, true), E(0.1, 0.66, 0.09, 0.05, 0.7, 0.02),
      P(nearWave, 0.95, 0.03), E(0.54, 0.86, 0.2, 0.05, 0.86, 0.02)
    ],
    mask: [P(bigWave, 1, 0.03), P(nearWave, 1, 0.03), P(rightSwell, 0.8, 0.03)],
    spots: [
      { uv: [0.634, 0.665], name: 'Mount Fuji', text: 'The sacred mountain, tiny and still, framed in the hollow of the wave. The wave in front of it even copies its shape.' },
      { uv: [0.53, 0.28], name: 'The claws', text: 'The crest breaks into fingers of foam that reach down toward the boats.' },
      { uv: [0.55, 0.87], name: 'The boats', text: 'Three fast boats rushing fresh fish to market in Edo. The rowers bow their heads into the swell.' },
      { uv: [0.075, 0.17], name: 'The signature', text: 'It reads “from the brush of Hokusai, who changed his name to Iitsu.” He used more than thirty names in his life.' }
    ],
    shot: { a: [0.36, -0.2, 0.9, 0.5, 0.5, 0.06], b: [-0.3, 0.06, 0.5, 0.5, 0.33, -0.04] }, chord: 6
  },
  {
    id: 'venus', file: '08-venus.jpg', title: 'The Birth of Venus', artist: 'Sandro Botticelli', year: 'c. 1484–1486',
    medium: 'Tempera on canvas', cm: [278.9, 172.5], where: 'Gallerie degli Uffizi, Florence',
    blurb: 'Venus comes ashore full grown, standing on a scallop shell. Botticelli painted her on canvas at a time when Florentine painters still worked on wooden panels.',
    accent: '#a3d6c5', style: 7, pivot: [0.52, 0.3], micro: 0.15, dissolve: 'blows away on the west wind',
    depth: [
      Gd(0, 0.42, 0, 1, 0.05, 0.3, [[0, 0.42], [1, 0.42], [1, 1], [0, 1]], 0.02),
      P([[0.62, 0], [1, 0], [1, 1], [0.72, 1], [0.7, 0.6], [0.66, 0.4]], 0.35, 0.04),
      P(zephyrs, 0.7, 0.035), P(hora, 0.75, 0.035), E(0.455, 0.76, 0.215, 0.145, 0.6, 0.03), P(venusBody, 0.92, 0.03)
    ],
    mask: [P(zephyrs, 0.8, 0.03), E(0.585, 0.3, 0.06, 0.25, 1, 0.03), P([[0.6, 0.12], [0.72, 0.14], [0.74, 0.5], [0.68, 0.62], [0.62, 0.3]], 1, 0.03), E(0.83, 0.6, 0.1, 0.3, 0.7, 0.04)],
    spots: [
      { uv: [0.33, 0.14], name: 'The west wind', text: 'Zephyr, cheeks puffed, carries a companion in his arms and blows Venus to shore in a rain of roses.' },
      { uv: [0.535, 0.13], name: 'Venus', text: 'Her neck is too long and her left shoulder slopes impossibly. Botticelli chose grace over anatomy, and she seems to weigh nothing.' },
      { uv: [0.78, 0.2], name: 'The Hora', text: 'One of the Hours, the goddess of spring, hurries forward with a flowered cloak to cover her.' }
    ],
    shot: { a: [-0.42, 0.04, 0.6, 0.3, 0.3, 0], b: [0.36, 0.0, 0.72, 0.62, 0.45, 0] }, chord: 7
  },
  {
    id: 'kiss', file: '09-kiss.jpg', title: 'The Kiss', artist: 'Gustav Klimt', year: '1907–1908',
    medium: 'Oil and gold leaf on canvas', cm: [180, 180], where: 'Belvedere, Vienna',
    blurb: 'The height of Klimt’s Golden Period, sparked by the Byzantine mosaics he saw in Ravenna. The Belvedere bought the painting before he had finished it.',
    accent: '#ecc449', style: 8, pivot: [0.56, 0.13], micro: 0.4, dissolve: 'falls as gold dust',
    depth: [
      P([[0, 0.76], [0.25, 0.7], [0.5, 0.78], [0.75, 0.72], [0.8, 1], [0, 1]], 0.4, 0.03),
      P(kissCouple, 0.72, 0.04), E(0.77, 0.69, 0.04, 0.05, 0.6, 0.02), E(0.55, 0.11, 0.12, 0.1, 0.9, 0.04)
    ],
    mask: [],
    spots: [
      { uv: [0.56, 0.13], name: 'The faces', text: 'Almost the only flesh in the picture. Everything else is pattern, and the gold is real leaf laid over the paint.' },
      { uv: [0.38, 0.42], name: 'Two patterns', text: 'His robe is hard black and white rectangles. Hers is soft circles and flowers. Where they meet, the patterns begin to mix.' },
      { uv: [0.78, 0.71], name: 'The edge', text: 'Her feet curl over the end of the meadow. The flowers stop there, and the couple kneel at the very edge of it.' }
    ],
    shot: { a: [0.24, 0.3, 0.42, 0.55, 0.14, 0.08], b: [-0.32, -0.08, 1.0, 0.5, 0.5, 0] }, chord: 8
  },
  {
    id: 'watch', file: '10-watch.jpg', title: 'The Night Watch', artist: 'Rembrandt van Rijn', year: '1642',
    medium: 'Oil on canvas', cm: [453.5, 379.5], where: 'Rijksmuseum, Amsterdam', crop: [0.022, 0.025, 0.956, 0.95],
    blurb: 'A group portrait of a civic militia, staged like theatre. The scene is set in daylight. Layers of varnish darkened over the years and gave the painting its nickname.',
    accent: '#dfaa48', style: 9, pivot: [0.53, 0.63], micro: 0.2, dissolve: 'lifts off, brightest first',
    depth: [
      P(ALL, 0.1, 0.01), Gd(0, 0.8, 0, 1, 0.3, 0.7, [[0, 0.82], [1, 0.82], [1, 1], [0, 1]], 0.02),
      P([[0, 0.42], [0.2, 0.36], [0.45, 0.36], [0.7, 0.4], [1, 0.38], [1, 0.9], [0, 0.9]], 0.4, 0.05),
      E(0.318, 0.65, 0.055, 0.13, 0.55, 0.03), E(0.2, 0.65, 0.07, 0.2, 0.62, 0.03), E(0.93, 0.7, 0.07, 0.2, 0.65, 0.03),
      P(captain, 0.95, 0.03), P(lieutenant, 1.0, 0.03)
    ],
    mask: [],
    spots: [
      { uv: [0.57, 0.66], name: 'The shadow of a hand', text: 'Captain Banninck Cocq gives the order to march. The shadow of his hand falls across his lieutenant’s golden coat.' },
      { uv: [0.318, 0.62], name: 'The girl', text: 'A girl in gold carries a dead chicken at her belt. Its claws were the emblem of the company, the Kloveniers.' },
      { uv: [0.05, 0.5], name: 'The missing edge', text: 'In 1715 the canvas was cut down on all four sides to fit a wall in the town hall. Two men on the left were lost.' }
    ],
    shot: { a: [0.55, 0.02, 0.9, 0.5, 0.55, 0], b: [-0.14, 0.0, 0.48, 0.52, 0.62, 0] }, chord: 9
  }
];

/* map raw image uv -> uv inside the crop (only The Night Watch is cropped, to lose its frame edge) */
/* film relief (portraits stay gentler) and the figure each painting assembles out of */
const RF = { mona: 1.0, pearl: 1.0, venus: 1.35, adam: 1.35 };
const MID = { supper: 0.3 };
TEN.ART.forEach((a, i) => {
  a.index = i;
  a.rf = RF[a.id] || 1.7; a.midShape = i % 4; a.midAmt = MID[a.id] || 1;
  const c = a.crop || [0, 0, 1, 1];
  const m = (u, v) => [(u - c[0]) / c[2], (v - c[1]) / c[3]];
  const mp = pts => pts.map(p => m(p[0], p[1]));
  const ms = s => {
    const o = Object.assign({}, s);
    if (s.e) { const q = m(s.e[0], s.e[1]); o.e = [q[0], q[1], s.e[2] / c[2], s.e[3] / c[3]]; }
    if (s.p) o.p = mp(s.p);
    if (s.g) { const q0 = m(s.g[0], s.g[1]), q1 = m(s.g[2], s.g[3]); o.g = [q0[0], q0[1], q1[0], q1[1]]; }
    return o;
  };
  a.depth = a.depth.map(ms); a.mask = a.mask.map(ms);
  a.pivot = m(a.pivot[0], a.pivot[1]);
  a.spots.forEach(s => { s.uv = m(s.uv[0], s.uv[1]); });
  ['a', 'b'].forEach(k => { const q = m(a.shot[k][3], a.shot[k][4]); a.shot[k][3] = q[0]; a.shot[k][4] = q[1]; });
});
})();
