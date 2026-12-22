import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

// Ported from warmbly/web. The stylistic preset is left out (it would only churn), and rules the existing code
// breaks widely are warnings until cleaned up; real bugs (hook order, undefined names) stay errors.
export default tseslint.config(
  { ignores: ["dist", "node_modules", "coverage", "**/._*", "packages/**", "src/shared/api/schema.d.ts"] },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [js.configs.recommended, ...tseslint.configs.recommended, reactHooks.configs["recommended-latest"], reactRefresh.configs.vite],
    languageOptions: { ecmaVersion: 2022, globals: globals.browser },
    rules: {
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_", ignoreRestSiblings: true }],
      "@typescript-eslint/consistent-type-imports": "warn",
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-empty-object-type": "warn",
      "@typescript-eslint/no-unused-expressions": ["warn", { allowShortCircuit: true, allowTernary: true }],
      "react-refresh/only-export-components": "off", // HMR nicety only; pages export helpers beside components on purpose
      // Silent catches hid real failures; an empty block needs a comment saying why.
      "no-empty": ["error", { allowEmptyCatch: false }],
    },
  },
);
