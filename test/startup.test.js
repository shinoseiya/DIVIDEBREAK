import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('ブラウザの起動スクリプトと全モジュールを構文解析できる', async () => {
  const directory = new URL('../js/', import.meta.url);
  const modules = (await readdir(directory)).filter(name => name.endsWith('.js'));
  for (const url of [new URL('../service-worker.js', import.meta.url), ...modules.map(name => new URL(name, directory))]) {
    const result = spawnSync(process.execPath, ['--check', fileURLToPath(url)], { encoding: 'utf8' });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
  }
});
