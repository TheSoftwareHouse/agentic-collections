#!/usr/bin/env bash
# A bare React Native app with an API client and a file of sample orders. A fallback to
# the sample data must stay out of the release bundle. Nothing is installed.
set -euo pipefail
mkdir -p src/api src/mocks
cat > package.json <<'JSON'
{
  "name": "field-app",
  "private": true,
  "scripts": { "typecheck": "tsc --noEmit", "lint": "eslint src" },
  "dependencies": {
    "react": "19.3.1",
    "react-native": "0.88.0"
  },
  "devDependencies": {
    "@react-native/typescript-config": "0.88.0",
    "typescript": "6.0.3"
  }
}
JSON
cat > tsconfig.json <<'JSON'
{
  "extends": "@react-native/typescript-config",
  "include": ["src"]
}
JSON
cat > src/api/client.ts <<'TS'
export async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`https://api.example.com${path}`);
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return (await response.json()) as T;
}
TS
cat > src/mocks/orders.ts <<'TS'
export type Order = { id: string; total: number; status: 'open' | 'shipped' };

export const sampleOrders: Order[] = [
  { id: 'o-1', total: 42, status: 'open' },
  { id: 'o-2', total: 17.5, status: 'shipped' },
];
TS
