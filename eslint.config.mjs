import { defineConfig, globalIgnores } from "eslint/config";
import js from "@eslint/js";
import obsidianmd from "eslint-plugin-obsidianmd";

export default defineConfig([
  globalIgnores(["node_modules", "dist", "main.js"]),
  {
    files: ["src/**/*.ts"],
    extends: [obsidianmd.configs.recommended],
    languageOptions: { parserOptions: { projectService: true } },
  },
  {
    files: ["test-*.cjs", "*.config.mjs"],
    extends: [js.configs.recommended],
    languageOptions: {
      globals: { console: "readonly", process: "readonly", setImmediate: "readonly" },
    },
  },
]);
