import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
for(const manifest of ['docs/runtime-inputs.sha256','classic-src/SHA256SUMS','original-game-decompiled/reviewed/SHA256SUMS']){
  const rows=(await readFile(manifest,'utf8')).trim().split(/\r?\n/);
  for(const row of rows){
    const [sha,file]=row.split('  ');
    assert.match(sha,/^[a-f0-9]{64}$/);
    const data=await readFile(file);
    assert.equal(createHash('sha256').update(data).digest('hex'),sha,'Input mismatch '+file);
  }
  console.log(manifest,rows.length,'verified');
}
