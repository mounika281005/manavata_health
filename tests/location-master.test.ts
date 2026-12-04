import assert from "node:assert/strict";
import test from "node:test";
import { normalizeLocationName, requestedVillageNames, villageMaster } from "../src/data/villages";
import { coordinateValidationError, findLocationNameConflict, hasValidCoordinates, locationsToCsv, parseCsv } from "../src/lib/location-utils";

test("the approved location master retains exactly 45 distinct display names", () => {
  const expectedNames = [
    "Lolla", "Gangavaram", "Chelluru", "Pasalapudi", "Konkuduru", "Sandredu", "Biccavolu", "Pedapalla", "Alamuru", "Vetlapalem",
    "Tatipudi", "Narasraopet", "Buddhavaram", "Dontamuru", "Srungarayanipalem", "Rachapalli", "Hyderabad", "UFH Kothakota", "Mirasapalli", "Bengaluru",
    "Pedabrahmadevam", "Perumallapuram", "Eluru", "Pangidigudem", "RB Patnam", "Chillangi", "G Medapadu", "Vendra", "Machavaram", "Buddavaram",
    "Kakarapalli", "Chinatadepalli", "Antirvedi", "Angara", "Machara", "Balabhadrapuram", "Dharmaraopeta", "Vendandapuram", "Nidasanametta", "Valluru",
    "Eethakota", "Elamanchili", "Ubalanka", "Narasapurapeta", "S-Kota",
  ].sort();
  assert.equal(villageMaster.length, 45);
  assert.equal(new Set(requestedVillageNames).size, 45);
  assert.deepEqual([...requestedVillageNames].sort(), expectedNames);
  assert.equal(villageMaster.find((location) => location.name === "Buddhavaram")?.name, "Buddhavaram");
  assert.equal(villageMaster.find((location) => location.name === "Buddavaram")?.name, "Buddavaram");
  assert.notEqual(villageMaster.find((location) => location.name === "Buddhavaram")?.id, villageMaster.find((location) => location.name === "Buddavaram")?.id);
});

test("canonical names and aliases do not overlap in the initial master", () => {
  const names = villageMaster.flatMap((location) => [location.name, ...location.aliases]);
  const normalized = names.map(normalizeLocationName);
  assert.equal(new Set(normalized).size, normalized.length);
  assert.deepEqual(villageMaster.find((location) => location.name === "Sandredu")?.aliases, ["Gandredu"]);
});

test("only the five supplied map pins are provisional and none is marked verified", () => {
  const provisional = villageMaster.filter((location) => location.verificationStatus === "provisional");
  assert.deepEqual(provisional.map((location) => location.name).sort(), ["Buddhavaram", "Mirasapalli", "Perumallapuram", "Valluru", "Vendandapuram"].sort());
  assert.equal(villageMaster.filter((location) => location.verificationStatus === "verified").length, 0);
  assert.equal(villageMaster.filter(hasValidCoordinates).length, 5);
});

test("coordinate checks reject half-pairs and out-of-range values without coercing empty input to zero", () => {
  assert.equal(coordinateValidationError(null, null), null);
  assert.match(coordinateValidationError(0, null) ?? "", /both latitude and longitude/i);
  assert.match(coordinateValidationError(91, 0) ?? "", /latitude/i);
  assert.match(coordinateValidationError(0, 181) ?? "", /longitude/i);
  assert.equal(hasValidCoordinates({ latitude: 0, longitude: 0 }), true);
});

test("duplicate detection checks canonical names and aliases but permits distinct similar names", () => {
  const lolla = villageMaster.find((location) => location.name === "Lolla")!;
  assert.equal(findLocationNameConflict("GANDREDU", [], villageMaster), villageMaster.find((location) => location.name === "Sandredu"));
  assert.equal(findLocationNameConflict("Buddhavaram", [], villageMaster), villageMaster.find((location) => location.name === "Buddhavaram"));
  assert.equal(findLocationNameConflict("Buddhavaram", [], villageMaster, "buddhavaram"), undefined);
  assert.equal(findLocationNameConflict("Lolla North", [], villageMaster), undefined);
  assert.ok(lolla);
});

test("location CSV export and parsing preserve commas, quotes and the original display spelling", () => {
  const source = villageMaster.find((location) => location.name === "Sandredu")!;
  const rows = parseCsv(locationsToCsv([source]));
  assert.equal(rows[0][1], "name");
  assert.equal(rows[1][1], "Sandredu");
  assert.equal(rows[1][2], "Gandredu");
  const quoted = parseCsv('name,district\r\n"Example, Village","District ""East"""');
  assert.deepEqual(quoted[1], ["Example, Village", 'District "East"']);
});
