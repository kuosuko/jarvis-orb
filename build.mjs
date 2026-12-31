/** Puts the demo into one file, jarvis-orb.html, that opens with a double click. Browsers refuse to load modules from a folder. */
import { readFileSync, writeFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
/** In the order they need one another. Each file keeps its own scope, so names may repeat. */
const FILES = ["geometry", "motion", "shaders", "orb", "face", "pill", "voice", "demo"];

const script = FILES.map((file) => {
  const names = [];
  const body = read(`src/${file}.js`)
    .replace(/^import \{([^}]*)\} from "\.\/(\w+)\.js";$/gm, "const {$1} = $2_;")
    .replace(/^export (const|class|function) (\w+)/gm, (_, kind, name) => { names.push(name); return `${kind} ${name}`; });
  if (/^(import|export) /m.test(body)) throw new Error(`${file}.js has an import or export this script does not understand.`);
  return `const ${file}_ = (() => {\n${body}\nreturn { ${names.join(", ")} };\n})();`;
}).join("\n");

const page = read("index.html")
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, path) => `<style>\n${read(path)}</style>`)
  .replace(/<script type="module" src="[^"]+"><\/script>/, () => `<script type="module">\n${script}\n</script>`);
// The file travels on its own, so the license travels inside it.
const signed = page.replace(/^<!doctype html>/i, (first) => `${first}\n<!--\n${read("LICENSE")}-->`);
if (signed === page) throw new Error("index.html has no doctype, so the license was not put in.");
writeFileSync(new URL("jarvis-orb.html", import.meta.url), signed);
console.log(`jarvis-orb.html, ${Math.round(signed.length / 1024)} KB`);
