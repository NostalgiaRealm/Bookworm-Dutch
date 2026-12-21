import {readFileSync} from 'node:fs';

// Retain the archived edition's game, selection, audio and renderer. Borrow the
// reviewed persistence handlers only, so neither edition needs a minified patch.
export function patchClassicSaves(main,storage){
  const current=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
  function between(source,start,end){
    const from=source.indexOf(start),to=source.indexOf(end,from+start.length);
    if(from<0 || to<0)throw Error('Missing Classic save boundary '+start);
    return source.slice(from,to);
  }
  function transplant(start,end,currentStart=start){
    main=main.replace(between(main,start,end),()=>between(current,currentStart,end));
  }

  if(!storage.includes("export const LIBRARY_KEY = 'bookworm-nl-v1';") || !main.includes('const library=loadLibrary(),'))
    throw Error('Unexpected Bookworm source. Refusing to share the two save keys.');
  storage=storage.replace("'bookworm-nl-v1'","'bookworm-nl-classic-v1'");
  main=main.replace('const library=loadLibrary(),',"const library=loadLibrary(undefined,undefined,'bookworm-nl-v1'),")
    .replace('import {serializeBackup,','import {validateSave,serializeBackup,');
  transplant('import {loadLibrary,','import {decorateDialog,','import {LIBRARY_KEY,');
  transplant('function persist()','function queueSounds(','function captureGame()');
  transplant('async function fullscreen(','function dialog(');
  transplant('function newProfile(','function download(');
  transplant('function previewImport(','function canSelect(');
  main=main.replaceAll('saveLibrary(library)','save()')
    .replace('if(modal.book)return;if(modal.title','if(modal.book||modal.locked)return;if(modal.title');
  if(main.includes('readClassicLibrary') || !main.includes('import {validateSave,') || !main.includes('if(modal.book||modal.locked)'))
    throw Error('Classic save patch incomplete');
  return {main,storage};
}
