import type { ObservationCategory, ProtectedAreaZone, Route } from '../types';

// --- BAJA CALIFORNIA SUR NATURAL PROTECTED AREAS (CONANP ANPs) ---
export const BAJA_PROTECTED_AREAS: ProtectedAreaZone[] = [
  {
    id: 'anp-espiritu-santo',
    nameEn: 'Isla Espíritu Santo National Park',
    nameEs: 'Parque Nacional Archipiélago de Espíritu Santo',
    designation: 'CONANP National Park (UNESCO)',
    category: 'marine',
    lat: 24.475,
    lon: -110.355,
    radiusMeters: 9500,
    maxSpeedKnots: 6,
    rulesEn:
      'CONANP bracelet required. No-take zones around Los Islotes sea lion colony (30m buffer). Anchor only in sandy bays; follow NOM-131 for whales & dolphins.',
    rulesEs:
      'Requiere brazalete CONANP. Zona de no pesca y reserva en Los Islotes (30 m de distancia a lobos marinos). Fondear solo en arena; cumplir NOM-131.',
  },
  {
    id: 'anp-balandra',
    nameEn: 'Balandra Flora & Fauna Protection Area',
    nameEs: 'Área de Protección de Flora y Fauna Balandra',
    designation: 'CONANP APFF',
    category: 'coastal',
    lat: 24.3215,
    lon: -110.325,
    radiusMeters: 2600,
    maxSpeedKnots: 4,
    rulesEn:
      'Protected mangrove & coastal dune wetland. No motorized craft inside inner lagoon. Stay on marked desert trails; do not disturb mangroves or nesting shorebirds.',
    rulesEs:
      'Manglar y dunas costeras protegidas. Prohibidas embarcaciones motorizadas en la laguna interior. Permanecer en senderos marcados.',
  },
  {
    id: 'anp-cabo-pulmo',
    nameEn: 'Cabo Pulmo National Park',
    nameEs: 'Parque Nacional Cabo Pulmo',
    designation: 'CONANP Marine National Park',
    category: 'marine',
    lat: 23.438,
    lon: -109.423,
    radiusMeters: 4800,
    maxSpeedKnots: 5,
    rulesEn:
      'Strict no-take coral reef sanctuary (oldest living reef in the Sea of Cortez). No anchoring on coral; certified local guide required for reef entry.',
    rulesEs:
      'Santuario marino de no pesca (arrecife coralino). Prohibido fondear sobre coral; acceso con guía autorizado.',
  },
  {
    id: 'anp-bahia-loreto',
    nameEn: 'Bahía de Loreto National Park',
    nameEs: 'Parque Nacional Bahía de Loreto',
    designation: 'CONANP Marine National Park',
    category: 'marine',
    lat: 25.92,
    lon: -111.18,
    radiusMeters: 16000,
    maxSpeedKnots: 8,
    rulesEn:
      'Blue & Fin Whale wintering corridor (Jan–Apr). Maintain ≥100m from Blue Whales, ≥60m from other whales (NOM-131). No litter or wildlife feeding.',
    rulesEs:
      'Corredor de Ballena Azul y de Aleta (ene–abr). Mantener ≥100 m de ballena azul y ≥60 m de otras ballenas (NOM-131).',
  },
  {
    id: 'anp-bahia-magdalena',
    nameEn: 'Bahía Magdalena Gray Whale Sanctuary',
    nameEs: 'Complejo Lagunar Bahía Magdalena',
    designation: 'Gray Whale Observation Zone (NOM-131)',
    category: 'marine',
    lat: 24.64,
    lon: -112.08,
    radiusMeters: 14000,
    maxSpeedKnots: 5,
    rulesEn:
      'Gray whale calving lagoons (Jan–Mar). Max 4 boats per whale/pod, max 30 min observation, approach slowly from behind/side at <4 kn; neutral gear if whales approach.',
    rulesEs:
      'Laguna de crianza de ballena gris (ene–mar). Máx. 4 embarcaciones por ballena, 30 min máx., acercamiento lateral a <4 kn.',
  },
  {
    id: 'anp-sierra-laguna',
    nameEn: 'Sierra de la Laguna Biosphere Reserve',
    nameEs: 'Reserva de la Biosfera Sierra de la Laguna',
    designation: 'CONANP Biosphere Reserve',
    category: 'terrestrial',
    lat: 23.56,
    lon: -109.95,
    radiusMeters: 14000,
    rulesEn:
      'High-endemism oak-pine & subtropical canyon ecosystem. Register at CONANP trailhead, pack out all waste, stay on established tracks, no plant collection.',
    rulesEs:
      'Ecosistema endémico de selva baja y bosque de pino-encino. Registrarse en caseta CONANP, no recolectar flora/fauna.',
  },
];

// --- PRESET BAJA CALIFORNIA SUR ROUTES (MARINE & LAND) ---
export const BAJA_PRESET_ROUTES: Route[] = [
  {
    id: 'bcs-marine-espiritu-santo',
    name: 'La Paz → Isla Espíritu Santo & Los Islotes',
    mode: 'marine',
    description: 'Sea of Cortez marine wildlife & reef survey corridor.',
    waypoints: [
      { id: 'wp-lapaz-marina', name: 'La Paz Channel / Marina', lat: 24.162, lon: -110.318 },
      { id: 'wp-san-lorenzo', name: 'San Lorenzo Channel', lat: 24.382, lon: -110.312 },
      { id: 'wp-ensenada-grande', name: 'Ensenada Grande Anchorage', lat: 24.542, lon: -110.362 },
      { id: 'wp-los-islotes', name: 'Los Islotes Sea Lion Colony', lat: 24.597, lon: -110.402 },
    ],
  },
  {
    id: 'bcs-marine-cabo-pulmo',
    name: 'Cabo Pulmo Reef & Coastal Transect',
    mode: 'marine',
    description: 'East Cape coral reef & pelagic fauna survey.',
    waypoints: [
      { id: 'wp-cp-launch', name: 'Cabo Pulmo Beach Launch', lat: 23.441, lon: -109.427 },
      { id: 'wp-cp-el-bajo', name: 'El Bajo Reef', lat: 23.452, lon: -109.413 },
      { id: 'wp-cp-los-frailes', name: 'Bahía Los Frailes', lat: 23.379, lon: -109.419 },
    ],
  },
  {
    id: 'bcs-marine-magdalena',
    name: 'Bahía Magdalena Gray Whale Corridor',
    mode: 'marine',
    description: 'Pacific lagoon whale & mangrove bird observation route.',
    waypoints: [
      { id: 'wp-mag-lopez', name: 'Puerto San Carlos Pier', lat: 24.789, lon: -112.109 },
      { id: 'wp-mag-channel', name: 'Canal de la Entrada', lat: 24.642, lon: -112.118 },
      { id: 'wp-mag-mangrove', name: 'Estero San Buto Mangroves', lat: 24.715, lon: -112.055 },
    ],
  },
  {
    id: 'bcs-marine-loreto',
    name: 'Bahía de Loreto Islands Loop',
    mode: 'marine',
    description: 'Isla Coronado & Isla Carmen blue whale and seabird tour.',
    waypoints: [
      { id: 'wp-lor-marina', name: 'Loreto Malecón Launch', lat: 26.013, lon: -111.341 },
      { id: 'wp-lor-coronado', name: 'Isla Coronado Cove', lat: 26.113, lon: -111.281 },
      { id: 'wp-lor-carmen', name: 'Isla del Carmen North', lat: 26.038, lon: -111.168 },
    ],
  },
  {
    id: 'bcs-land-balandra-tecolote',
    name: 'La Paz → Balandra & Tecolote Coastal Flora Drive',
    mode: 'land',
    description: 'Coastal highway & dune/mangrove flora and shorebird survey.',
    waypoints: [
      { id: 'wp-land-lapaz', name: 'La Paz Malecón Start', lat: 24.161, lon: -110.315 },
      { id: 'wp-land-pichilingue', name: 'Pichilingue Lookout', lat: 24.272, lon: -110.326 },
      { id: 'wp-land-balandra', name: 'Balandra Trailhead', lat: 24.321, lon: -110.324 },
      { id: 'wp-land-tecolote', name: 'Playa El Tecolote Dunes', lat: 24.339, lon: -110.312 },
    ],
  },
  {
    id: 'bcs-land-sierra-laguna',
    name: 'Todos Santos → Sierra de la Laguna Desert-to-Canyon',
    mode: 'land',
    description: '4x4 touring route across Cardón desert to subtropical foothills.',
    waypoints: [
      { id: 'wp-land-ts', name: 'Todos Santos Plaza', lat: 23.447, lon: -110.223 },
      { id: 'wp-land-lobos', name: 'Punta Lobos Coastal Bluff', lat: 23.421, lon: -110.233 },
      { id: 'wp-land-burrera', name: 'La Burrera CONANP Station', lat: 23.511, lon: -110.045 },
    ],
  },
  {
    id: 'bcs-land-east-cape',
    name: 'Los Barriles → Cabo Pulmo Desert Arroyo Track',
    mode: 'land',
    description: 'Scenic East Cape dirt road for endemic cacti, reptiles & raptors.',
    waypoints: [
      { id: 'wp-land-barriles', name: 'Los Barriles Arroyo', lat: 23.679, lon: -109.698 },
      { id: 'wp-land-la-ribera', name: 'La Ribera Coastal Oasis', lat: 23.597, lon: -109.546 },
      { id: 'wp-land-pulmo-village', name: 'Cabo Pulmo Village', lat: 23.443, lon: -109.429 },
    ],
  },
];

// --- EXPANDED BAJA CALIFORNIA SUR FLORA & FAUNA TAXONOMY ---

export interface CategoryMeta {
  id: ObservationCategory;
  labelEn: string;
  labelEs: string;
  color: string;
  badgeBg: string;
  icon: string;
  isFlora: boolean;
}

export const OBSERVATION_CATEGORIES: CategoryMeta[] = [
  {
    id: 'marine_fauna',
    labelEn: 'Marine Fauna',
    labelEs: 'Fauna Marina',
    color: '#22d3ee',
    badgeBg: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
    icon: 'fa-water',
    isFlora: false,
  },
  {
    id: 'terrestrial_fauna',
    labelEn: 'Terrestrial Fauna',
    labelEs: 'Fauna Terrestre',
    color: '#f59e0b',
    badgeBg: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    icon: 'fa-paw',
    isFlora: false,
  },
  {
    id: 'coastal_flora',
    labelEn: 'Coastal & Marine Flora',
    labelEs: 'Flora Costera y Marina',
    color: '#2dd4bf',
    badgeBg: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
    icon: 'fa-seedling',
    isFlora: true,
  },
  {
    id: 'terrestrial_flora',
    labelEn: 'Desert & Terrestrial Flora',
    labelEs: 'Flora Desértica y Terrestre',
    color: '#10b981',
    badgeBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    icon: 'fa-leaf',
    isFlora: true,
  },
];

export const TAXON_GROUPS_BY_CATEGORY: Record<ObservationCategory, string[]> = {
  marine_fauna: [
    'Whale',
    'Dolphin / Porpoise',
    'Sea Turtle',
    'Shark / Whale Shark',
    'Ray / Manta / Mobula',
    'Pinniped (Sea Lion / Seal)',
    'Seabird',
    'Schooling / Reef Fish',
    'Invertebrate / Coral',
    'Other',
  ],
  terrestrial_fauna: [
    'Mammal (Bighorn / Coyote / Fox / Hare)',
    'Raptor / Desert Bird',
    'Shorebird / Waterbird',
    'Reptile (Iguana / Lizard / Snake)',
    'Amphibian',
    'Insect / Pollinator',
    'Other',
  ],
  coastal_flora: [
    'Mangrove (Red / Black / White)',
    'Seagrass Bed',
    'Macroalgae / Sargassum',
    'Coastal Halophyte / Salt Marsh',
    'Coastal Dune Vegetation',
    'Other',
  ],
  terrestrial_flora: [
    'Columnar Cactus (Cardón / Pitaya)',
    'Succulent / Agave / Yucca',
    'Desert Tree (Torote / Palo Verde / Mesquite)',
    'Shrub (Ocotillo / Damiana / Creosote)',
    'Oasis Palm / Riparian',
    'Wildflower / Annual',
    'Invasive Plant',
    'Other',
  ],
};

export interface SpeciesPreset {
  category: ObservationCategory;
  group: string;
  nameEn: string;
  nameEs: string;
  scientificName: string;
}

export const BAJA_SPECIES_PRESETS: SpeciesPreset[] = [
  // Marine Fauna
  { category: 'marine_fauna', group: 'Whale', nameEn: 'Humpback Whale', nameEs: 'Ballena Jorobada', scientificName: 'Megaptera novaeangliae' },
  { category: 'marine_fauna', group: 'Whale', nameEn: 'Gray Whale', nameEs: 'Ballena Gris', scientificName: 'Eschrichtius robustus' },
  { category: 'marine_fauna', group: 'Whale', nameEn: 'Blue Whale', nameEs: 'Ballena Azul', scientificName: 'Balaenoptera musculus' },
  { category: 'marine_fauna', group: 'Whale', nameEn: 'Fin Whale', nameEs: 'Ballena de Aleta', scientificName: 'Balaenoptera physalus' },
  { category: 'marine_fauna', group: 'Dolphin / Porpoise', nameEn: 'Orca (Eastern Pacific Transient)', nameEs: 'Orca (Transitoria del Pacífico Oriental)', scientificName: 'Orcinus orca' },
  { category: 'marine_fauna', group: 'Dolphin / Porpoise', nameEn: 'Bottlenose Dolphin', nameEs: 'Delfín Nariz de Botella', scientificName: 'Tursiops truncatus' },
  { category: 'marine_fauna', group: 'Dolphin / Porpoise', nameEn: 'Long-beaked Common Dolphin', nameEs: 'Delfín Común de Rostro Largo', scientificName: 'Delphinus delphis' },
  { category: 'marine_fauna', group: 'Shark / Whale Shark', nameEn: 'Whale Shark', nameEs: 'Tiburón Ballena', scientificName: 'Rhincodon typus' },
  { category: 'marine_fauna', group: 'Shark / Whale Shark', nameEn: 'Great White Shark', nameEs: 'Tiburón Blanco', scientificName: 'Carcharodon carcharias' },
  { category: 'marine_fauna', group: 'Shark / Whale Shark', nameEn: 'Mako Shark', nameEs: 'Tiburón Mako', scientificName: 'Isurus oxyrinchus' },
  { category: 'marine_fauna', group: 'Shark / Whale Shark', nameEn: 'Hammerhead Shark', nameEs: 'Tiburón Martillo', scientificName: 'Sphyrna lewini' },
  { category: 'marine_fauna', group: 'Shark / Whale Shark', nameEn: 'Blue Shark', nameEs: 'Tiburón Azul', scientificName: 'Prionace glauca' },
  { category: 'marine_fauna', group: 'Ray / Manta / Mobula', nameEn: 'Munk’s Devil Ray (Mobula)', nameEs: 'Manta Mobula', scientificName: 'Mobula munkiana' },
  { category: 'marine_fauna', group: 'Pinniped (Sea Lion / Seal)', nameEn: 'California Sea Lion', nameEs: 'Lobo Marino de California', scientificName: 'Zalophus californianus' },
  { category: 'marine_fauna', group: 'Sea Turtle', nameEn: 'East Pacific Green Turtle', nameEs: 'Tortuga Prieta', scientificName: 'Chelonia mydas' },
  { category: 'marine_fauna', group: 'Sea Turtle', nameEn: 'Olive Ridley Turtle', nameEs: 'Tortuga Golfina', scientificName: 'Lepidochelys olivacea' },
  { category: 'marine_fauna', group: 'Schooling / Reef Fish', nameEn: 'Yellow Fin Tuna', nameEs: 'Atún Aleta Amarilla', scientificName: 'Thunnus albacares' },
  { category: 'marine_fauna', group: 'Schooling / Reef Fish', nameEn: 'Blue Fin Tuna', nameEs: 'Atún Aleta Azul', scientificName: 'Thunnus orientalis' },
  { category: 'marine_fauna', group: 'Schooling / Reef Fish', nameEn: 'Sierra', nameEs: 'Sierra del Pacífico', scientificName: 'Scomberomorus sierra' },
  { category: 'marine_fauna', group: 'Schooling / Reef Fish', nameEn: 'Snapper', nameEs: 'Pargo / Huachinango', scientificName: 'Lutjanus spp.' },
  { category: 'marine_fauna', group: 'Schooling / Reef Fish', nameEn: 'Puffer Fish', nameEs: 'Pez Globo', scientificName: 'Arothron meleagris' },
  { category: 'marine_fauna', group: 'Invertebrate / Coral', nameEn: 'Jelly Fish', nameEs: 'Medusa / Agua Mala', scientificName: 'Scyphozoa spp.' },
  { category: 'marine_fauna', group: 'Invertebrate / Coral', nameEn: 'Reef', nameEs: 'Arrecife', scientificName: 'Scleractinia / Reef Habitat' },
  { category: 'marine_fauna', group: 'Seabird', nameEn: 'Blue-footed Booby', nameEs: 'Pájaro Bobo Patas Azules', scientificName: 'Sula nebouxii' },
  { category: 'marine_fauna', group: 'Seabird', nameEn: 'Brown Pelican', nameEs: 'Pelícano Pardo', scientificName: 'Pelecanus occidentalis' },
  { category: 'marine_fauna', group: 'Seabird', nameEn: 'Magnificent Frigatebird', nameEs: 'Fragata Magnífica', scientificName: 'Fregata magnificens' },

  // Terrestrial Fauna
  { category: 'terrestrial_fauna', group: 'Mammal (Bighorn / Coyote / Fox / Hare)', nameEn: 'Peninsular Bighorn Sheep', nameEs: 'Borrego Cimarrón', scientificName: 'Ovis canadensis nelsoni' },
  { category: 'terrestrial_fauna', group: 'Mammal (Bighorn / Coyote / Fox / Hare)', nameEn: 'Black-tailed Jackrabbit', nameEs: 'Liebre Cola Negra', scientificName: 'Lepus californicus' },
  { category: 'terrestrial_fauna', group: 'Mammal (Bighorn / Coyote / Fox / Hare)', nameEn: 'Gray Fox', nameEs: 'Zorra Gris', scientificName: 'Urocyon cinereoargenteus' },
  { category: 'terrestrial_fauna', group: 'Raptor / Desert Bird', nameEn: 'Osprey', nameEs: 'Águila Pescadora', scientificName: 'Pandion haliaetus' },
  { category: 'terrestrial_fauna', group: 'Raptor / Desert Bird', nameEn: 'Crested Caracara', nameEs: 'Caracara Quebrantahuesos', scientificName: 'Caracara plancus' },
  { category: 'terrestrial_fauna', group: 'Raptor / Desert Bird', nameEn: 'Greater Roadrunner', nameEs: 'Correcaminos Norteño', scientificName: 'Geococcyx californianus' },
  { category: 'terrestrial_fauna', group: 'Raptor / Desert Bird', nameEn: 'Xantus’s Hummingbird (Endemic)', nameEs: 'Colibrí de Xantus (Endémico)', scientificName: 'Basilinna xantusii' },
  { category: 'terrestrial_fauna', group: 'Reptile (Iguana / Lizard / Snake)', nameEn: 'Cape Spiny-tailed Iguana (Endemic)', nameEs: 'Iguana de Cola Espinosa del Cabo', scientificName: 'Ctenosaura hemilopha' },
  { category: 'terrestrial_fauna', group: 'Reptile (Iguana / Lizard / Snake)', nameEn: 'Baja California Rattlesnake', nameEs: 'Víbora de Cascabel de Baja California', scientificName: 'Crotalus enyo' },

  // Coastal & Marine Flora
  { category: 'coastal_flora', group: 'Mangrove (Red / Black / White)', nameEn: 'Red Mangrove', nameEs: 'Mangle Rojo', scientificName: 'Rhizophora mangle' },
  { category: 'coastal_flora', group: 'Mangrove (Red / Black / White)', nameEn: 'Black Mangrove', nameEs: 'Mangle Negro', scientificName: 'Avicennia germinans' },
  { category: 'coastal_flora', group: 'Mangrove (Red / Black / White)', nameEn: 'White Mangrove', nameEs: 'Mangle Blanco', scientificName: 'Laguncularia racemosa' },
  { category: 'coastal_flora', group: 'Macroalgae / Sargassum', nameEn: 'Gulf Sargassum', nameEs: 'Sargazo del Golfo', scientificName: 'Sargassum sinicola' },
  { category: 'coastal_flora', group: 'Seagrass Bed', nameEn: 'Shoal Grass', nameEs: 'Pasto Marino', scientificName: 'Halodule wrightii' },
  { category: 'coastal_flora', group: 'Coastal Halophyte / Salt Marsh', nameEn: 'Saltwort / Pickleweed', nameEs: 'Salicornia Costera', scientificName: 'Salicornia pacifica' },

  // Desert & Terrestrial Flora
  { category: 'terrestrial_flora', group: 'Columnar Cactus (Cardón / Pitaya)', nameEn: 'Giant Cardón Cactus', nameEs: 'Cardón Pelón', scientificName: 'Pachycereus pringlei' },
  { category: 'terrestrial_flora', group: 'Columnar Cactus (Cardón / Pitaya)', nameEn: 'Organ Pipe / Pitaya Dulce', nameEs: 'Pitaya Dulce', scientificName: 'Stenocereus thurberi' },
  { category: 'terrestrial_flora', group: 'Columnar Cactus (Cardón / Pitaya)', nameEn: 'Creeping Devil Cactus', nameEs: 'Chirinol / Macho', scientificName: 'Stenocereus eruca' },
  { category: 'terrestrial_flora', group: 'Desert Tree (Torote / Palo Verde / Mesquite)', nameEn: 'Elephant Tree (Torote)', nameEs: 'Torote Colorado', scientificName: 'Bursera microphylla' },
  { category: 'terrestrial_flora', group: 'Desert Tree (Torote / Palo Verde / Mesquite)', nameEn: 'Palo Verde', nameEs: 'Palo Verde', scientificName: 'Parkinsonia florida' },
  { category: 'terrestrial_flora', group: 'Desert Tree (Torote / Palo Verde / Mesquite)', nameEn: 'Lomboy (Endemic)', nameEs: 'Lomboy Blanco', scientificName: 'Jatropha cinerea' },
  { category: 'terrestrial_flora', group: 'Shrub (Ocotillo / Damiana / Creosote)', nameEn: 'Ocotillo / Palo Adán', nameEs: 'Palo Adán / Ocotillo', scientificName: 'Fouquieria diguetii' },
  { category: 'terrestrial_flora', group: 'Shrub (Ocotillo / Damiana / Creosote)', nameEn: 'Damiana', nameEs: 'Damiana', scientificName: 'Turnera diffusa' },
  { category: 'terrestrial_flora', group: 'Oasis Palm / Riparian', nameEn: 'Mexican Fan Palm', nameEs: 'Palma de Abanico', scientificName: 'Washingtonia robusta' },
];

export const FAUNA_ACTIONS = [
  'Traveling / Moving',
  'Feeding / Foraging',
  'Breaching / Surface Active',
  'Resting / Basking / Logging',
  'Socializing / Mating',
  'Mother & Calf / Nesting',
  'Bow-Riding',
  'Diving / Fluking',
  'Perching / Roosting',
  'Entangled / Distressed',
  'Stranded / Injured',
  'Other',
];

export const FLORA_PHENOLOGY = [
  'Vegetative / Healthy',
  'Flowering / Blooming',
  'Fruiting / Seeding',
  'New Sprouts / Regeneration',
  'Dormant / Drought Stressed',
  'Damaged / Cleared / Fire',
  'Invasive Spread Noted',
  'Other',
];

export const HABITAT_OPTIONS = [
  'Open Pelagic Water',
  'Coral / Rocky Reef',
  'Sandy Bay / Shallow',
  'Mangrove Estuary / Lagoon',
  'Coastal Dunes / Beach',
  'Sarcocaulescent Desert Scrub',
  'Desert Arroyo / Dry Wash',
  'Oasis / Riparian Canyon',
  'Mountain Oak-Pine Forest',
  'Roadside / Trail Margin',
];

export const LIFE_STAGE_OPTIONS = [
  'Adult',
  'Juvenile / Subadult',
  'Calf / Chick / Seedling',
  'Mixed Group',
  'Mature Stand / Colony',
  'Unknown',
];

// --- BRM SAFETY CHECKLISTS (MARINE & LAND) ---
export interface ChecklistItemDef {
  id: string;
  labelEn: string;
  labelEs: string;
}

export const MARINE_BRM_CHECKLIST: ChecklistItemDef[] = [
  { id: 'm-gps', labelEn: 'GPS fix verified (WGS-84) & backup chart/compass onboard', labelEs: 'GPS verificado (WGS-84) y carta/brújula de respaldo a bordo' },
  { id: 'm-vhf', labelEn: 'VHF radio tested on Ch 16 & local Port Captain channel', labelEs: 'Radio VHF probado en Canal 16 y Capitanía de Puerto' },
  { id: 'm-pfd', labelEn: 'PFDs, throw ring, flares & first aid kit accounted for', labelEs: 'Chalecos salvavidas, aro, bengalas y botiquín verificados' },
  { id: 'm-wx', labelEn: 'Wind, swell & Coromuel / afternoon gust forecast reviewed', labelEs: 'Pronóstico de viento, oleaje y rachas (Coromuel) revisado' },
  { id: 'm-fuel', labelEn: 'Fuel reserve (≥30%), bilge pump & battery voltage checked', labelEs: 'Reserva de combustible (≥30%), bomba de achique y batería' },
  { id: 'm-conanp', labelEn: 'CONANP permits/bracelets & NOM-131 wildlife briefing given to crew/guests', labelEs: 'Brazaletes CONANP y plática NOM-131 impartida a tripulación y observadores' },
];

export const LAND_BRM_CHECKLIST: ChecklistItemDef[] = [
  { id: 'l-gps', labelEn: 'Device GPS active & offline route/sightings ready for no-signal zones', labelEs: 'GPS activo y modo sin conexión listo para zonas sin señal' },
  { id: 'l-water', labelEn: 'Minimum 4L water per person, electrolytes & sun protection loaded', labelEs: 'Mínimo 4 L de agua por persona, electrolitos y protección solar' },
  { id: 'l-vehicle', labelEn: 'Fuel ≥50%, spare tire, jack, tow strap & air compressor checked', labelEs: 'Combustible ≥50%, llanta de refacción, gato y compresor revisados' },
  { id: 'l-comms', labelEn: 'Check-in time logged with base & emergency satellite/radio ready', labelEs: 'Hora de reporte acordada con base y radio/satelital listo' },
  { id: 'l-firstaid', labelEn: 'First aid kit, cactus tweezers & shade tarp packed', labelEs: 'Botiquín, pinzas para espinas y lona de sombra empacados' },
  { id: 'l-ethics', labelEn: 'Leave-No-Trace & protected flora/fauna guidelines briefed to team', labelEs: 'Reglas de no dejar rastro y protección de flora/fauna compartidas' },
];

// --- BAJA CALIFORNIA SUR EMERGENCY CONTACTS ---
export const BAJA_EMERGENCY_CONTACTS = [
  { labelEn: 'Mexico National Emergency', labelEs: 'Emergencias Nacionales México', value: '911', detailEn: 'Police, Ambulance, Fire (Mobile/Landline)', detailEs: 'Policía, Ambulancia, Bomberos' },
  { labelEn: 'VHF Maritime Distress', labelEs: 'Socorro Marítimo VHF', value: 'Channel 16 (156.8 MHz)', detailEn: 'Mayday / Pan-Pan / Securité — Monitor continuously', detailEs: 'Mayday / Pan-Pan — Monitoreo continuo' },
  { labelEn: 'SEMAR Search & Rescue (ENSR)', labelEs: 'SEMAR Búsqueda y Rescate (ENSAR)', value: '800 627 4621', detailEn: 'Mexican Navy Maritime Rescue (La Paz: +52 612 122 6513)', detailEs: 'Armada de México Rescate Marítimo (La Paz: +52 612 122 6513)' },
  { labelEn: 'Ángeles Verdes (Roadside Assist)', labelEs: 'Ángeles Verdes (Asistencia Carretera)', value: '078', detailEn: '24/7 Highway & Touring Vehicle Assistance in Mexico', detailEs: 'Asistencia mecánica y turística en carreteras de México' },
  { labelEn: 'PROFEPA Wildlife Stranding', labelEs: 'PROFEPA Varamiento de Fauna', value: '800 776 3372', detailEn: 'Report entangled/stranded marine mammals or turtles', detailEs: 'Reportar mamíferos marinos o tortugas enmalladas/varadas' },
];
