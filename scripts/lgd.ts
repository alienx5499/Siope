// All LGD districts (data/lgd/districts.csv, LGD dump of 27 Nov 2026 via github.com/ramSeraph/opendata)
// into packages/core/src/model/districts.json. Rerun after replacing the CSV with a newer dump.
const csv = await Bun.file(new URL("../data/lgd/districts.csv", import.meta.url)).text();
const rows = csv
  .trim()
  .split("\n")
  .slice(1)
  .map((line) => {
    const [, stateLgd, state, lgd, name] = line.split(",");
    return { lgd: Number(lgd), name: name.trim(), stateLgd: Number(stateLgd), state: state.trim() };
  })
  .sort((a, b) => a.state.localeCompare(b.state) || a.name.localeCompare(b.name));
const out = `[${rows.map((r) => JSON.stringify(r)).join(",\n")}]\n`;
await Bun.write(new URL("../packages/core/src/model/districts.json", import.meta.url), out);
console.log(`wrote ${rows.length} districts`);
