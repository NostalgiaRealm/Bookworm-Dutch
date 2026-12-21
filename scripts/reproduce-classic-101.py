from pathlib import Path
import hashlib,sys,zipfile
archive=Path('release/Bookworm-Dutch-1.0.1-web.zip')
assert hashlib.sha256(archive.read_bytes()).hexdigest()=='f4f14009bafd41beac5542c5e46270b6d97b28c16e9c5adc8f371068b8646452'
dest=Path(sys.argv[1])
with zipfile.ZipFile(archive) as z:
 z.extractall(dest)
old=dest/'assets/index-c-cNHAbN.js'
js=old.read_bytes()
assert hashlib.sha256(js).hexdigest()=='461e02dca07ad471f12c4df16713f9cfa6dfd004e8cec64785388cbcb6337520'
# Fork the same-origin library once. Only the classic key is ever written.
a=b'Oe=`bookworm-nl-v1`'
b=b'let t=JSON.parse(e.getItem(Oe));'
assert js.count(a)==js.count(b)==1
js=js.replace(a,b'Oe=`bookworm-nl-classic-v1`').replace(b,b'''let data=e.getItem(Oe);
if(data===null){
  data=e.getItem("bookworm-nl-v1");
  if(data!==null)try{e.setItem(Oe,data)}catch{}
}
let t=JSON.parse(data);''')
name='index-classic-'+hashlib.sha256(js).hexdigest()[:12]+'.js'
old.with_name(name).write_bytes(js)
old.unlink()
index=dest/'index.html'
html=index.read_text()
assert html.count(old.name)==1
index.write_text(html.replace(old.name,name))
print('Classic script',name)
