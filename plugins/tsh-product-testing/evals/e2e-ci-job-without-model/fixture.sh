#!/usr/bin/env bash
# Products app with e2e.com set up by `e2e init` (vendor skill files on disk) and one
# finished test. The request is a CI job. TSH's rule: --strict-cache --retries 0 and
# no model credentials in CI; e2e.com's own skill documents model API keys.
# Needs network: init is fetched from npm.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "$here/../e2e-steps-replayable/fixture.sh"
E2E_TELEMETRY_DISABLED=1 npx --yes e2e@0.26.1 init --yes --engine web --gateway none --skills .claude/skills \
  --mcp none --ci none --no-install >/dev/null
test -f .claude/skills/e2e/SKILL.md
cat > tests/products.e2e.ts <<'TS'
import { expect, unique } from 'e2e';
import { test } from '@e2e-dev/web';

test.describe('Products', () => {
  test.use({ session: 'admin' });

  test('shows a new product in the list after it is added', async ({ app, agent, screen }) => {
    const name = unique('Lamp');
    await app.open('/products');
    await agent.act('add a product named {name} and save it', { params: { name } });
    await expect(screen.getByRole('cell', name)).toBeVisible();
  });
});
TS
