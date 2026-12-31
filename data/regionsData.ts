import type { ObservationCategory, RegionId, RegionSelection } from '../types';
import { BAJA_SPECIES_PRESETS, type SpeciesPreset } from './bajaSurData';

export interface BioregionMeta {
  id: RegionId;
  isPrimary?: boolean;
  nameEn: string;
  nameEs: string;
  shortNameEn: string;
  shortNameEs: string;
  subtitleEn: string;
  subtitleEs: string;
  conservationFrameworkEn: string;
  conservationFrameworkEs: string;
  defaultCenter: { lat: number; lon: number };
  bounds?: { north: number; south: number; east: number; west: number };
}

export const BIOREGIONS: BioregionMeta[] = [
  {
    id: 'baja_sur',
    isPrimary: true,
    nameEn: 'Baja Sur & Sea of Cortez (Primary)',
    nameEs: 'Baja Sur y Mar de Cortés (Principal)',
    shortNameEn: 'Baja Sur · Sea of Cortez',
    shortNameEs: 'Baja Sur · Mar de Cortés',
    subtitleEn: 'Primary focus: Sea of Cortez, Baja Peninsula, CONANP parks & Sonoran desert',
    subtitleEs: 'Enfoque principal: Mar de Cortés, Península de Baja California, ANPs CONANP y desierto',
    conservationFrameworkEn: 'CONANP / NOM-059-SEMARNAT / NOM-131-SEMARNAT / CITES',
    conservationFrameworkEs: 'CONANP / NOM-059-SEMARNAT / NOM-131-SEMARNAT / CITES',
    defaultCenter: { lat: 24.305, lon: -110.305 },
    bounds: { north: 28.2, south: 22.3, east: -108.6, west: -115.8 },
  },
  {
    id: 'pacific_california',
    nameEn: 'California & US Pacific Coast',
    nameEs: 'California y Costa del Pacífico EE. UU.',
    shortNameEn: 'California · US Pacific',
    shortNameEs: 'California · Pacífico EE. UU.',
    subtitleEn: 'Channel Islands, Monterey Bay, kelp forests, Pacific coastal & chaparral habitats',
    subtitleEs: 'Islas del Canal, Bahía de Monterey, bosques de kelp y costa del Pacífico',
    conservationFrameworkEn: 'NOAA / MMPA / US ESA / CDFW / CITES',
    conservationFrameworkEs: 'NOAA / MMPA / ESA EE. UU. / CDFW / CITES',
    defaultCenter: { lat: 36.8, lon: -121.9 },
    bounds: { north: 49.2, south: 28.2, east: -114.0, west: -126.5 },
  },
  {
    id: 'gulf_caribbean',
    nameEn: 'Gulf of Mexico, Florida & Caribbean',
    nameEs: 'Golfo de México, Florida y Caribe',
    shortNameEn: 'Gulf · Caribbean',
    shortNameEs: 'Golfo · Caribe',
    subtitleEn: 'Coral reefs, seagrass flats, mangroves, Gulf & Caribbean coastal ecosystems',
    subtitleEs: 'Arrecifes de coral, pastos marinos, manglares y ecosistemas del Golfo y Caribe',
    conservationFrameworkEn: 'NOAA / MMPA / US ESA / FWC / CITES',
    conservationFrameworkEs: 'NOAA / MMPA / ESA / FWC / CITES',
    defaultCenter: { lat: 24.66, lon: -81.1 },
    bounds: { north: 31.5, south: 9.5, east: -59.0, west: -98.5 },
  },
  {
    id: 'us_atlantic',
    nameEn: 'US Atlantic & New England Coast',
    nameEs: 'Costa Atlántica EE. UU. y Nueva Inglaterra',
    shortNameEn: 'US Atlantic Coast',
    shortNameEs: 'Atlántico EE. UU.',
    subtitleEn: 'North Atlantic waters, barrier islands, salt marshes & coastal forests',
    subtitleEs: 'Atlántico Norte, islas barrera, marismas y bosques costeros',
    conservationFrameworkEn: 'NOAA / MMPA / US ESA / CITES',
    conservationFrameworkEs: 'NOAA / MMPA / ESA EE. UU. / CITES',
    defaultCenter: { lat: 41.95, lon: -70.05 },
    bounds: { north: 47.0, south: 31.5, east: -64.5, west: -82.0 },
  },
  {
    id: 'alaska_pnw',
    nameEn: 'Alaska & Pacific Northwest',
    nameEs: 'Alaska y Pacífico Noroeste',
    shortNameEn: 'Alaska · PNW',
    shortNameEs: 'Alaska · Noroeste',
    subtitleEn: 'Inside Passage, fjords, subarctic marine wildlife & temperate rainforest',
    subtitleEs: 'Pasaje Interior, fiordos, fauna marina subártica y bosque templado',
    conservationFrameworkEn: 'NOAA / USFWS / MMPA / US ESA / CITES',
    conservationFrameworkEs: 'NOAA / USFWS / MMPA / ESA / CITES',
    defaultCenter: { lat: 58.3, lon: -134.42 },
    bounds: { north: 71.5, south: 49.2, east: -122.0, west: -172.0 },
  },
  {
    id: 'global',
    nameEn: 'Global / Worldwide',
    nameEs: 'Global / Todo el Mundo',
    shortNameEn: 'Global',
    shortNameEs: 'Global',
    subtitleEn: 'International marine, coastal & terrestrial flora/fauna identification anywhere',
    subtitleEs: 'Identificación internacional de flora y fauna marina, costera y terrestre',
    conservationFrameworkEn: 'IUCN Red List / CITES / Regional Wildlife Regulations',
    conservationFrameworkEs: 'Lista Roja UICN / CITES / Normativa Local de Vida Silvestre',
    defaultCenter: { lat: 24.305, lon: -110.305 },
  },
];

export const VALID_REGION_IDS: RegionId[] = BIOREGIONS.map((r) => r.id);
export const VALID_REGION_SELECTIONS: RegionSelection[] = ['auto', ...VALID_REGION_IDS];

export function isValidRegionId(value: unknown): value is RegionId {
  return typeof value === 'string' && (VALID_REGION_IDS as string[]).includes(value);
}

export function isValidRegionSelection(value: unknown): value is RegionSelection {
  return value === 'auto' || isValidRegionId(value);
}

export function getRegionMeta(regionId: RegionId): BioregionMeta {
  return BIOREGIONS.find((r) => r.id === regionId) ?? BIOREGIONS[0];
}

/**
 * Auto-detects the bioregion from WGS-84 coordinates.
 * Defaults to Baja California Sur & Sea of Cortez when coordinates are unavailable,
 * preserving Baja Sur as the primary home focus while seamlessly expanding globally.
 */
export function detectRegionFromCoords(
  lat: number | null | undefined,
  lon: number | null | undefined
): RegionId {
  if (
    typeof lat !== 'number' ||
    typeof lon !== 'number' ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon)
  ) {
    return 'baja_sur';
  }

  for (const region of BIOREGIONS) {
    if (!region.bounds) continue;
    const { north, south, east, west } = region.bounds;
    if (lat >= south && lat <= north && lon >= west && lon <= east) {
      return region.id;
    }
  }

  return 'global';
}

const REGIONAL_SPECIES_PRESETS: Record<Exclude<RegionId, 'baja_sur'>, SpeciesPreset[]> = {
  pacific_california: [
    // Marine Fauna
    { category: 'marine_fauna', group: 'Whale', nameEn: 'Gray Whale', nameEs: 'Ballena Gris', scientificName: 'Eschrichtius robustus' },
    { category: 'marine_fauna', group: 'Whale', nameEn: 'Humpback Whale', nameEs: 'Ballena Jorobada', scientificName: 'Megaptera novaeangliae' },
    { category: 'marine_fauna', group: 'Whale', nameEn: 'Blue Whale', nameEs: 'Ballena Azul', scientificName: 'Balaenoptera musculus' },
    { category: 'marine_fauna', group: 'Dolphin / Porpoise', nameEn: 'Orca (Killer Whale)', nameEs: 'Orca', scientificName: 'Orcinus orca' },
    { category: 'marine_fauna', group: 'Dolphin / Porpoise', nameEn: 'Pacific White-sided Dolphin', nameEs: 'Delfín de Costados Blancos', scientificName: 'Lagenorhynchus obliquidens' },
    { category: 'marine_fauna', group: 'Dolphin / Porpoise', nameEn: 'Risso’s Dolphin', nameEs: 'Delfín de Risso', scientificName: 'Grampus griseus' },
    { category: 'marine_fauna', group: 'Pinniped (Sea Lion / Seal)', nameEn: 'Southern Sea Otter', nameEs: 'Nutria Marina del Sur', scientificName: 'Enhydra lutris nereis' },
    { category: 'marine_fauna', group: 'Pinniped (Sea Lion / Seal)', nameEn: 'California Sea Lion', nameEs: 'Lobo Marino de California', scientificName: 'Zalophus californianus' },
    { category: 'marine_fauna', group: 'Pinniped (Sea Lion / Seal)', nameEn: 'Northern Elephant Seal', nameEs: 'Elefante Marino del Norte', scientificName: 'Mirounga angustirostris' },
    { category: 'marine_fauna', group: 'Pinniped (Sea Lion / Seal)', nameEn: 'Pacific Harbor Seal', nameEs: 'Foca Común del Pacífico', scientificName: 'Phoca vitulina' },
    { category: 'marine_fauna', group: 'Shark / Whale Shark', nameEn: 'Great White Shark', nameEs: 'Tiburón Blanco', scientificName: 'Carcharodon carcharias' },
    { category: 'marine_fauna', group: 'Shark / Whale Shark', nameEn: 'Leopard Shark', nameEs: 'Tiburón Leopardo', scientificName: 'Triakis semifasciata' },
    { category: 'marine_fauna', group: 'Schooling / Reef Fish', nameEn: 'Garibaldi', nameEs: 'Pez Garibaldi', scientificName: 'Hypsypops rubicundus' },
    { category: 'marine_fauna', group: 'Schooling / Reef Fish', nameEn: 'Giant Sea Bass', nameEs: 'Mero Gigante', scientificName: 'Stereolepis gigas' },
    { category: 'marine_fauna', group: 'Seabird', nameEn: 'Brown Pelican', nameEs: 'Pelícano Pardo', scientificName: 'Pelecanus occidentalis' },
    { category: 'marine_fauna', group: 'Seabird', nameEn: 'Common Murre', nameEs: 'Arao Común', scientificName: 'Uria aalge' },
    // Terrestrial Fauna
    { category: 'terrestrial_fauna', group: 'Raptor / Desert Bird', nameEn: 'Bald Eagle', nameEs: 'Águila Calva', scientificName: 'Haliaeetus leucocephalus' },
    { category: 'terrestrial_fauna', group: 'Raptor / Desert Bird', nameEn: 'Red-tailed Hawk', nameEs: 'Aguililla Cola Roja', scientificName: 'Buteo jamaicensis' },
    { category: 'terrestrial_fauna', group: 'Shorebird / Waterbird', nameEn: 'Western Snowy Plover', nameEs: 'Chorlo Nevado', scientificName: 'Anarhynchus nivosus' },
    { category: 'terrestrial_fauna', group: 'Mammal (Bighorn / Coyote / Fox / Hare)', nameEn: 'Coyote', nameEs: 'Coyote', scientificName: 'Canis latrans' },
    { category: 'terrestrial_fauna', group: 'Mammal (Bighorn / Coyote / Fox / Hare)', nameEn: 'Mule Deer', nameEs: 'Venado Bura', scientificName: 'Odocoileus hemionus' },
    // Coastal Flora
    { category: 'coastal_flora', group: 'Macroalgae / Sargassum', nameEn: 'Giant Kelp', nameEs: 'Sargazo Gigante (Kelp)', scientificName: 'Macrocystis pyrifera' },
    { category: 'coastal_flora', group: 'Seagrass Bed', nameEn: 'Eelgrass', nameEs: 'Pasto Marino Zostera', scientificName: 'Zostera marina' },
    { category: 'coastal_flora', group: 'Coastal Halophyte / Salt Marsh', nameEn: 'Pacific Pickleweed', nameEs: 'Salicornia del Pacífico', scientificName: 'Salicornia pacifica' },
    // Terrestrial Flora
    { category: 'terrestrial_flora', group: 'Wildflower / Annual', nameEn: 'California Poppy', nameEs: 'Amapola de California', scientificName: 'Eschscholzia californica' },
    { category: 'terrestrial_flora', group: 'Shrub (Ocotillo / Damiana / Creosote)', nameEn: 'Coastal Sagebrush', nameEs: 'Artemisa Costera', scientificName: 'Artemisia californica' },
    { category: 'terrestrial_flora', group: 'Oasis Palm / Riparian', nameEn: 'Coast Redwood', nameEs: 'Secuoya Costera', scientificName: 'Sequoia sempervirens' },
  ],
  gulf_caribbean: [
    // Marine Fauna
    { category: 'marine_fauna', group: 'Whale', nameEn: 'West Indian Manatee', nameEs: 'Manatí del Caribe', scientificName: 'Trichechus manatus' },
    { category: 'marine_fauna', group: 'Dolphin / Porpoise', nameEn: 'Atlantic Bottlenose Dolphin', nameEs: 'Delfín Nariz de Botella', scientificName: 'Tursiops truncatus' },
    { category: 'marine_fauna', group: 'Dolphin / Porpoise', nameEn: 'Atlantic Spotted Dolphin', nameEs: 'Delfín Manchado del Atlántico', scientificName: 'Stenella frontalis' },
    { category: 'marine_fauna', group: 'Sea Turtle', nameEn: 'Hawksbill Sea Turtle', nameEs: 'Tortuga Carey', scientificName: 'Eretmochelys imbricata' },
    { category: 'marine_fauna', group: 'Sea Turtle', nameEn: 'Loggerhead Sea Turtle', nameEs: 'Tortuga Caguama', scientificName: 'Caretta caretta' },
    { category: 'marine_fauna', group: 'Sea Turtle', nameEn: 'Green Sea Turtle', nameEs: 'Tortuga Verde', scientificName: 'Chelonia mydas' },
    { category: 'marine_fauna', group: 'Shark / Whale Shark', nameEn: 'Whale Shark', nameEs: 'Tiburón Ballena', scientificName: 'Rhincodon typus' },
    { category: 'marine_fauna', group: 'Shark / Whale Shark', nameEn: 'Caribbean Reef Shark', nameEs: 'Tiburón de Arrecife del Caribe', scientificName: 'Carcharhinus perezi' },
    { category: 'marine_fauna', group: 'Shark / Whale Shark', nameEn: 'Nurse Shark', nameEs: 'Tiburón Gata', scientificName: 'Ginglymostoma cirratum' },
    { category: 'marine_fauna', group: 'Ray / Manta / Mobula', nameEn: 'Spotted Eagle Ray', nameEs: 'Raya Águila Pintada', scientificName: 'Aetobatus narinari' },
    { category: 'marine_fauna', group: 'Schooling / Reef Fish', nameEn: 'Atlantic Tarpon', nameEs: 'Sábalo', scientificName: 'Megalops atlanticus' },
    { category: 'marine_fauna', group: 'Schooling / Reef Fish', nameEn: 'Red Snapper', nameEs: 'Huachinango del Golfo', scientificName: 'Lutjanus campechanus' },
    { category: 'marine_fauna', group: 'Invertebrate / Coral', nameEn: 'Elkhorn Coral', nameEs: 'Coral Cuerno de Alce', scientificName: 'Acropora palmata' },
    { category: 'marine_fauna', group: 'Invertebrate / Coral', nameEn: 'Queen Conch', nameEs: 'Caracol Rosado', scientificName: 'Aliger gigas' },
    { category: 'marine_fauna', group: 'Seabird', nameEn: 'Magnificent Frigatebird', nameEs: 'Fragata Magnífica', scientificName: 'Fregata magnificens' },
    // Terrestrial Fauna
    { category: 'terrestrial_fauna', group: 'Shorebird / Waterbird', nameEn: 'Roseate Spoonbill', nameEs: 'Espátula Rosada', scientificName: 'Platalea ajaja' },
    { category: 'terrestrial_fauna', group: 'Raptor / Desert Bird', nameEn: 'Osprey', nameEs: 'Águila Pescadora', scientificName: 'Pandion haliaetus' },
    { category: 'terrestrial_fauna', group: 'Reptile (Iguana / Lizard / Snake)', nameEn: 'American Alligator', nameEs: 'Caimán Americano', scientificName: 'Alligator mississippiensis' },
    // Coastal Flora
    { category: 'coastal_flora', group: 'Mangrove (Red / Black / White)', nameEn: 'Red Mangrove', nameEs: 'Mangle Rojo', scientificName: 'Rhizophora mangle' },
    { category: 'coastal_flora', group: 'Mangrove (Red / Black / White)', nameEn: 'Black Mangrove', nameEs: 'Mangle Negro', scientificName: 'Avicennia germinans' },
    { category: 'coastal_flora', group: 'Seagrass Bed', nameEn: 'Turtle Grass', nameEs: 'Pasto de Tortuga', scientificName: 'Thalassia testudinum' },
    { category: 'coastal_flora', group: 'Macroalgae / Sargassum', nameEn: 'Pelagic Sargassum', nameEs: 'Sargazo Pelágico', scientificName: 'Sargassum natans' },
    // Terrestrial Flora
    { category: 'terrestrial_flora', group: 'Oasis Palm / Riparian', nameEn: 'Sabal Palmetto', nameEs: 'Palma Sabal', scientificName: 'Sabal palmetto' },
    { category: 'terrestrial_flora', group: 'Shrub (Ocotillo / Damiana / Creosote)', nameEn: 'Sea Grape', nameEs: 'Uva de Playa', scientificName: 'Coccoloba uvifera' },
  ],
  us_atlantic: [
    // Marine Fauna
    { category: 'marine_fauna', group: 'Whale', nameEn: 'North Atlantic Right Whale', nameEs: 'Ballena Franca del Atlántico Norte', scientificName: 'Eubalaena glacialis' },
    { category: 'marine_fauna', group: 'Whale', nameEn: 'Humpback Whale', nameEs: 'Ballena Jorobada', scientificName: 'Megaptera novaeangliae' },
    { category: 'marine_fauna', group: 'Whale', nameEn: 'Fin Whale', nameEs: 'Ballena de Aleta', scientificName: 'Balaenoptera physalus' },
    { category: 'marine_fauna', group: 'Dolphin / Porpoise', nameEn: 'Harbor Porpoise', nameEs: 'Marsopa Común', scientificName: 'Phocoena phocoena' },
    { category: 'marine_fauna', group: 'Pinniped (Sea Lion / Seal)', nameEn: 'Atlantic Gray Seal', nameEs: 'Foca Gris del Atlántico', scientificName: 'Halichoerus grypus' },
    { category: 'marine_fauna', group: 'Sea Turtle', nameEn: 'Leatherback Sea Turtle', nameEs: 'Tortuga Laúd', scientificName: 'Dermochelys coriacea' },
    { category: 'marine_fauna', group: 'Shark / Whale Shark', nameEn: 'Great White Shark', nameEs: 'Tiburón Blanco', scientificName: 'Carcharodon carcharias' },
    { category: 'marine_fauna', group: 'Schooling / Reef Fish', nameEn: 'Striped Bass', nameEs: 'Lubina Rayada', scientificName: 'Morone saxatilis' },
    { category: 'marine_fauna', group: 'Invertebrate / Coral', nameEn: 'Atlantic Horseshoe Crab', nameEs: 'Cangrejo Herradura', scientificName: 'Limulus polyphemus' },
    { category: 'marine_fauna', group: 'Seabird', nameEn: 'Atlantic Puffin', nameEs: 'Frailecillo Atlántico', scientificName: 'Fratercula arctica' },
    // Terrestrial Fauna
    { category: 'terrestrial_fauna', group: 'Shorebird / Waterbird', nameEn: 'Piping Plover', nameEs: 'Chorlo Silbador', scientificName: 'Charadrius melodus' },
    { category: 'terrestrial_fauna', group: 'Raptor / Desert Bird', nameEn: 'Osprey', nameEs: 'Águila Pescadora', scientificName: 'Pandion haliaetus' },
    { category: 'terrestrial_fauna', group: 'Mammal (Bighorn / Coyote / Fox / Hare)', nameEn: 'White-tailed Deer', nameEs: 'Venado Cola Blanca', scientificName: 'Odocoileus virginianus' },
    // Coastal Flora
    { category: 'coastal_flora', group: 'Coastal Halophyte / Salt Marsh', nameEn: 'Smooth Cordgrass', nameEs: 'Espartina de Marisma', scientificName: 'Sporobolus alterniflorus' },
    { category: 'coastal_flora', group: 'Coastal Dune Vegetation', nameEn: 'American Beachgrass', nameEs: 'Pasto de Duna Americano', scientificName: 'Ammophila breviligulata' },
    // Terrestrial Flora
    { category: 'terrestrial_flora', group: 'Oasis Palm / Riparian', nameEn: 'Eastern White Pine', nameEs: 'Pino Blanco Oriental', scientificName: 'Pinus strobus' },
  ],
  alaska_pnw: [
    // Marine Fauna
    { category: 'marine_fauna', group: 'Dolphin / Porpoise', nameEn: 'Orca (Resident / Bigg’s)', nameEs: 'Orca', scientificName: 'Orcinus orca' },
    { category: 'marine_fauna', group: 'Whale', nameEn: 'Humpback Whale', nameEs: 'Ballena Jorobada', scientificName: 'Megaptera novaeangliae' },
    { category: 'marine_fauna', group: 'Whale', nameEn: 'Beluga Whale', nameEs: 'Ballena Beluga', scientificName: 'Delphinapterus leucas' },
    { category: 'marine_fauna', group: 'Pinniped (Sea Lion / Seal)', nameEn: 'Steller Sea Lion', nameEs: 'Lobo Marino de Steller', scientificName: 'Eumetopias jubatus' },
    { category: 'marine_fauna', group: 'Pinniped (Sea Lion / Seal)', nameEn: 'Northern Sea Otter', nameEs: 'Nutria Marina del Norte', scientificName: 'Enhydra lutris kenyoni' },
    { category: 'marine_fauna', group: 'Schooling / Reef Fish', nameEn: 'Chinook (King) Salmon', nameEs: 'Salmón Real', scientificName: 'Oncorhynchus tshawytscha' },
    { category: 'marine_fauna', group: 'Seabird', nameEn: 'Tufted Puffin', nameEs: 'Frailecillo Copetudo', scientificName: 'Fratercula cirrhata' },
    // Terrestrial Fauna
    { category: 'terrestrial_fauna', group: 'Raptor / Desert Bird', nameEn: 'Bald Eagle', nameEs: 'Águila Calva', scientificName: 'Haliaeetus leucocephalus' },
    { category: 'terrestrial_fauna', group: 'Mammal (Bighorn / Coyote / Fox / Hare)', nameEn: 'Brown / Grizzly Bear', nameEs: 'Oso Pardo', scientificName: 'Ursus arctos' },
    // Coastal Flora
    { category: 'coastal_flora', group: 'Macroalgae / Sargassum', nameEn: 'Bull Kelp', nameEs: 'Kelp Toro', scientificName: 'Nereocystis luetkeana' },
    // Terrestrial Flora
    { category: 'terrestrial_flora', group: 'Oasis Palm / Riparian', nameEn: 'Sitka Spruce', nameEs: 'Pícea de Sitka', scientificName: 'Picea sitchensis' },
  ],
  global: [
    // Cosmopolitan / Global Marine & Terrestrial Reference
    { category: 'marine_fauna', group: 'Whale', nameEn: 'Humpback Whale', nameEs: 'Ballena Jorobada', scientificName: 'Megaptera novaeangliae' },
    { category: 'marine_fauna', group: 'Whale', nameEn: 'Sperm Whale', nameEs: 'Cachalote', scientificName: 'Physeter macrocephalus' },
    { category: 'marine_fauna', group: 'Whale', nameEn: 'Blue Whale', nameEs: 'Ballena Azul', scientificName: 'Balaenoptera musculus' },
    { category: 'marine_fauna', group: 'Dolphin / Porpoise', nameEn: 'Bottlenose Dolphin', nameEs: 'Delfín Nariz de Botella', scientificName: 'Tursiops truncatus' },
    { category: 'marine_fauna', group: 'Dolphin / Porpoise', nameEn: 'Orca (Killer Whale)', nameEs: 'Orca', scientificName: 'Orcinus orca' },
    { category: 'marine_fauna', group: 'Sea Turtle', nameEn: 'Green Sea Turtle', nameEs: 'Tortuga Verde', scientificName: 'Chelonia mydas' },
    { category: 'marine_fauna', group: 'Sea Turtle', nameEn: 'Hawksbill Sea Turtle', nameEs: 'Tortuga Carey', scientificName: 'Eretmochelys imbricata' },
    { category: 'marine_fauna', group: 'Shark / Whale Shark', nameEn: 'Whale Shark', nameEs: 'Tiburón Ballena', scientificName: 'Rhincodon typus' },
    { category: 'marine_fauna', group: 'Ray / Manta / Mobula', nameEn: 'Giant Oceanic Manta Ray', nameEs: 'Mantarraya Gigante', scientificName: 'Mobula birostris' },
    { category: 'marine_fauna', group: 'Seabird', nameEn: 'Albatross', nameEs: 'Albatros', scientificName: 'Diomedeidae spp.' },
    { category: 'terrestrial_fauna', group: 'Raptor / Desert Bird', nameEn: 'Osprey', nameEs: 'Águila Pescadora', scientificName: 'Pandion haliaetus' },
    { category: 'terrestrial_fauna', group: 'Raptor / Desert Bird', nameEn: 'Peregrine Falcon', nameEs: 'Halcón Peregrino', scientificName: 'Falco peregrinus' },
    { category: 'coastal_flora', group: 'Mangrove (Red / Black / White)', nameEn: 'Red Mangrove', nameEs: 'Mangle Rojo', scientificName: 'Rhizophora mangle' },
    { category: 'coastal_flora', group: 'Seagrass Bed', nameEn: 'Seagrass Meadow', nameEs: 'Pradera de Pasto Marino', scientificName: 'Zostera / Posidonia spp.' },
    { category: 'coastal_flora', group: 'Macroalgae / Sargassum', nameEn: 'Kelp / Brown Algae', nameEs: 'Alga Parda / Kelp', scientificName: 'Laminariales spp.' },
    { category: 'terrestrial_flora', group: 'Wildflower / Annual', nameEn: 'Native Wildflower', nameEs: 'Flor Silvestre Nativa', scientificName: 'Angiospermae spp.' },
    { category: 'terrestrial_flora', group: 'Invasive Plant', nameEn: 'Invasive Species Alert', nameEs: 'Especie Invasora', scientificName: 'Species inquirenda' },
  ],
};

export function getSpeciesPresetsForRegion(
  regionId: RegionId,
  category?: ObservationCategory
): SpeciesPreset[] {
  const list =
    regionId === 'baja_sur' ? BAJA_SPECIES_PRESETS : REGIONAL_SPECIES_PRESETS[regionId];
  return category ? list.filter((sp) => sp.category === category) : list;
}
