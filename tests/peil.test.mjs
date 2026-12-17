// Controle van de waarden in de tool tegen peil/waarden.json, de kopie van de waarden uit Peil (het parameterregister van Communities Abroad).
// Draaien: node tests/peil.test.mjs (geen netwerk, geen afhankelijkheden). Faalt bij elke afwijking.
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const lees = (...p) => fs.readFileSync(path.join(root, ...p), "utf8");
const require = createRequire(import.meta.url);
const WAARDEN = JSON.parse(lees("peil", "waarden.json"));
const PIN = JSON.parse(lees("peil", "engine-hash.json"));
const index = lees("index.html");
const UITLEG_URL = "https://infofrankrijk.com/ons-manifest-hoe-wij-werken/";
const fouten = [];
const fout = (m) => fouten.push(m);
const gelijk = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const nl = (n) => String(n).replace(".", ",");

// ---- engine.js laden: de constanten staan als const, dus ze worden via een hulpregel zichtbaar gemaakt
const engineCode = lees("engine", "engine.js");
const ctx = { Intl, Math, Number, Object, console };
vm.createContext(ctx);
vm.runInContext(engineCode + "\n;this.__W = { PEIL_WAARDEN_STAND, PRIJS_INFO, PRICE_DEFAULTS_USER, KWH_CONVERSION, ENERGY_UNITS, PRIJS_UITLEG, APPARATEN_UITLEG, DEFAULT_APPLIANCES, U_PRESETS, U_UITLEG, computeResults, KLIMAAT_3CL, ZONE_3CL, klimaatVoor, ECS_LITER_PER_PERSOON, ECS_WH_PER_LITER_K, factuurRegels, UE_TERRE_PLEIN, B_ZOLDER, BESPARING_PER_GRAAD, ueVloer, prijsRegels };", ctx);
const W = ctx.__W;
const dpe = require(path.join(root, "engine", "dpe.js"));

// ---- het Peil-blok uit index.html (tussen de markeringen)
const blok = (index.match(/\/\/ PEIL-BLOK-BEGIN\n([\s\S]*?)\/\/ PEIL-BLOK-EIND/) || [])[1];
if (!blok) fout("index.html mist het Peil-blok tussen PEIL-BLOK-BEGIN en PEIL-BLOK-EIND.");
function laadPeil(code) {
  const c = { console };
  vm.createContext(c);
  vm.runInContext(code + "\n;this.__P = { PEIL_STAND, PEIL_LABEL_AAN, PEIL_UITLEG_URL, peilStandNl, peilStandKort, peilAria, peilVoetTekst };", c);
  return c.__P;
}
const P = laadPeil(blok || "");

// ---- 1. Datum en standen
if (!/^\d{4}-\d{2}-\d{2}$/.test(P.PEIL_STAND)) fout(`PEIL_STAND (${P.PEIL_STAND}) is geen datum als JJJJ-MM-DD.`);
if (WAARDEN.stand !== P.PEIL_STAND) fout(`stand in peil/waarden.json is ${WAARDEN.stand}, maar PEIL_STAND in het Peil-blok in index.html is ${P.PEIL_STAND}.`);
if (W.PEIL_WAARDEN_STAND !== WAARDEN.stand) fout(`PEIL_WAARDEN_STAND in engine.js is ${W.PEIL_WAARDEN_STAND}, peil/waarden.json heeft ${WAARDEN.stand}.`);
const perId = new Map((WAARDEN.parameters || []).map((p) => [p.id, p]));
const param = (id) => { const p = perId.get(id); if (!p) fout(`${id} staat niet in peil/waarden.json.`); return p || {}; };

// ---- 2. Primaire-energiefactor elektriciteit, datumafhankelijk
{
  const p = param("p.fr.dpe.primaire_energiefactor_elektriciteit");
  // De kopie bevat de waarde voor 2026 (1,9); de ingang per 1 januari 2027 (1,7) staat in het register als aangekondigde wijziging en niet in de kopie, dus die ligt hieronder vast.
  for (const dag of ["2026-01-01", "2026-12-31"]) if (dpe.dpePefElec(dag) !== p.waarde) fout(`DPE-factor op ${dag}: tool ${dpe.dpePefElec(dag)}, Peil ${p.waarde}.`);
  if (dpe.dpePefElec("2026-12-31") !== 1.9) fout("DPE-factor op 31 december 2026 moet 1,9 zijn.");
  if (dpe.dpePefElec("2027-01-01") !== 1.7) fout("DPE-factor op 1 januari 2027 moet 1,7 zijn.");
  if (p.waarde !== 1.9) fout("peil/waarden.json: de factor voor 2026 moet 1,9 zijn.");
  const huis = { zone: "paris", volume: 250, ach: 0.6, ventType: "natural", wallA: 120, wallU: 0.5, roofA: 100, roofU: 0.25, floorA: 100, floorU: 0.35, winA: 20, winU: 1.6, woonoppervlak: 100, mainType: "elec", dhwType: "elec" };
  const a = dpe.computeDPE({ ...huis, rekendatum: "2026-12-31" });
  const b = dpe.computeDPE({ ...huis, rekendatum: "2027-01-01" });
  // alleen elektriciteit: primaire energie = finale energie x factor
  if (Math.abs(a.energiePrimaire - a.energieFinale * 1.9) > 1e-6) fout("computeDPE op 31-12-2026 rekent niet met factor 1,9.");
  if (Math.abs(b.energiePrimaire - b.energieFinale * 1.7) > 1e-6) fout("computeDPE op 01-01-2027 rekent niet met factor 1,7.");
  if (a.details.pefElec !== 1.9 || b.details.pefElec !== 1.7) fout("details.pefElec toont niet de gebruikte factor.");
  const gas = dpe.computeDPE({ ...huis, mainType: "gas", dhwType: "gas", rekendatum: "2027-01-01" });
  const el = gas.details.finalByCar.elec, gs = gas.details.finalByCar.gas;
  if (Math.abs(gas.energiePrimaire - (el * 1.7 + gs * 1.0)) > 1e-6) fout("Overige energiedragers moeten met factor 1,0 meetellen.");
}

// ---- 3. Klassegrenzen
{
  const p = param("p.fr.dpe.klassegrenzen");
  const e = (p.waarde || {}).energie_kWh_ep_per_m2_per_jaar_bovengrens_exclusief || {};
  const c = (p.waarde || {}).co2_kg_per_m2_per_jaar_bovengrens_exclusief || {};
  for (const k of dpe.DPE_EP_CLASSES) if (k.letter !== "G" && k.max !== e[k.letter]) fout(`DPE-klasse ${k.letter} energie: tool ${k.max}, Peil ${e[k.letter]}.`);
  for (const k of dpe.DPE_GES_CLASSES) if (k.letter !== "G" && k.max !== c[k.letter]) fout(`DPE-klasse ${k.letter} CO2: tool ${k.max}, Peil ${c[k.letter]}.`);
}

// ---- 4. Elektriciteitsprijs (TRVE) overal gelijk aan Peil
{
  const p = param("p.fr.energie.prijs_elektriciteit_trve");
  const abx = (kva) => ((new RegExp(kva + " kVA (\\d+,\\d+)").exec(p.waarde_weergave || "") || [])[1]); // abonnement per jaar uit waarde_weergave, bijv. "3 kVA 145,76"
  const ab = { "3_kva": abx(3), "6_kva": abx(6) };
  if (!ab["3_kva"] || !ab["6_kva"]) fout("waarde_weergave van de elektriciteitsprijs noemt het abonnement voor 3 en 6 kVA niet.");
  if (p.status) fout("De elektriciteitsprijs moet in Peil vastgesteld zijn (geen status in de kopie), nu " + p.status + ".");
  if (W.PRIJS_INFO.elec.waarde !== p.waarde) fout(`Elektriciteitsprijs in PRIJS_INFO: ${W.PRIJS_INFO.elec.waarde}, Peil ${p.waarde}.`);
  if (W.PRICE_DEFAULTS_USER.elec !== p.waarde) fout(`PRICE_DEFAULTS_USER.elec: ${W.PRICE_DEFAULTS_USER.elec}, Peil ${p.waarde}.`);
  if (W.PRIJS_INFO.elec.status !== "vastgesteld") fout("Elektriciteitsprijs moet als vastgesteld zijn gemarkeerd.");
  const t = W.PRIJS_INFO.elec.toelichting;
  if (!t.includes(nl(ab["3_kva"])) || !t.includes(nl(ab["6_kva"]))) fout("De uitleg bij de elektriciteitsprijs noemt het abonnement niet met de bedragen uit Peil.");
  if (!/komt er los bij/.test(W.PRIJS_UITLEG + W.PRIJS_INFO.elec.toelichting)) fout("De uitleg moet zeggen dat het abonnement er los bij komt.");
  for (const k of Object.keys(W.PRIJS_INFO)) {
    if (W.PRICE_DEFAULTS_USER[k] !== W.PRIJS_INFO[k].waarde) fout(`PRICE_DEFAULTS_USER.${k} wijkt af van PRIJS_INFO.`);
  }
  if (/0\.25\b|0\.194\b/.test(W.PRIJS_UITLEG) || /elec:\s*0\.25\b/.test(engineCode)) fout("De oude elektriciteitsprijs (0,25 of 0,194) staat nog in de tool.");
}

// ---- 5. Overige prijzen: aannames met bron en zichtbaar in de tool
{
  // Het register geeft de brandstofprijzen per kWh (hout en pellets per kWh PCI, gas per kWh PCS) of per liter (fioul); de tool rekent met een prijs per eenheid
  // (gas per m3, pellets per kg, hout per stère). De test rekent de toolwaarde terug met de omrekening die de tool zelf gebruikt (KWH_CONVERSION in de tool):
  // toolprijs per kWh = toolwaarde / KWH_CONVERSION[soort], en vergelijkt die met de registerwaarde. Voorbeeld pellets: tool 0,38 euro per kg / 4,6 kWh per kg = 0,0826 euro per kWh, register 0,083.
  // Afrondingsmarge: de tool toont ronde standaardprijzen en rondt de prijs per kWh af op 0,01 euro. De afwijking mag daarom hooguit een halve afrondstap zijn,
  // 0,005 euro per kWh (grens inbegrepen, met 1e-9 voor floating point). Binnen die marge is het een afronding, daarbuiten een echte afwijking die gemeld moet worden.
  // Fioul staat in het register per liter en in de tool ook per liter, zonder omrekening; dezelfde marge van 0,005 euro per liter.
  const MARGE = 0.005 + 1e-9;
  // Gas wordt in Frankrijk per kWh afgerekend. Een prijs per m3 vraagt een omrekenfactor die per netgebied en per maand verschilt; die factor hoort niet in de tool.
  // De prijs is per gefactureerde kWh (PCS); het verbruik rekent de motor in kWh PCI, dus 1 kWh PCS = 1/1,11 kWh PCI (3CL par. 13.2.1.4).
  if (W.ENERGY_UNITS.gas !== "€/kWh" || Math.abs(W.KWH_CONVERSION.gas - 1 / 1.11) > 1e-12) fout(`Gasprijs moet per kWh PCS zijn met omrekening 1/1,11 naar PCI (eenheid ${W.ENERGY_UNITS.gas}, omrekening ${W.KWH_CONVERSION.gas}).`);
  const soorten = {
    gas:    { id: "p.fr.energie.prijs_gas_prix_repere", status: undefined, eenheid: "per kWh PCS, tool ook per kWh", direct: true },
    fioul:  { id: "p.fr.energie.prijs_fioul",           status: undefined, eenheid: "per liter, tool per liter", direct: true },
    pellet: { id: "p.fr.energie.prijs_pellets",         status: undefined,   eenheid: "per kWh PCI, tool per kg" },
    wood:   { id: "p.fr.energie.prijs_hout",            status: "raming",   eenheid: "per kWh PCI, tool per stère" }
  };
  for (const [k, s] of Object.entries(soorten)) {
    const p = param(s.id), i = W.PRIJS_INFO[k];
    if (i.peilId !== s.id) fout(`PRIJS_INFO.${k}.peilId is ${i.peilId}, verwacht ${s.id}.`);
    if (typeof p.waarde !== "number") { fout(`${s.id}: Peil heeft geen getal als waarde (${p.waarde}).`); continue; }
    if (p.status !== s.status) fout(`${s.id}: status in Peil is ${p.status || "vastgesteld"}, verwacht ${s.status || "vastgesteld"}; bekijk of de tool dit nog juist toont.`);
    if (i.status !== "aanname") fout(`PRIJS_INFO.${k}: de tool toont dit als aanname (de omrekening en de afronding zijn van de tool), nu ${i.status}.`);
    if (!i.bron) fout(`PRIJS_INFO.${k} heeft geen bron.`);
    const inh = s.direct ? 1 : W.KWH_CONVERSION[k];
    const perKwh = i.waarde / inh;
    const ref = p.waarde;
    if (Math.abs(perKwh - ref) > MARGE) fout(`${s.id}: tool ${i.waarde} (= ${perKwh.toFixed(4)} ${s.direct ? "per liter" : "per kWh"} bij ${inh} ${s.direct ? "" : "kWh per eenheid"}), Peil ${ref} ${s.eenheid}; verschil groter dan de afrondingsmarge van 0,005.`);
  }
  // Propaan: in Peil vastgesteld per kWh PCI; de tool rekent per liter met 12,78 kWh PCI per kg en 0,51 kg per liter (aanname van de tool).
  {
    const id = "p.fr.energie.prijs_propaan", p = param(id), i = W.PRIJS_INFO.propaan;
    if (i.peilId !== id) fout(`PRIJS_INFO.propaan.peilId is ${i.peilId}, verwacht ${id}.`);
    if (p.status) fout(`${id}: Peil heeft status ${p.status}, verwacht vastgesteld.`);
    const perKwh = i.waarde / W.KWH_CONVERSION.propaan;
    if (Math.abs(perKwh - p.waarde) > MARGE) fout(`${id}: tool ${i.waarde} per liter (= ${perKwh.toFixed(4)} per kWh PCI), Peil ${p.waarde}; verschil groter dan 0,005.`);
    if (i.status !== "aanname" || !i.bron) fout("PRIJS_INFO.propaan moet een aanname met bron zijn.");
  }
  // Petroleum: in Peil een raming met bandbreedte (waarde_weergave "bandbreedte 1,75 tot 2,75 euro per liter"); de tool moet daarbinnen liggen.
  {
    const id = "p.fr.energie.prijs_petroleum", p = param(id), i = W.PRIJS_INFO.petroleum;
    if (i.peilId !== id) fout(`PRIJS_INFO.petroleum.peilId is ${i.peilId}, verwacht ${id}.`);
    if (p.status !== "raming") fout(`${id}: Peil heeft status ${p.status}, verwacht raming.`);
    const band = /bandbreedte ([\d,]+) tot ([\d,]+) euro per liter/.exec(p.waarde_weergave || "");
    if (!band) fout(`${id}: waarde_weergave noemt geen bandbreedte per liter.`);
    else { const lo = parseFloat(band[1].replace(",", ".")), hi = parseFloat(band[2].replace(",", ".")); if (i.waarde < lo || i.waarde > hi) fout(`${id}: tool ${i.waarde} per liter ligt buiten de bandbreedte ${lo} tot ${hi} van Peil.`); }
    if (i.status !== "aanname" || !i.bron) fout("PRIJS_INFO.petroleum moet een aanname met bron zijn.");
  }
  // Terugleververgoeding (vente du surplus), arrêté du 1er juin 2026.
  {
    const p = param("p.fr.elec.tarief_teruglevering_surplus");
    const eng = engineCode.match(/const TERUGLEVER_TARIEF\s*=\s*([0-9.]+)/);
    if (!eng || parseFloat(eng[1]) !== p.waarde) fout(`Terugleververgoeding: tool ${eng && eng[1]}, Peil ${p.waarde}.`);
  }
}

// ---- 6. U-waarden per bouwperiode (3CL), apparaatverbruik (ADEME)
{
  const u = param("p.fr.energie.u_waarden_isolatieniveau"), w = u.waarde || {};
  const vals = (o) => Object.values(o);
  if (!gelijk(vals(W.U_PRESETS.wall), w.muur)) fout(`Muur-U-waarden: tool ${JSON.stringify(vals(W.U_PRESETS.wall))}, Peil ${JSON.stringify(w.muur)}.`);
  if (!gelijk(vals(W.U_PRESETS.roof), w.dak)) fout(`Dak-U-waarden: tool ${JSON.stringify(vals(W.U_PRESETS.roof))}, Peil ${JSON.stringify(w.dak)}.`);
  if (!gelijk(vals(W.U_PRESETS.floor), w.vloer)) fout(`Vloer-U-waarden: tool ${JSON.stringify(vals(W.U_PRESETS.floor))}, Peil ${JSON.stringify(w.vloer)}.`);
  // Raam: het register noemt enkel glas (Uw 4,9, PVC-kozijn) in waarde_weergave; oud dubbelglas (2,8) en triple (1,0) zijn aannames van de tool en staan als zodanig in U_UITLEG.
  { const rw = (re) => parseFloat(((re.exec(u.waarde_weergave || "") || [])[1] || "").replace(",", "."));
    const w = vals(W.U_PRESETS.win);
    if (w[0] !== rw(/enkel glas Uw ([\d,]+)/)) fout(`Raam enkel glas: tool ${w[0]}, Peil ${rw(/enkel glas Uw ([\d,]+)/)}.`);
    // Dubbelglas: het register noemt geen vaste standaardwaarde (Uw volgt uit Ug en het kozijn); de 1,6 van de tool is de uitkomst bij Ug 1,4 in een PVC-kozijn en staat zo in U_UITLEG.
    if (!/geen vaste standaardwaarde/.test(u.waarde_weergave || "")) fout("Peil noemt niet meer dat voor dubbelglas geen vaste standaardwaarde bestaat; bekijk de raamwaarden van de tool.");
    if (w[2] !== 1.6 || !/Ug 1,4/.test(W.U_UITLEG) || !/geen vaste standaardwaarde/.test(W.U_UITLEG)) fout("U_UITLEG moet zeggen dat 1,6 hoort bij Ug 1,4 en dat er geen vaste standaardwaarde voor dubbelglas is.");
    if (!W.U_UITLEG.includes("2,8") || !W.U_UITLEG.includes("1,0")) fout("U_UITLEG noemt de aannames 2,8 (oud dubbelglas) en 1,0 (triple) niet."); }
  if (vals(W.U_PRESETS.roof).includes(3) || vals(W.U_PRESETS.win).includes(5.5)) fout("Dak 3,0 en raam 5,5 komen in de methode niet voor en moeten vervallen zijn.");
  if (!/aanname/.test(W.U_UITLEG) || !/1983/.test(W.U_UITLEG)) fout("U_UITLEG zegt niet dat de koppeling aan bouwperiodes een aanname is.");
  const a = param("p.fr.energie.apparaatverbruik_per_jaar"), aw = a.waarde || {};
  const kwh = Object.fromEntries(W.DEFAULT_APPLIANCES.map((x) => [x.key, x]));
  const koppel = { fridge: "koel_vriescombinatie", wash: "wasmachine_plus_droger", dish: "vaatwasser", tv: "televisie", lighting: "verlichting" };
  for (const [k, pk] of Object.entries(koppel)) {
    if (kwh[k].kwh !== aw[pk]) fout(`Apparaat ${k}: tool ${kwh[k].kwh} kWh, Peil ${aw[pk]} kWh.`);
    if (kwh[k].status !== "raming") fout(`Apparaat ${k} moet als raming zijn gemarkeerd.`);
  }
  for (const k of ["it", "small"]) if (kwh[k].status !== "aanname") fout(`Apparaat ${k} moet als aanname zijn gemarkeerd.`);
  if (a.status !== "raming") fout("apparaatverbruik_per_jaar moet in Peil raming zijn.");
  if (!/ADEME/.test(W.APPARATEN_UITLEG) || !/kan afwijken/.test(W.APPARATEN_UITLEG)) fout("APPARATEN_UITLEG zegt niet 'gemiddeld volgens ADEME, uw verbruik kan afwijken'.");
}

// ---- 7. Byte-identieke engines blijven gelijk (pin in peil/engine-hash.json, in beide repo's hetzelfde)
{
  const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(path.join(root, "engine", f))).digest("hex");
  for (const f of ["archetypes.js", "engine.js", "dpe.js"]) {
    if (sha(f) !== PIN.bestanden[f]) fout(`engine/${f} wijkt af van de vastgelegde versie in peil/engine-hash.json. Deze kopie moet byte-identiek blijven aan antonnoe/energieportaal: pas beide repo's samen aan en werk de hashes in beide bij.`);
  }
  // Het waardenblok (van "// ===== Waarden uit Peil" tot "// ===== Helpers") is vastgelegd; zo is de bewering in engine-hash.json toetsbaar.
  {
    const e = fs.readFileSync(path.join(root, "engine", "engine.js"), "utf8");
    const a = e.indexOf("// ===== Waarden uit Peil"), z = e.indexOf("// ===== Helpers");
    if (a < 0 || z < a) fout("engine.js mist de markeringen van het waardenblok.");
    else if (crypto.createHash("sha256").update(e.slice(a, z)).digest("hex") !== PIN.waardenblok) fout("Het waardenblok in engine/engine.js wijkt af van PIN.waardenblok in peil/engine-hash.json; werk de hash in beide repo's bij.");
  }
  // Lokaal ook rechtstreeks vergelijken met de zusterrepo als die ernaast staat
  const zus = path.join(root, "..", "if-mobiel", "engine");
  if (fs.existsSync(zus)) for (const f of ["archetypes.js", "engine.js", "dpe.js"]) if (!fs.readFileSync(path.join(zus, f)).equals(fs.readFileSync(path.join(root, "engine", f)))) fout(`engine/${f} verschilt van ../energieportaal/engine/${f}.`);
}

// ---- 8. Het Peil-label: stempel en voettekstalinea, identiek aan het goedgekeurde ontwerp
{
  const nlD = P.peilStandNl();
  if (P.PEIL_UITLEG_URL !== UITLEG_URL) fout("PEIL_UITLEG_URL wijst niet naar het manifest.");
  // Het label stond van 26-10-2026 tot 11-11-2026 bewust uit (PEIL_LABEL_AAN false) tot de ijking in Peil; sinds 11-11-2026 staat het aan (besluit eigenaar). De template toont het via peilAan.
  if (typeof P.PEIL_LABEL_AAN !== "boolean") fout("PEIL_LABEL_AAN moet true of false zijn.");
  if (!/peilAan: PEIL_LABEL_AAN/.test(index)) fout("renderVals geeft de schakelaar PEIL_LABEL_AAN niet door.");
  { const enA = index.slice(index.indexOf("enAannames(engineKlaar){"), index.indexOf("enGrootstePost(costs){"));
    if (/2024 en 2025/.test(enA) || !/PRIJS_INFO\[k\]\.periode/.test(enA)) fout("De prijstekst (enAannames) noemt de perioden van de prijzen niet uit PRIJS_INFO."); }
  if (P.peilAria() !== `Bedragen gecontroleerd tegen Peil, stand ${nlD}, lees hoe wij werken`) fout("De aria-label van de stempel klopt niet.");
  const verwacht = `Alle wettelijke tarieven, bedragen en grenzen komen uit Peil, het register waarin wij deze gegevens bijhouden. Elk daarvan is gecontroleerd bij de officiële bron, de laatste controle was op ${nlD}. Waar de tool met een aanname of schatting rekent, staat dat bij de uitkomst.`;
  if (P.peilVoetTekst() !== verwacht) fout("De voettekstalinea wijkt af van het goedgekeurde ontwerp.");
  if (!index.includes('<strong style="color:#231F1C">Over de bedragen in deze tool.</strong> {{ peilVoetTekst }} <a href="{{ peilHref }}" target="_blank" rel="noopener"')) fout("De template mist de kop 'Over de bedragen in deze tool.' met de tekst en de link naar het manifest.");
  if (!index.includes("Lees in ons manifest hoe wij werken</a>")) fout("De template mist de link 'Lees in ons manifest hoe wij werken'.");
  if (!/<a href="\{\{ peilHref \}\}" target="_blank" rel="noopener" aria-label="\{\{ peilAria \}\}"/.test(index)) fout("De stempel is niet één link naar het manifest met target _blank, rel noopener en aria-label.");
  if (!index.includes("Gecontroleerd tegen Peil</span>") || !index.includes('stand {{ peilKort }}<span aria-hidden="true"') || !index.includes("&#8599;")) fout("De stempel mist de twee korte regels of het pijltje.");
  if (!index.includes('<circle cx="20" cy="20" r="18.5" fill="#fff" stroke="#800000" stroke-width="1.6"/><circle cx="20" cy="20" r="14.5" fill="none" stroke="#800000" stroke-width="1"/><path d="M13.5 20.5 L18 25 L26.5 15.5"')) fout("De stempel wijkt af van het goedgekeurde ontwerp (variant B, #800000).");
  if (!/peilKort: peilStandKort\(\)/.test(index) || !/peilVoetTekst: peilVoetTekst\(\)/.test(index)) fout("De stempel haalt de datum niet uit PEIL_STAND.");
  if (/(19|20) oktober 2026/.test(index.replace(/const PEIL_STAND = [^\n]*/, ""))) fout("Er staat een vaste peildatum buiten PEIL_STAND; de datum mag alleen uit PEIL_STAND komen.");
  if (/antonnoe\.github\.io\/peil-nl-fr/.test(index)) fout("De app verwijst naar de openbare Peil-site.");
  const iL = index.indexOf("{{ enLet }}"), iA = index.indexOf("{{ enAannames }}"), iS = index.indexOf('aria-label="{{ peilAria }}"'), iV = index.indexOf("Over de bedragen in deze tool.");
  if (!(iL > 0 && iL < iA && iA < iS && iS < iV)) fout("Volgorde bij de uitkomst moet zijn: disclaimer, aannames, stempel, voettekstalinea.");
  if (!/enAannames:\s*en\.enAannames/.test(index)) fout("renderVals geeft enAannames niet door.");
}

// ---- 9. Elke raming uit Peil die het Energie-scherm toont, heet op het scherm een raming
// Bron van de lijst: de parameters met status raming in peil/waarden.json. Een raming die hier niet staat, laat de test falen: beslis dan eerst of het scherm
// de waarde toont (dan het woord raming erbij en een toets hieronder) of niet (dan een regel in NIET_GETOOND met de reden).
{
  const ramingen = (WAARDEN.parameters || []).filter((p) => p.status === "raming").map((p) => p.id);
  const ctx2 = vm.createContext({ Intl, Math, Number, Object, console });
  vm.runInContext(engineCode + "\nfunction dpePefElec(){ return 1.9; }\nconst DPE_BENADERING = undefined;", ctx2);
  const m = index.match(/\n  enAannames\(engineKlaar\)\{([\s\S]*?)\n  \}\n/);
  if (!m) fout("enAannames niet gevonden in index.html.");
  const aannames = m ? vm.runInContext(`(function(engineKlaar){${m[1]}})(true)`, ctx2) : "";
  if (!/\S/.test(aannames)) fout("enAannames geeft geen tekst.");
  const zinMet = (re) => aannames.split(/(?<=\.) /).filter((z) => re.test(z));
  const rij = (naam) => (index.match(new RegExp('\\{k:"' + naam + '", v:[^}]*\\}')) || [""])[0];
  const stere = new Intl.NumberFormat("nl-NL").format(vm.runInContext("KWH_CONVERSION.wood", ctx2));
  // id -> toets die waar is als de waarde op het scherm staat mét het woord raming
  const GETOOND = {
    "p.fr.energie.graaddagen_per_klimaatzone": () => /\(raming\)/.test(rij("Graaddagen \\(DH19\\) in je klimaatzone")),
    "p.fr.energie.apparaatverbruik_per_jaar": () => zinMet(/apparaatverbruik/i).length > 0 && zinMet(/apparaatverbruik/i).every((z) => /raming/.test(z)),
    "p.fr.energie.prijs_hout": () => zinMet(/prijs van hout/i).length > 0 && zinMet(/prijs van hout/i).every((z) => /raming/.test(z)),
    "p.fr.energie.houtenergie_per_stere": () => zinMet(/energie-inhoud van een stère/i).length > 0 && zinMet(/energie-inhoud van een stère/i).every((z) => /raming/.test(z) && z.includes(`(circa ${stere} kWh)`))
  };
  // id -> [regex die op het scherm niet mag voorkomen, reden]; komt de waarde er wel op, dan hoort hij in GETOOND
  const NIET_GETOOND = {
    "p.fr.energie.prijs_petroleum": [/petroleum/i, "de intake kent geen petroleumkachel"],
    "p.fr.energie.petroleum_energie_per_liter": [/petroleum/i, "de intake kent geen petroleumkachel"],
    "p.fr.energie.pv_opbrengst_per_klimaatzone": [/zonnepanelen|opbrengst|kWc/i, "enCompute rekent altijd met pvKwp 0"],
    "p.fr.renov.besparing_per_graad": [/per graad|7 procent/i, "rekengrondslag in de motor (setpoint en afwezigheid); het scherm toont het percentage niet"],
    "p.fr.energie.verouderingsdrempel_prijzen": [/120 dagen|verouder/i, "interne drempel voor de prijscontrole, niet in de tekst"]
  };
  if (!/pvKwp:0/.test(index)) fout("enCompute rekent niet meer met pvKwp 0: de PV-opbrengst (raming) staat dan mogelijk op het scherm; zet hem in GETOOND met het woord raming.");
  for (const id of ramingen) {
    if (GETOOND[id]) { if (!GETOOND[id]()) fout(`${id} is een raming in Peil, maar het Energie-scherm toont hem zonder het woord raming.`); }
    else if (NIET_GETOOND[id]) { const [re, reden] = NIET_GETOOND[id]; if (re.test(aannames) || re.test(rij("Graaddagen"))) fout(`${id} (${reden}) staat nu wel op het scherm; zet hem in GETOOND met het woord raming.`); }
    else fout(`${id} is een raming in Peil en staat niet in GETOOND of NIET_GETOOND in tests/peil.test.mjs; bepaal of het Energie-scherm hem toont.`);
  }
  // Het woord raming komt alleen op het scherm als er ook een raming achter zit
  if (/raming/.test(aannames) && !ramingen.some((id) => GETOOND[id])) fout("De tekst noemt een raming, maar peil/waarden.json kent geen raming die het scherm toont.");
  for (const id of Object.keys(GETOOND)) if (!ramingen.includes(id)) fout(`${id} staat in GETOOND maar is geen raming meer in peil/waarden.json; haal het woord raming van het scherm of de toets weg.`);
}

// ---- 9. Rekengrondslagen volgens 3CL (Peil) en het referentievoorbeeld
{
  const peilGetal = (id, ...pad) => { let w = param(id).waarde; for (const k of pad) w = (w || {})[k]; return w; };
  // DH19 en zomeraandeel per 3CL-zone en hoogteklasse: de tabel van de tool is gelijk aan Peil (ook de zones zonder waarde), en de DPE-kopie is gelijk aan die van de engine.
  {
    const peilZones = peilGetal("p.fr.dpe.dh19_per_zone", "zones") || {};
    const klassen = { laag: "tot_400m", midden: "400_tot_800m", hoog: "vanaf_800m" };
    if (!gelijk(Object.keys(W.KLIMAAT_3CL).sort(), Object.keys(peilZones).sort())) fout(`Zones in de tool ${Object.keys(W.KLIMAAT_3CL)}, in Peil ${Object.keys(peilZones)}.`);
    for (const [zone, rij] of Object.entries(W.KLIMAAT_3CL)) for (const [k, pk] of Object.entries(klassen)) {
      const t = rij[k], pw = (peilZones[zone] || {})[pk];
      if (pw == null || t == null) { if (!(pw == null && t == null)) fout(`DH19 ${zone} ${pk}: tool ${JSON.stringify(t)}, Peil ${JSON.stringify(pw)}; null en waarde moeten overeenkomen.`); continue; }
      if (t[0] !== pw.dh19_per_jaar) fout(`DH19 ${zone} ${pk}: tool ${t[0]}, Peil ${pw.dh19_per_jaar}.`);
      if (t[1] !== pw.aandeel_mei_t_m_sep) fout(`Zomeraandeel ${zone} ${pk}: tool ${t[1]}, Peil ${pw.aandeel_mei_t_m_sep}.`);
      const maanden = Object.values(pw.dh19_per_maand);
      if (Math.abs(maanden.reduce((a, b) => a + (b || 0), 0) - pw.dh19_per_jaar) > 0.15) fout(`DH19 ${zone} ${pk}: het jaartotaal in Peil is niet de som van de maanden.`);
    }
    if (peilZones.H2d !== null) fout("Peil heeft een waarde voor H2d; de tool toont die nog niet (H2d was te_verifieren).");
    if (!gelijk(W.ZONE_3CL, { med: "H3", ouest: "H2c", paris: "H1a", centre: "H1c", est: "H1b", mont: null })) fout(`Koppeling van de zones aan 3CL: ${JSON.stringify(W.ZONE_3CL)}.`);
    if (!gelijk(dpe.DPE_KLIMAAT_3CL, W.KLIMAAT_3CL) || !gelijk(dpe.DPE_ZONE_3CL, W.ZONE_3CL)) fout("De klimaattabel in engine/dpe.js is niet gelijk aan die in engine/engine.js.");
    if (!gelijk(dpe.DPE_UE_TERRE_PLEIN, W.UE_TERRE_PLEIN) || dpe.DPE_B_ZOLDER !== W.B_ZOLDER) fout("Ue of b in engine/dpe.js is niet gelijk aan engine/engine.js.");
    // Zones zonder vastgestelde waarde vallen terug op de benadering, en heten dan benaderd; alle andere komen uit de tabel.
    for (const z of ["med", "ouest", "paris", "centre", "est"]) if (W.klimaatVoor(z, false).bron !== "3cl") fout(`Zone ${z} moet uit de 3CL-tabel komen.`);
    if (W.klimaatVoor("mont", false).bron !== "benaderd" || W.klimaatVoor("paris", true).bron !== "benaderd") fout("Berggebied en Noord/Parijs boven 800 m moeten als benaderd terugvallen (geen 3CL-waarde in Peil).");
    if (W.klimaatVoor("centre", false).dh19 !== 57673 || W.klimaatVoor("ouest", false).dh19 !== 49648.4) fout("DH19 voor Bourgogne (H1c) en Zuid-West (H2c) klopt niet.");
    for (const z of ["med", "ouest", "paris", "centre", "est", "mont"]) for (const b of [false, true]) {
      const a = W.klimaatVoor(z, b), c = dpe.computeDPE({ zone: z, boven800m: b, woonoppervlak: 100, volume: 250, ach: 0.5, wallA: 100, wallU: 1, roofA: 100, roofU: 1, floorA: 100, floorU: 1, winA: 15, winU: 2, mainType: "elec", dhwType: "elec" }).details.klimaat;
      if (a.dh19 !== c.dh19 || a.bron !== c.bron) fout(`Klimaat van ${z} (boven 800 m ${b}) verschilt tussen engine.js en dpe.js.`);
    }
  }
  // Warm water: de conventie van 3CL uit Peil.
  {
    const e = param("p.fr.dpe.ecs_conventie").waarde || {};
    if (W.ECS_LITER_PER_PERSOON !== e.liter_per_adulte_equivalent_per_dag_40_graden || W.ECS_WH_PER_LITER_K !== e.wh_per_liter_per_kelvin) fout(`Warm water: tool ${W.ECS_LITER_PER_PERSOON} liter en ${W.ECS_WH_PER_LITER_K} Wh, Peil ${e.liter_per_adulte_equivalent_per_dag_40_graden} en ${e.wh_per_liter_per_kelvin}.`);
    const a = {}; vm.createContext(a); vm.runInContext(lees("engine", "archetypes.js"), a);
    if (a.applyArchetype({ zone: "ouest", houseType: "longere", period: "pre1948", m2: 120, heating: "fioul", usage: "permanent" }).fields.litersPer !== W.ECS_LITER_PER_PERSOON) fout("De standaard liters per douche is niet de 56 liter uit Peil.");
  }
  if (W.UE_TERRE_PLEIN.upb !== peilGetal("p.fr.dpe.ue_plancher_terre_plein", "upb_w_m2k") || W.UE_TERRE_PLEIN.ue !== peilGetal("p.fr.dpe.ue_plancher_terre_plein", "ue_w_m2k")) fout("Ue van de vloer op terre-plein wijkt af van Peil.");
  if (W.B_ZOLDER !== peilGetal("p.fr.dpe.b_reductiecoefficient", "zolder_sterk_geventileerd_aiu_aue_0_75_tot_1_00")) fout(`b-coëfficiënt zolder: tool ${W.B_ZOLDER}, Peil ${peilGetal("p.fr.dpe.b_reductiecoefficient", "zolder_sterk_geventileerd_aiu_aue_0_75_tot_1_00")}.`);
  if (Math.abs(W.BESPARING_PER_GRAAD * 100 - param("p.fr.renov.besparing_per_graad").waarde) > 1e-9) fout("Besparing per graad wijkt af van Peil.");
  const om = param("p.fr.energie.omrekenfactoren_kwh").waarde || {};
  if (W.KWH_CONVERSION.fioul !== om.fioul_kwh_pci_per_liter) fout(`Stookolie: tool ${W.KWH_CONVERSION.fioul} kWh per liter, Peil ${om.fioul_kwh_pci_per_liter}.`);
  if (W.KWH_CONVERSION.pellet !== om.pellets_kwh_pci_per_kg) fout("Pellets: omrekening wijkt af van Peil.");
  if (Math.abs(W.KWH_CONVERSION.gas - 1 / om.gas_pcs_per_pci) > 1e-12) fout("Gas: omrekening PCS naar PCI wijkt af van Peil.");
  // De standaardprijzen van stookolie (per liter) en gas (per kWh PCS) zijn precies de Peil-waarden, in de eenheid van de factuur.
  if (W.PRIJS_INFO.fioul.waarde !== param("p.fr.energie.prijs_fioul").waarde || W.ENERGY_UNITS.fioul !== "€/L") fout("Stookolie moet per liter zijn en gelijk aan Peil.");
  if (W.PRIJS_INFO.gas.waarde !== param("p.fr.energie.prijs_gas_prix_repere").waarde || W.ENERGY_UNITS.gas !== "€/kWh") fout("Gas moet per kWh zijn en gelijk aan Peil.");
  if (!/november 2026/.test(W.PRIJS_INFO.fioul.periode)) fout("De periode van de stookolieprijs moet november 2026 zijn.");
  // Waarden uit het waardenblok mogen niet los in de rekenfunctie staan
  const rekenfunctie = engineCode.slice(engineCode.indexOf("function computeResults"));
  if (/\b49648\b|\b0\.07\b|\*\s*0\.95\b|\b0\.03\b|4\.186|\b1\.163\b/.test(rekenfunctie)) fout("computeResults bevat een los getal dat uit Peil moet komen (b 0,95, 49648, 0,07, 0,03 of de warmtecapaciteit van water).");
}
// Het referentievoorbeeld: Zuid-West, longère van vóór 1948, 120 m2, stookolie, geen renovaties.
// Permanent 3.200 tot 5.300 liter (doel 4.100 tot 4.400), halftijds 2.300 tot 3.300 liter. Een keer met de echte engine, een keer met een mutatie.
function referentie(code) {
  const f = [];
  const c = { Intl, Math, Number, Object, console };
  vm.createContext(c);
  vm.runInContext(code + "\n;this.__R = { computeResults, PRICE_DEFAULTS_USER, DEFAULT_APPLIANCES, KWH_CONVERSION, prijsRegels };", c);
  const R = c.__R;
  const a = {}; vm.createContext(a); vm.runInContext(lees("engine", "archetypes.js"), a);
  const rij = {};
  for (const usage of ["permanent", "halftijds"]) {
    const { fields } = a.applyArchetype({ zone: "ouest", houseType: "longere", period: "pre1948", m2: 120, heating: "fioul", usage, renovations: [] });
    const st = { ...fields, userPrices: { ...R.PRICE_DEFAULTS_USER }, appls: R.DEFAULT_APPLIANCES, evKmWeek: 0, evKwh100: 18, evLoss: 10, poolHas: false, acOn: false, pvKwp: 0, pvSelfUse: 0, pvExportMode: "nvt", auxSharePreset: "0" };
    const r = R.computeResults(st);
    rij[usage] = { liter: r.debug.mainInput / R.KWH_CONVERSION.fioul, euro: r.totalCost, st, r };
  }
  const p = rij.permanent, h = rij.halftijds;
  if (!(p.liter >= 3200 && p.liter <= 5300)) f.push(`Referentie permanent: ${Math.round(p.liter)} liter, verwacht 3.200 tot 5.300.`);
  if (!(p.liter >= 4100 && p.liter <= 4400)) f.push(`Referentie permanent: ${Math.round(p.liter)} liter, doel 4.100 tot 4.400.`);
  if (!(h.liter >= 2300 && h.liter <= 3300)) f.push(`Referentie halftijds: ${Math.round(h.liter)} liter, verwacht 2.300 tot 3.300.`);
  if (!(h.liter < p.liter)) f.push("Halftijds moet minder verbruiken dan permanent.");
  if (p.st.setpoint !== 19 || p.st.awaySetpoint !== 8) f.push(`Standaard binnen ${p.st.setpoint} en afwezig ${p.st.awaySetpoint} graden, verwacht 19 en 8.`);
  if (Math.abs(p.r.debug.floorUe - 0.5) > 1e-9) f.push(`Vloer Ue ${p.r.debug.floorUe}, verwacht 0,50 bij Upb 2,0.`);
  if (p.st.roofA !== 120) f.push(`Plafondoppervlak ${p.st.roofA}, verwacht de footprint van 120 m2 (geen factor 1,1).`);
  if (Math.abs(p.r.debug.UA - (p.st.wallA * p.st.wallU + 120 * 2.5 * 0.95 + 120 * 0.5 + p.st.winA * p.st.winU)) > 1e-6) f.push("UA volgt niet uit muur, plafond met b, vloer met Ue en ramen.");
  // warm water naar het aantal aanwezige dagen
  const dagen = (x) => x.st.presentDaysWinter + x.st.presentDaysSummer;
  if (Math.abs(h.r.verbruik.tapwater / p.r.verbruik.tapwater - dagen(h) / dagen(p)) > 1e-9) f.push("Warm water volgt niet het aantal aanwezige dagen.");
  // De klimaatwaarde komt uit Peil (H2c tot 400 m), niet uit een schaling
  if (p.r.debug.DH19 !== 49648.4 || p.r.debug.klimaat.bron !== "3cl") f.push(`Zuid-West: DH19 ${p.r.debug.DH19} (${p.r.debug.klimaat.bron}), verwacht 49648,4 uit Peil (3cl).`);
  const regels = R.prijsRegels(p.st).join(" | ");
  if (!/stookolie € 1,66 per liter, gemiddelde november 2026/.test(regels)) f.push(`Prijsregel bij de uitkomst: "${regels}".`);
  if (!/elektriciteit € 0,200 per kWh/.test(regels)) f.push(`Prijsregel mist de elektriciteitsprijs: "${regels}".`);
  const eigen = R.prijsRegels({ ...p.st, userPrices: { ...p.st.userPrices, fioul: 1.9 } }).join(" | ");
  if (!/stookolie € 1,90 per liter, eigen prijs/.test(eigen)) f.push(`Een eigen prijs moet als eigen prijs getoond worden: "${eigen}".`);
  // De eigen prijs werkt door in het bedrag
  const duur = R.computeResults({ ...p.st, userPrices: { ...p.st.userPrices, fioul: 1.9 } });
  if (!(duur.totalCost > p.euro)) f.push("Een hogere eigen stookolieprijs moet de uitkomst verhogen.");
  return { f, rij };
}
// Bourgogne (H1c), 1975 tot 1989, gas, 120 m2: de DH19 komt uit Peil (57.673 graaduren, aandeel mei tot en met september 4,77 procent).
function bourgogne(code, dpeCode) {
  const f = [];
  const c = { Intl, Math, Number, Object, console };
  vm.createContext(c);
  vm.runInContext(code + "\n;this.__R = { computeResults, PRICE_DEFAULTS_USER, DEFAULT_APPLIANCES, KWH_CONVERSION };", c);
  const R = c.__R;
  const a = {}; vm.createContext(a); vm.runInContext(lees("engine", "archetypes.js"), a);
  const { fields } = a.applyArchetype({ zone: "centre", houseType: "pavillon", period: "y75_89", m2: 120, heating: "gas", usage: "permanent", renovations: [] });
  const st = { ...fields, userPrices: { ...R.PRICE_DEFAULTS_USER }, appls: R.DEFAULT_APPLIANCES, evKmWeek: 0, evKwh100: 18, evLoss: 10, poolHas: false, acOn: false, pvKwp: 0, pvSelfUse: 0, pvExportMode: "nvt", auxSharePreset: "0" };
  const r = R.computeResults(st);
  if (r.debug.DH19 !== 57673 || r.debug.klimaat.zone3cl !== "H1c" || r.debug.klimaat.bron !== "3cl") f.push(`Bourgogne: DH19 ${r.debug.DH19} (${r.debug.klimaat.zone3cl}, ${r.debug.klimaat.bron}), verwacht 57673 uit Peil (H1c).`);
  if (Math.abs(r.debug.klimaat.aandeelZomer - 0.0477) > 1e-12) f.push(`Bourgogne: zomeraandeel ${r.debug.klimaat.aandeelZomer}, verwacht 0,0477.`);
  const verwacht = r.debug.H * 57673 / 1000;
  if (Math.abs(r.heatDemand - verwacht) > 0.2 * verwacht || !(r.heatDemand < verwacht)) f.push(`Bourgogne: warmtevraag ${Math.round(r.heatDemand)} kWh, verwacht iets onder H x DH19 = ${Math.round(verwacht)} kWh (afwezig op 8 graden).`);
  return { f, r, st };
}
// DPE en verbruik rekenen met dezelfde vloer (Ue), hetzelfde plafond (b) en dezelfde DH19: bij conventioneel gebruik (alle dagen, 19 graden) is de warmtevraag gelijk.
const laadDpe = (code) => { const m = { exports: {} }; const c = { module: m, console, Math, Date, Object, Number, Intl }; vm.createContext(c); vm.runInContext(code, c); return m.exports; };
function dpeConsistentie(code, dpeModule = dpe) {
  const f = [];
  const c = { Intl, Math, Number, Object, console };
  vm.createContext(c);
  vm.runInContext(code + "\n;this.__R = { computeResults, PRICE_DEFAULTS_USER, DEFAULT_APPLIANCES };", c);
  const R = c.__R;
  const a = {}; vm.createContext(a); vm.runInContext(lees("engine", "archetypes.js"), a);
  for (const [zone, hoog] of [["ouest", false], ["centre", false], ["med", false], ["est", true], ["mont", false], ["paris", true]]) {
    const { fields } = a.applyArchetype({ zone, houseType: "longere", period: "pre1948", m2: 120, heating: "fioul", usage: "permanent", renovations: [] });
    const st = { ...fields, boven800m: hoog, setpoint: 19, awaySetpoint: 19, presentDaysWinter: 212, presentDaysSummer: 153, userPrices: { ...R.PRICE_DEFAULTS_USER }, appls: R.DEFAULT_APPLIANCES, evKmWeek: 0, evKwh100: 18, evLoss: 10, poolHas: false, acOn: false, pvKwp: 0, pvSelfUse: 0, pvExportMode: "nvt", auxSharePreset: "0" };
    const r = R.computeResults(st), d = dpeModule.computeDPE({ ...st, rekendatum: "2026-12-14" });
    if (Math.abs(r.debug.H - d.details.H) > 1e-9) f.push(`${zone}: H in het verbruiksmodel ${r.debug.H} en in de DPE ${d.details.H} verschillen.`);
    if (Math.abs(r.heatDemand - d.details.heatThermal) > 1e-6) f.push(`${zone}: warmtevraag bij conventioneel gebruik ${Math.round(r.heatDemand)} kWh in het verbruiksmodel en ${Math.round(d.details.heatThermal)} kWh in de DPE verschillen.`);
  }
  return f;
}
{
  const { f, rij } = referentie(engineCode);
  f.forEach(fout);
  bourgogne(engineCode).f.forEach(fout);
  dpeConsistentie(engineCode).forEach(fout);
  // Referentie DPE: Zuid-West, longère van voor 1948, 120 m2, stookolie. De DPE rekent met dezelfde H en DH19 als het verbruik (zie dpeConsistentie).
  { const a = {}; vm.createContext(a); vm.runInContext(lees("engine", "archetypes.js"), a);
    const { fields } = a.applyArchetype({ zone: "ouest", houseType: "longere", period: "pre1948", m2: 120, heating: "fioul", usage: "permanent", renovations: [] });
    const d = dpe.computeDPE({ ...fields, rekendatum: "2026-12-14" });
    const liter = (d.details.heatFinal / 9.912);
    if (Math.abs(d.details.H - 770) > 1) fout(`DPE Zuid-West: H ${d.details.H}, verwacht circa 770 W/K (zelfde als het verbruiksmodel).`);
    if (!(d.perM2.ep >= 350 && d.perM2.ep <= 450)) fout(`DPE Zuid-West: ${Math.round(d.perM2.ep)} kWh EP/m2, verwacht 350 tot 450.`);
    if (!["F", "G"].includes(d.classe)) fout(`DPE Zuid-West: klasse ${d.classe}, verwacht F of G.`);
    if (!(liter >= 3800 && liter <= 4800)) fout(`DPE Zuid-West: conventioneel ${Math.round(liter)} liter stookolie voor verwarming, verwacht 3.800 tot 4.800 (het verbruiksmodel geeft 4.300).`);
  }
  // Mutatieproef: verander één waarde (DH19 of Ue), dan moet het referentievoorbeeld falen.
  for (const [van, naar] of [["H2c: { laag: [49648.4,", "H2c: { laag: [60000,"], ["const UE_TERRE_PLEIN = { upb: 2.0, ue: 0.5 };", "const UE_TERRE_PLEIN = { upb: 2.0, ue: 2.0 };"], ["const B_ZOLDER = 0.95;", "const B_ZOLDER = 1.4;"]]) {
    if (!engineCode.includes(van)) { fout(`Mutatieproef: "${van}" staat niet in engine.js.`); continue; }
    if (referentie(engineCode.replace(van, naar)).f.length === 0) fout(`Mutatieproef: na "${naar}" blijft het referentievoorbeeld groen; de test bewaakt deze waarde niet.`);
  }
  // Mutatieproef Bourgogne: de DH19 en het zomeraandeel van H1c, of de koppeling van de zone, moeten het Bourgogne-voorbeeld laten falen.
  for (const [van, naar] of [["H1c: { laag: [57673,", "H1c: { laag: [70000,"], ["H1c: { laag: [57673, 0.0477]", "H1c: { laag: [57673, 0.2]"], ["centre: 'H1c'", "centre: 'H2c'"]]) {
    if (!engineCode.includes(van)) { fout(`Mutatieproef: "${van}" staat niet in engine.js.`); continue; }
    if (bourgogne(engineCode.replace(van, naar)).f.length === 0) fout(`Mutatieproef: na "${naar}" blijft het Bourgogne-voorbeeld groen.`);
  }
  // Mutatieproef DPE: een afwijkende Ue, b of DH19 in dpe.js moet de consistentie met het verbruiksmodel breken.
  { const dpeCode = lees("engine", "dpe.js");
    for (const [van, naar] of [["var DPE_B_ZOLDER = 0.95;", "var DPE_B_ZOLDER = 1.0;"], ["var DPE_UE_TERRE_PLEIN = { upb: 2.0, ue: 0.5 };", "var DPE_UE_TERRE_PLEIN = { upb: 2.0, ue: 1.0 };"], ["H1c: { laag: [57673,", "H1c: { laag: [58000,"]]) {
      if (!dpeCode.includes(van)) { fout(`Mutatieproef: "${van}" staat niet in dpe.js.`); continue; }
      if (dpeConsistentie(engineCode, laadDpe(dpeCode.replace(van, naar))).length === 0) fout(`Mutatieproef: na "${naar}" in dpe.js blijft de DPE consistent met het verbruik.`);
    }
  }
  if (process.env.REFERENTIE_TOON) console.log(JSON.stringify(Object.fromEntries(Object.entries(rij).map(([k, v]) => [k, { liter: Math.round(v.liter), euro: Math.round(v.euro) }]))));
}

if (fouten.length) {
  console.log(`${fouten.length} afwijking(en) tussen de tool en peil/waarden.json:`);
  fouten.forEach((m) => console.log("FOUT " + m));
  process.exit(1);
}
console.log(`Alle Peil-controles geslaagd (stand ${P.PEIL_STAND}, ${perId.size} parameters in peil/waarden.json).`);
