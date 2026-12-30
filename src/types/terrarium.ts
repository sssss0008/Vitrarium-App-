export type WeatherMode = 'clear' | 'mist' | 'rain' | 'storm' | 'snow';

export type BiomePreset = 'cloud-forest' | 'alpine-moss' | 'twilight-grotto';

export type VesselStyle = 'cloche' | 'apothecary' | 'wardian';

export type SeasonMode = 'spring' | 'summer' | 'autumn' | 'winter';

export type CameraPresetId = 'overview' | 'bonsai' | 'pond' | 'waterfall' | 'lantern';

export type PlaceableKind = 'none' | 'fern' | 'flower' | 'mushroom' | 'rock';

export interface PlacedItem {
  id: number;
  kind: Exclude<PlaceableKind, 'none'>;
  x: number;
  z: number;
  scale: number;
  rotationY: number;
}

export interface VisualOverrides {
  glassTint?: number;
  glassOpacity?: number;
  metalColor?: number;
  metalRoughness?: number;
  pedestalColor?: number;
  pedestalRoughness?: number;
  tableColor?: number;
  tableRoughness?: number;
  tableMetalness?: number;
  waterShallow?: number;
  waterDeep?: number;
  waterfallSpeed?: number;
  waterfallColor?: number;
  foliageTint?: number;
  flowerTint?: number;
  mushroomCap?: number;
  mushroomGlow?: number;
  rockTint?: number;
  butterflyColors?: [number, number];
  koiPalette?: Array<{ body: number; accent: number }>;
  windMultiplier?: number;
  fogMultiplier?: number;
  exposureOffset?: number;
  fov?: number;
  autoRotateSpeed?: number;
  bloomGlowBoost?: number;
  condensationBoost?: number;
}

export interface TerrariumState {
  timeOfDay: number; // 0 to 24 hours
  autoCycle: boolean;
  syncRealClock: boolean;
  cycleSpeed: number; // hours per real second when autoCycle is on
  weather: WeatherMode;
  weatherIntensity: number; // 0.2 to 1.0
  season: SeasonMode;
  biome: BiomePreset;
  vessel: VesselStyle;
  seed: number;
  growth: number; // 0.65 to 1.15
  domeLifted: boolean;
  autoOrbit: boolean;
  audioEnabled: boolean;
  placeMode: PlaceableKind;
  placedItems: PlacedItem[];
  overrides: VisualOverrides;
}

export interface BiomeConfig {
  id: BiomePreset;
  label: string;
  foliageBase: number[];
  mossBase: number[];
  flowerColor: number;
  flowerAccent: number;
  mushroomCap: number;
  mushroomGlow: number;
  rockTint: number;
  treeBark: number;
  treeScale: number;
  fernCount: number;
  flowerCount: number;
  mushroomCount: number;
  cloverCount: number;
  rockScale: number;
  soilTint: number;
  waterTint: number;
  biolumStrength: number;
  butterflyColors: [number, number];
}

export const BIOME_CONFIGS: Record<BiomePreset, BiomeConfig> = {
  'cloud-forest': {
    id: 'cloud-forest',
    label: 'Cloud Forest',
    foliageBase: [0x2d6b39, 0x3f8547, 0x569c52, 0x6fb35b, 0x265932],
    mossBase: [0x4c803b, 0x5f9645, 0x74ab54, 0x3d692f],
    flowerColor: 0xf4eee0,
    flowerAccent: 0xe6b65c,
    mushroomCap: 0xc9825a,
    mushroomGlow: 0xffe099,
    rockTint: 0xb6beb9,
    treeBark: 0xc4a182,
    treeScale: 1.0,
    fernCount: 16,
    flowerCount: 11,
    mushroomCount: 10,
    cloverCount: 420,
    rockScale: 1.0,
    soilTint: 0xc9b098,
    waterTint: 0x1d4d4d,
    biolumStrength: 0.45,
    butterflyColors: [0xf5be5b, 0xf7e3a6],
  },
  'alpine-moss': {
    id: 'alpine-moss',
    label: 'Alpine Moss',
    foliageBase: [0x3f6b53, 0x528060, 0x69946e, 0x7ca677, 0x315442],
    mossBase: [0x638248, 0x779654, 0x8aa863, 0x506b3a],
    flowerColor: 0xeef4fa,
    flowerAccent: 0xe3b152,
    mushroomCap: 0xb87b58,
    mushroomGlow: 0xffd280,
    rockTint: 0xc7ced4,
    treeBark: 0xc9b8a7,
    treeScale: 0.88,
    fernCount: 10,
    flowerCount: 16,
    mushroomCount: 7,
    cloverCount: 520,
    rockScale: 1.22,
    soilTint: 0xd1bfb0,
    waterTint: 0x245561,
    biolumStrength: 0.35,
    butterflyColors: [0x8bc3e8, 0xe8f3fa],
  },
  'twilight-grotto': {
    id: 'twilight-grotto',
    label: 'Twilight Grotto',
    foliageBase: [0x266350, 0x327a61, 0x419173, 0x367d6d, 0x1f4f42],
    mossBase: [0x357056, 0x438767, 0x529e78, 0x295944],
    flowerColor: 0xdbe9f2,
    flowerAccent: 0x7dd8c9,
    mushroomCap: 0x6a9599,
    mushroomGlow: 0x6cf2d8,
    rockTint: 0x9aa6ad,
    treeBark: 0xa39284,
    treeScale: 1.08,
    fernCount: 18,
    flowerCount: 9,
    mushroomCount: 18,
    cloverCount: 380,
    rockScale: 1.12,
    soilTint: 0xab9a8c,
    waterTint: 0x143e47,
    biolumStrength: 1.55,
    butterflyColors: [0x76e8db, 0xc9f7f2],
  },
};

export interface SeasonMeta {
  id: SeasonMode;
  label: string;
  foliageTint: number;
  foliageBlend: number;
  mossTint: number;
  mossBlend: number;
  flowerTint: number;
  snowBonus: number;
  lightWarmth: number;
}

export const SEASON_META: Record<SeasonMode, SeasonMeta> = {
  spring: {
    id: 'spring',
    label: 'Spring',
    foliageTint: 0x98cf74,
    foliageBlend: 0.28,
    mossTint: 0x7ea84c,
    mossBlend: 0.2,
    flowerTint: 0xf7cdd9,
    snowBonus: 0.0,
    lightWarmth: 0.04,
  },
  summer: {
    id: 'summer',
    label: 'Summer',
    foliageTint: 0xffffff,
    foliageBlend: 0.0,
    mossTint: 0xffffff,
    mossBlend: 0.0,
    flowerTint: 0xffffff,
    snowBonus: 0.0,
    lightWarmth: 0.0,
  },
  autumn: {
    id: 'autumn',
    label: 'Autumn',
    foliageTint: 0xd97336,
    foliageBlend: 0.72,
    mossTint: 0x8f7a38,
    mossBlend: 0.42,
    flowerTint: 0xf5d7a3,
    snowBonus: 0.0,
    lightWarmth: 0.14,
  },
  winter: {
    id: 'winter',
    label: 'Winter',
    foliageTint: 0xaabdc2,
    foliageBlend: 0.48,
    mossTint: 0x8aa19a,
    mossBlend: 0.4,
    flowerTint: 0xe6f0f7,
    snowBonus: 0.48,
    lightWarmth: -0.1,
  },
};

export const VESSEL_META: Record<VesselStyle, { id: VesselStyle; label: string }> = {
  cloche: { id: 'cloche', label: 'Cloche' },
  apothecary: { id: 'apothecary', label: 'Apothecary' },
  wardian: { id: 'wardian', label: 'Wardian' },
};

export interface WeatherMeta {
  id: WeatherMode;
  label: string;
  condensation: number;
  windStrength: number;
  overcast: number;
  fogDensity: number;
}

export const WEATHER_META: Record<WeatherMode, WeatherMeta> = {
  clear: {
    id: 'clear',
    label: 'Clear',
    condensation: 0.04,
    windStrength: 0.18,
    overcast: 0.0,
    fogDensity: 0.022,
  },
  mist: {
    id: 'mist',
    label: 'Mist',
    condensation: 0.62,
    windStrength: 0.25,
    overcast: 0.45,
    fogDensity: 0.068,
  },
  rain: {
    id: 'rain',
    label: 'Rain',
    condensation: 0.78,
    windStrength: 0.55,
    overcast: 0.68,
    fogDensity: 0.048,
  },
  storm: {
    id: 'storm',
    label: 'Storm',
    condensation: 0.92,
    windStrength: 1.0,
    overcast: 0.92,
    fogDensity: 0.06,
  },
  snow: {
    id: 'snow',
    label: 'Snow',
    condensation: 0.5,
    windStrength: 0.42,
    overcast: 0.55,
    fogDensity: 0.056,
  },
};

export interface CameraPresetConfig {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_PRESETS: CameraPresetConfig[] = [
  { id: 'overview', label: 'Overview', position: [0.0, 2.35, 11.4], target: [0.0, 1.35, 0.0] },
  { id: 'bonsai', label: 'Bonsai', position: [1.6, 2.8, 4.9], target: [-0.35, 1.55, -0.35] },
  { id: 'pond', label: 'Pond', position: [3.2, 1.5, 4.3], target: [0.92, -0.05, 0.88] },
  { id: 'waterfall', label: 'Cascade', position: [2.8, 1.85, 3.6], target: [0.98, 0.35, -0.25] },
  { id: 'lantern', label: 'Lantern', position: [-1.4, 0.9, 4.1], target: [0.14, 0.25, 1.38] },
];

export interface FieldNote {
  id: string;
  title: string;
  latin: string;
  body: string;
  care: string;
}

export const FIELD_NOTES: Record<string, FieldNote> = {
  bonsai: {
    id: 'bonsai',
    title: 'Dwarf Cloud Bonsai',
    latin: 'Ficus microcarpa var. sylvestris',
    body: 'Sculpted trunk with hanging aerial ivy vines shaped by gentle interior drafts and diffused glass light.',
    care: 'Thrives at 65–85% humidity with periodic morning misting.',
  },
  pond: {
    id: 'pond',
    title: 'Stillwater Koi Basin',
    latin: 'Cyprinus rubrofuscus (miniature)',
    body: 'A recessed slate pool home to three calm koi gliding over smooth basalt river pebbles and shifting light caustics.',
    care: 'Click the water surface anytime to send ripples across the pond.',
  },
  waterfall: {
    id: 'waterfall',
    title: 'Mossy Cliff Cascade',
    latin: 'Hydrological Feature',
    body: 'Spring water spills across tiered slate ledges, keeping the surrounding ferns and velvet moss cushions perpetually dewy.',
    care: 'Sustains gentle micro-climate evaporation inside the sealed glass.',
  },
  lantern: {
    id: 'lantern',
    title: 'Brass Garden Lantern',
    latin: 'Antique Patina Fixture',
    body: 'A miniature hexagonal lantern whose warm amber filament ignites automatically at dusk and softens into nightfall.',
    care: 'Toggle Dawn, Dusk, or Night to watch the warm glow reflect in the pond.',
  },
  mushrooms: {
    id: 'mushrooms',
    title: 'Luminous Toadstools',
    latin: 'Mycena chlorophos',
    body: 'Delicate woodland caps tucked around damp driftwood roots. Their underside gills emit a quiet glow once darkness settles.',
    care: 'Switch to Twilight Grotto for brighter cyan bioluminescence.',
  },
  strata: {
    id: 'strata',
    title: 'Stratified Drainage Bed',
    latin: 'Peat · Charcoal · River Stone',
    body: 'Four visible geological layers prevent waterlogging: river stones at the base, activated charcoal, sphagnum moss, and rich soil.',
    care: 'Visible right through the lower band of every glass vessel style.',
  },
};

export function formatHour(hour: number): string {
  const normalized = ((hour % 24) + 24) % 24;
  const h = Math.floor(normalized);
  const m = Math.floor((normalized - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getTimePeriodLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h < 5 || h >= 21) return 'Night';
  if (h < 7.5) return 'Dawn';
  if (h < 11) return 'Morning';
  if (h < 15.5) return 'Midday';
  if (h < 18.2) return 'Afternoon';
  if (h < 21) return 'Dusk';
  return 'Night';
}
