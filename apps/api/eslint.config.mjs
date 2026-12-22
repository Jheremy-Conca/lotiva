import base from '../../eslint.base.mjs';

export default [
  ...base,
  { ignores: ['src/generated/**'] },
  {
    // NestJS usa clases con decoradores que pueden no tener métodos propios.
    rules: { '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }] },
  },
];
