import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', '.gmp_cache/**/*', '.uploads/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
