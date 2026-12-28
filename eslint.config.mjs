import parser from "@typescript-eslint/parser";

const files = ["convex/**/*.{js,ts,mjs,mts,tsx,jsx}"];
const message =
  "Use a protected builder from convex/access.ts or an internal function.";
const imports = (allowed = []) => [
  "error",
  {
    patterns: [
      {
        regex: "(^|/)_generated/server(\\.js)?$",
        importNames: ["query", "mutation", "action", "httpAction"].filter(
          (name) => !allowed.includes(name),
        ),
        message,
      },
      {
        regex: "^convex/server$",
        importNames: [
          "queryGeneric",
          "mutationGeneric",
          "actionGeneric",
          "httpActionGeneric",
        ],
        message,
      },
      ...(allowed.includes("catalogAction")
        ? []
        : [
            {
              regex: "(^|/)access(\\.js)?$",
              importNames: ["catalogAction"],
              message: "Only tools.available may be anonymous.",
            },
          ]),
    ],
  },
];

export default [
  { ignores: ["convex/_generated/**"] },
  {
    files,
    languageOptions: { parser },
    rules: { "no-restricted-imports": imports() },
  },
  {
    files: ["convex/access.ts"],
    rules: {
      "no-restricted-imports": imports(["query", "mutation", "action"]),
    },
  },
  {
    files: ["convex/http.ts"],
    rules: { "no-restricted-imports": imports(["httpAction"]) },
  },
  {
    files: ["convex/tools.ts"],
    rules: { "no-restricted-imports": imports(["catalogAction"]) },
  },
];
