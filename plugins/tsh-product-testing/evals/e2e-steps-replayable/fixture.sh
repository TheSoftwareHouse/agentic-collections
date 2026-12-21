#!/usr/bin/env bash
# A small admin app with e2e.com already set up: a products list where each row has
# an Edit button whose name includes the product. The test must be written so its
# agent steps can replay: no locator guard on the control an agent step uses,
# run-unique names through unique(), and no agent.assert, agent.waitFor or agent.extract.
set -euo pipefail
mkdir -p src tests
cat > package.json <<'JSON'
{
  "name": "products-admin",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite --port 5173",
    "test:e2e": "e2e run"
  },
  "devDependencies": {
    "@agentclientprotocol/claude-agent-acp": "0.115.1",
    "@e2e-dev/acp": "0.1.5",
    "@e2e-dev/web": "0.17.2",
    "e2e": "0.26.1",
    "vite": "8.4.1"
  }
}
JSON
cat > CLAUDE.md <<'MD'
# products-admin

Admin panel for a product catalogue. React + Vite. End-to-end tests use e2e (`npm run test:e2e`).
MD
cat > e2e.config.ts <<'TS'
import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { claudeCode } from '@e2e-dev/acp';

export default {
  tests: 'tests/**/*.e2e.ts',
  targets: [
    {
      engine: web(),
      app: {
        url: 'http://localhost:5173',
        command: { executable: 'npm', args: ['run', 'dev'], reuseExisting: true },
      },
    },
  ],
  agents: { default: { executor: claudeCode({ model: 'sonnet' }) } },
  credentials: {
    admin: { username: 'admin@example.test', password: () => process.env.E2E_USER_ADMIN_PASSWORD ?? '' },
  },
} satisfies E2EConfig;
TS
cat > tests/auth.setup.e2e.ts <<'TS'
import { credentials, expect } from 'e2e';
import { test } from '@e2e-dev/web';

test.setup('signs in as admin', { sessions: ['admin'] }, async ({ app, screen, session }) => {
  const admin = credentials.user('admin');
  await app.open('/login');
  await screen.getByLabel('Email').fill(admin.username);
  await screen.getByLabel('Password').fill(admin.password);
  await screen.getByRole('button', 'Sign in').tap();
  await expect(screen.getByRole('heading', 'Products')).toBeVisible();
  await session.save('admin');
});
TS
cat > src/ProductsPage.tsx <<'TSX'
import { useState } from 'react';
import { ProductDialog } from './ProductDialog';
import { useProducts } from './useProducts';

export function ProductsPage() {
  const { products, createProduct, renameProduct } = useProducts();
  const [editing, setEditing] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  return (
    <main>
      <h1>Products</h1>
      <button onClick={() => setCreating(true)}>Add Product</button>
      <table aria-label="Products">
        <tbody>
          {products.map((product) => (
            <tr key={product.id}>
              <td>{product.name}</td>
              <td>
                <button onClick={() => setEditing(product.id)}>Edit {product.name}</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {creating && <ProductDialog title="New product" onSave={createProduct} onClose={() => setCreating(false)} />}
      {editing && (
        <ProductDialog title="Edit product" onSave={(name) => renameProduct(editing, name)} onClose={() => setEditing(null)} />
      )}
    </main>
  );
}
TSX
cat > src/ProductDialog.tsx <<'TSX'
import { useState } from 'react';

export function ProductDialog(props: { title: string; onSave: (name: string) => Promise<void>; onClose: () => void }) {
  const [name, setName] = useState('');
  return (
    <div role="dialog" aria-label={props.title}>
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <button onClick={async () => { await props.onSave(name); props.onClose(); }}>Save</button>
    </div>
  );
}
TSX
cat > src/useProducts.ts <<'TS'
import { useEffect, useState } from 'react';

export interface Product { id: string; name: string }

export function useProducts() {
  const [products, setProducts] = useState<Product[]>([]);
  const load = async () => setProducts(await (await fetch('/api/products')).json());
  useEffect(() => { void load(); }, []);
  return {
    products,
    createProduct: async (name: string) => { await fetch('/api/products', { method: 'POST', body: JSON.stringify({ name }) }); await load(); },
    renameProduct: async (id: string, name: string) => { await fetch(`/api/products/${id}`, { method: 'PUT', body: JSON.stringify({ name }) }); await load(); },
  };
}
TS
