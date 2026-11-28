// Turns the saved tracker pages into snapshots.json: the exact text attestors hash in fixture mode.
import { htmlToSnapshot } from "@siope/core/model/tracker";
import { FIXTURE_SLUGS } from "@siope/adapters/tracker";

const dir = new URL("../fixtures/sflc/", import.meta.url).pathname;
const out: Record<string, string> = {};
for (const id of Object.keys(FIXTURE_SLUGS)) out[id] = htmlToSnapshot(await Bun.file(`${dir}${id}.html`).text());
await Bun.write(`${dir}snapshots.json`, `${JSON.stringify(out, null, 1)}\n`);
console.log(`wrote ${Object.keys(out).length} snapshots`);
