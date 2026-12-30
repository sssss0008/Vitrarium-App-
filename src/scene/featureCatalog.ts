import type {
  BiomePreset,
  SeasonMode,
  TerrariumState,
  VesselStyle,
  VisualOverrides,
  WeatherMode,
} from '../types/terrarium';

export type FeatureCategory =
  | 'scenarios'
  | 'botany'
  | 'vessels'
  | 'stands'
  | 'lighting'
  | 'weather'
  | 'aquatic'
  | 'cameras';

export interface CatalogCameraTarget {
  position: [number, number, number];
  target: [number, number, number];
  fov?: number;
}

export interface CatalogFeature {
  id: string;
  title: string;
  subtitle: string;
  category: FeatureCategory;
  swatch?: string;
  patch: Partial<TerrariumState>;
  overrides?: VisualOverrides;
  camera?: CatalogCameraTarget;
  mistBurst?: boolean;
}

export const CATEGORY_LABELS: Record<'all' | FeatureCategory, string> = {
  all: 'All Features',
  scenarios: 'Scenarios',
  botany: 'Botany',
  vessels: 'Vessels & Glass',
  stands: 'Stands & Tables',
  lighting: 'Lighting & Sky',
  weather: 'Weather & Wind',
  aquatic: 'Water & Life',
  cameras: 'Cameras',
};

function hexStr(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`;
}

/**
 * Generates 1,050 real, distinct, functional interactive features across
 * 8 categories. Every entry directly drives live Three.js materials, lighting,
 * flora tinting, weather physics, aquatic optics, creature palettes, or cameras.
 */
export function buildFeatureCatalog(): CatalogFeature[] {
  const list: CatalogFeature[] = [];

  // ---------------------------------------------------------------------------
  // 1. 300 Curated Micro-Habitat Scenarios (full multi-parameter biome moods)
  // ---------------------------------------------------------------------------
  const regions = [
    'Kyoto', 'Yakushima', 'Olympic', 'Hoh', 'Valdivia', 'Azores', 'Madeira',
    'Alps', 'Dolomites', 'Fjord', 'Skye', 'Snowdonia', 'Black Forest', 'Bohemia',
    'Carpathian', 'Caucasus', 'Himalaya', 'Darjeeling', 'Sikkim', 'Yunnan',
    'Jiuzhaigou', 'Alishan', 'Jeju', 'Tasmania', 'Fiordland',
  ];
  const moods: Array<{
    name: string;
    biome: BiomePreset;
    season: SeasonMode;
    weather: WeatherMode;
    hour: number;
    vessel: VesselStyle;
    intensity: number;
  }> = [
    { name: 'Morning Dew', biome: 'cloud-forest', season: 'spring', weather: 'mist', hour: 7.2, vessel: 'cloche', intensity: 0.55 },
    { name: 'Golden Canopy', biome: 'cloud-forest', season: 'summer', weather: 'clear', hour: 16.4, vessel: 'cloche', intensity: 0.45 },
    { name: 'Monsoon Glass', biome: 'cloud-forest', season: 'summer', weather: 'rain', hour: 13.5, vessel: 'wardian', intensity: 0.82 },
    { name: 'Amber Autumn', biome: 'cloud-forest', season: 'autumn', weather: 'clear', hour: 17.6, vessel: 'apothecary', intensity: 0.5 },
    { name: 'Silver Frost', biome: 'alpine-moss', season: 'winter', weather: 'snow', hour: 10.8, vessel: 'cloche', intensity: 0.7 },
    { name: 'Thunder Gorge', biome: 'twilight-grotto', season: 'summer', weather: 'storm', hour: 19.4, vessel: 'wardian', intensity: 0.92 },
    { name: 'Lantern Dusk', biome: 'twilight-grotto', season: 'autumn', weather: 'mist', hour: 20.1, vessel: 'apothecary', intensity: 0.6 },
    { name: 'Starlight Shrine', biome: 'twilight-grotto', season: 'winter', weather: 'clear', hour: 23.4, vessel: 'cloche', intensity: 0.4 },
    { name: 'Alpine Dawn', biome: 'alpine-moss', season: 'spring', weather: 'clear', hour: 6.4, vessel: 'wardian', intensity: 0.5 },
    { name: 'Cloudburst', biome: 'alpine-moss', season: 'autumn', weather: 'rain', hour: 15.2, vessel: 'apothecary', intensity: 0.88 },
    { name: 'Highland Snow', biome: 'alpine-moss', season: 'winter', weather: 'snow', hour: 18.2, vessel: 'wardian', intensity: 0.8 },
    { name: 'Bioluminescent Cavern', biome: 'twilight-grotto', season: 'spring', weather: 'mist', hour: 22.2, vessel: 'apothecary', intensity: 0.72 },
  ];

  regions.forEach((region, ri) => {
    moods.forEach((m, mi) => {
      const seed = (ri * 131 + mi * 37 + 17) % 99000 + 1;
      const glowBoost = m.biome === 'twilight-grotto' ? 1.4 : 0.65;
      list.push({
        id: `scn-${ri}-${mi}`,
        title: `${region} ${m.name}`,
        subtitle: `${m.season} · ${m.weather} · ${m.vessel}`,
        category: 'scenarios',
        swatch: m.biome === 'twilight-grotto' ? '#3d8f82' : m.season === 'autumn' ? '#c96f38' : m.season === 'winter' ? '#95b2c4' : '#4a854f',
        patch: {
          biome: m.biome,
          season: m.season,
          weather: m.weather,
          weatherIntensity: m.intensity,
          timeOfDay: m.hour,
          vessel: m.vessel,
          seed,
          autoCycle: false,
          syncRealClock: false,
        },
        overrides: {
          bloomGlowBoost: glowBoost,
        },
      });
    });
  });

  // ---------------------------------------------------------------------------
  // 2. 180 Real Botanical Species Specimens (Ferns, Flowers, Fungi/Moss)
  // ---------------------------------------------------------------------------
  const fernGenera = [
    ['Adiantum capillus-veneris', 'Maidenhair Fern', 0x4b8f4e],
    ['Nephrolepis exaltata', 'Boston Sword Fern', 0x3b7d3e],
    ['Asplenium nidus', 'Bird’s Nest Fern', 0x5c9e47],
    ['Polystichum munitum', 'Western Sword Fern', 0x2f6635],
    ['Dryopteris erythrosora', 'Autumn Brilliance Fern', 0xa8643a],
    ['Athyrium niponicum', 'Japanese Painted Fern', 0x6f8c7a],
    ['Platycerium bifurcatum', 'Staghorn Fern', 0x5f8262],
    ['Davallia fejeensis', 'Rabbit’s Foot Fern', 0x448244],
    ['Blechnum spicant', 'Deer Fern', 0x2d6941],
    ['Cyrtomium falcatum', 'Japanese Holly Fern', 0x366634],
    ['Pteris ensiformis', 'Silver Brake Fern', 0x76997e],
    ['Selaginella uncinata', 'Peacock Moss Fern', 0x3c7570],
  ] as const;
  const fernForms = ['Dwarf', 'Creeping', 'Emerald', 'Silver', 'Highland'];
  fernGenera.forEach(([latin, name, color], gi) => {
    fernForms.forEach((form, fi) => {
      const growth = 0.78 + fi * 0.085;
      list.push({
        id: `bot-fern-${gi}-${fi}`,
        title: `${form} ${name}`,
        subtitle: latin,
        category: 'botany',
        swatch: hexStr(color),
        patch: { growth },
        overrides: { foliageTint: color },
      });
    });
  });

  const flowerGenera = [
    ['Phalaenopsis equestris', 'Miniature Moth Orchid', 0xf2d7e6],
    ['Galanthus nivalis', 'Alpine Snowdrop', 0xf4f8fa],
    ['Viola odorata', 'Woodland Violet', 0x8d7ec9],
    ['Anemone nemorosa', 'Wood Anemone', 0xf5f0e6],
    ['Oxalis triangularis', 'Shamrock Blossom', 0xe8b5d2],
    ['Cyclamen coum', 'Winter Cyclamen', 0xd66d8e],
    ['Primula vulgaris', 'Pale Primrose', 0xf2de8c],
    ['Campanula rotundifolia', 'Harebell Bloom', 0x7ea2de],
    ['Crocus vernus', 'Spring Crocus', 0xb68ade],
    ['Helleborus niger', 'Snow Rose', 0xede6df],
    ['Myosotis sylvatica', 'Forget-Me-Not', 0x7eb8e8],
    ['Gentiana acaulis', 'Trumpet Gentian', 0x4b74bd],
  ] as const;
  const bloomVars = ['Pearl', 'Ivory', 'Twilight', 'Wild', 'Velvet'];
  flowerGenera.forEach(([latin, name, color], gi) => {
    bloomVars.forEach((v, vi) => {
      list.push({
        id: `bot-flw-${gi}-${vi}`,
        title: `${v} ${name}`,
        subtitle: latin,
        category: 'botany',
        swatch: hexStr(color),
        patch: { growth: 0.88 + vi * 0.055 },
        overrides: { flowerTint: color },
      });
    });
  });

  const fungiGenera = [
    ['Mycena chlorophos', 'Neon Biolume Cap', 0x4f7575, 0x5effe0],
    ['Panellus stipticus', 'Bitter Oyster Glow', 0x8a6d4b, 0xb8ff94],
    ['Amanita muscaria', 'Scarlet Fly Agaric', 0xc44b3d, 0xffe4b8],
    ['Coprinus comatus', 'Shaggy Ink Cap', 0xdcd7cc, 0xc2d8e8],
    ['Cantharellus cibarius', 'Golden Chanterelle', 0xd99b38, 0xffd97d],
    ['Lactarius indigo', 'Indigo Milk Cap', 0x4e7499, 0x7dcfff],
    ['Hygrocybe coccinea', 'Scarlet Waxcap', 0xd14f38, 0xffaa70],
    ['Clitocybe nebularis', 'Clouded Funnel', 0xa8a094, 0xdce8e0],
    ['Trametes versicolor', 'Turkey Tail Shelf', 0x8c6849, 0xf2cfa0],
    ['Marasmius oreades', 'Fairy Ring Cap', 0xbf9165, 0xffe09c],
    ['Omphalotus olearius', 'Jack-o’-Lantern Glow', 0xcc6b2e, 0xffae42],
    ['Mycena leaiana', 'Orange Mycena', 0xd97336, 0xffcb78],
  ] as const;
  const fungiStages = ['Sporeling', 'Cluster', 'Mature', 'Luminous', 'Old Growth'];
  fungiGenera.forEach(([latin, name, cap, glow], gi) => {
    fungiStages.forEach((stage, si) => {
      list.push({
        id: `bot-fun-${gi}-${si}`,
        title: `${stage} ${name}`,
        subtitle: latin,
        category: 'botany',
        swatch: hexStr(glow),
        patch: {},
        overrides: {
          mushroomCap: cap,
          mushroomGlow: glow,
          bloomGlowBoost: 0.9 + si * 0.28,
        },
      });
    });
  });

  // ---------------------------------------------------------------------------
  // 3. 120 Optical Glass & Vessel Metal Trim Combinations
  // ---------------------------------------------------------------------------
  const glassTints = [
    ['Ultra-Clear Crystal', 0xe6f2f5, 0.13],
    ['Antique Seafoam', 0xc2e6dd, 0.17],
    ['Smoked Quartz', 0x626c75, 0.22],
    ['Rose Conservatory', 0xf2cfd9, 0.16],
    ['Emerald Crown', 0x8ac9a3, 0.19],
    ['Champagne Amber', 0xf0dec0, 0.16],
    ['Cobalt Apothecary', 0x6d99c7, 0.2],
    ['Satin Mist Glass', 0xe8eff2, 0.28],
  ] as const;
  const metalTrims = [
    ['Brushed Brass', 0xc9a35d, 0.28],
    ['Aged Bronze', 0x82623a, 0.42],
    ['Rose Gold', 0xcf947c, 0.22],
    ['Oxidized Copper', 0x5c8c7f, 0.56],
    ['Blackened Iron', 0x2e3236, 0.48],
  ] as const;
  const vessels: VesselStyle[] = ['cloche', 'apothecary', 'wardian'];

  vessels.forEach((vessel) => {
    glassTints.forEach(([gName, gHex, gOp], gi) => {
      metalTrims.forEach(([mName, mHex, mRough], mi) => {
        list.push({
          id: `ves-${vessel}-${gi}-${mi}`,
          title: `${vessel[0].toUpperCase() + vessel.slice(1)} · ${gName}`,
          subtitle: `${mName} frame`,
          category: 'vessels',
          swatch: hexStr(gHex),
          patch: { vessel },
          overrides: {
            glassTint: gHex,
            glassOpacity: gOp,
            metalColor: mHex,
            metalRoughness: mRough,
          },
        });
      });
    });
  });

  // ---------------------------------------------------------------------------
  // 4. 100 Pedestal Wood/Stone & Tabletop Finish Combinations
  // ---------------------------------------------------------------------------
  const pedestals = [
    ['American Walnut', 0xdec4aa, 0.6],
    ['Ebonized Oak', 0x45403d, 0.52],
    ['Cherry Burl', 0xbd795c, 0.48],
    ['Nordic Ash', 0xede3d3, 0.72],
    ['Smoked Maple', 0x8c7a69, 0.58],
    ['Carrara Marble', 0xf0f2f4, 0.22],
    ['Verde Alpi', 0x4d7362, 0.26],
    ['Aged Terracotta', 0xc27b59, 0.85],
    ['Raw Travertine', 0xd6c7b2, 0.8],
    ['Brushed Basalt', 0x5c6369, 0.74],
  ] as const;
  const tabletops = [
    ['Charcoal Slate', 0xaab4bc, 0.78, 0.08],
    ['Gallery Limestone', 0xe6e0d5, 0.86, 0.02],
    ['Obsidian Glass', 0x3b424a, 0.16, 0.42],
    ['Warm Linen Stone', 0xd9cbb8, 0.9, 0.02],
    ['Mossy Concrete', 0x9aa69a, 0.84, 0.05],
    ['Deep Graphite', 0x5a626b, 0.68, 0.18],
    ['Alabaster', 0xf2f0eb, 0.6, 0.04],
    ['Patina Bronze Table', 0x87775f, 0.42, 0.58],
    ['Storm Blue Slate', 0x768b9e, 0.72, 0.12],
    ['Espresso Slab', 0x594a3f, 0.62, 0.08],
  ] as const;

  pedestals.forEach(([pName, pHex, pRough], pi) => {
    tabletops.forEach(([tName, tHex, tRough, tMetal], ti) => {
      list.push({
        id: `st-${pi}-${ti}`,
        title: `${pName} Base`,
        subtitle: `on ${tName}`,
        category: 'stands',
        swatch: hexStr(pHex),
        patch: {},
        overrides: {
          pedestalColor: pHex,
          pedestalRoughness: pRough,
          tableColor: tHex,
          tableRoughness: tRough,
          tableMetalness: tMetal,
        },
      });
    });
  });

  // ---------------------------------------------------------------------------
  // 5. 120 Time, Sky & Astronomical Lighting Presets
  // ---------------------------------------------------------------------------
  const lightSeries = [
    ['Midnight Vigil', 0.2],
    ['Predawn Blue', 4.6],
    ['Alpenglow', 5.8],
    ['First Light', 6.3],
    ['Amber Sunrise', 6.9],
    ['Crisp Morning', 8.4],
    ['Botanical Studio', 10.2],
    ['High Noon', 12.4],
    ['Zenith Clarity', 13.8],
    ['Warm Afternoon', 15.6],
    ['Golden Hour', 16.9],
    ['Amber Dusk', 18.2],
    ['Crimson Sunset', 18.9],
    ['Civil Twilight', 19.6],
    ['Blue Hour', 20.4],
    ['Moonlit Mist', 21.8],
    ['Starlight', 22.9],
    ['Deep Equinox', 23.6],
    ['Solstice Glow', 17.4],
    ['Polar Dawn', 5.2],
  ] as const;
  const exposures = [
    ['Soft Matte', -0.14],
    ['Balanced', 0.0],
    ['Editorial Crisp', 0.08],
    ['Luminous', 0.16],
    ['Dramatic High', -0.06],
    ['Bright Greenhouse', 0.2],
  ] as const;

  lightSeries.forEach(([lName, hour], li) => {
    exposures.forEach(([eName, exp], ei) => {
      list.push({
        id: `lit-${li}-${ei}`,
        title: `${lName} · ${eName}`,
        subtitle: `${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')} solar`,
        category: 'lighting',
        swatch: hour < 5.5 || hour > 20 ? '#2b3e63' : hour < 7.5 || hour > 17.5 ? '#e39660' : '#d6e6f0',
        patch: { timeOfDay: hour, autoCycle: false, syncRealClock: false },
        overrides: { exposureOffset: exp },
      });
    });
  });

  // ---------------------------------------------------------------------------
  // 6. 100 Weather, Climate, Wind & Condensation Presets
  // ---------------------------------------------------------------------------
  const weatherBases: Array<[string, WeatherMode, number]> = [
    ['Calm Sunbeam', 'clear', 0.3],
    ['Warm Dry Breeze', 'clear', 0.65],
    ['Light Morning Mist', 'mist', 0.38],
    ['Thick Valley Fog', 'mist', 0.85],
    ['Gentle Drizzle', 'rain', 0.36],
    ['Steady Shower', 'rain', 0.68],
    ['Heavy Monsoon', 'rain', 0.96],
    ['Rolling Squall', 'storm', 0.72],
    ['Electric Tempest', 'storm', 1.0],
    ['Silent Flurry', 'snow', 0.42],
  ];
  const windLabels = [
    ['Still Air', 0.25, 0.75, 0.0],
    ['Soft Draft', 0.65, 0.9, 0.08],
    ['Brisk Breeze', 1.0, 1.0, 0.14],
    ['Gusting', 1.45, 1.15, 0.22],
    ['Gale Force', 1.9, 1.35, 0.3],
    ['Dewy Still', 0.4, 1.1, 0.38],
    ['Steamy', 0.55, 1.3, 0.48],
    ['Crisp Clear', 0.8, 0.65, 0.0],
    ['Veiled Haze', 0.7, 1.55, 0.25],
    ['High Humidity', 0.9, 1.25, 0.55],
  ] as const;

  weatherBases.forEach(([wName, mode, intensity], wi) => {
    windLabels.forEach(([wlName, windM, fogM, condB], li) => {
      list.push({
        id: `wth-${wi}-${li}`,
        title: `${wName} · ${wlName}`,
        subtitle: `${mode} · ${Math.round(intensity * 100)}% intensity`,
        category: 'weather',
        swatch: mode === 'storm' ? '#4a5666' : mode === 'rain' ? '#638099' : mode === 'snow' ? '#d2e2ed' : mode === 'mist' ? '#9cb2b8' : '#e0cc84',
        patch: { weather: mode, weatherIntensity: intensity },
        overrides: {
          windMultiplier: windM,
          fogMultiplier: fogM,
          condensationBoost: condB,
        },
        mistBurst: mode === 'mist' || condB >= 0.38,
      });
    });
  });

  // ---------------------------------------------------------------------------
  // 7. 80 Aquatic, Waterfall, Koi & Butterfly Configurations
  // ---------------------------------------------------------------------------
  const waters = [
    ['Jade Spring', 0x3a8584, 0x13383d, 0x9bd7de],
    ['Glacial Teal', 0x5aa6b8, 0x1a4857, 0xb8eaf5],
    ['Emerald Pool', 0x397d65, 0x103328, 0x8ad1b6],
    ['Blackwater Tea', 0x5e4d3a, 0x241d15, 0xc4b5a0],
    ['Sapphire Grotto', 0x3f71a6, 0x122640, 0x94c2f0],
    ['Mineral Opal', 0x7aaeb0, 0x2a5459, 0xd4f2f2],
    ['Amber Brook', 0x8a744d, 0x362b1a, 0xebd7b5],
    ['Moonlit Silver', 0x6f8799, 0x1e2c38, 0xcfe2f0],
  ] as const;
  const faunaPacks: Array<[string, [number, number], Array<{ body: number; accent: number }>]> = [
    ['Kohaku Koi & Saffron', [0xf5be5b, 0xf7e3a6], [{ body: 0xe36634, accent: 0xfaf6f0 }, { body: 0xf4f0e8, accent: 0xd94c26 }, { body: 0xeab03f, accent: 0xfcf7eb }]],
    ['Showa Koi & Sky Blue', [0x8bc3e8, 0xe8f3fa], [{ body: 0xd94326, accent: 0x212426 }, { body: 0xf4f4f0, accent: 0xd95f26 }, { body: 0xf2b738, accent: 0x2b2e33 }]],
    ['Platinum Koi & Pearl', [0xf2f4f7, 0xdde8f2], [{ body: 0xf2f5f7, accent: 0xdde3e8 }, { body: 0xe8ecf0, accent: 0xc2ccd6 }, { body: 0xdce4eb, accent: 0xfafcff }]],
    ['Yamabuki & Monarch', [0xf08c32, 0xffd066], [{ body: 0xf0b83a, accent: 0xfff5d4 }, { body: 0xe87b2c, accent: 0xffd89c }, { body: 0xf5d056, accent: 0xfcfaf2 }]],
    ['Moon Moth & Jade', [0x76e8db, 0xc9f7f2], [{ body: 0x5ab8b0, accent: 0xe0fffb }, { body: 0xdcf7f5, accent: 0x3b8c85 }, { body: 0x82d6c8, accent: 0xffffff }]],
    ['Coral Koi & Blush', [0xf5b3c4, 0xfce0e8], [{ body: 0xe87474, accent: 0xfaf0f0 }, { body: 0xf5b3a6, accent: 0xd65445 }, { body: 0xf7e1dc, accent: 0xe6847e }]],
    ['Sumi Koi & Violet', [0xa88ee3, 0xe2d6fa], [{ body: 0x383c45, accent: 0xd94c2e }, { body: 0x525866, accent: 0xf2efe9 }, { body: 0x2f343d, accent: 0xe8b54f }]],
    ['Sanke Koi & Lime', [0xa8e06c, 0xe4f7c8], [{ body: 0xf2efe9, accent: 0xd9482e }, { body: 0xe36236, accent: 0xf5d26c }, { body: 0xd9a845, accent: 0xfaf7ef }]],
    ['Rose Gold & Ivory', [0xe6b593, 0xfaeadc], [{ body: 0xd99b7c, accent: 0xfcf5f0 }, { body: 0xebbfa9, accent: 0xc97b5d }, { body: 0xf2d0bf, accent: 0xffffff }]],
    ['Indigo Morpho & Gold', [0x4c7de8, 0x99bfff], [{ body: 0x456da3, accent: 0xe8ecf2 }, { body: 0xe0b34c, accent: 0xfcf7eb }, { body: 0x628cd1, accent: 0xdde9fa }]],
  ];

  waters.forEach(([wName, shallow, deep, wfCol], wi) => {
    faunaPacks.forEach(([fName, bf, koi], fi) => {
      list.push({
        id: `aq-${wi}-${fi}`,
        title: `${wName} · ${fName}`,
        subtitle: 'Water optics & living fauna',
        category: 'aquatic',
        swatch: hexStr(shallow),
        patch: {},
        overrides: {
          waterShallow: shallow,
          waterDeep: deep,
          waterfallColor: wfCol,
          waterfallSpeed: 0.75 + (wi % 4) * 0.28,
          butterflyColors: bf,
          koiPalette: koi,
        },
      });
    });
  });

  // ---------------------------------------------------------------------------
  // 8. 50 Macro Camera Angles, Lenses & Turntable Motions
  // ---------------------------------------------------------------------------
  const angles: Array<[string, [number, number, number], [number, number, number]]> = [
    ['Hero Three-Quarter', [2.8, 2.35, 11.1], [0.0, 1.35, 0.0]],
    ['Front Museum Symmetry', [0.0, 2.0, 11.8], [0.0, 1.3, 0.0]],
    ['Top-Down Zen Bowl', [0.0, 10.6, 2.2], [0.0, 0.4, 0.0]],
    ['Low Dramatic Pedestal', [-2.2, 0.15, 9.6], [0.0, 1.55, 0.0]],
    ['Bonsai Crown Macro', [1.45, 2.95, 4.4], [-0.3, 1.65, -0.3]],
    ['Waterfall Crest', [2.4, 1.85, 3.2], [0.98, 0.4, -0.25]],
    ['Koi Basin Close-Up', [3.0, 1.35, 3.9], [0.92, -0.05, 0.88]],
    ['Lantern Evening Glow', [-1.35, 0.82, 3.9], [0.14, 0.2, 1.38]],
    ['Soil Strata Study', [0.0, -0.45, 7.2], [0.0, -0.45, 0.0]],
    ['Rear Cliff Overlook', [-2.9, 3.2, -9.8], [0.0, 1.15, 0.0]],
  ];
  const lenses: Array<[string, number, boolean, number]> = [
    ['32mm Wide', 44, false, 0.55],
    ['50mm Natural', 36, false, 0.55],
    ['85mm Portrait', 26, false, 0.55],
    ['Slow Turntable', 36, true, 0.45],
    ['Brisk Turntable', 36, true, 1.1],
  ];

  angles.forEach(([aName, pos, tgt], ai) => {
    lenses.forEach(([lName, fov, orbit, speed], li) => {
      list.push({
        id: `cam-${ai}-${li}`,
        title: `${aName} · ${lName}`,
        subtitle: `${fov}° FOV${orbit ? ' · auto-orbit' : ''}`,
        category: 'cameras',
        patch: { autoOrbit: orbit },
        overrides: { fov, autoRotateSpeed: speed },
        camera: { position: pos, target: tgt, fov },
      });
    });
  });

  return list;
}

export const FEATURE_CATALOG: CatalogFeature[] = buildFeatureCatalog();
export const FEATURE_CATALOG_COUNT = FEATURE_CATALOG.length;
