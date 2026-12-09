/**
 * San Francisco pocket map — source data.
 *
 * Every dataset carries an `accuracy` flag:
 *   'surveyed'      positions taken from published WGS 84 coordinates
 *                   (good to roughly ±50 m at this scale).
 *   'illustrative'  hand-simplified or procedurally generated shapes that
 *                   evoke the city's form. Not for navigation.
 *
 * Coordinates are [longitude, latitude] in decimal degrees.
 */

export const EXTENT = {
  // Chosen so the 3 × 2 panel sheet maps to a true 1.5 : 1 ground rectangle.
  lonMin: -122.565,
  lonMax: -122.301,
  latC: 37.77,
};

export const SHEET = {
  widthCm: 54, // physical size of the unfolded sheet
  heightCm: 36,
};

/* ------------------------------------------------------------------ */
/* Illustrative geometry                                               */
/* ------------------------------------------------------------------ */

export const COAST = {
  accuracy: 'illustrative',
  note: 'Shorelines hand-simplified from general reference; piers and fill omitted.',
  land: [
    // San Francisco peninsula (continues south past the sheet edge)
    [
      [-122.502, 37.69], [-122.503, 37.708], [-122.505, 37.72], [-122.5072, 37.735],
      [-122.5093, 37.75], [-122.5108, 37.764], [-122.5113, 37.772], [-122.5118, 37.776],
      [-122.5135, 37.778], [-122.5145, 37.78], [-122.512, 37.7815], [-122.5085, 37.786],
      [-122.505, 37.788], [-122.499, 37.788], [-122.4935, 37.7877], [-122.488, 37.7885],
      [-122.484, 37.7925], [-122.4825, 37.798], [-122.48, 37.803], [-122.478, 37.808],
      [-122.477, 37.8105], [-122.4735, 37.8095], [-122.47, 37.807], [-122.463, 37.8058],
      [-122.455, 37.8055], [-122.448, 37.806], [-122.443, 37.8072], [-122.437, 37.807],
      [-122.433, 37.8085], [-122.4295, 37.809], [-122.4265, 37.8083], [-122.4235, 37.8077],
      [-122.42, 37.8085], [-122.416, 37.8095], [-122.412, 37.81], [-122.4085, 37.8095],
      [-122.4055, 37.8075], [-122.402, 37.8055], [-122.399, 37.802], [-122.396, 37.799],
      [-122.3935, 37.796], [-122.391, 37.793], [-122.388, 37.7895], [-122.387, 37.785],
      [-122.3875, 37.78], [-122.3885, 37.777], [-122.386, 37.774], [-122.385, 37.768],
      [-122.386, 37.762], [-122.384, 37.757], [-122.381, 37.754], [-122.377, 37.749],
      [-122.374, 37.744], [-122.376, 37.7395], [-122.372, 37.736], [-122.364, 37.733],
      [-122.357, 37.729], [-122.356, 37.7255], [-122.364, 37.7225], [-122.374, 37.72],
      [-122.38, 37.717], [-122.377, 37.712], [-122.372, 37.7085], [-122.38, 37.706],
      [-122.388, 37.705], [-122.392, 37.702], [-122.393, 37.69],
    ],
    // Marin Headlands
    [
      [-122.58, 37.85], [-122.58, 37.824], [-122.552, 37.818], [-122.537, 37.816],
      [-122.529, 37.8155], [-122.52, 37.8195], [-122.51, 37.822], [-122.499, 37.825],
      [-122.488, 37.8265], [-122.48, 37.826], [-122.478, 37.83], [-122.477, 37.8345],
      [-122.48, 37.838], [-122.479, 37.85],
    ],
    // East Bay shore (Oakland / Alameda)
    [
      [-122.29, 37.85], [-122.305, 37.85], [-122.303, 37.835], [-122.315, 37.826],
      [-122.322, 37.815], [-122.318, 37.805], [-122.322, 37.798], [-122.33, 37.793],
      [-122.328, 37.786], [-122.318, 37.782], [-122.322, 37.778], [-122.315, 37.772],
      [-122.29, 37.768],
    ],
    // Treasure Island
    [
      [-122.3765, 37.8295], [-122.367, 37.8312], [-122.364, 37.8285], [-122.3655, 37.8175],
      [-122.372, 37.816], [-122.377, 37.8185],
    ],
    // Yerba Buena Island
    [
      [-122.37, 37.811], [-122.366, 37.8145], [-122.36, 37.814], [-122.3575, 37.81],
      [-122.361, 37.8075], [-122.367, 37.808],
    ],
    // Alcatraz
    [
      [-122.4258, 37.8282], [-122.4232, 37.8283], [-122.4205, 37.8262],
      [-122.4212, 37.8252], [-122.4238, 37.8255],
    ],
  ],
};

export const LAKES = {
  accuracy: 'illustrative',
  items: [
    [
      [-122.499, 37.733], [-122.492, 37.734], [-122.487, 37.73], [-122.488, 37.724],
      [-122.486, 37.72], [-122.493, 37.717], [-122.499, 37.721], [-122.5, 37.727],
    ],
    // Stow Lake
    [
      [-122.4788, 37.7701], [-122.4762, 37.7712], [-122.4735, 37.7703],
      [-122.4742, 37.7688], [-122.477, 37.7684],
    ],
  ],
};

export const PARKS = {
  accuracy: 'illustrative',
  items: [
    // Golden Gate Park + Panhandle
    [
      [-122.511, 37.7645], [-122.4545, 37.7655], [-122.4545, 37.7718], [-122.443, 37.7718],
      [-122.443, 37.774], [-122.4545, 37.774], [-122.511, 37.774],
    ],
    // Presidio
    [
      [-122.484, 37.788], [-122.447, 37.788], [-122.447, 37.799], [-122.45, 37.805],
      [-122.476, 37.809], [-122.4815, 37.799],
    ],
    // Lincoln Park
    [[-122.505, 37.7805], [-122.493, 37.7805], [-122.493, 37.787], [-122.504, 37.7875]],
    // McLaren Park
    [[-122.426, 37.713], [-122.406, 37.713], [-122.405, 37.723], [-122.42, 37.724]],
    // Stern Grove
    [[-122.487, 37.735], [-122.476, 37.734], [-122.476, 37.737], [-122.487, 37.738]],
    // Glen Canyon
    [[-122.444, 37.736], [-122.439, 37.736], [-122.438, 37.743], [-122.443, 37.743]],
    // Twin Peaks open space
    [[-122.4505, 37.7515], [-122.4445, 37.7515], [-122.4445, 37.7575], [-122.4505, 37.7575]],
    // Dolores Park
    [[-122.4285, 37.7582], [-122.4255, 37.7582], [-122.4255, 37.7613], [-122.4285, 37.7613]],
    // Buena Vista Park
    [[-122.444, 37.768], [-122.438, 37.768], [-122.438, 37.771], [-122.444, 37.771]],
    // Bernal Heights Park
    [[-122.4175, 37.7415], [-122.411, 37.7415], [-122.411, 37.745], [-122.4175, 37.745]],
  ],
};

/** Hill summits seed the procedural terrain. Heights in metres (approximate). */
export const HILLS = {
  accuracy: 'illustrative',
  note: 'Terrain is a smooth surface fitted to approximate summit heights, plus noise.',
  items: [
    // Central ridge: Mount Davidson – Twin Peaks – Mount Sutro
    { line: [[-122.4537, 37.7385], [-122.4477, 37.7544]], h: 270, r: 0.55 },
    { line: [[-122.4477, 37.7544], [-122.458, 37.759]], h: 262, r: 0.5 },
    { at: [-122.4537, 37.7385], h: 282, r: 0.45 },  // Mount Davidson
    { at: [-122.4477, 37.7544], h: 282, r: 0.35 },  // Twin Peaks
    { line: [[-122.441, 37.744], [-122.434, 37.735]], h: 190, r: 0.45 }, // Diamond Heights
    { line: [[-122.4455, 37.7585], [-122.4385, 37.767]], h: 165, r: 0.35 }, // Corona / Buena Vista
    { at: [-122.4145, 37.7432], h: 133, r: 0.42 },  // Bernal Heights
    { line: [[-122.405, 37.757], [-122.396, 37.761]], h: 90, r: 0.45 }, // Potrero Hill
    { line: [[-122.447, 37.7895], [-122.418, 37.7935]], h: 110, r: 0.55 }, // Pacific Heights ridge
    { line: [[-122.4155, 37.7915], [-122.418, 37.8015]], h: 105, r: 0.38 }, // Nob – Russian Hill
    { at: [-122.4058, 37.8024], h: 84, r: 0.3 },    // Telegraph Hill
    { at: [-122.452, 37.779], h: 100, r: 0.45 },    // Lone Mountain
    { line: [[-122.43, 37.722], [-122.41, 37.716]], h: 150, r: 0.6 }, // McLaren ridge
    { at: [-122.388, 37.716], h: 125, r: 0.4 },     // Bayview Hill
    { line: [[-122.47, 37.765], [-122.5, 37.74]], h: 70, r: 1.6 }, // Sunset dunes
    { line: [[-122.49, 37.785], [-122.455, 37.785]], h: 75, r: 0.9 }, // Richmond / Presidio heights
    { line: [[-122.47, 37.7], [-122.4, 37.692]], h: 300, r: 0.9 }, // San Bruno Mountain (off-sheet)
    { line: [[-122.548, 37.832], [-122.48, 37.842]], h: 280, r: 0.75 }, // Marin Headlands ridge
    { line: [[-122.53, 37.825], [-122.505, 37.85]], h: 230, r: 0.5 },
    { at: [-122.3635, 37.811], h: 100, r: 0.25 },   // Yerba Buena Island
    { at: [-122.423, 37.8267], h: 40, r: 0.12 },    // Alcatraz
  ],
};

/** Simplified street grids by district — texture only. */
export const STREET_GRIDS = {
  accuracy: 'illustrative',
  items: [
    { // Richmond + Sunset (cardinal grid)
      clip: [[-122.515, 37.735], [-122.447, 37.735], [-122.447, 37.7875], [-122.515, 37.7875]],
      angle: 0, dx: 0.21, dy: 0.1,
    },
    { // Western Addition, Pacific Heights, North Beach
      clip: [[-122.447, 37.7735], [-122.43, 37.7735], [-122.3937, 37.7955], [-122.4, 37.811], [-122.447, 37.811]],
      angle: 0, dx: 0.12, dy: 0.12,
    },
    { // SoMa (aligned with Market Street)
      clip: [[-122.4337, 37.7655], [-122.3937, 37.7955], [-122.385, 37.775], [-122.4, 37.765]],
      angle: 45.5, dx: 0.14, dy: 0.24,
    },
    { // Mission, Noe, Bernal, Potrero
      clip: [[-122.44, 37.736], [-122.39, 37.736], [-122.39, 37.7665], [-122.4337, 37.7655], [-122.44, 37.758]],
      angle: 0, dx: 0.11, dy: 0.13,
    },
    { // Excelsior / Bayview
      clip: [[-122.445, 37.708], [-122.39, 37.708], [-122.385, 37.732], [-122.43, 37.733]],
      angle: 0, dx: 0.12, dy: 0.12,
    },
  ],
  market: [[-122.3937, 37.7955], [-122.4337, 37.7655], [-122.4405, 37.7615], [-122.4445, 37.7525]],
};

export const BRIDGES = {
  accuracy: 'illustrative',
  items: [
    { name: 'Golden Gate Bridge', line: [[-122.4772, 37.8098], [-122.4788, 37.8268]] },
    { name: 'Bay Bridge', line: [[-122.388, 37.7885], [-122.3665, 37.811], [-122.3595, 37.8128], [-122.33, 37.8215], [-122.306, 37.8245]] },
  ],
};

/* ------------------------------------------------------------------ */
/* Surveyed points                                                     */
/* ------------------------------------------------------------------ */

export const LANDMARKS = {
  accuracy: 'surveyed',
  note: 'WGS 84 coordinates from public reference; label offsets are editorial.',
  items: [
    { id: 'ferry', name: 'Ferry Building', kind: 'Landmark', at: [-122.3937, 37.7955], label: 'r',
      text: 'The 1898 terminal at the foot of Market Street. The walk starts under the clock tower.' },
    { id: 'coit', name: 'Coit Tower', kind: 'Viewpoint', at: [-122.4058, 37.8024], label: 'l',
      text: 'A fluted concrete column on Telegraph Hill, 1933. The Filbert Steps climb to it through gardens.' },
    { id: 'alcatraz', name: 'Alcatraz', kind: 'Island', at: [-122.423, 37.8267], label: 'r', ring: true,
      text: 'Former federal prison two kilometres offshore. Ferries leave from Pier 33.' },
    { id: 'ggb', name: 'Golden Gate Bridge', kind: 'Bridge', at: [-122.4783, 37.8199], label: 'r',
      text: 'Opened in 1937, 2.7 km end to end. Pedestrians use the east walkway.' },
    { id: 'palace', name: 'Palace of Fine Arts', kind: 'Landmark', at: [-122.4484, 37.8029], label: 'b',
      text: 'Rotunda built for the 1915 exposition and recast in concrete in the 1960s.' },
    { id: 'landsend', name: 'Lands End', kind: 'Trail', at: [-122.505, 37.7876], label: 'r',
      text: 'Cliff-top trail above the strait. At low tide, shipwreck remains show below the path.' },
    { id: 'ggpark', name: 'Golden Gate Park', kind: 'Park', at: [-122.4862, 37.7694], label: 't',
      text: 'Five kilometres from Stanyan Street to the sea, longer than Central Park. Bison graze near the west end.' },
    { id: 'oceanbeach', name: 'Ocean Beach', kind: 'Beach', at: [-122.5107, 37.7594], label: 'l',
      text: 'Five kilometres of open Pacific shore. Cold water and strong rip currents: not for swimming.' },
    { id: 'twinpeaks', name: 'Twin Peaks', kind: 'Summit', at: [-122.4477, 37.7544], label: 'b',
      text: 'Two summits at about 280 m. The steepest climb on the walk, and the widest view of the city.' },
    { id: 'dolores', name: 'Dolores Park', kind: 'Park', at: [-122.4269, 37.7596], label: 'r',
      text: 'A sloping lawn above the Mission with a skyline view. Crowded on sunny afternoons.' },
    { id: 'painted', name: 'Painted Ladies', kind: 'Landmark', at: [-122.4329, 37.7762], label: 'r',
      text: 'A row of Victorian houses on Steiner Street, facing Alamo Square.' },
    { id: 'sutro', name: 'Sutro Tower', kind: 'Landmark', at: [-122.4528, 37.7552], label: 'l',
      text: 'A 298 m broadcast mast on Mount Sutro, visible from most of the city.' },
    { id: 'merced', name: 'Lake Merced', kind: 'Lake', at: [-122.493, 37.727], label: 'r', ring: true,
      text: 'Freshwater lake in the south-west corner, circled by a 7 km path.' },
  ],
};

/* ------------------------------------------------------------------ */
/* Walking route                                                       */
/* ------------------------------------------------------------------ */

export const ROUTE = {
  accuracy: 'illustrative',
  note: 'Stops are surveyed points; the line between them is a simplified sketch of streets and paths.',
  name: 'Bay to Breakers, the long way',
  stops: ['ferry', 'dolores', 'twinpeaks', 'ggpark', 'oceanbeach'],
  line: [
    [-122.3937, 37.7955], [-122.4045, 37.7875], [-122.415, 37.7778], [-122.4232, 37.7718],
    [-122.4268, 37.7690], [-122.4266, 37.7640], [-122.4269, 37.7596], [-122.4310, 37.7588],
    [-122.4352, 37.7586], [-122.4392, 37.7578], [-122.4425, 37.7560], [-122.4452, 37.7548],
    [-122.4477, 37.7544], [-122.4492, 37.7572], [-122.4508, 37.7602], [-122.4522, 37.7632],
    [-122.4538, 37.7662], [-122.4585, 37.7695], [-122.4655, 37.7704], [-122.4712, 37.7712],
    [-122.4790, 37.7716], [-122.4862, 37.7694], [-122.4935, 37.7696], [-122.5005, 37.7698],
    [-122.5065, 37.7697], [-122.5098, 37.7660], [-122.5107, 37.7594],
  ],
};

export const SUN = {
  accuracy: 'surveyed',
  note: 'Approximate times for mid-month, local clock time.',
  rows: [
    ['Jan', '7:24', '17:14'], ['Mar', '7:15', '19:14'], ['May', '6:00', '20:12'],
    ['Jun', '5:48', '20:34'], ['Sep', '6:52', '19:16'], ['Dec', '7:17', '16:54'],
  ],
};

export const byId = Object.fromEntries(LANDMARKS.items.map((l) => [l.id, l]));
