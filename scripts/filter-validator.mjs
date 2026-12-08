import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import Ajv from "ajv";
import standaloneCode from "ajv/dist/standalone/index.js";

const schemaFile = fileURLToPath(new URL("../src/builder/stores/filter/filter-schema.json", import.meta.url));

export const filterValidator = {
    name: "filter-validator",
    setup(build) {
        build.onResolve({ filter: /\/generated-filter-validator$/ }, () => ({
            path: schemaFile, namespace: "filter-validator"
        }));
        build.onLoad({ filter: /.*/, namespace: "filter-validator" }, async () => {
            const schema = JSON.parse(await readFile(schemaFile, "utf8"));
            const ajv = new Ajv({ code: { source: true, esm: true } });
            return { contents: standaloneCode(ajv, ajv.compile(schema)), watchFiles: [schemaFile] };
        });
    }
};
