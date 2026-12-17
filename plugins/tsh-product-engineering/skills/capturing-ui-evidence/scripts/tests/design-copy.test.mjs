import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { node, script, tmp } from './helpers.mjs';

function repo() {
  const root = tmp();
  execFileSync('git', ['init', '-q', root]);
  const copy = join(root, '.claude-design', 'abc@v1');
  mkdirSync(join(copy, 'project'), { recursive: true });
  mkdirSync(join(copy, 'artifact-type'));
  writeFileSync(join(copy, 'project', 'Board-375.dc.html'), '<p>board</p>');
  writeFileSync(join(copy, 'artifact-type', 'dc-runtime.js'), '//rt');
  return { root, copy };
}
const listFile = (_root, list) => { const f = join(tmp(), 'list.json'); writeFileSync(f, JSON.stringify(list)); return f; };
const verify = (copy, list) => node(script('design-copy.mjs'), ['verify', copy, '--list', list, '--link', 'https://example.test/a/abc', '--slug', 'abc', '--version', 'v1']);
const good = ['project/Board-375.dc.html', { path: 'artifact-type/dc-runtime.js', size: 4 }];

test('verify writes SOURCE.md with checksums and excludes the folder, idempotently', () => {
  const { root, copy } = repo();
  const list = listFile(root, good);
  for (let i = 0; i < 2; i += 1) {
    const r = verify(copy, list);
    assert.equal(r.status, 0, r.stderr);
  }
  const source = readFileSync(join(copy, 'SOURCE.md'), 'utf8');
  assert.match(source, /Link: https:\/\/example\.test\/a\/abc/);
  assert.match(source, /Slug: abc/);
  assert.match(source, /Version: v1/);
  assert.match(source, /Downloaded: \d{4}-\d{2}-\d{2}/);
  assert.ok(source.includes(`project/Board-375.dc.html  ${createHash('sha256').update('<p>board</p>').digest('hex')}`));
  const exclude = readFileSync(join(root, '.git', 'info', 'exclude'), 'utf8');
  assert.equal(exclude.split('\n').filter((l) => l === '/.claude-design/').length, 1);
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '');
});

test('verify finds the exclude file of a linked worktree', () => {
  const { root } = repo();
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'i'], { cwd: root });
  const wt = join(tmp(), 'wt');
  execFileSync('git', ['worktree', 'add', '-q', '-b', 'b', wt], { cwd: root });
  const copy = join(wt, '.claude-design', 'abc@v1');
  mkdirSync(join(copy, 'project'), { recursive: true });
  writeFileSync(join(copy, 'project', 'a.html'), 'a');
  const r = verify(copy, listFile(wt, ['project/a.html']));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: wt, encoding: 'utf8' }), '');
});

test('verify reports missing, size-different and unlisted files and writes nothing', () => {
  const { root, copy } = repo();
  writeFileSync(join(copy, 'extra.txt'), 'x');
  const r = verify(copy, listFile(root, ['project/Board-375.dc.html', 'project/Gone.dc.html', { path: 'artifact-type/dc-runtime.js', size: 99 }]));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /missing: project\/Gone\.dc\.html/);
  assert.match(r.stderr, /size differs: artifact-type\/dc-runtime\.js \(listed 99, saved 4\)/);
  assert.match(r.stderr, /not in the file list: extra\.txt/);
  assert.equal(existsSync(join(copy, 'SOURCE.md')), false);
});

test('remove deletes a copy under .claude-design/', () => {
  const { copy } = repo();
  const r = node(script('design-copy.mjs'), ['remove', copy]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(existsSync(copy), false);
});

test('remove refuses anything else', () => {
  const { root, copy } = repo();
  const outside = join(root, 'project-files');
  mkdirSync(outside);
  const link = join(root, '.claude-design', 'link');
  symlinkSync(outside, link);
  for (const p of [outside, join(root, '.claude-design'), root, link, join(copy, 'project')]) {
    const r = node(script('design-copy.mjs'), ['remove', p]);
    assert.equal(r.status, 1, p);
    assert.match(r.stderr, /refusing/);
  }
  assert.ok(existsSync(outside) && existsSync(copy) && existsSync(join(copy, 'project')));
});

test('verify normalises listed paths', () => {
  const { root, copy } = repo();
  const r = verify(copy, listFile(root, ['./project/Board-375.dc.html', 'artifact-type/../artifact-type/dc-runtime.js']));
  assert.equal(r.status, 0, r.stderr);
  const source = readFileSync(join(copy, 'SOURCE.md'), 'utf8');
  assert.match(source, /- project\/Board-375\.dc\.html  /);
  assert.match(source, /- artifact-type\/dc-runtime\.js  /);
});

test('verify ignores a file list that sits inside the copy', () => {
  const { root, copy } = repo();
  const list = join(copy, 'list.json');
  writeFileSync(list, JSON.stringify(good));
  const r = verify(copy, list);
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(readFileSync(join(copy, 'SOURCE.md'), 'utf8'), /list\.json/);
});

test('verify outside a git repository fails with one clear line', () => {
  const root = tmp();
  const copy = join(root, '.claude-design', 'abc@v1');
  mkdirSync(join(copy, 'project'), { recursive: true });
  writeFileSync(join(copy, 'project', 'a.html'), 'a');
  const r = verify(copy, listFile(root, ['project/a.html']));
  assert.equal(r.status, 1);
  assert.equal(r.stderr.trim().split('\n').length, 1, r.stderr);
  assert.match(r.stderr, /not inside a git repository/);
});

function localExport() {
  const src = join(tmp(), 'my-export');
  mkdirSync(join(src, 'project'), { recursive: true });
  writeFileSync(join(src, 'project', 'Board-375.dc.html'), '<p>board</p>');
  writeFileSync(join(src, 'dc-runtime.js'), '//rt');
  return src;
}
const importCmd = (src, copy, extra = []) => node(script('design-copy.mjs'), ['import', src, copy, ...extra]);

test('import copies a local folder, lists its files, writes SOURCE.md and excludes the folder', () => {
  const { root } = repo();
  const src = localExport();
  const copy = join(root, '.claude-design', 'my-export@local');
  const r = importCmd(src, copy);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(join(copy, 'project', 'Board-375.dc.html'), 'utf8'), '<p>board</p>');
  const source = readFileSync(join(copy, 'SOURCE.md'), 'utf8');
  assert.match(source, /Slug: my-export/);
  assert.match(source, /Version: local/);
  assert.ok(source.includes(`dc-runtime.js  ${createHash('sha256').update('//rt').digest('hex')}`));
  assert.match(readFileSync(join(root, '.git', 'info', 'exclude'), 'utf8'), /^\/\.claude-design\/$/m);
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '');
  assert.equal(readFileSync(join(src, 'dc-runtime.js'), 'utf8'), '//rt');
  assert.equal(existsSync(join(src, 'SOURCE.md')), false);
  const gone = node(script('design-copy.mjs'), ['remove', copy]);
  assert.equal(gone.status, 0, gone.stderr);
  assert.ok(existsSync(join(src, 'project', 'Board-375.dc.html')), 'the original stays');
});

test('import takes the slug, version and link when given', () => {
  const { root } = repo();
  const copy = join(root, '.claude-design', 'shop@v7');
  const r = importCmd(localExport(), copy, ['--slug', 'shop', '--version', 'v7', '--link', 'https://example.test/shop']);
  assert.equal(r.status, 0, r.stderr);
  const source = readFileSync(join(copy, 'SOURCE.md'), 'utf8');
  assert.match(source, /Slug: shop/);
  assert.match(source, /Version: v7/);
  assert.match(source, /Link: https:\/\/example\.test\/shop/);
});

test('import refuses a target that is not directly under <git-root>/.claude-design, an existing target, a missing source and a symlink', () => {
  const { root, copy: existing } = repo();
  const src = localExport();
  for (const target of [join(root, 'elsewhere'), join(root, '.claude-design', 'a', 'b'), existing, join(tmp(), '.claude-design', 'x@local')]) {
    const r = importCmd(src, target);
    assert.equal(r.status, 1, target);
    assert.match(r.stderr, /refusing|not inside a git repository|already exists/);
  }
  assert.equal(importCmd(join(tmp(), 'nope'), join(root, '.claude-design', 'n@local')).status, 1);
  symlinkSync(join(src, 'dc-runtime.js'), join(src, 'link.js'));
  const r = importCmd(src, join(root, '.claude-design', 'l@local'));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /symlink/);
  assert.equal(existsSync(join(root, '.claude-design', 'l@local')), false);
  assert.ok(existsSync(join(src, 'dc-runtime.js')));
});

test('import never copies a folder into itself or out of the copy area', () => {
  const { root } = repo();
  const inside = join(root, '.claude-design', 'a@local');
  mkdirSync(inside, { recursive: true });
  writeFileSync(join(inside, 'x.html'), 'x');
  const r = importCmd(inside, join(root, '.claude-design', 'b@local'));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /already inside .claude-design/);
});

test('remove requires the parent to be <git-root>/.claude-design', () => {
  const { root } = repo();
  const stray = join(root, 'sub', '.claude-design', 'x@v1');
  mkdirSync(stray, { recursive: true });
  const r = node(script('design-copy.mjs'), ['remove', stray]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /refusing/);
  assert.ok(existsSync(stray));
  const outsideGit = join(tmp(), '.claude-design', 'y@v1');
  mkdirSync(outsideGit, { recursive: true });
  assert.equal(node(script('design-copy.mjs'), ['remove', outsideGit]).status, 1);
  assert.ok(existsSync(outsideGit));
});

test('verify and import write a self-ignoring .claude-design/.gitignore, so git never sees the copy even without info/exclude', () => {
  const { root, copy } = repo();
  assert.equal(verify(copy, listFile(root, good)).status, 0);
  const imported = join(root, '.claude-design', 'my-export@local');
  assert.equal(importCmd(localExport(), imported).status, 0);
  assert.equal(readFileSync(join(root, '.claude-design', '.gitignore'), 'utf8'), '*\n');
  writeFileSync(join(root, '.git', 'info', 'exclude'), '');
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '');
  execFileSync('git', ['add', '-A'], { cwd: root });
  assert.equal(execFileSync('git', ['diff', '--cached', '--name-only'], { cwd: root, encoding: 'utf8' }), '');
  assert.match(execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: root, encoding: 'utf8' }), /!! \.claude-design\//);
});

test('remove deletes the copy, and .claude-design/ itself once only its .gitignore is left', () => {
  const { root, copy } = repo();
  assert.equal(verify(copy, listFile(root, good)).status, 0);
  const second = join(root, '.claude-design', 'two@v1');
  mkdirSync(second);
  writeFileSync(join(second, 'a.html'), 'a');
  assert.equal(node(script('design-copy.mjs'), ['remove', copy]).status, 0);
  assert.ok(existsSync(join(root, '.claude-design', '.gitignore')) && existsSync(second));
  assert.equal(node(script('design-copy.mjs'), ['remove', second]).status, 0);
  assert.equal(existsSync(join(root, '.claude-design')), false);
});

test('verify refuses a folder that is not directly under <git-root>/.claude-design and writes nothing', () => {
  const { root } = repo();
  const gitignore = '# the repo\nnode_modules/\n';
  writeFileSync(join(root, '.gitignore'), gitignore);
  const mine = join(root, 'my-designs');
  mkdirSync(mine);
  writeFileSync(join(mine, 'a.html'), 'a');
  const nested = join(root, 'sub', '.claude-design', 'x@v1');
  mkdirSync(nested, { recursive: true });
  writeFileSync(join(nested, 'a.html'), 'a');
  for (const dir of [mine, nested, join(root, '.claude-design')]) {
    const r = verify(dir, listFile(root, ['a.html']));
    assert.equal(r.status, 1, dir);
    assert.match(r.stderr, /refusing/);
    assert.equal(existsSync(join(dir, 'SOURCE.md')), false, dir);
  }
  assert.equal(readFileSync(join(root, '.gitignore'), 'utf8'), gitignore);
  assert.equal(existsSync(join(root, 'sub', '.claude-design', '.gitignore')), false);
  assert.equal(existsSync(join(root, '.git', 'info', 'exclude')) && readFileSync(join(root, '.git', 'info', 'exclude'), 'utf8').includes('/.claude-design/'), false);
});

test('import refuses before creating any folder', () => {
  const { root } = repo();
  const src = localExport();
  for (const target of [join(root, 'new', 'x@local'), join(root, 'sub', '.claude-design', 'x@local'), join(tmp(), '.claude-design', 'x@local')]) {
    const r = importCmd(src, target);
    assert.equal(r.status, 1, target);
    assert.equal(existsSync(join(target, '..')), false, `${target}: parent created`);
  }
});

test('import of the folder that would hold the copy fails with a clear message and leaves no folder', () => {
  const root = tmp();
  execFileSync('git', ['init', '-q', root]);
  writeFileSync(join(root, 'a.html'), 'a');
  const r = node(script('design-copy.mjs'), ['import', '.', '.claude-design/self@local'], { cwd: root });
  assert.equal(r.status, 1);
  assert.equal(r.stderr.trim().split('\n').length, 1, r.stderr);
  assert.match(r.stderr, /refusing to import/);
  assert.doesNotMatch(r.stderr, /at |Error:/);
  assert.equal(existsSync(join(root, '.claude-design')), false);
});

test('import that fails while copying reports one line and leaves no folder behind', () => {
  const { root } = repo();
  const src = localExport();
  const locked = join(src, 'locked.html');
  writeFileSync(locked, 'x');
  chmodSync(locked, 0o000);
  const copy = join(root, '.claude-design', 'p@local');
  const r = importCmd(src, copy);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /could not copy/);
  assert.equal(r.stderr.trim().split('\n').length, 1, r.stderr);
  assert.equal(existsSync(copy), false);
  chmodSync(locked, 0o600);
});

test('an imported SOURCE.md says when and that it came from a local folder, never its absolute path', () => {
  const { root } = repo();
  const src = localExport();
  const copy = join(root, '.claude-design', 'my-export@local');
  assert.equal(importCmd(src, copy).status, 0);
  const source = readFileSync(join(copy, 'SOURCE.md'), 'utf8');
  assert.match(source, /- Imported: \d{4}-\d{2}-\d{2}/);
  assert.match(source, /- Source: local folder my-export/);
  assert.doesNotMatch(source, /Downloaded|Link:/);
  assert.ok(!source.includes(src) && !source.includes(join(src, '..')), source);
});

const sha = (s) => createHash('sha256').update(s).digest('hex');

test('verify checks a listed sha256 and fails on a mismatch, writing nothing', () => {
  const { root, copy } = repo();
  const ok = verify(copy, listFile(root, [
    { path: 'project/Board-375.dc.html', size: 12, sha256: sha('<p>board</p>') },
    { path: 'artifact-type/dc-runtime.js', size: 4, sha256: sha('//rt') },
  ]));
  assert.equal(ok.status, 0, ok.stderr);
  const { root: r2, copy: c2 } = repo();
  const bad = verify(c2, listFile(r2, [
    { path: 'project/Board-375.dc.html', size: 12, sha256: sha('<p>other</p>') },
    { path: 'artifact-type/dc-runtime.js', size: 4, sha256: sha('//rt') },
  ]));
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /sha256 differs: project\/Board-375\.dc\.html/);
  assert.doesNotMatch(bad.stderr, /dc-runtime/);
  assert.equal(existsSync(join(c2, 'SOURCE.md')), false);
});

test('verify accepts the field names the connector listing uses and ignores the others', () => {
  const { root, copy } = repo();
  const r = verify(copy, listFile(root, { files: [
    { path: 'project/Board-375.dc.html', size: 12, content_type: 'text/html', sha256: sha('<p>board</p>') },
    { path: 'artifact-type/dc-runtime.js', size: 4, content_type: 'text/javascript', sha256: sha('//rt'), of_type: true },
  ] }));
  assert.equal(r.status, 0, r.stderr);
});

test('verify refuses a copy under a .claude-design that is a symlink, with the placement message', () => {
  const root = tmp();
  execFileSync('git', ['init', '-q', root]);
  const elsewhere = tmp();
  mkdirSync(join(elsewhere, 'abc@v1', 'project'), { recursive: true });
  writeFileSync(join(elsewhere, 'abc@v1', 'project', 'a.html'), 'a');
  symlinkSync(elsewhere, join(root, '.claude-design'));
  const copy = join(root, '.claude-design', 'abc@v1');
  const r = verify(copy, listFile(root, ['project/a.html']));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /must be a directory directly under <git-root>\/\.claude-design\//);
  assert.doesNotMatch(r.stderr, /not inside a git repository/);
  assert.equal(existsSync(join(copy, 'SOURCE.md')), false);
  const imp = node(script('design-copy.mjs'), ['import', join(elsewhere, 'abc@v1'), join(root, '.claude-design', 'new@local')]);
  assert.equal(imp.status, 1);
  assert.match(imp.stderr, /must be a directory directly under/);
});

// The connector saves each read file under its own folder, `<saved-root>/<listed path>`.
function saved() {
  const from = join(tmp(), 'artifact-files', 'abc');
  mkdirSync(join(from, 'project'), { recursive: true });
  mkdirSync(join(from, 'artifact-type'));
  writeFileSync(join(from, 'project', 'Board-375.dc.html'), '<p>board</p>');
  writeFileSync(join(from, 'artifact-type', 'dc-runtime.js'), '//rt');
  writeFileSync(join(from, 'index.html'), 'not listed');
  return from;
}
function freshRepo() {
  const root = tmp();
  execFileSync('git', ['init', '-q', root]);
  return { root, copy: join(root, '.claude-design', 'abc@v1') };
}
const verifyFrom = (copy, list, from) => node(script('design-copy.mjs'), ['verify', copy, '--list', list, '--link', 'https://example.test/a/abc', '--slug', 'abc', '--version', 'v1', '--from', from]);
const listed = [
  { path: 'project/Board-375.dc.html', size: 12, sha256: sha('<p>board</p>') },
  { path: 'artifact-type/dc-runtime.js', size: 4, sha256: sha('//rt') },
];

test('verify --from copies exactly the listed files from the saved root into a new copy, then verifies it', () => {
  const { root, copy } = freshRepo();
  const from = saved();
  const r = verifyFrom(copy, listFile(root, listed), from);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(join(copy, 'project', 'Board-375.dc.html'), 'utf8'), '<p>board</p>');
  assert.equal(readFileSync(join(copy, 'artifact-type', 'dc-runtime.js'), 'utf8'), '//rt');
  assert.equal(existsSync(join(copy, 'index.html')), false, 'an unlisted saved file is not copied');
  assert.match(readFileSync(join(copy, 'SOURCE.md'), 'utf8'), /Downloaded: /);
  assert.doesNotMatch(readFileSync(join(copy, 'SOURCE.md'), 'utf8'), /local folder|artifact-files/);
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '');
  assert.equal(readFileSync(join(from, 'index.html'), 'utf8'), 'not listed', 'the saved root is only read');
});

test('verify --from refuses a listed path that leaves the saved root, and writes nothing', () => {
  const { root, copy } = freshRepo();
  const from = saved();
  writeFileSync(join(from, '..', 'outside.txt'), 'x');
  for (const bad of ['../outside.txt', '/etc/hosts']) {
    const r = verifyFrom(copy, listFile(root, [...listed, bad]), from);
    assert.equal(r.status, 1, bad);
    assert.match(r.stderr, /refusing/, bad);
    assert.equal(existsSync(join(root, '.claude-design')), false, `${bad}: something was written`);
  }
});

test('verify --from refuses a listed file that is a symlink or sits under one, and writes nothing', () => {
  const { root, copy } = freshRepo();
  const from = saved();
  const elsewhere = tmp();
  writeFileSync(join(elsewhere, 'secret.txt'), 's');
  symlinkSync(join(elsewhere, 'secret.txt'), join(from, 'project', 'link.html'));
  symlinkSync(elsewhere, join(from, 'linked-dir'));
  for (const bad of ['project/link.html', 'linked-dir/secret.txt']) {
    const r = verifyFrom(copy, listFile(root, [...listed, bad]), from);
    assert.equal(r.status, 1, bad);
    assert.match(r.stderr, /refusing.*symlink/, bad);
    assert.equal(existsSync(join(root, '.claude-design')), false, `${bad}: something was written`);
  }
});

test('verify --from runs the placement guard first and writes nothing', () => {
  const { root } = freshRepo();
  const from = saved();
  for (const target of [join(root, 'designs', 'abc@v1'), join(root, '.claude-design', 'a', 'b')]) {
    const r = verifyFrom(target, listFile(root, listed), from);
    assert.equal(r.status, 1, target);
    assert.match(r.stderr, /refusing/, target);
    assert.equal(existsSync(join(root, 'designs')) || existsSync(join(root, '.claude-design')), false, `${target}: a folder was created`);
  }
});

test('verify --from with a listed file missing from the saved root fails and writes nothing', () => {
  const { root, copy } = freshRepo();
  const r = verifyFrom(copy, listFile(root, [...listed, 'project/Gone.dc.html']), saved());
  assert.equal(r.status, 1);
  assert.match(r.stderr, /project\/Gone\.dc\.html/);
  assert.equal(existsSync(join(root, '.claude-design')), false);
});

test('verify --from that fails the checksum leaves no copy behind for git to see', () => {
  const { root, copy } = freshRepo();
  const r = verifyFrom(copy, listFile(root, [{ ...listed[0], sha256: sha('<p>other</p>') }, listed[1]]), saved());
  assert.equal(r.status, 1);
  assert.match(r.stderr, /sha256 differs: project\/Board-375\.dc\.html/);
  assert.equal(existsSync(join(root, '.claude-design')), false);
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '');
});
