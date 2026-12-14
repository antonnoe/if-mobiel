// engine/engine.js — gedeelde rekenlogica (UI-onafhankelijk)
// Exporteert alles via window.* voor gebruik in zowel index.html als AI-intake.

// ===== Data & constanten =====
const ZONES = [
  { id: 'med',    name: 'Méditerranée (zacht)',            hdd: 1400, cdd: 700,  pool_temp: 22, Tref: 12 },
  { id: 'ouest',  name: 'Zuid‑West / Atlantisch',          hdd: 1900, cdd: 350,  pool_temp: 20, Tref: 10 },
  { id: 'paris',  name: 'Noord / Parijs (Île‑de‑France)',  hdd: 2200, cdd: 250,  pool_temp: 19, Tref: 7  },
  { id: 'centre', name: 'Centraal / Bourgogne',            hdd: 2500, cdd: 200,  pool_temp: 19, Tref: 6  },
  { id: 'est',    name: 'Oost / Elzas‑Lotharingen',        hdd: 2800, cdd: 150,  pool_temp: 18, Tref: 5  },
  { id: 'mont',   name: 'Bergen (koel)',                   hdd: 3400, cdd:  50,  pool_temp: 17, Tref: 2  }
];

const PV_YIELD = { med: 1450, ouest: 1250, paris: 1150, centre: 1200, est: 1150, mont: 1100 };

// ===== Waarden uit Peil: één configuratieplek =====
// Alle standaardwaarden hieronder komen uit Peil (het parameterregister van Communities Abroad) of zijn
// als aanname gemarkeerd. Per waarde staan bron en jaar erbij. Peil-id's verwijzen naar peil/waarden.json;
// tests/peil.test.mjs bewaakt dat beide overeenkomen. Stand van de controle: PEIL_WAARDEN_STAND.
const PEIL_WAARDEN_STAND = '2026-12-14';

// Status: 'vastgesteld' = officiële bron, 'raming' = gemeten gemiddelde van een overheidsinstantie,
// 'aanname' = keuze van de tool (marktprijs of eigen koppeling), zichtbaar als standaard die de gebruiker kan aanpassen.
const PRIJS_INFO = {
  elec:      { waarde: 0.2001, status: 'vastgesteld', peilId: 'p.fr.energie.prijs_elektriciteit_trve',
               bron: 'CRE, tarief réglementé Bleu optie Base, 3 en 6 kVA, TTC, geldig sinds 1 augustus 2026',
               periode: 'tarief sinds 1 augustus 2026', periodeEinde: null,
               toelichting: 'Het abonnement (145,76 euro per jaar bij 3 kVA, 190,81 euro bij 6 kVA) komt er los bij; de tool rekent het niet mee.' },
  // Bron: CRE, open data prix repère de vente de gaz (OPEN_DATA_GRDF.xlsx), profiel verwarming (P012), part variable moyenne TTC,
  // december 2026: 0,16896 euro per gefactureerde kWh (PCS). Het abonnement (360,79 euro per jaar) komt er los bij.
  gas:       { waarde: 0.16896, status: 'aanname', peilId: 'p.fr.energie.prijs_gas_prix_repere',
               bron: 'CRE, prix repère gas voor het verwarmingsprofiel, december 2026, per gefactureerde kWh (PCS), TTC',
               periode: 'prix repère december 2026', periodeEinde: '2026-12-31',
               toelichting: 'Een gemiddelde, geen tarief: vul de kWh-prijs van je eigen contract in. Het abonnement (bij het prix repère 360,79 euro per jaar) komt er los bij; de tool rekent het niet mee. Gas wordt in Frankrijk per kWh afgerekend, zoals op je factuur. De tool rekent de gefactureerde kWh (PCS) om naar de kWh die de ketel benut (PCI), met de factor 1,11 uit de DPE-methode.' },
  // Bron: SDES DiDo, Conjoncture mensuelle de l'énergie, prix ménages pétrole, fioul domestique 2.000 tot 4.999 liter TTC,
  // maandgemiddelde november 2026: 165,53 euro per 100 liter. Per liter, zoals op de factuur.
  fioul:     { waarde: 1.6553, status: 'aanname', peilId: 'p.fr.energie.prijs_fioul',
               bron: 'SDES, gemiddelde huishoudprijs stookolie (levering 2.000 tot 4.999 liter), november 2026, TTC',
               periode: 'gemiddelde november 2026', periodeEinde: '2026-11-30' },
  // Bron: SDES DiDo, Conjoncture mensuelle de l'énergie, prix ménages bois, granulés en vrac, derde kwartaal 2026:
  // 397,14 euro per ton en 8,6335 euro per 100 kWh PCI (0,0863 euro per kWh PCI); 4,6 kWh PCI per kg.
  pellet:    { waarde: 0.397, status: 'aanname', peilId: 'p.fr.energie.prijs_pellets',
               bron: 'SDES, houtpellets los gestort, derde kwartaal 2026: 397,14 euro per ton, dat is 0,0863 euro per kWh PCI bij 4,6 kWh per kg',
               periode: 'derde kwartaal 2026', periodeEinde: '2026-09-30' },
  // Bron: ADEME open data, prix des combustibles bois, blokken geleverd 2025 (gemiddeld 45,6 euro per MWh PCI), geïndexeerd met
  // Eurostat HICP Frankrijk vaste brandstoffen (CP0454) oktober 2025 tot en met september 2026 (+2,15 procent): 0,047 euro per kWh PCI.
  wood:      { waarde: 85, status: 'aanname', peilId: 'p.fr.energie.prijs_hout',
               bron: 'ADEME, brandhout in blokken geleverd, prijs 2025 geïndexeerd naar oktober 2025 tot en met september 2026: circa 0,047 euro per kWh PCI',
               periode: 'oktober 2025 tot en met september 2026, raming', periodeEinde: '2026-09-30',
               toelichting: 'De omrekening naar euro per stère (1.800 kWh per stère) is een aanname van de tool.' },
  // Bron: SDES DiDo, Conjoncture mensuelle de l'énergie, prix ménages pétrole, propaan in tank, oktober 2026:
  // 0,179029 euro per kWh PCI (2.287,9955 euro per ton). Per liter bij 0,51 kg per liter en 12,78 kWh PCI per kg: 1,167 euro.
  propaan:   { waarde: 1.167, status: 'aanname', peilId: 'p.fr.energie.prijs_propaan',
               bron: 'SDES, propaan in tank, oktober 2026: 0,179029 euro per kWh PCI, omgerekend met 0,51 kg per liter (aanname van de tool)',
               periode: 'oktober 2026', periodeEinde: '2026-10-31' },
  // Bron: Brico Dépôt, Pétrole Combubase, bus van 20 liter, 52,90 euro, opgehaald 10-11-2026 (winkelprijs van één bouwmarktketen, geen overheidsbron).
  petroleum: { waarde: 2.65, status: 'aanname', peilId: 'p.fr.energie.prijs_petroleum',
               bron: 'Brico Dépôt, Pétrole Combubase, bus van 20 liter, 52,90 euro, opgehaald 10-11-2026 (winkelprijs, geen overheidsbron)', periode: null, periodeEinde: null }
};
const PRICE_DEFAULTS_USER = { elec: PRIJS_INFO.elec.waarde, gas: PRIJS_INFO.gas.waarde, fioul: PRIJS_INFO.fioul.waarde, pellet: PRIJS_INFO.pellet.waarde, wood: PRIJS_INFO.wood.waarde, propaan: PRIJS_INFO.propaan.waarde, petroleum: PRIJS_INFO.petroleum.waarde };
const ENERGY_UNITS        = { elec: '€/kWh', gas: '€/kWh', fioul: '€/L', pellet: '€/kg', wood: '€/stère', propaan: '€/L', petroleum: '€/L' };
// kWh die het toestel benut (PCI) per eenheid van de prijs. Bronnen: SDES DiDo (pellets 4,6 kWh PCI per kg, propaan 12,78 kWh PCI per kg;
// fioul 9,912 kWh PCI per liter volgens Peil, p.fr.energie.omrekenfactoren_kwh); aardgas: de prijs geldt per gefactureerde kWh (PCS), PCS = 1,11 x PCI (méthode 3CL-DPE 2021, par. 13.2.1.4),
// dus 1 kWh PCS levert 1/1,11 kWh PCI. Propaan per liter: 12,78 x 0,51 kg per liter (dichtheid: aanname van de tool). Hout en petroleum: aannames.
const GAS_PCS_PER_PCI     = 1.11;
const PROPAAN_KG_PER_LITER = 0.51;
const KWH_CONVERSION      = { elec: 1, gas: 1 / GAS_PCS_PER_PCI, fioul: 9.912, pellet: 4.6, wood: 1800, propaan: 12.78 * PROPAAN_KG_PER_LITER, petroleum: 10 };
// Tekst bij de prijzen, in gewone taal.
const PRIJS_UITLEG = 'Dit zijn standaardprijzen: pas ze aan naar je factuur (stookolie per liter, gas per kWh, zoals op de factuur). Elektriciteit volgt het officiële gereguleerde tarief (tarif réglementé, CRE, sinds 1 augustus 2026). De overige prijzen zijn recente officiële waarden en dus een aanname: stookolie het gemiddelde van november 2026 (SDES), aardgas het prix repère van december 2026 (CRE), pellets het derde kwartaal van 2026 (SDES), propaan oktober 2026 (SDES), hout oktober 2025 tot en met september 2026 (raming op basis van ADEME). Een abonnement rekent de tool niet mee: dat komt er los bij.';

// Terugleververgoeding voor het overschot van zonnepanelen (vente du surplus), tot en met 100 kWc.
// Bron: arrêté du 1er juin 2026 (NOR ECOR2609281A, JO n° 129 van 4 juni 2026): "Le montant de ce tarif d'achat TPa est égal à 1,1c€/kWh hors TVA";
// injectie boven 1.600 uur maal het vermogen krijgt geen tarief. Geldt voor contracten op aanvragen vanaf 5 juni 2026.
const TERUGLEVER_TARIEF        = 0.011;
const TERUGLEVER_PLAFOND_UREN  = 1600;

// Apparaatverbruik per jaar: raming, gemiddelde volgens ADEME. Het verbruik van uw eigen apparaten kan afwijken.
// bron A: ADEME, "Électricité: quels appareils consomment le plus", bijgewerkt 7 mei 2026.
// bron B: ADEME, panel ElecDom, mediaan over de meetjaren 2019 tot 2024.
const APPARATEN_PEIL_ID = 'p.fr.energie.apparaatverbruik_per_jaar';
const APPARATEN_UITLEG = 'Gemiddeld volgens ADEME, uw verbruik kan afwijken. Waar een apparaat geen ADEME-cijfer heeft (IT en kleine verbruikers) is het een aanname.';
const DEFAULT_APPLIANCES = [
  { key: 'fridge',   label: 'Koelkast/vriezer',       kwh: 315, on: true,  scales: false, status: 'raming',  bron: 'ADEME 2026, koel-vriescombinatie' },
  { key: 'wash',     label: 'Wassen/drogen',          kwh: 265, on: true,  scales: true,  status: 'raming',  bron: 'ADEME 2026, wasmachine 85 plus droger 180' },
  { key: 'dish',     label: 'Vaatwasser',              kwh: 133, on: true,  scales: true,  status: 'raming',  bron: 'ADEME ElecDom, mediaan' },
  { key: 'it',       label: 'IT & randapparatuur',     kwh: 150, on: true,  scales: true,  status: 'aanname', bron: 'eigen schatting van de tool' },
  { key: 'tv',       label: 'TV & media',              kwh: 155, on: true,  scales: true,  status: 'raming',  bron: 'ADEME 2026, televisie' },
  { key: 'small',    label: 'Kleine verbruikers',      kwh: 150, on: true,  scales: true,  status: 'aanname', bron: 'eigen schatting van de tool' },
  { key: 'lighting', label: 'Verlichting (LED)',        kwh: 89,  on: true,  scales: true,  status: 'raming',  bron: 'ADEME ElecDom, mediaan' }
];

const HEAT_MAIN_DEF = [
  { key: 'elec',   label: 'Elektrisch (direct)',   priceKey: 'elec'   },
  { key: 'hp',     label: 'Warmtepomp (SCOP)',     priceKey: 'elec'   },
  { key: 'gas',    label: 'Aardgas (ketel η)',     priceKey: 'gas'    },
  { key: 'propaan', label: 'Propaan (ketel η)',    priceKey: 'propaan' },
  { key: 'fioul',  label: 'Fioul/mazout (η)',      priceKey: 'fioul'  },
  { key: 'pellet', label: 'Houtpellets‑CV (η)',    priceKey: 'pellet' },
  { key: 'wood',   label: 'Hout‑CV (η)',           priceKey: 'wood'   }
];

const HEAT_AUX_DEF = [
  { key: 'none',      label: 'Geen bijverwarming',      priceKey: null        },
  { key: 'inverter',  label: 'Inverter‑airco (SCOP)',   priceKey: 'elec'      },
  { key: 'elec',      label: 'Elektrisch (direct)',     priceKey: 'elec'      },
  { key: 'pellet',    label: 'Houtpelletkachel (η)',    priceKey: 'pellet'    },
  { key: 'wood',      label: 'Houtkachel (η)',          priceKey: 'wood'      },
  { key: 'petroleum', label: 'Petroleumkachel (η)',     priceKey: 'petroleum' }
];

const DHW_TYPES_DEF = [
  { key: 'elec',  label: 'Boiler elektrisch',   priceKey: 'elec' },
  { key: 'gas',   label: 'Gasgeiser/ketel (η)', priceKey: 'gas'  },
  { key: 'hp',    label: 'WP‑boiler (SCOP)',    priceKey: 'elec' },
  { key: 'solar', label: 'Zonneboiler',         priceKey: null   }
];

const POOL_HEAT_DEF = [
  { key: 'none', label: 'Geen verwarming',    priceKey: null   },
  { key: 'elec', label: 'Elektrisch',         priceKey: 'elec' },
  { key: 'gas',  label: 'Gas (η)',            priceKey: 'gas'  },
  { key: 'hp',   label: 'Warmtepomp (SCOP)',  priceKey: 'elec' }
];

// U-waarden (W/m²K) per isolatieniveau. Bron: DPE-methode 3CL (arrêté van 31 maart 2021, annexe 1), standaardwaarden per bouwperiode, klimaatzone H2, woningen zonder elektrische verwarming.
// De methode kent geen isolatieniveaus maar bouwperiodes. De koppeling is een aanname van de tool: niet geïsoleerd = voor 1975, matig = 1983 tot 1988, goed = 2006 tot 2012, zeer goed = vanaf 2013.
// Dak: zolder (combles). Raam: de methode werkt per glastype en kozijn; enkel glas Uw 4,9 en hoogrendementsdubbelglas met Ug 1,4 (Uw 1,6) zijn de waarden voor een draaiend PVC-kozijn; voor dubbelglas bestaat geen vaste standaardwaarde, Uw volgt uit Ug en het kozijn. Oud dubbelglas 2,8 en triple 1,0 zijn aannames.
const U_PEIL_ID = 'p.fr.energie.u_waarden_isolatieniveau';
const U_PRESETS = {
  wall:  { 'Niet geïsoleerd': 2.5, 'Matig (1983–88)': 0.84, 'Goed (2006–12)': 0.36, 'Zeer goed (vanaf 2013)': 0.23 },
  roof:  { 'Niet geïsoleerd': 2.5, 'Matig (1983–88)': 0.32, 'Goed (2006–12)': 0.20, 'Zeer goed (vanaf 2013)': 0.14 },
  floor: { 'Niet geïsoleerd': 2.0, 'Matig (1983–88)': 0.74, 'Goed (2006–12)': 0.27, 'Zeer goed (vanaf 2013)': 0.23 },
  win:   { 'Enkel glas': 4.9, 'Oud dubbelglas': 2.8, 'Modern HR(+)': 1.6, 'Triple HR++': 1.0 }
};
const U_UITLEG = 'Standaardwaarden uit de DPE-methode (3CL) per bouwperiode, klimaatzone H2. De methode kent geen isolatieniveaus: dat matig bij 1983–88 hoort, goed bij 2006–12 en zeer goed bij vanaf 2013 is een aanname van deze tool. Bij ramen hangt de waarde af van glastype en kozijn: enkel glas (Uw 4,9) en hoogrendementsdubbelglas met Ug 1,4 (Uw 1,6) gelden voor een draaiend PVC-kozijn; voor dubbelglas bestaat geen vaste standaardwaarde, Uw volgt uit Ug en het kozijn. Oud dubbelglas (2,8) en triple (1,0) zijn aannames.';

// ===== Rekengrondslagen volgens de DPE-methode 3CL (Peil) =====
// Warmteverlies en klimaat volgen de 3CL-methode (arrêté van 31 maart 2021, annexe 1); de waarden komen uit Peil.
// Graaduren op basis van 19 graden binnen (DH19) en het aandeel van mei tot en met september, per 3CL-klimaatzone en hoogteklasse
// (par. 18.2.1 tot en met 18.2.3, tabel DH19): [graaduren per jaar, aandeel mei t/m sep]. Peil: p.fr.dpe.dh19_per_zone.
// laag = tot 400 m, midden = 400 tot 800 m, hoog = vanaf 800 m. null = niet vastgesteld in Peil (H2d: december in de tabel is vermoedelijk een drukfout;
// boven 800 m heeft de tabel geen waarden voor H1a, H2a en H2b). De verlaging naar 16 graden overdag op werkdagen en een week afwezigheid zitten al in de tabel.
const KLIMAAT_3CL = {
  H1a: { laag: [60585.1, 0.083], midden: [78705.8, 0.1673], hoog: null },
  H1b: { laag: [60089.9, 0.0645], midden: [75615.8, 0.1272], hoog: [90324.1, 0.1592] },
  H1c: { laag: [57673, 0.0477], midden: [72333.6, 0.0956], hoog: [86616.4, 0.1293] },
  H2a: { laag: [57385.6, 0.1064], midden: [70105.2, 0.1248], hoog: null },
  H2b: { laag: [55905.9, 0.0775], midden: [69935.7, 0.1158], hoog: null },
  H2c: { laag: [49648.4, 0.0304], midden: [61422, 0.0592], hoog: [76577.8, 0.1163] },
  H2d: { laag: null, midden: null, hoog: null },
  H3: { laag: [39485.9, 0], midden: [48956.6, 0], hoog: [64117.7, 0.0624] }
};
// Koppeling van de zones van de tool aan de 3CL-zones: een keuze van de tool (de zones van de tool zijn ruimer dan de 3CL-zones), geen 3CL-waarde.
// Het berggebied heeft geen eigen 3CL-zone en rekent daarom altijd met de terugval hieronder.
const ZONE_3CL = { med: 'H3', ouest: 'H2c', paris: 'H1a', centre: 'H1c', est: 'H1b', mont: null };
// Terugval voor zones zonder vastgestelde waarde: de DH19 van Zuid-West (H2c, dezelfde hoogteklasse) geschaald met de graaddagen per klimaatzone uit Peil
// (p.fr.energie.graaddagen_per_klimaatzone) ten opzichte van Zuid-West, en het zomeraandeel van H2c. Dat is een benadering van de tool, geen 3CL-waarde.
const DH19_REF_ZONE = 'ouest';
// Vloer op terre-plein: 3CL rekent met Ue in plaats van Upb. Peil, p.fr.dpe.ue_plancher_terre_plein: bij Upb 2,0 en 2S/P 5 (gebouwd voor 2001) is Ue 0,50 W/m2K.
const UE_TERRE_PLEIN = { upb: 2.0, ue: 0.5 };
// Reductiecoëfficiënt b voor een sterk geventileerde zolder (comble fortement ventilé). Peil, p.fr.dpe.b_reductiecoefficient.
const B_ZOLDER = 0.95;
// Verwarmingsenergie per graad hogere of lagere binnentemperatuur: circa 7 procent. Peil, p.fr.renov.besparing_per_graad (raming).
const BESPARING_PER_GRAAD = 0.07;
// De 3CL-conventie is 19 graden binnen (de DH19 hierboven).
const BINNEN_CONVENTIE_C = 19;
// Warm water volgens de conventie van 3CL (Peil, p.fr.dpe.ecs_conventie, par. 11.1): 56 liter van 40 graden per persoon per dag, 1,163 Wh per liter per graad.
// De tool rekent met het werkelijke aantal personen en de aanwezige dagen, niet met 358 conventionele dagen en het aantal adultes équivalents naar oppervlakte.
const ECS_LITER_PER_PERSOON = 56;
const ECS_WH_PER_LITER_K = 1.163;

// ===== Modelkeuzes zonder Peil-bron (aannames van de tool, niet in Peil) =====
// Ue bij een geïsoleerde vloer: serieweerstand, 1/Ue = 1/Ue0 - 1/Upb0 + 1/Upb, afgeleid van het ene punt dat Peil heeft (Upb 2,0 geeft Ue 0,50).
// De volledige Ue-tabel van 3CL (met 2S/P) staat niet in Peil.

// ===== Helpers =====
const fmt0  = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 0 });
const eur0  = (x) => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(x || 0);
const num   = (v, d = 0) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : d; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// Ue van de vloer (vloer op terre-plein, vide sanitaire of onverwarmde kelder) uit de Upb van de vloer zelf.
function ueVloer(upb) {
  if (!(upb > 0)) return 0;
  return 1 / (1 / UE_TERRE_PLEIN.ue - 1 / UE_TERRE_PLEIN.upb + 1 / upb);
}
// Klimaat van een zone van de tool: DH19 (graaduren basis 19 graden) en het aandeel van mei tot en met september.
// Waar Peil een vastgestelde waarde heeft (bron '3cl') komt die rechtstreeks uit de 3CL-tabel; anders (bron 'benaderd') geschaald vanuit Zuid-West.
function isBoven800(boven800m) { return boven800m === true || boven800m === 'true'; }
function klimaatVoor(zoneId, boven800m) {
  const z3 = ZONE_3CL[zoneId] || null;
  const klasse = isBoven800(boven800m) ? 'hoog' : 'laag';
  const w = z3 && KLIMAAT_3CL[z3] ? KLIMAAT_3CL[z3][klasse] : null;
  if (w) return { dh19: w[0], aandeelZomer: w[1], bron: '3cl', zone3cl: z3, hoogteklasse: klasse };
  const z = ZONES.find(x => x.id === zoneId) || ZONES[2];
  const ref = ZONES.find(x => x.id === DH19_REF_ZONE);
  // Terugval: Zuid-West (H2c, tot 400 m) geschaald met de graaddagen van de zone. De graaddagen van de bergzone en de hoogte boven 800 m
  // zitten al in die schaling; een extra hoogteklasse erbovenop zou dubbel tellen, dus de terugval hangt niet van de hoogte af.
  const r = KLIMAAT_3CL.H2c.laag;
  return { dh19: r[0] * z.hdd / ref.hdd, aandeelZomer: r[1], bron: 'benaderd', zone3cl: z3, hoogteklasse: klasse };
}
// Verwarmingsvraag bij een binnentemperatuur t, ten opzichte van de 3CL-conventie van 19 graden.
function vraagFactor(t) { return Math.max(0, 1 + BESPARING_PER_GRAAD * (t - BINNEN_CONVENTIE_C)); }

function personsMultiplier(p) { return Math.max(0.5, Math.min(3, p / 2)); }

// ===== Rekenlogica =====
function computeResults(s) {
  const z = ZONES.find(x => x.id === s.zone) || ZONES[2];
  const pricesKwh = {};
  Object.keys(s.userPrices).forEach(k => pricesKwh[k] = s.userPrices[k] / (KWH_CONVERSION[k] || 1));

  // Warmteverlies: de vloer rekent met Ue, het plafond (dak boven zolder) met b.
  const floorUe  = ueVloer(s.floorU);
  const UA       = s.wallA * s.wallU + s.roofA * s.roofU * B_ZOLDER + s.floorA * floorUe + s.winA * s.winU;
  const Hvent    = 0.34 * s.volume * s.ach;
  const etaHRV   = s.ventType === 'hrv' ? clamp(s.hrvEta, 0, 0.95) : 0;
  const HventEff = s.ventType === 'hrv' ? Hvent * (1 - etaHRV) : Hvent;
  const H        = UA + HventEff;

  // Dagen: winter (okt-apr, 212 d) en zomer (mei-sep, 153 d).
  const DAYS_WINTER = 212;
  const DAYS_SUMMER = 153;
  // Backward compat: als presentDays is meegegeven (oud formaat), verdeel naar de lengte van het seizoen
  const daysWinter = (s.presentDaysWinter != null) ? s.presentDaysWinter : Math.round((s.presentDays || 260) * DAYS_WINTER / 365);
  const daysSummer = (s.presentDaysSummer != null) ? s.presentDaysSummer : Math.round((s.presentDays || 260) * DAYS_SUMMER / 365);
  const daysPresent = daysWinter + daysSummer;
  const daysAwayWinter = DAYS_WINTER - daysWinter;
  const daysAwaySummer = DAYS_SUMMER - daysSummer;

  // Warmtevraag: DH19 van de zone (3CL-tabel uit Peil, of de benadering als Peil geen waarde heeft), verdeeld over winter en zomer
  // met het aandeel van mei tot en met september uit dezelfde tabel, per seizoen gewogen naar aanwezige en afwezige dagen
  // (afwezig = het afwezig-setpoint, bij een tweede woning vorstvrij).
  const klimaat     = klimaatVoor(z.id, s.boven800m);
  const DH19        = klimaat.dh19;
  const zomerAandeel = klimaat.aandeelZomer;
  const fPresent    = vraagFactor(s.setpoint);
  const fAway       = vraagFactor(s.awaySetpoint);
  const kWinter     = daysWinter / DAYS_WINTER;
  const kSummer     = daysSummer / DAYS_SUMMER;
  const dhFactor    = (1 - zomerAandeel) * (kWinter * fPresent + (1 - kWinter) * fAway)
                    + zomerAandeel * (kSummer * fPresent + (1 - kSummer) * fAway);
  const heatDemand  = H * DH19 * dhFactor / 1000;
  const HDD_present = DH19 / 24 * fPresent;
  const HDD_away    = DH19 / 24 * fAway;

  // hoofd/bij
  const auxSharePct = (s.auxSharePreset === 'custom' ? s.auxShareCustom : Number(s.auxSharePreset));
  const auxFrac  = s.auxType === 'none' ? 0 : Math.min(0.9, Math.max(0, auxSharePct / 100));
  const mainFrac = 1 - auxFrac;
  const mainDef  = HEAT_MAIN_DEF.find(h => h.key === s.mainType);
  const auxDef   = HEAT_AUX_DEF.find(h => h.key === s.auxType) || { priceKey: null };
  const effOf    = (def, scop, eta) => def?.label?.includes('SCOP') ? Math.max(1, scop || 3) : (def?.label?.includes('η') ? Math.max(0.5, eta || 0.9) : 1);
  const mainEff  = effOf(mainDef, s.mainScop, s.mainEta);
  const auxEff   = effOf(auxDef,  s.auxScop,  s.auxEta);
  const mainInput = heatDemand * mainFrac / mainEff;
  const auxInput  = auxDef.key === 'none' ? 0 : (heatDemand * auxFrac / auxEff);

  // tapwater
  const ppl    = Math.max(1, s.persons);
  const dpp    = Math.max(0, s.showersPerPerson);
  const liters = Math.max(1, s.litersPer);
  // Warm water alleen op de dagen dat je er bent.
  const dhwThermal = (ppl * dpp * liters * daysPresent * (40 - 12) * ECS_WH_PER_LITER_K) / 1000;
  const dhwDef  = DHW_TYPES_DEF.find(d => d.key === s.dhwType) || { priceKey: null };
  const dhwEff  = effOf(dhwDef, s.dhwScop, s.dhwEta);
  const dhwInput = dhwDef.priceKey ? (dhwThermal / dhwEff) : 0;

  // apparaten
  const m          = personsMultiplier(ppl);
  const applKwhRaw = s.appls.reduce((sum, a) => sum + (a.on ? a.kwh * (a.scales ? m : 1) : 0), 0);
  const applKwh    = applKwhRaw * (daysPresent / 365);  // daysPresent = winter + zomer

  // EV
  const evKwhYear = (s.evKmWeek * 52) * (s.evKwh100 / 100) * (1 + s.evLoss / 100);

  // Zwembad
  let pool = { kwh: 0, cost: 0, elec: 0, gas: 0 };
  if (s.poolHas) {
    const days        = s.poolSeason * 30;
    const pumpKwh     = (s.poolPumpW / 1000) * s.poolPumpH * days;
    const ambient     = z.pool_temp;
    const deltaT      = Math.max(0, s.poolTargetT - ambient);
    const thermalDaily = s.poolVol * deltaT * 1.16 * (s.poolCover === 'true' ? 0.5 : 1.0) * (s.poolWind || 1);
    const thermal     = thermalDaily * days;
    const def         = POOL_HEAT_DEF.find(h => h.key === s.poolHeatType);
    const eff         = def?.label.includes('SCOP') ? Math.max(1, s.poolHpScop || 4) : (def?.label.includes('η') ? Math.max(0.5, 0.9) : 1);
    const input       = def?.key === 'none' ? 0 : (thermal / eff);
    let elecUse = pumpKwh, gasUse = 0;
    if (def?.priceKey === 'elec') elecUse += input;
    if (def?.priceKey === 'gas')  gasUse  += input;
    const poolCost = elecUse * (pricesKwh.elec || 0) + gasUse * (pricesKwh.gas || 0);
    pool = { kwh: pumpKwh + input, cost: poolCost, elec: elecUse, gas: gasUse };
  }

  // Koeling (AC)
  let coolTherm = 0, coolEl = 0;
  if (s.acOn) {
    const kCool = 0.6;
    const CDD   = z.cdd * (daysSummer / DAYS_SUMMER);  // koeling alleen in zomerperiode
    const SEER  = Math.max(2.5, s.seer || 4);
    coolTherm = kCool * H * CDD * 24 / 1000;
    coolEl    = coolTherm / SEER;
  }

  // Bruto elektra (onafhankelijk van PV)
  const elecHeatingInput = (mainDef?.priceKey === 'elec' ? mainInput : 0) + (auxDef?.priceKey === 'elec' ? auxInput : 0);
  const elecDhwInput     = (dhwDef?.priceKey === 'elec' ? dhwInput : 0);
  const elecTotalGross   = elecHeatingInput + elecDhwInput + applKwh + evKwhYear + pool.elec + coolEl;

  // PV (cap + export)
  const pvYield   = s.pvKwp > 0 ? s.pvKwp * (PV_YIELD[s.zone] || 1150) : 0;
  const pvSelfMax = pvYield * (s.pvSelfUse / 100);
  const pvSelf    = Math.min(pvSelfMax, elecTotalGross);
  const pvExport  = Math.max(0, pvYield - pvSelf);

  // Exportvergoeding: bij vente du surplus het wettelijke tarief, en alleen tot 1.600 uur maal het vermogen (zie TERUGLEVER_PLAFOND_UREN).
  let exportTariff = 0;
  if (s.pvExportMode === 'vente')  exportTariff = TERUGLEVER_TARIEF;
  if (s.pvExportMode === 'custom') exportTariff = Math.max(0, s.pvExportTariff || 0);
  const pvExportBetaald = s.pvExportMode === 'vente' ? Math.min(pvExport, TERUGLEVER_PLAFOND_UREN * Math.max(0, s.pvKwp || 0)) : pvExport;

  const elecNet = Math.max(0, elecTotalGross - pvSelf);

  // Kosten
  const mainCost    = (pricesKwh[mainDef?.priceKey] || 0) * mainInput;
  const auxCost     = (pricesKwh[auxDef?.priceKey]  || 0) * auxInput;
  const dhwCost     = (pricesKwh[dhwDef?.priceKey]  || 0) * dhwInput;
  const coolCost    = coolEl * (pricesKwh.elec || 0);
  const nonElecMain = mainDef?.priceKey !== 'elec' ? mainCost : 0;
  const nonElecAux  = auxDef?.priceKey  !== 'elec' ? auxCost  : 0;
  const nonElecDhw  = dhwDef?.priceKey  !== 'elec' ? dhwCost  : 0;
  const elecCost    = elecNet * (pricesKwh.elec || 0) - pvExportBetaald * exportTariff;
  const totalCost   = elecCost + nonElecMain + nonElecAux + nonElecDhw + (pool.gas * (pricesKwh.gas || 0));

  // Verbruik in de eenheid van de factuur (liter stookolie, kWh gas, ton pellets, stère hout), per brandstof over verwarming, warm water en zwembad samen.
  const kwhPerDrager = {};
  const tel = (def, kwh) => { if (def && def.priceKey && def.priceKey !== 'elec' && kwh > 0) kwhPerDrager[def.priceKey] = (kwhPerDrager[def.priceKey] || 0) + kwh; };
  tel(mainDef, mainInput); tel(auxDef, auxInput); tel(dhwDef, dhwInput);
  if (pool.gas > 0) kwhPerDrager.gas = (kwhPerDrager.gas || 0) + pool.gas;
  const factuur = factuurRegels(kwhPerDrager, elecNet);

  const costs = {
    verwarming:        mainCost + auxCost,
    tapwater:          dhwCost,
    koeling:           coolCost,
    apparaten:         applKwh * (pricesKwh.elec || 0),
    ev:                evKwhYear * (pricesKwh.elec || 0),
    zwembad:           pool.cost,
    pvWaarde:          -(pvSelf * (pricesKwh.elec || 0)),
    pvExportOpbrengst: pvExportBetaald * exportTariff * -1
  };

  // Audit elektra
  const elecParts    = { hp: elecHeatingInput, dhw: elecDhwInput, appl: applKwh, ev: evKwhYear, pool: pool.elec, cool: coolEl };
  const elecPartsSum = Object.values(elecParts).reduce((a, b) => a + b, 0);
  const mismatch     = Math.abs(elecPartsSum - elecTotalGross) > 0.05 * Math.max(1, elecTotalGross);

  return {
    totalCost,
    perMonth: totalCost / 12,
    heatDemand,
    costs,
    factuur,
    verbruik: {
      nettoElec: elecNet,
      brutoElec: elecTotalGross,
      pvEigen:   pvSelf,
      pvExport,
      warmte:    mainInput + auxInput,
      heatMain:  mainInput,
      heatAux:   auxInput,
      tapwater:  dhwInput,
      koelingEl: coolEl,
      ev:        evKwhYear,
      overig:    applKwh + coolEl + pool.kwh
    },
    debug: {
      UA, Hvent, HventEff, H, floorUe, DH19, dhFactor, klimaat,
      HDD_present, HDD_away, daysPresent, daysWinter, daysSummer, daysAwayWinter, daysAwaySummer,
      mainFrac, auxFrac,
      mainEff, auxEff,
      mainInput, auxInput,
      elecTotalGross, pvYield, pvSelf, pvExport, pvExportBetaald, elecNet, exportTariff,
      totalCost, elecParts, elecPartsSum, mismatch
    }
  };
}

// De prijzen waarmee deze berekening rekent, met de periode erbij, bijvoorbeeld "stookolie € 1,66 per liter, gemiddelde november 2026".
// Heeft de gebruiker een eigen prijs ingevuld (afwijkend van de standaard), dan staat daar "eigen prijs" in plaats van de periode.
const PRIJS_NAAM   = { elec: 'elektriciteit', gas: 'aardgas', fioul: 'stookolie', pellet: 'houtpellets', wood: 'stookhout', propaan: 'propaan', petroleum: 'petroleum' };
const PRIJS_EENHEID = { elec: 'kWh', gas: 'kWh', fioul: 'liter', pellet: 'kg', wood: 'stère', propaan: 'liter', petroleum: 'liter' };
function prijsRegels(s) {
  const keys = ['elec'];
  const add = (k) => { if (k && keys.indexOf(k) < 0) keys.push(k); };
  const mainDef = HEAT_MAIN_DEF.find(h => h.key === s.mainType);
  const auxDef  = HEAT_AUX_DEF.find(h => h.key === s.auxType);
  const dhwDef  = DHW_TYPES_DEF.find(d => d.key === s.dhwType);
  if (mainDef) add(mainDef.priceKey);
  if (auxDef && auxDef.key !== 'none') add(auxDef.priceKey);
  if (dhwDef) add(dhwDef.priceKey);
  return keys.map(k => {
    const waarde = (s.userPrices && s.userPrices[k] != null) ? s.userPrices[k] : PRICE_DEFAULTS_USER[k];
    const d = k === 'wood' ? 0 : (PRIJS_EENHEID[k] === 'kWh' ? 3 : 2);
    const bedrag = '€ ' + new Intl.NumberFormat('nl-NL', { minimumFractionDigits: d, maximumFractionDigits: d }).format(waarde);
    const eigen = Math.abs(waarde - PRICE_DEFAULTS_USER[k]) > 1e-9;
    const periode = eigen ? 'eigen prijs' : (PRIJS_INFO[k].periode || '').replace(/, raming$/, '');
    return PRIJS_NAAM[k] + ' ' + bedrag + ' per ' + PRIJS_EENHEID[k] + (periode ? ', ' + periode : '');
  });
}

// Verbruik in de eenheid van de factuur. kwhPerDrager is per brandstof de energie die het toestel opneemt (kWh PCI, zoals de rest van de motor);
// de omrekening naar de eenheid van de prijs is dezelfde als voor de kosten (KWH_CONVERSION): liter stookolie, gefactureerde kWh (PCS) gas,
// kg pellets (getoond in ton), stère hout, liter propaan (en kg), liter petroleum. Elektriciteit is wat van het net komt.
function factuurRegels(kwhPerDrager, elecNet) {
  const afr = (x) => x >= 1000 ? Math.round(x / 10) * 10 : (x >= 100 ? Math.round(x / 5) * 5 : Math.round(x));
  const uit = [];
  const voeg = (key, hoeveelheid, eenheid, tekst) => uit.push({ key, naam: PRIJS_NAAM[key], hoeveelheid, eenheid, tekst });
  if (elecNet > 0) voeg('elec', elecNet, 'kWh', 'circa ' + fmt0.format(afr(elecNet)) + ' kWh elektriciteit per jaar, zoals van het net');
  ['gas', 'fioul', 'propaan', 'pellet', 'wood', 'petroleum'].forEach(k => {
    const kwh = kwhPerDrager[k];
    if (!(kwh > 0)) return;
    const h = kwh / KWH_CONVERSION[k];
    if (k === 'gas') voeg(k, h, 'kWh', 'circa ' + fmt0.format(afr(h)) + ' kWh aardgas per jaar, zoals op je factuur (gefactureerde kWh, PCS)');
    else if (k === 'fioul') voeg(k, h, 'liter', 'circa ' + fmt0.format(afr(h)) + ' liter stookolie per jaar');
    else if (k === 'petroleum') voeg(k, h, 'liter', 'circa ' + fmt0.format(afr(h)) + ' liter petroleum per jaar');
    else if (k === 'propaan') {
      const kg = kwh / (KWH_CONVERSION.propaan / PROPAAN_KG_PER_LITER);
      voeg(k, h, 'liter', 'circa ' + fmt0.format(afr(kg)) + ' kg propaan per jaar, ongeveer ' + fmt0.format(afr(h)) + ' liter (bij ' + String(PROPAAN_KG_PER_LITER).replace('.', ',') + ' kg per liter, een aanname van de tool)');
    } else if (k === 'pellet') {
      const ton = h / 1000;
      voeg(k, ton, 'ton', 'circa ' + new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 1 }).format(ton) + ' ton houtpellets per jaar');
    } else if (k === 'wood') {
      voeg(k, h, 'stère', 'circa ' + new Intl.NumberFormat('nl-NL', { maximumFractionDigits: h < 10 ? 1 : 0 }).format(h) + ' stère stookhout per jaar');
    }
  });
  return uit;
}
