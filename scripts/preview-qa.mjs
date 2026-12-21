import {serve} from './qa-host.mjs';
const host=await serve(null,process.argv[2]||'release/qa210/new');
console.log(host.url);
process.once('SIGTERM',()=>host.close());
process.once('SIGINT',()=>host.close());
