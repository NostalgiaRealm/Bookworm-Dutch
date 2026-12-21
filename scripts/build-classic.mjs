import {build} from 'vite';
import {mkdtemp, mkdir, cp, readFile, writeFile, rename, rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve, basename} from 'node:path';
import {gameConfig} from '../vite.config.js';
import {patchClassicSaves} from './classic-saves.mjs';

// Build the JavaScript game in an isolated tree. It never imports the Wasm
// engine and the release can be built from a source zip without git history.
await mkdir('release',{recursive:true});
const root = await mkdtemp(resolve('release','classic-build-'));
const read = path => readFile(path,'utf8');
try {
  await cp('public',resolve(root,'public'),{recursive:true});
  // Keep the 1.0.1 Classic manifest and icon URLs available for old tabs.
  // Change only names whose contents differ from the historical site.
  const assets=resolve(root,'public/assets');
  const manifest=JSON.parse(await read(resolve(assets,'manifest.json')));
  for(const name of ['icon.png','icon-256.png','icon.ico','icon-original.png']){
    const newName=name.replace('.', '-'+manifest.icons[name].sha256.slice(0,12)+'.');
    await rename(resolve(assets,name),resolve(assets,newName));
    manifest.icons[name].url='assets/'+newName;
  }
  await writeFile(resolve(assets,'manifest.json'),JSON.stringify(manifest));
  await mkdir(resolve(root,'src'));
  for (const file of ['tap.js','audio.js','book-motion.js','dialog-art.js','download.js','layout.js',
    'native-animation.js','native-save-template.json','native-save.js','renderer.js','style.css']) {
    await cp('src/'+file,resolve(root,'src',file));
  }
  for(const record of (await read('classic-src/SHA256SUMS')).trim().split('\n')) {
    const [sha,name] = record.split('  ');
    const data = await readFile(name);
    if (sha !== createHash('sha256').update(data).digest('hex')) throw Error('Changed Classic source '+name);
    await writeFile(resolve(root,'src',basename(name)),data);
  }
  const {main,storage} = patchClassicSaves(await read('classic-src/main.js'),await read('src/storage.js'));
  const current = await read('src/main.js');
  const shared = (start,end) => current.slice(current.indexOf(start),current.indexOf(end,current.indexOf(start)));
  const patched = main
    .replace('portraitToBoard,fitStage}', 'portraitToBoard,fitStage,backingScale}')
    .replace(/function resize\(\)\{[^]*?(?=function makeHit)/,()=>shared('function resize(){','function makeHit'))
    .replace(/function composite\(\)\{[^]*?(?=function frame)/,()=>shared('function composite(){','function frame'))
    .replace('45,216,113,180,confirmScramble','45,217,113,179,confirmScramble')
    .replace("import './style.css';","import './style.css';\nimport {boardButton} from './tap.js';")
    .replace(/^function makeHit.*$/m,()=>shared('function makeHit','function syncControls').trimEnd())
    .replace('const BASE=import.meta.env.BASE_URL;', "import {readJSON} from './download.js';")
    .replace(/^function rankPortrait\(\).*$/m,'')
    .replace(/^  \[dictionary,strings\]=.*$/m,()=>current.match(/^  \[dictionary,strings\]=.*$/m)[0]);
  if(patched.includes('BASE+') || !patched.includes('readJSON(')) throw Error('Classic downloads did not migrate');
  await writeFile(resolve(root,'src/main.js'),patched);
  await writeFile(resolve(root,'src/storage.js'),storage);
  await writeFile(resolve(root,'index.html'),(await read('index.html')).replace('assets/icon-256.png',manifest.icons['icon-256.png'].url).replace('Nederlands</title>','Nederlands (Classic)</title>'));
  const config = gameConfig(root,true);
  config.build.outDir = resolve('dist-classic');
  const looseName='manifest-'+createHash('sha256').update(JSON.stringify(manifest)).digest('hex').slice(0,12)+'.json';
  config.define={__BOOKWORM_CLASSIC_MANIFEST__:JSON.stringify(looseName)};
  await build({...config,configFile:false});
  const manifestName=config.build.outDir+'/assets/manifest.json';
  await rename(manifestName,resolve(config.build.outDir,'assets',looseName));
} finally {
  await rm(root,{recursive:true});
}
