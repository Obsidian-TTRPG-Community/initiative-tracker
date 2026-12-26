import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { compile, preprocess } from "svelte/compiler";
import sveltePreprocess from "svelte-preprocess";

const preprocessor = sveltePreprocess();
let components = 0;
let warnings = 0;
for (const folder of ["src", "tests"]) {
    for (const file of readdirSync(folder, { recursive: true }).sort()) {
        if (!file.endsWith(".svelte")) continue;
        const name = join(folder, file);
        const filename = resolve(name);
        const source = readFileSync(filename, "utf8").replaceAll("\r\n", "\n");
        const { code } = await preprocess(source, preprocessor, { filename });
        const result = compile(code, { filename, css: "injected" });
        components++;
        for (const warning of result.warnings) {
            console.error(`${name}:${warning.start?.line ?? "?"} ${warning.code} ${warning.message}`);
            warnings++;
        }
    }
}
console.log(`${components} components checked, ${warnings} warnings`);
if (!components || warnings) process.exitCode = 1;
