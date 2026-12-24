import js from "@eslint/js";
import ts from "typescript-eslint";
import { defineConfig } from "eslint/config";
export default defineConfig(
  {
    files: ["**/*.{ts,tsx,cts}"],
    extends: [js.configs.recommended, ...ts.configs.recommended],
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { ignoreRestSiblings: true },
      ],
      "no-control-regex": "off",
    },
  },
  {
    files: ["**/*.cjs"],
    extends: [js.configs.recommended],
    languageOptions: {
      sourceType: "commonjs",
      globals: {
        process: "readonly",
        console: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
        __dirname: "readonly",
        Buffer: "readonly",
      },
    },
  },
);
