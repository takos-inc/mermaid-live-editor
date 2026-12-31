// Reformatting a pinned distribution changes its published bytes. Check
// the exact files that OpenTofu selects, including assets reused from v1.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const prefix = 'https://raw.githubusercontent.com/takos-inc/mermaid-live-editor/';
function readPinned(url, relative, sha256) {
  assert(url.startsWith(prefix), 'unexpected artifact source');
  const target = url.slice(prefix.length);
  const match = /^[0-9a-f]{40}\/(deploy\/takoform-edge-v[12]\/artifacts\/)(.+)$/.exec(target);
  assert(match && match[2] === relative, 'expected an immutable artifact URL');
  assert(relative.split('/').every((name) => /^[\w.-]+$/.test(name) && !/^\.+$/.test(name)));
  const bytes = readFileSync(match[1] + relative);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256, relative);
  return bytes;
}

for (const version of ['v1', 'v2']) {
  const module = readFileSync('deploy/takoform-edge-' + version + '/variables.tf', 'utf8');
  const defaults = new Map(
    [
      ...module.matchAll(
        /variable "(assets_manifest_url|assets_manifest_sha256)"\s*\{[^}]*?\bdefault\s*=\s*"([^"]+)"/g
      )
    ].map(([, key, value]) => [key, value])
  );
  const manifest = readPinned(
    defaults.get('assets_manifest_url'),
    'assets-manifest.json',
    defaults.get('assets_manifest_sha256')
  );
  const { files } = JSON.parse(manifest.toString('utf8'));
  const paths = new Set(files.map((file) => file.path));
  assert(paths.has('index.html') && paths.has('edit.html') && paths.has('view.html'));
  assert.equal(paths.size, files.length, 'duplicate asset path');
  for (const file of files) readPinned(file.url, 'assets/' + file.path, file.sha256);
  console.log(version, files.length, 'pinned assets verified');
}
