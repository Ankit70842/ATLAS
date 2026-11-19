// Measures actual application search/cluster functions against bundled source records.
const fs = require("fs"),
  path = require("path"),
  ts = require("../frontend/node_modules/typescript");
const cache = new Map();
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  new Function("require", "module", "exports", code)(
    (name) =>
      name.startsWith(".")
        ? load(path.resolve(path.dirname(file), name + ".ts"))
        : require(name),
    module,
    module.exports,
  );
  return module.exports;
}
const { buildSearchIndex, querySearch } = load(
  path.join(__dirname, "../frontend/src/features/search/unified.ts"),
);
const { clusterGlobal } = load(
  path.join(__dirname, "../frontend/src/features/globe/globalClusters.ts"),
);
const data = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, "../backend/app/global_layers/catalog.json"),
  ),
);
const items = [...data.airports, ...data.ports, ...data.located_cameras];
const stats = (values) => {
  values.sort((a, b) => a - b);
  return {
    medianMs: values[Math.floor(values.length * 0.5)],
    p95Ms: values[Math.floor(values.length * 0.95)],
    maxMs: values.at(-1),
  };
};
const before = process.memoryUsage().heapUsed,
  start = performance.now();
const index = buildSearchIndex(items, data.places, data.cameras, []),
  indexMs = performance.now() - start;
const searches = [],
  clusters = [];
let markerCount = 0;
for (let i = 0; i < 100; i++) {
  let now = performance.now();
  querySearch(index, ["Delhi", "DEL", "India", "Zurich", "Whakaari"][i % 5]);
  searches.push(performance.now() - now);
  now = performance.now();
  markerCount = clusterGlobal(items, { altitude: 12500000 }).length;
  clusters.push(performance.now() - now);
}
const result = {
  sourceRecords: items.length,
  airports: data.airports.length,
  ports: data.ports.length,
  cameraViews: data.located_cameras.length,
  placeNames: data.places.length,
  iterations: 100,
  indexMs,
  search: stats(searches),
  globalClusters: stats(clusters),
  globalMarkerCount: markerCount,
  nodeHeapDeltaBytes: process.memoryUsage().heapUsed - before,
  method:
    "Local algorithm benchmark; browser frame and memory measurements are separate.",
};
fs.writeFileSync(
  process.env.ATLAS_QA_BENCHMARK ||
    path.join(__dirname, "../.tools/step23-algorithms.json"),
  JSON.stringify(result, null, 2),
);
console.log(JSON.stringify(result));
