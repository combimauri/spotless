import baseConfig from '../../eslint.config.mjs';

const eslintConfig = [
  ...baseConfig,
  {
    ignores: ['**/src/generated/**'],
  },
];

export default eslintConfig;
