// Where a pair's evidence lives under ui-verification/. The one copy of this rule: check-pairs.mjs,
// merge-verdicts.mjs --summary and build-final-results.mjs all import it.
// Claude Design -> <root>/<board>/{expected/expected.png, iteration-<N>/}, where <board> is the
// pair's `design` value without a path and without a `.dc.html` suffix (PR 1's item directory);
// Figma -> <root>/<view>-<pair-id>/{figma-expected.png, iteration-<N>/}.
import { basename, join, resolve } from 'node:path';

export function pairDir(root, view, pair) {
  const name = view.source === 'figma' ? `${view.id}-${pair.id}` : basename(String(pair.design)).replace(/\.dc\.html$/, '');
  return join(resolve(root), name);
}

export function expectedImage(root, view, pair) {
  const dir = pairDir(root, view, pair);
  return view.source === 'figma' ? join(dir, 'figma-expected.png') : join(dir, 'expected', 'expected.png');
}
