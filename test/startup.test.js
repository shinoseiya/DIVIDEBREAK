import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('ブラウザの起動スクリプトと全モジュールを構文解析できる', async () => {
  const urls = [new URL('../service-worker.js', import.meta.url)];
  for (const path of ['../js/', '../integration/']) {
    const directory = new URL(path, import.meta.url);
    for (const name of await readdir(directory)) {
      if (name.endsWith('.js')) urls.push(new URL(name, directory));
    }
  }
  for (const url of urls) {
    const result = spawnSync(process.execPath, ['--check', fileURLToPath(url)], { encoding: 'utf8' });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
  }
});
