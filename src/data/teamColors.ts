const CONSTRUCTOR_COLORS: Record<string, string> = {
  // 2024–2026 Current & Recent Grid
  mclaren: '#FF8000',
  mercedes: '#27F4D2',
  ferrari: '#E8002D',
  red_bull: '#3671C6',
  williams: '#64C4FF',
  aston_martin: '#229971',
  alpine: '#FF87BC',
  haas: '#B6BABD',
  rb: '#6692FF',
  racing_bulls: '#6692FF',
  sauber: '#52E252',
  kick_sauber: '#52E252',
  audi: '#F50537',
  cadillac: '#D4AF37',

  // Historical Constructors (2010s–2023)
  alphatauri: '#5E8FAA',
  toro_rosso: '#469BFF',
  alfa: '#C92D4B',
  renault: '#FFF500',
  racing_point: '#F596C8',
  force_india: '#F596C8',
  lotus_f1: '#CFB53B',
  manor: '#ED1C24',
  marussia: '#6E0000',
  caterham: '#005030',
  hrt: '#A6904F',
  virgin: '#CC0000',
  brawn: '#B8FF00',
  bmw_sauber: '#1E5BC6',
  toyota: '#E60012',
  honda: '#E6E6E6',
  super_aguri: '#FF4F4F',
  spyker: '#FF6600',
  midland: '#C8102E',
  jordan: '#F7D117',
  bar: '#D8D8D8',
  jaguar: '#006F3C',
  minardi: '#8E8E93',
  arrows: '#FF7F00',
  prost: '#0055A4',
  benetton: '#00A3E0',
  stewart: '#E5E7EB',
  tyrrell: '#2563EB',
  ligier: '#3B82F6',
  brabham: '#60A5FA',
  team_lotus: '#EAB308',
  cooper: '#15803D',
  brm: '#047857',
  matra: '#38BDF8',
  march: '#F97316',
  maserati: '#DC2626',
  vanwall: '#16A34A',
};

const FALLBACK_PALETTE = [
  '#38BDF8',
  '#F97316',
  '#A855F7',
  '#10B981',
  '#F43F5E',
  '#EAB308',
  '#14B8A6',
  '#6366F1',
  '#EC4899',
  '#84CC16',
];

export function getConstructorColor(constructorId: string, name?: string): string {
  const key = constructorId.toLowerCase().trim();
  if (CONSTRUCTOR_COLORS[key]) {
    return CONSTRUCTOR_COLORS[key];
  }
  const normalizedName = (name ?? '').toLowerCase();
  if (normalizedName.includes('audi')) return CONSTRUCTOR_COLORS.audi;
  if (normalizedName.includes('cadillac')) return CONSTRUCTOR_COLORS.cadillac;
  if (normalizedName.includes('racing bulls') || normalizedName.includes('rb f1')) {
    return CONSTRUCTOR_COLORS.rb;
  }
  if (normalizedName.includes('sauber')) return CONSTRUCTOR_COLORS.sauber;
  if (normalizedName.includes('mclaren')) return CONSTRUCTOR_COLORS.mclaren;
  if (normalizedName.includes('mercedes')) return CONSTRUCTOR_COLORS.mercedes;
  if (normalizedName.includes('ferrari')) return CONSTRUCTOR_COLORS.ferrari;
  if (normalizedName.includes('red bull')) return CONSTRUCTOR_COLORS.red_bull;
  if (normalizedName.includes('williams')) return CONSTRUCTOR_COLORS.williams;
  if (normalizedName.includes('aston martin')) return CONSTRUCTOR_COLORS.aston_martin;
  if (normalizedName.includes('alpine')) return CONSTRUCTOR_COLORS.alpine;
  if (normalizedName.includes('haas')) return CONSTRUCTOR_COLORS.haas;

  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_PALETTE[hash % FALLBACK_PALETTE.length];
}

export function getConstructorShortName(name: string): string {
  return name
    .replace(/\s+F1\s+Team$/i, '')
    .replace(/\s+Racing$/i, '')
    .replace(/\s+Formula\s+1\s+Team$/i, '')
    .replace(/^Scuderia\s+/i, '')
    .replace(/^Oracle\s+/i, '')
    .replace(/^Stake\s+F1\s+Team\s+/i, '')
    .trim();
}

const GP_CODE_MAP: Array<[RegExp, string, string]> = [
  [/australian/i, 'AUS', 'Australia'],
  [/bahrain/i, 'BHR', 'Bahrain'],
  [/saudi/i, 'SAU', 'Saudi Arabia'],
  [/chinese/i, 'CHN', 'China'],
  [/japanese/i, 'JPN', 'Japan'],
  [/miami/i, 'MIA', 'Miami'],
  [/emilia/i, 'EMI', 'Imola'],
  [/monaco/i, 'MON', 'Monaco'],
  [/spanish/i, 'ESP', 'Spain'],
  [/madrid/i, 'MAD', 'Madrid'],
  [/canadian/i, 'CAN', 'Canada'],
  [/austrian/i, 'AUT', 'Austria'],
  [/british/i, 'GBR', 'Britain'],
  [/hungarian/i, 'HUN', 'Hungary'],
  [/belgian/i, 'BEL', 'Belgium'],
  [/dutch/i, 'NED', 'Netherlands'],
  [/italian/i, 'ITA', 'Italy'],
  [/azerbaijan/i, 'AZE', 'Baku'],
  [/singapore/i, 'SGP', 'Singapore'],
  [/united states/i, 'USA', 'Austin'],
  [/mexico/i, 'MEX', 'Mexico'],
  [/s[aã]o paulo|brazilian/i, 'BRA', 'Brazil'],
  [/las vegas/i, 'LVG', 'Las Vegas'],
  [/qatar/i, 'QAT', 'Qatar'],
  [/abu dhabi/i, 'ABU', 'Abu Dhabi'],
  [/french/i, 'FRA', 'France'],
  [/german/i, 'GER', 'Germany'],
  [/portuguese/i, 'POR', 'Portugal'],
  [/turkish/i, 'TUR', 'Turkey'],
  [/russian/i, 'RUS', 'Russia'],
  [/styrian/i, 'STY', 'Styria'],
  [/tuscan/i, 'TUS', 'Tuscany'],
  [/eifel/i, 'EIF', 'Eifel'],
  [/sakhir/i, 'SKH', 'Sakhir'],
  [/70th/i, '70A', '70th Anniv.'],
  [/malaysian/i, 'MAL', 'Malaysia'],
  [/korean/i, 'KOR', 'Korea'],
  [/indian/i, 'IND', 'India'],
  [/european/i, 'EUR', 'Europe'],
  [/san marino/i, 'SMR', 'San Marino'],
  [/argentine/i, 'ARG', 'Argentina'],
  [/south african/i, 'RSA', 'South Africa'],
  [/pacific/i, 'PAC', 'Pacific'],
];

export function getGrandPrixMeta(raceName: string, country: string): { code: string; shortName: string } {
  for (const [pattern, code, shortName] of GP_CODE_MAP) {
    if (pattern.test(raceName)) {
      return { code, shortName };
    }
  }
  const cleaned = raceName.replace(/\s*Grand Prix$/i, '').trim() || country;
  const code = cleaned.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'GP';
  return { code, shortName: cleaned };
}

export function formatPoints(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (Number.isInteger(rounded)) {
    return String(rounded);
  }
  return rounded.toFixed(1).replace(/\.0$/, '');
}
