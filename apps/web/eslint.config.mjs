import { resolve } from "node:path";
import tsParser from "@typescript-eslint/parser";
import boundaries from "eslint-plugin-boundaries";
import reactFeatures from "eslint-plugin-react-features";

export default [
  { ignores: ["src/routeTree.gen.ts"] },
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { parser: tsParser },
    plugins: { boundaries },
    settings: {
      "boundaries/root-path": import.meta.dirname,
      "boundaries/elements": [
        { type: "shared", pattern: "src/lib", partialMatch: false },
        { type: "shared", pattern: "src/components/ui", partialMatch: false },
        { type: "feature", pattern: "src/features/*", partialMatch: false },
        { type: "composition", pattern: "src", partialMatch: false },
      ],
      "boundaries/dependency-nodes": ["import", "export", "dynamic-import"],
      "import/resolver": {
        typescript: { project: resolve(import.meta.dirname, "tsconfig.json") },
      },
    },
    rules: {
      "boundaries/dependencies": [
        "error",
        {
          default: "allow",
          policies: [
            {
              from: { element: { type: ["feature", "composition"] } },
              disallow: { to: { element: { type: "feature" } } },
              message:
                "Import through the other feature's public index instead of its internal files.",
            },
            {
              from: { element: { type: ["feature", "composition"] } },
              allow: {
                to: {
                  element: {
                    type: "feature",
                    fileInternalPath: "index.{ts,tsx}",
                  },
                },
              },
            },
            {
              from: { element: { type: "shared" } },
              disallow: { to: { element: { type: "feature" } } },
              message:
                "Shared feature code must not depend on a specific feature.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/**/*.tsx"],
    // Keep registry primitives in their original compound-component layout.
    ignores: ["**/*.{test,spec}.tsx", "src/components/ui/**"],
    plugins: { "react-features": reactFeatures },
    rules: { "react-features/no-multi-comp": "error" },
  },
];
