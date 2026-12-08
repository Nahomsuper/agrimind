// Ethiopian agricultural context: regions, crops, seasons, calendar, recommendations.

export interface RegionInfo {
  name: string;
  capital: string;
  latitude: number;
  longitude: number;
  altitude?: number;
  /** Broad agro-ecology / conditions notes */
  conditions: string;
  commonCrops: string[];
}

export const REGIONS: RegionInfo[] = [
  { name: 'Addis Ababa', capital: 'Addis Ababa', latitude: 9.03, longitude: 38.74, altitude: 2444, conditions: 'Cool highland city; peri-urban horticulture; mild seasonal rainfall.', commonCrops: ['Potato', 'Cabbage', 'Carrot', 'Lettuce', 'Maize', 'Onion'] },
  { name: 'Amhara', capital: 'Bahir Dar', latitude: 11.6, longitude: 37.38, altitude: 1810, conditions: 'Highland and midland farming; Lake Tana shore; good grain belt; meher/kiremt rains.', commonCrops: ['Teff', 'Wheat', 'Barley', 'Maize', 'Sorghum', 'Faba bean', 'Chickpea', 'Lentil', 'Coffee'] },
  { name: 'Oromia', capital: 'Finfinnee', latitude: 8.54, longitude: 39.27, altitude: 2400, conditions: 'Largest agricultural region; highland grains, coffee, enset, livestock; varied agro-ecology.', commonCrops: ['Teff', 'Maize', 'Wheat', 'Sorghum', 'Barley', 'Coffee', 'Enset', 'Horse bean', 'Khat'] },
  { name: 'Tigray', capital: 'Mekelle', latitude: 13.5, longitude: 39.47, altitude: 2130, conditions: 'Northern highlands; erratic rainfall; grains; historic terracing and irrigation.', commonCrops: ['Teff', 'Sorghum', 'Maize', 'Barley', 'Wheat', 'Faba bean', 'Chickpea', 'Sesame'] },
  { name: 'Sidama', capital: 'Hawassa', latitude: 7.06, longitude: 38.48, altitude: 1710, conditions: 'Southern rift; coffee heartland; enset; horticulture; two rainy seasons.', commonCrops: ['Coffee', 'Enset', 'Maize', 'Sweet potato', 'Banana', 'Khat', 'Potato'] },
  { name: 'Southern Nations, Nationalities and Peoples', capital: 'Awasa', latitude: 7.06, longitude: 38.48, altitude: 1710, conditions: 'Diverse agro-ecology; coffee, enset, maize; two rainy seasons.', commonCrops: ['Coffee', 'Enset', 'Maize', 'Teff', 'Sorghum', 'Sweet potato'] },
  { name: 'South West Ethiopia Peoples', capital: 'Bonga', latitude: 7.28, longitude: 36.23, altitude: 1710, conditions: 'Humid southwest; coffee forest; spices; high rainfall.', commonCrops: ['Coffee', 'Maize', 'Sorghum', 'Enset', 'Spices', 'Banana', 'Sweet potato'] },
  { name: 'South Ethiopia', capital: 'Hawassa', latitude: 7.06, longitude: 38.48, altitude: 1710, conditions: 'Southern highlands; mixed grains; coffee; horticulture.', commonCrops: ['Maize', 'Teff', 'Wheat', 'Coffee', 'Potato', 'Sweet potato'] },
  { name: 'Central Ethiopia', capital: 'Addis Ababa', latitude: 9.03, longitude: 38.74, altitude: 2444, conditions: 'Central highlands; grains; coffee; peri-urban vegetables.', commonCrops: ['Teff', 'Maize', 'Wheat', 'Barley', 'Coffee', 'Potato'] },
  { name: 'Afar', capital: 'Semera', latitude: 11.79, longitude: 41.01, altitude: 400, conditions: 'Arid lowland; pastoralism; irrigation along Awash; sorghum; high heat; low rainfall.', commonCrops: ['Sorghum', 'Maize', 'Sesame', 'Onion', 'Tomato', 'Dates'] },
  { name: 'Somali', capital: 'Jijiga', latitude: 9.35, longitude: 42.79, altitude: 1640, conditions: 'Semi-arid pastoral lowlands; sorghum; irrigated horticulture; erratic rainfall.', commonCrops: ['Sorghum', 'Maize', 'Sesame', 'Onion', 'Tomato', 'Banana'] },
  { name: 'Benishangul-Gumuz', capital: 'Asosa', latitude: 10.07, longitude: 34.53, altitude: 1530, conditions: 'Western lowlands; sesame; sorghum; maize; increasing commercial agriculture.', commonCrops: ['Sesame', 'Sorghum', 'Maize', 'Coffee', 'Faba bean', 'Soybean'] },
  { name: 'Gambela', capital: 'Gambela', latitude: 8.25, longitude: 34.59, altitude: 526, conditions: 'Fertile western lowlands; high rainfall; sorghum; maize; livestock.', commonCrops: ['Maize', 'Sorghum', 'Rice', 'Sesame', 'Cassava', 'Banana'] },
  { name: 'Harari', capital: 'Harar', latitude: 9.31, longitude: 42.12, altitude: 1885, conditions: 'Small enclave; horticulture; khat; spices; peri-urban farming.', commonCrops: ['Khat', 'Sorghum', 'Maize', 'Vegetables', 'Coffee'] },
  { name: 'Dire Dawa', capital: 'Dire Dawa', latitude: 9.59, longitude: 41.86, altitude: 1200, conditions: 'Semi-arid; irrigation from Dire Dawa; horticulture; sorghum; maize.', commonCrops: ['Sorghum', 'Maize', 'Onion', 'Tomato', 'Papaya', 'Citrus'] },
];

export const REGION_NAMES = REGIONS.map((r) => r.name);

export function regionInfo(name: string): RegionInfo | undefined {
  return REGIONS.find((r) => r.name === name);
}

export interface CropInfo {
  name: string;
  nameAm: string;
  category: 'cereal' | 'pulse' | 'oilseed' | 'vegetable' | 'fruit' | 'industrial' | 'root' | 'tree' | 'spice' | 'fiber' | 'other';
  /** Seasons when planting typically happens in Ethiopia */
  planting: string;
  harvest: string;
  notes: string;
}

export const CROPS: CropInfo[] = [
  { name: 'Teff', nameAm: 'ጤፍ', category: 'cereal', planting: 'Belg Feb–Mar (small teff) or Meher kiremt Jun–Jul', harvest: 'Belg Jun or Meher Oct–Nov', notes: 'Ethiopia’s staple cereal; fine seedbed; waterlogging-sensitive; highland.' },
  { name: 'Maize', nameAm: 'በቆሎ', category: 'cereal', planting: 'Meher kiremt Jun–Jul; Belg Feb–Mar in Belg areas', harvest: 'Meher Sep–Oct; Belg Jun', notes: 'Widely grown; responds to fertilizer; stalk borer, fall armyworm, leaf blights; irrigation in dry spells.' },
  { name: 'Wheat', nameAm: 'ስንዴ', category: 'cereal', planting: 'Meher kiremt Jun–Jul (highland Meher); Belg Feb–Apr (Belg wheat)', harvest: 'Meher Dec; Belg Jun–Jul', notes: 'Bread/durum; highland; rust diseases; good seedbed.' },
  { name: 'Sorghum', nameAm: 'ማሽላ', category: 'cereal', planting: 'Meher kiremt Jun–Jul', harvest: 'Oct–Nov', notes: 'Drought tolerant; lowland/midland; birds; head mold in wet weather.' },
  { name: 'Barley', nameAm: 'ገብስ', category: 'cereal', planting: 'Belg Feb–Mar or Meher Jun–Jul highlands', harvest: 'Belg Jun–Jul or Meher Dec', notes: 'Highland; cool season; malt/traditional beverages; rust.' },
  { name: 'Coffee', nameAm: 'ቡና', category: 'tree', planting: 'Seedbed Feb; transplant Jun; perennial', harvest: 'Meher Oct–Jan', notes: 'Ethiopia’s flagship export; shade in some systems; coffee berry disease, leaf rust; highland.' },
  { name: 'Enset', nameAm: 'እንሰት', category: 'root', planting: 'Any moist season; perennial', harvest: '3–5+ years', notes: '“False banana”; staple in southern highlands; bacterial wilt; intercropping.' },
  { name: 'Faba bean', nameAm: 'ባቄላ', category: 'pulse', planting: 'Belg Feb–Mar or Meher Jun', harvest: 'Belg Jun–Jul or Meher Dec', notes: 'Cool highland; nitrogen fixation; chocolate spot, rust; rotation.' },
  { name: 'Horse bean', nameAm: 'ባቄላ', category: 'pulse', planting: 'Belg Feb–Mar', harvest: 'Jun', notes: 'Cool-season pulse; highland.' },
  { name: 'Chickpea', nameAm: 'ሽምብራ', category: 'pulse', planting: 'Belg Feb–Mar', harvest: 'Jun–Jul', notes: 'Cool-season; rotation; ascochyta; wilt.' },
  { name: 'Lentil', nameAm: 'ምስር', category: 'pulse', planting: 'Belg Feb–Mar', harvest: 'Jun', notes: 'Cool-season; short duration; rotation.' },
  { name: 'Haricot bean', nameAm: 'ባቄላ (የአተር)', category: 'pulse', planting: 'Belg Feb–Mar or kiremt Jun', harvest: 'Belg Jun or Meher Oct', notes: 'Common bean; export market; angular leaf spot; mosaic.' },
  { name: 'Field pea', nameAm: 'አተር', category: 'pulse', planting: 'Belg Feb–Mar', harvest: 'Jun', notes: 'Cool-season; rotation; highland.' },
  { name: 'Soybean', nameAm: 'አኩሪ አተር', category: 'pulse', planting: 'Kiremt Jun–Jul', harvest: 'Sep–Oct', notes: 'Warm-season; lowland; rhizobia inoculation.' },
  { name: 'Sesame', nameAm: 'ሰሊጥ', category: 'oilseed', planting: 'Kiremt Jun–Jul', harvest: 'Sep–Oct', notes: 'Export crop; drought tolerant; phytophthora; birds.' },
  { name: 'Sunflower', nameAm: 'ሱፍ', category: 'oilseed', planting: 'Kiremt Jun–Jul or Belg', harvest: 'Sep–Oct', notes: 'Oilseed; rotation; head rot.' },
  { name: 'Groundnut', nameAm: 'ኦክራ', category: 'oilseed', planting: 'Kiremt Jun–Jul', harvest: 'Sep–Oct', notes: 'Warm lowland; sandy loam; rosette virus; aflatoxin care at drying.' },
  { name: 'Potato', nameAm: 'ድንች', category: 'root', planting: 'Belg Feb–Mar or kiremt', harvest: '90–120 days after planting', notes: 'Cool highland; late blight; seed tuber quality; rotation.' },
  { name: 'Sweet potato', nameAm: 'ስኳር ድንች', category: 'root', planting: 'Kiremt Jun or Belg', harvest: '3–4 months', notes: 'Warm; vines; weevils; drought tolerant.' },
  { name: 'Cassava', nameAm: 'ሙቅቶ', category: 'root', planting: 'Kiremt Jun–Jul', harvest: '8–12 months', notes: 'Lowland; drought tolerant; mosaic; stakes.' },
  { name: 'Onion', nameAm: 'ሽንኩርት', category: 'vegetable', planting: 'Belg seedbed Feb; transplant Apr; or kiremt', harvest: '3–4 months after transplant', notes: 'Irrigated; thrips; purple blotch; bulb quality.' },
  { name: 'Tomato', nameAm: 'ቲማቲም', category: 'vegetable', planting: 'Belg Feb–Mar or kiremt', harvest: '70–90 days', notes: 'Irrigated; blights; fruit worms; staking.' },
  { name: 'Cabbage', nameAm: 'ጎመን', category: 'vegetable', planting: 'Belg or kiremt', harvest: '70–90 days', notes: 'Cool; diamondback moth; rotation.' },
  { name: 'Carrot', nameAm: 'ካሮት', category: 'vegetable', planting: 'Belg or kiremt', harvest: '70–80 days', notes: 'Cool; loose soil; root fly.' },
  { name: 'Lettuce', nameAm: 'ሰላጣ', category: 'vegetable', planting: 'Cool periods', harvest: '45–60 days', notes: 'Highland peri-urban; irrigation.' },
  { name: 'Banana', nameAm: 'ሙዝ', category: 'fruit', planting: 'Any moist season; perennial', harvest: '9–12 months', notes: 'Irrigated; sigatoka; weevil; southern/western.' },
  { name: 'Mango', nameAm: 'ማንጎ', category: 'fruit', planting: 'Perennial; grafted', harvest: 'Oct–Jan (regional)', notes: 'Lowland; anthracnose; fruit fly; irrigation in dry season.' },
  { name: 'Avocado', nameAm: 'አቮካዶ', category: 'fruit', planting: 'Perennial; grafted', harvest: 'Regional', notes: 'Highland; dieback; patience.' },
  { name: 'Papaya', nameAm: 'ፓፓያ', category: 'fruit', planting: 'Any warm season', harvest: '6–9 months', notes: 'Lowland; ringspot; irrigation.' },
  { name: 'Citrus', nameAm: 'አዳኝ', category: 'fruit', planting: 'Perennial; grafted', harvest: 'Regional', notes: 'Midland; citrus canker; irrigation.' },
  { name: 'Khat', nameAm: 'ጫት', category: 'other', planting: 'Perennial; stem cuttings', harvest: 'Continuous harvest', notes: 'Eastern/southern highlands; water-demanding.' },
  { name: 'Sugarcane', nameAm: 'ስኳር ሰርፍ', category: 'industrial', planting: 'Kiremt', harvest: '12–18 months', notes: 'Irrigated; water-intensive; lowland.' },
  { name: 'Cotton', nameAm: 'ጥጥ', category: 'fiber', planting: 'Kiremt Jun–Jul', harvest: '5–6 months', notes: 'Lowland irrigated; bollworm.' },
  { name: 'Cardamom', nameAm: 'ካርዳሞን', category: 'spice', planting: 'Shade; perennial', harvest: '2+ years', notes: 'Southwest humid highlands.' },
];

export const CROP_NAMES = CROPS.map((c) => c.name);

export interface SeasonInfo {
  key: 'bega' | 'belg' | 'kiremt' | 'meher';
  name: string;
  nameAm: string;
  /** Gregorian months (1-12) when this season/insight is relevant */
  months: number[];
  description: string;
}

export const SEASONS: SeasonInfo[] = [
  { key: 'bega', name: 'Bega (dry season)', nameAm: 'በጋ', months: [10, 11, 12, 1], description: 'Dry, cool season (Tahsas–Tirr). Harvesting Meher crops; irrigated farming; land preparation; Belg planning.' },
  { key: 'belg', name: 'Belg (small rains)', nameAm: 'በልግ', months: [2, 3, 4, 5], description: 'Short rains (Hamle–Sene). Belg planting; land preparation for Meher; weeding; disease watch as humidity rises.' },
  { key: 'kiremt', name: 'Kiremt (main rains)', nameAm: 'ቂረምት', months: [6, 7, 8, 9], description: 'Main rains (Sene–Meskerem). Meher planting and weeding; fertilizer timing; flood and waterlogging watch.' },
];

export function currentSeason(date = new Date()): SeasonInfo {
  const m = date.getMonth() + 1;
  if (m >= 6 && m <= 9) return SEASONS.find((s) => s.key === 'kiremt')!;
  if (m >= 2 && m <= 5) return SEASONS.find((s) => s.key === 'belg')!;
  return SEASONS.find((s) => s.key === 'bega')!;
}

export function currentMeherBelg(date = new Date()): 'meher' | 'belg' {
  const m = date.getMonth() + 1;
  return m >= 2 && m <= 9 ? 'meher' : 'belg';
}

export const MARKET_PRICE_CROPS = [
  'Teff', 'Maize', 'Wheat', 'Sorghum', 'Barley', 'Coffee', 'Faba bean', 'Chickpea', 'Lentil', 'Haricot bean',
  'Field pea', 'Sesame', 'Sunflower', 'Groundnut', 'Potato', 'Onion', 'Tomato', 'Cabbage', 'Banana', 'Mango',
  'Avocado', 'Enset', 'Khat', 'Sugarcane',
];

export const MARKETPLACE_CATEGORIES = [
  { key: 'seeds', label: 'Seeds & Seedlings', labelAm: 'ዘር' },
  { key: 'fertilizer', label: 'Fertilizer & Soil Amendments', labelAm: 'ማዳበሪያ' },
  { key: 'equipment', label: 'Farming Equipment', labelAm: 'እቃዎች' },
  { key: 'machinery', label: 'Machinery & Power', labelAm: 'ማሽኖች' },
  { key: 'produce', label: 'Produce & Crops', labelAm: 'ምርት' },
  { key: 'livestock', label: 'Livestock & Animal Inputs', labelAm: 'እንስሳት' },
  { key: 'tools', label: 'Tools & Supplies', labelAm: 'መሣሪያዎች' },
  { key: 'services', label: 'Agricultural Services', labelAm: 'አገልግሎት' },
] as const;

export const MARKETPLACE_CATEGORY_KEYS = MARKETPLACE_CATEGORIES.map((c) => c.key);

export const CONTENT_CATEGORIES = ['guide', 'seasonal', 'pest_disease', 'soil', 'market', 'policy', 'technology', 'extension'] as const;

export interface Recommendation {
  title: string;
  body: string;
  category: string;
}

/** Rule-based seasonal guidance when no AI provider is configured. Clearly labeled, not verified advice. */
export function seasonalRecommendations(opts: {
  region?: string | null;
  crops?: string[]; // active crop types
  date?: Date;
  language?: 'en' | 'am';
}): Recommendation[] {
  const season = currentSeason(opts.date);
  const crops = (opts.crops ?? []).map((c) => c.toLowerCase());
  const recs: Recommendation[] = [];
  const region = regionInfo(opts.region ?? '');
  const regionCrops = region?.commonCrops ?? [];

  if (season.key === 'kiremt') {
    recs.push({
      title: 'Prepare for Meher planting and protect against waterlogging',
      body: 'Main rains are underway. Plant Meher teff, maize, sorghum, wheat and barley in a well-prepared seedbed; keep field drainage clear; scout for armyworm, stalk borer, rust and leaf spots; apply fertilizer according to soil test and crop stage.',
      category: 'seasonal',
    });
    recs.push({
      title: 'Timely weeding protects yield',
      body: 'Weeds compete most strongly in the first 3–5 weeks. Weed teff and maize fields in stages; avoid working wet fields that compact soil.',
      category: 'field_operations',
    });
  } else if (season.key === 'belg') {
    recs.push({
      title: 'Use Belg rains for short-cycle crops',
      body: 'Plant Belg maize, teff, wheat, barley, pulses, onion and potato where rainfall permits; prepare land early for Meher; check seed quality.',
      category: 'seasonal',
    });
    recs.push({
      title: 'Watch rising humidity for disease',
      body: 'Rust, blight and leaf spots increase as humidity rises. Scout weekly; remove infected leaves; ensure spacing and airflow; consult your local extension officer on registered protectant options.',
      category: 'pest_disease',
    });
  } else {
    recs.push({
      title: 'Harvest, dry and store Meher produce safely',
      body: 'Meher harvesting is underway in many areas. Dry grain to safe moisture before storage; clean stores; protect against weevils and rodents; record yields.',
      category: 'post_harvest',
    });
    recs.push({
      title: 'Plan Belg and irrigated crops',
      body: 'Dry season suits irrigated vegetables, onion, potato and land preparation. Plan Belg planting; check irrigation water quality; test soil.',
      category: 'seasonal',
    });
  }

  if (crops.some((c) => c.includes('teff'))) {
    recs.push({ title: 'Teff crop care', body: 'Keep teff fields free of waterlogging and weeds; scout for shoot fly and rust; harvest at physiological maturity and dry thoroughly before storage.', category: 'crop' });
  }
  if (crops.some((c) => c.includes('coffee'))) {
    recs.push({ title: 'Coffee orchard care', body: 'Maintain shade, prune, stump and sanitation; scout for coffee berry disease, leaf rust and berry borer; harvest ripe red cherries selectively; dry parchment carefully.', category: 'crop' });
  }
  if (crops.some((c) => c.includes('maize'))) {
    recs.push({ title: 'Maize scouting', body: 'Scout weekly for fall armyworm on whorls, stalk borer, streak virus, rust and blights; ensure adequate nitrogen at knee-high stage; irrigate if silking occurs in dry spell.', category: 'crop' });
  }
  if (crops.some((c) => c.includes('wheat')) || crops.some((c) => c.includes('barley'))) {
    recs.push({ title: 'Small-grain disease watch', body: 'Scout for rust (stem, leaf, yellow), powdery mildew and blotch; avoid excess nitrogen late; harvest at correct moisture.', category: 'crop' });
  }
  if (crops.some((c) => c.includes('sorghum'))) {
    recs.push({ title: 'Sorghum management', body: 'Scout for shoot fly, stem borer, head bugs and head mold; harvest promptly when ripe in wet weather; dry well.', category: 'crop' });
  }

  if (regionCrops.length && !crops.length) {
    recs.push({
      title: `Crops common in ${region?.name ?? 'your region'}`,
      body: `Consider regionally suited crops such as ${regionCrops.slice(0, 5).join(', ')}. Confirm variety and planting windows with your local extension officer and local market demand.`,
      category: 'regional',
    });
  }

  recs.push({
    title: 'Verify with local extension',
    body: 'These are general seasonal recommendations, not a substitute for advice from your local agricultural extension officer, regional Bureau of Agriculture, or Agricultural Transformation Institute (ATA). Conditions vary by altitude, soil and micro-climate.',
    category: 'trust',
  });

  if (opts.language === 'am') return seasonalRecommendationsAm(season.key);
  return recs.slice(0, 6);
}

/** Amharic fallback for the always-present seasonal recommendations (key titles/bodies). */
function seasonalRecommendationsAm(seasonKey: string): Recommendation[] {
  const trustAm: Recommendation = {
    title: 'ከአካባቢዎ የእርሻ አማካሪ ያረጋግጡ',
    body: 'እነዚህ አጠቃላይ የወቅት ምክሮች ናቸው፣ ለመስክዎ ልዩ ምክር አይደሉም። ከአካባቢዎ የእርሻ አማካሪ ቢሮ፣ የክልል እርሻ ቢሮ፣ ወይም የምርምር ማዕከል ጋር ያረጋግጡ። ከአፈር ምርመራ፣ አካባቢያዊ አየር፣ የዝርያ ምርጫ እና የገበያ ግምገማ ጋር ያነጻጽሩ።',
    category: 'trust',
  };
  const bySeason: Record<string, Recommendation[]> = {
    kiremt: [
      { title: 'ለመከር ተከስ እና ከመጥገብ ይጠብቁ', body: 'ቂረምት ዋና ዝናብ ነው። ጤፍ፣ በቆሎ፣ ማሽላ፣ ስንዴ፣ ገብስ እና ሌሎች ሰብሎችን በደንብ በተዘጋጀ መሬት ይዝሩ፤ የእርሻ መሬት እንዲጠራ ያድርጉ፤ ተባዮችን ይመልከቱ፤ ማዳበሪያን በሰብል ደረጃ እና አፈር ፍላጎት ይተገብሩ።', category: 'seasonal' },
      { title: 'አረም አስወግድ', body: 'አረም በመጀመሪያ 3–5 ሳምንታት ከፍተኛ ጉዳት ያደርሳል። ደረጃ በደረጃ ያስወግዱ፤ የበረዶ መሬት አያሰሩ።', category: 'field_operations' },
    ],
    belg: [
      { title: 'በበልግ አጭር ሰብሎችን ይዝሩ', body: 'በቂ ዝናብ ካለ በቆሎ፣ ጤፍ፣ ስንዴ፣ ገብስ፣ ጥራጥሬ፣ ሽንኩርትና ድንችን ይዝሩ፤ ለመከር መሬት ያዘጋጁ፤ ዘር ይመርጡ።', category: 'seasonal' },
      { title: 'እርጥበት ሲጨምር በሽታን ይጠብቁ', body: 'ዝገት፣ ብርቱካን የሚያመስል ነጠብጣብ፣ እና የቅጠል ቁስል ይጨምራሉ። ሳምንታት ውስጥ ይመልከቱ፤ የተበከሉ ቅጠሎችን ያስወግዱ፤ እርጥበት የሚቀንስ አየር ይፍጠሩ፤ ከአካባቢዎ አማካሪ ጋር ያረጋግጡ።', category: 'pest_disease' },
    ],
    bega: [
      { title: 'የመከርን ምርት ያግዙና ያከማቹ', body: 'በብዙ አካባቢዎች የመከር ማጨድ ጊዜ ነው። እህልን ከመጠምጠም አስቀድሞ ያደርቁ፤ ማከማቻን ያጽዱ፤ ከብልትና አይጥ ይጠብቁ፤ ምርትን ይመዝግቡ።', category: 'post_harvest' },
      { title: 'የበልግና በመስኖ ሰብሎችን ያቅዱ', body: 'ደረቅ ወቅት አትክልት፣ ሽንኩርት፣ ድንችና መሬት ማዘጋጀት የሚስማማ ነው። የበልግ መዝራቻ ያቅዱ፤ የመስኖ ውሃ ጥራት ያረጋግጡ፤ አፈር ይሞክሩ።', category: 'seasonal' },
    ],
  };
  const picked = (bySeason[seasonKey] ?? bySeason.bega).slice(0, 3);
  return [...picked, trustAm];
}
