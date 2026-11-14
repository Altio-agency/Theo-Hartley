import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default [
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Reading localStorage after mount (theme, currency, demo data) is the intended pattern on a static export.
      'react-hooks/set-state-in-effect': 'off',
      // "Is this hold expired right now" needs the current time; the value is only shown after mount.
      'react-hooks/purity': 'off',
    },
  },
  { ignores: ['.next/**', 'out/**', 'node_modules/**', 'next-env.d.ts'] },
];
