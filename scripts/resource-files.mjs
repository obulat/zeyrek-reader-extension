// Prints the paths of the data files zeyrek-wasm's analyzer reads, one per line.
import { readFileSync } from "node:fs";

const glue = new URL("../extension/zeyrek/zeyrek_wasm.js", import.meta.url);
const { initSync, resourceFiles } = await import(glue);
initSync({ module: readFileSync(process.argv[2]) });
for (const path of Object.values(resourceFiles())) console.log(path);
