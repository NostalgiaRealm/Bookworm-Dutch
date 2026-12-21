import {readFileSync, readdirSync, existsSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';

// Both games use the same public tree. Only group files consumed together.
// Offsets describe the original bytes, so the browser never unpacks a directory.
const digest = data => createHash('sha256').update(data).digest('hex');
export function assetPacks(root) {
  const assets = join(root, 'public', 'assets');
  const read = path => readFileSync(join(assets, path));
  const index = {}, bundles = [];
  function pack(label, names, compress = false) {
    const parts = names.map(read);
    const bytes = Buffer.concat(parts);
    const source = compress ? gzipSync(bytes, {level: 9}) : bytes;
    const hash = digest(source);
    const fileName = 'assets/' + label + '-' + hash.slice(0,16) + '.bin';
    const id = bundles.length;
    bundles.push({fileName, source, hash, compress});
    let offset = 0;
    names.forEach((name, i) => {
      index[name] = [id, offset, parts[i].length];
      offset += parts[i].length;
    });
  }
  const manifest = JSON.parse(read('manifest.json'));
  const fonts = JSON.parse(read('fonts/metrics.json'));
  pack('graphics', [...Object.values(manifest.images).map(i => i.url),
    ...Object.values(fonts).map(f => f.image)].map(path => path.replace(/^assets\//,'')));
  pack('data', ['manifest.json','fonts/metrics.json','data/dictionary.json','data/strings-nl.json'], true);
  for (const ext of ['ogg','mp3']) {
    pack('sounds-' + ext, readdirSync(join(assets,'sounds')).sort()
      .filter(n => n.endsWith('.' + ext)).map(n => 'sounds/' + n));
  }
  const files = {};
  for (const dir of ['music','ranks']) {
    for (const file of readdirSync(join(assets,dir)).sort()) {
      const name = dir + '/' + file;
      const data = read(name);
      files[name] = [data.length,digest(data)];
    }
  }
  const wasm = join(root,'src/generated/bookworm.wasm');
  if (existsSync(wasm)) {
    const data = readFileSync(wasm);
    files.wasm = [data.length,digest(data)];
  }
  const table = {index, files, packs:bundles.map(b => [b.fileName,b.source.length,b.hash,b.compress])};
  return {
    name: 'bookworm-packs',
    config() { return {define:{__BOOKWORM_ASSETS__:JSON.stringify(table)}}; },
    buildStart() {
      for (const {fileName,source} of bundles) this.emitFile({type:'asset',fileName,source});
    }
  };
}
