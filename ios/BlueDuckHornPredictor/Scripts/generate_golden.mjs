// Executes the v6 functions in index.html and writes golden vectors for the Swift tests.
// Run from anywhere: node ios/BlueDuckHornPredictor/Scripts/generate_golden.mjs
import fs from "fs";
import path from "path";
import vm from "vm";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../..");
const htmlPath = path.join(root, "index.html");
const outPath = path.join(here, "../BlueDuckHornPredictorTests/golden.json");

const html = fs.readFileSync(htmlPath, "utf8");
const match = html.match(/<script>([\s\S]*?)<\/script>/);
if (!match) throw new Error("index.html has no script");

const script = `${match[1]}
this.__horn = { GROWTH_MODELS, monthsBetween, getPercentAtAge, formatAge };
`;

const context = {
  console,
  Date,
  Math,
  document: {
    getElementById() {
      return {
        value: "",
        style: {},
        classList: { add() {}, remove() {} },
        addEventListener() {},
      };
    },
  },
};
// index.html publishes the curve on window for the share card.
context.window = context;
vm.createContext(context);
vm.runInContext(script, context, { filename: "index.html" });
const { GROWTH_MODELS, monthsBetween, getPercentAtAge, formatAge } = context.__horn;

function bits(n) {
  if (typeof n !== "number" || !Number.isFinite(n)) {
    throw new Error(`not a finite number: ${n}`);
  }
  const buf = Buffer.alloc(8);
  buf.writeDoubleBE(n, 0);
  return buf.toString("hex");
}

if (bits(1) !== "3ff0000000000000") {
  throw new Error(`unexpected bits for 1: ${bits(1)}`);
}
if (bits(getPercentAtAge("cow", 12)) !== bits(GROWTH_MODELS.cow.milestones[1].pct)) {
  throw new Error("12-month cow did not land on the published anchor");
}
if (getPercentAtAge("bull", 12) !== GROWTH_MODELS.bull.milestones.find((m) => m.ageMonths === 12).pct
    && bits(getPercentAtAge("bull", 12)) !== bits(0.4208)) {
  throw new Error("12-month bull anchor drifted");
}

function dateFromParts(year, month, day) {
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

function isoFromDate(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function isValid(year, month, day) {
  const date = dateFromParts(year, month, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

const anchors = {};
for (const sex of ["cow", "bull"]) {
  anchors[sex] = GROWTH_MODELS[sex].milestones.map((milestone) => ({
    age: milestone.ageMonths,
    bits: bits(milestone.pct),
  }));
}

const percentAges = [];
for (let age = -5; age <= 240; age += 1) percentAges.push(age);
for (const age of [0.5, 5.9, 6.1, 9, 9.25, 11.9, 15, 21, 27.25, 30, 42, 54, 72, 100, 102.5, 150, 179.5, 180.1, 200.5, 1000]) {
  percentAges.push(age);
}
const percentCases = [];
for (const sex of ["cow", "bull"]) {
  for (const age of percentAges) {
    percentCases.push({ sex, age, bits: bits(getPercentAtAge(sex, age)) });
  }
}

const ageCases = [];
function pushAge(birth, measurement) {
  ageCases.push({
    birth: isoFromDate(birth),
    measurement: isoFromDate(measurement),
    months: monthsBetween(birth, measurement),
  });
}

for (const year of [2016, 2020, 2024]) {
  for (const month of [1, 2, 3, 12]) {
    for (const day of [1, 15, 28, 29, 31]) {
      if (!isValid(year, month, day)) continue;
      const birth = dateFromParts(year, month, day);
      for (const extraDays of [0, 1, 14, 27, 31]) {
        const measurement = new Date(birth.getTime());
        measurement.setDate(measurement.getDate() + extraDays);
        pushAge(birth, measurement);
      }
      for (const extraMonths of [1, 6, 12, 18, 36, 84, 180, -1, -6]) {
        const measurement = new Date(birth.getTime());
        measurement.setMonth(measurement.getMonth() + extraMonths);
        pushAge(birth, measurement);
      }
    }
  }
}

const explicitPairs = [
  ["2020-01-31", "2020-02-28"],
  ["2020-01-31", "2020-03-01"],
  ["2020-01-31", "2020-03-31"],
  ["2020-01-31", "2024-03-30"],
  ["2020-01-31", "2024-03-31"],
  ["2020-02-29", "2021-02-28"],
  ["2020-02-29", "2024-02-28"],
  ["2020-02-29", "2024-02-29"],
  ["2019-12-31", "2020-01-30"],
  ["2019-12-31", "2020-01-31"],
  ["2024-06-01", "2024-05-01"],
  ["2024-06-01", "2024-06-01"],
  ["2020-01-15", "2021-01-14"],
  ["2020-01-15", "2021-01-15"],
];
for (const [birthISO, measurementISO] of explicitPairs) {
  const [by, bm, bd] = birthISO.split("-").map(Number);
  const [my, mm, md] = measurementISO.split("-").map(Number);
  pushAge(dateFromParts(by, bm, bd), dateFromParts(my, mm, md));
}

const formatCases = [];
for (const months of [0, 1, 2, 5, 6, 11, 12, 13, 18, 24, 25, 36, 47, 48, 60, 83, 84, 119, 120, 179, 180, 216]) {
  formatCases.push({ months, label: formatAge(months) });
}

const toFixedInputs = [
  0, -0, 0.5, 1.5, 2.5, -0.5, -1.25, 1.25, 1.005, 1.015, 2.675,
  10, 9.95, 9.994, 0.9948, 0.370, 20.1, 37.0, 99.95, 0.1 + 0.2,
  1 / 0.370, 1 / 0.201, 1 / 0.4208, 62.5 / 0.780, 5 / 0.201, 0.04, 0.299, 0.3,
];
const toFixedCases = [];
for (const value of toFixedInputs) {
  for (const digits of [0, 1, 2, 3]) {
    toFixedCases.push({ bits: bits(value), digits, text: value.toFixed(digits) });
  }
}

const displayAges = [6, 12, 18, 24, 36, 48, 60, 84, 120, 180];

function buildPrediction(sex, birthISO, measurementISO, tttString) {
  const ttt = Number(tttString);
  const [by, bm, bd] = birthISO.split("-").map(Number);
  const [my, mm, md] = measurementISO.split("-").map(Number);
  const dob = dateFromParts(by, bm, bd);
  const meas = dateFromParts(my, mm, md);
  if (meas < dob) return { error: "measurementBeforeBirth", sex, birth: birthISO, measurement: measurementISO, ttt: tttString };
  if (!(ttt >= 5)) return { error: "tipToTipTooSmall", sex, birth: birthISO, measurement: measurementISO, ttt: tttString };
  const ageMo = monthsBetween(dob, meas);
  const pct = getPercentAtAge(sex, ageMo);
  const multiplier = 1 / pct;
  const mature = ttt * multiplier;
  const rows = displayAges.map((m) => {
    const p = getPercentAtAge(sex, m);
    const pred = mature * p;
    const growthLeft = Math.max(0, mature - pred);
    return {
      ageMonths: m,
      ageLabel: formatAge(m),
      percentBits: bits(p),
      percentLabel: (p * 100).toFixed(1) + "%",
      predictedBits: bits(pred),
      predictedLabel: pred.toFixed(1) + '"',
      growthLeftBits: bits(growthLeft),
      growthLeftLabel: growthLeft < 0.3 ? "\u2014" : "+" + growthLeft.toFixed(1) + '"',
      current: Math.abs(m - ageMo) <= 3,
    };
  });
  return {
    sex,
    birth: birthISO,
    measurement: measurementISO,
    ttt: tttString,
    tttBits: bits(ttt),
    ageMonths: ageMo,
    ageLabel: formatAge(ageMo),
    percentBits: bits(pct),
    multiplierBits: bits(multiplier),
    matureBits: bits(mature),
    matureLabel: mature.toFixed(1),
    percentLabel: (pct * 100).toFixed(1) + "%",
    multiplierLabel: multiplier.toFixed(3) + "x",
    progressLabel: Math.min(100, pct * 100).toFixed(1) + "%",
    rows,
  };
}

// Raw 703-cow median checks: tape at an anchor age must print these mature and percent labels.
const cowSanity = [
  ["2020-01-15", "2021-01-15", "30", "81.1", "37.0%"],
  ["2020-01-15", "2022-01-15", "60", "93.2", "64.4%"],
  ["2020-01-15", "2023-01-15", "70", "89.7", "78.0%"],
  ["2020-01-15", "2024-01-15", "80", "92.6", "86.4%"],
];

const predictionInputs = [
  ...cowSanity.map(([birth, measurement, ttt]) => ["cow", birth, measurement, ttt]),
  ["cow", "2020-03-15", "2023-03-15", "62.5"],
  ["cow", "2020-03-15", "2023-03-14", "62.5"],
  ["bull", "2023-04-30", "2024-04-30", "40"],
  ["bull", "2023-04-30", "2024-04-15", "40"],
  ["cow", "2024-10-01", "2025-01-15", "18.25"],
  ["cow", "2024-10-01", "2024-10-01", "8"],
  ["bull", "2008-01-01", "2026-01-01", "78.5"],
  ["cow", "2019-06-01", "2019-12-01", "30"],
  ["bull", "2019-06-01", "2019-12-01", "36.125"],
  ["cow", "2020-01-31", "2024-03-30", "70"],
  ["cow", "2020-01-31", "2024-03-31", "70"],
  ["cow", "2020-02-29", "2024-02-28", "80.5"],
  ["cow", "2020-02-29", "2024-02-29", "80.5"],
  ["bull", "2020-02-29", "2021-02-28", "42.875"],
  ["cow", "2018-01-15", "2025-01-15", "5"],
  ["bull", "2016-11-20", "2026-11-20", "149.875"],
  ["cow", "2022-07-04", "2024-01-04", "55.25"],
  ["bull", "2022-07-04", "2025-07-04", "66"],
  ["cow", "2015-05-20", "2022-05-20", "72"],
  ["bull", "2014-08-08", "2024-08-08", "81.125"],
  ["cow", "2010-12-01", "2025-12-01", "50"],
  ["cow", "2010-12-01", "2025-12-01", "80"],
  ["bull", "2024-01-31", "2024-07-30", "28.125"],
  ["bull", "2024-01-31", "2024-07-31", "28.125"],
  ["cow", "2021-09-09", "2024-06-01", "51"],
  ["cow", "2022-07-04", "2024-04-04", "48"],
  ["cow", "2021-01-10", "2023-10-10", "58.75"],
  ["bull", "2023-01-15", "2023-10-15", "33.5"],
];

const predictions = [];
const errors = [
  ["cow", "2024-06-01", "2024-05-01", "40"],
  ["bull", "2020-01-15", "2019-01-15", "50"],
  ["cow", "2020-01-01", "2022-01-01", "4.999"],
  ["cow", "2020-01-01", "2022-01-01", "0"],
  ["cow", "2020-01-01", "2022-01-01", "-5"],
  ["bull", "2020-01-01", "2022-01-01", "4.999999"],
].map(([sex, birth, measurement, ttt]) => buildPrediction(sex, birth, measurement, ttt));

for (const input of predictionInputs) {
  const built = buildPrediction(...input);
  if (built.error) throw new Error(`expected a prediction, got ${built.error} for ${input.join(" ")}`);
  predictions.push(built);
}
for (const [birth, measurement, ttt, matureLabel, percentLabel] of cowSanity) {
  const built = predictions.find(
    (item) => item.sex === "cow" && item.birth === birth && item.measurement === measurement && item.ttt === ttt
  );
  if (!built) throw new Error(`missing cow sanity case ${ttt} at ${birth} -> ${measurement}`);
  if (built.matureLabel !== matureLabel || built.percentLabel !== percentLabel) {
    throw new Error(
      `${ttt}" ${birth} -> ${measurement}: got ${built.matureLabel}" ${built.percentLabel}, expected ${matureLabel}" ${percentLabel}`
    );
  }
}
for (const built of errors) {
  if (!built.error) throw new Error(`expected an error for ${built.ttt}`);
}

const golden = {
  source: "index.html v6 script",
  oneBits: bits(1),
  anchors,
  percentCases,
  ageCases,
  formatCases,
  toFixedCases,
  predictions,
  errors,
};

fs.writeFileSync(outPath, JSON.stringify(golden));
console.log(
  `wrote ${outPath} percent=${percentCases.length} ages=${ageCases.length} predictions=${predictions.length} errors=${errors.length} toFixed=${toFixedCases.length}`
);
