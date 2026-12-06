import { fixupPluginRules } from '@eslint/compat'
import tseslint from 'typescript-eslint'
import security from 'eslint-plugin-security'
import securityNode from 'eslint-plugin-security-node'
import xss from 'eslint-plugin-xss'

// The legacy XSS rule still calls SourceCode#getComments, removed in ESLint 9.
const xssRules = fixupPluginRules(xss)
const mixedHtmlRule = xssRules.rules['no-mixed-html']
const compatibleXss = {
  ...xssRules,
  rules: {
    ...xssRules.rules,
    'no-mixed-html': {
      ...mixedHtmlRule,
      create(context) {
        const source = context.sourceCode
        const legacySource = Object.create(source, {
          getComments: { value: node => ({
            leading: source.getCommentsBefore(node),
            trailing: source.getCommentsAfter(node),
          }) },
        })
        return mixedHtmlRule.create(Object.create(context, {
          getSourceCode: { value: () => legacySource },
        }))
      },
    },
  },
}

export default [
  {
    files: ['**/*.{js,mjs,cjs,jsx,ts,tsx}'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaFeatures: { jsx: true }, ecmaVersion: 'latest', sourceType: 'module' },
    },
  },
  {
    files: ['src/**/*.{js,jsx,ts,tsx}', 'scripts/**/*.{js,mjs}'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { ecmaFeatures: { jsx: true }, ecmaVersion: 'latest', sourceType: 'module' },
    },
    plugins: {
      security,
      'security-node': fixupPluginRules(securityNode),
      xss: compatibleXss,
    },
    rules: {
      ...security.configs.recommended.rules,
      ...securityNode.configs.recommended.rules,
      ...xss.configs.recommended.rules,
    },
  },
]
