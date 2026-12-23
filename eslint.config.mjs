import next from 'eslint-config-next/core-web-vitals'
import typescript from 'eslint-config-next/typescript'

const config = [
  { ignores: ['.next/**', 'node_modules/**', '.local-db/**', 'next-env.d.ts'] },
  ...next,
  ...typescript,
  { rules: { '@next/next/no-img-element': 'off', '@typescript-eslint/no-explicit-any': 'off' } },
]
export default config
