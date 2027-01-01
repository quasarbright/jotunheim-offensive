# Puts the old names of an unmerged branch into the new ones: titan to giant, nape to neckSpot, aot to jotun, and the old address.
# Run it on a branch made before 2026-12-25 22:15 UTC, commit, then merge controls into it:
#   python3 tools/rename-old-words.py .
# Delete this once those branches are in. docs/reference.md keeps its words, because it describes the other game.
import subprocess,sys,re,os
R=sys.argv[1]; run=lambda *a: subprocess.run(['git','-C',R,*a],check=True,capture_output=True,text=True).stdout
for a,b in [('src/titan.js','src/giant.js'),('src/art/titan.js','src/art/giant.js'),('test/titans.test.js','test/giants.test.js')]:
    if os.path.exists(f'{R}/{a}'): run('mv',a,b)
def prose(s): return re.sub(r'\bnape\b','neck',re.sub(r'\bNape\b','Neck',s))
for f in run('ls-files').split('\n'):
    if not f or f.startswith('vendor/') or f in ('docs/reference.md','tools/rename-old-words.py','src/saves.js') or not re.search(r'\.(js|mjs|cjs|css|html|md|json)$',f): continue
    p=f'{R}/{f}'; s=o=open(p,encoding='utf8').read()
    s=s.replace("titan: 'giant', titans: 'giant', ","")
    s=s.replace('HookLowPass: ','')
    s=s.replace('TITAN','GIANT').replace('Titan','Giant').replace('titan','giant')
    s=s.replace('quasarbright.github.io/aot/','quasarbright.github.io/midgard-offensive/')
    s=re.sub(r"(['\"`])aot\.(?=['\"`a-z])",r'\1jotunheim.',s); s=s.replace('"name": "aot"','"name": "midgard-offensive"'); s=re.sub(r'\baot\b(?=[^/-]|$)','jotun',s)
    if f.endswith('.md'): s=prose(s)
    elif f.endswith(('js','mjs','cjs')):
        out=[]
        for l in s.split('\n'):
            m=re.search(r'(^|\s)//\s',l)
            c=''
            if m: l,c=l[:m.start()],prose(l[m.start():])
            l=re.sub(r"(\btest\()('(?:[^'\\]|\\.)*')",lambda k:k[1]+prose(k[2]),l)
            out.append(l+c)
        s='\n'.join(out)
    s=re.sub(r'nape','neckSpot',s); s=s.replace('Nape','NeckSpot')
    if s!=o: open(p,'w',encoding='utf8').write(s)
