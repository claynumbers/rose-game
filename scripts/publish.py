"""One-time promotion of Rose Island on the existing Ubuntu/nginx host."""
import base64,hashlib,json,os,re,shutil,subprocess,sys,tempfile,time
from pathlib import Path
run=subprocess.run
def require(condition,message):
    if not condition:raise RuntimeError(message)
def replace(path,data):
    temp=path.with_suffix('.rose-new')
    temp.write_bytes(data)
    temp.chmod(0o644)
    temp.replace(path)

site=Path('/etc/nginx/sites-enabled/rose-game').resolve()
conf=Path('/etc/nginx/snippets/rose-site.conf')
host='138-197-108-128.sslip.io'
require('snippets/rose-site.conf' in site.read_text() and host in site.read_text(),'Unexpected nginx configuration')
old=conf.read_bytes()
require(b'rose-game' in old or b'rose-releases' in old,'Unknown web root')
require(not re.search(r'location[^{}]*?/preview',site.read_text()),'Separate preview location in site file, no changes made')
run(['nginx','-t'],check=True)
root=Path(__file__).resolve().parent
enc=root/'animations/rose-pairs.bin'
require(hashlib.sha256(enc.read_bytes()).hexdigest()=='3d5dd0eab9ce1e37e2c30906253ad485354781b6702a0132efc3b4033ba4f590','Encrypted content mismatch')
password=sys.stdin.buffer.readline()
if password.strip():
    payload=run(['openssl','enc','-d','-aes-256-cbc','-md','sha256','-pbkdf2','-iter','200000','-pass','stdin','-in',str(enc)],input=password,stdout=subprocess.PIPE,check=True).stdout
else:
    # Reuse only a verified copy from the active installation.
    current=re.search(rb'(?m)^root (/var/www/rose-releases/island-[a-zA-Z0-9_-]+);',old)
    require(current,'Existing installation not found. No changes made.')
    assets=Path(current[1].decode())/'assets'
    bundles=list(assets.glob('rose-*.js'))
    require(len(bundles)==1,'Expected one installed bundle')
    encoded=re.search(rb'''["']([A-Za-z0-9+/]{100000,}={0,2})["']''',bundles[0].read_bytes())
    require(encoded,'Installed motion pack missing')
    payload=base64.b64decode(encoded[1],validate=True)
require(hashlib.sha256(payload).hexdigest()=='c735b4e3f84340b17684ee7b50fba7a8621120ff576e760a93f69b713bd1f4a6','Motion verification failed')
require(len(json.loads(payload)['sets'])==10,'Incomplete motion pack')
release=Path('/var/www/rose-releases')
release.mkdir(mode=0o755,exist_ok=True)
live=Path(tempfile.mkdtemp(dir=release,prefix='island-'))
backup=Path(tempfile.mkdtemp(dir='/root',prefix='rose-rollback-'))
(backup/'rose-site.conf').write_bytes(old)
print('Saved original configuration in',backup)
try:
    for name in ['index.html','assets','characters','animations','data','env','models','basis']:
        src=root/name
        if src.is_dir():shutil.copytree(src,live/name,ignore=shutil.ignore_patterns('rose-pairs.bin'))
        elif src.is_file():shutil.copyfile(src,live/name)
    index=live/'index.html'
    bundles=[f for f in (live/'assets').glob('*.js') if b'ROSE_INSTALLED_MOTION_V1' in f.read_bytes()]
    require(len(bundles)==1,'Missing animation integration')
    js=bundles[0]
    code=js.read_bytes().replace(b'ROSE_INSTALLED_MOTION_V1',base64.b64encode(payload))
    fresh=js.with_name('rose-'+hashlib.sha256(code).hexdigest()[:16]+'.js')
    require(js.name in index.read_text(),'Missing module reference')
    fresh.write_bytes(code)
    index.write_text(index.read_text().replace(js.name,fresh.name))
    js.unlink()
    roster=json.loads((live/'characters/roster.json').read_text())['characters']
    require(len(roster)==11 and all((live/c['model'].lstrip('/')).is_file() for c in roster),'Incomplete roster')
    for p in [live,*live.rglob('*')]:p.chmod(0o755 if p.is_dir() else 0o644)
    new=('root '+str(live)+''';
index index.html;
auth_basic off;
location ^~ /.well-known/acme-challenge/ { auth_basic off; root /var/www/letsencrypt; }
location = /preview { return 302 /; }
location ^~ /preview/ { return 302 /; }
location /assets/ { add_header Cache-Control "public, max-age=31536000, immutable"; try_files $uri =404; }
location / { add_header Cache-Control "no-cache"; try_files $uri $uri/ =404; }
''').encode()
    replace(conf,new)
    run(['nginx','-t'],check=True)
    run(['systemctl','reload','nginx'],check=True)
    def fetch(path,follow=False):
        return run(['curl','-kfsS','--noproxy','*','--max-time','15','--resolve',host+':443:127.0.0.1',*(['-L'] if follow else []),'https://'+host+path],stdout=subprocess.PIPE,check=True).stdout
    time.sleep(1)
    require(fresh.name.encode() in fetch('/') and fresh.name.encode() in fetch('/preview/',True),'Public URL check failed')
    require(fetch('/assets/'+fresh.name)==code,'Installed bundle check failed')
    require(fetch('/characters/roster.json')==(live/'characters/roster.json').read_bytes(),'Roster check failed')
except BaseException:
    replace(conf,old)
    run(['nginx','-t'],check=True)
    run(['systemctl','reload','nginx'],check=True)
    print('Restored original site')
    raise
print('LIVE — 11 residents, 10 animation sets, public home page verified')
