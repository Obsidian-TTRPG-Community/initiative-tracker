import type { BuilderState } from "src/builder/builder.types";

// Implemented by scripts/filter-validator.mjs at bundle time.
export default function validateBuilder(value: unknown): value is BuilderState;
