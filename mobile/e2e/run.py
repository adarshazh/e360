import subprocess,time,json,re,sys,shutil,urllib.request,websocket
A='dev.exxplainer360.app'; out=[]
def adb(*a,t=60):
    try: return subprocess.run(['adb',*a],capture_output=True,text=True,timeout=t).stdout
    except subprocess.TimeoutExpired: return ''
def ok(n,v,x=''): out.append(('PASS ' if v else 'FAIL ')+n+(f' [{x}]' if x!='' else '')); print(out[-1],flush=True)
def ev(js,tries=25):
    last=None
    for _ in range(tries):
        try:
            pid=adb('shell','pidof',A).split()[0]; adb('forward','tcp:9333',f'localabstract:webview_devtools_remote_{pid}')
            tg=[t for t in json.load(urllib.request.urlopen('http://127.0.0.1:9333/json',timeout=5)) if t['type']=='page'][0]
            ws=websocket.create_connection(f"ws://127.0.0.1:9333/devtools/page/{tg['id']}",timeout=30,suppress_origin=True)
            ws.send(json.dumps({'id':1,'method':'Runtime.evaluate','params':{'expression':js,'awaitPromise':True,'returnByValue':True}}))
            while True:
                m=json.loads(ws.recv())
                if m.get('id')==1: break
            ws.close(); r=m['result']
            if 'exceptionDetails' in r: last='ERR '+r['exceptionDetails'].get('exception',{}).get('description','')[:150]; time.sleep(1.5); continue
            return r['result'].get('value')
        except Exception as e: last='ERR '+str(e)[:150]; time.sleep(1.5)
    return last
def until(js,want,s=60):
    t=time.time(); v=None
    while time.time()-t<s:
        v=ev(js,3)
        if v==want: return v
        time.sleep(2)
    return v
start=lambda:adb('shell','am','start','-n',A+'/.MainActivity')
home=lambda:adb('shell','input','keyevent','3')
def publish(n): shutil.copytree(f'/tmp/up{n}','site/app',dirs_exist_ok=True)
try:
    adb('shell','settings','put','global','hide_error_dialogs','1'); adb('root'); time.sleep(5); adb('wait-for-device')
    for p_ in ('com.google.android.gms','com.android.vending','com.google.android.googlequicksearchbox','com.google.android.apps.messaging','com.google.android.youtube'): adb('shell','pm','disable-user','--user','0',p_)
    for _ in range(40):
        l_=adb('shell','cat','/proc/loadavg').split()
        if l_ and float(l_[0])<1.5: break
        time.sleep(10)
    print('load',l_); out.append('load '+' '.join(l_[:3])); adb('shell','rm','-rf','/data/anr/*'); adb('logcat','-b','all','-c')
    publish(101); print(adb('install','-r',sys.argv[1],t=180)); start(); time.sleep(12)
    v=ev('BUILD'); ok('app starts',v==100,v); ok('sign-in is required',ev("!document.querySelector('#authGate').classList.contains('hidden')")==True)
    ev("$('#gateGuestBtn').click();1"); r=ev("(async()=>{const a=await openLesson('d2',0);const g=!$('#authGate').classList.contains('hidden');$('#gateGuestBtn').click();const b=await openLesson('d1',0);return [a,g,b]})()"); ok('guest: only the first chapter',r==[False,True,True],r)
    subprocess.run(['node','mobile/scripts/make-test-chapter.js','site']); home(); time.sleep(3); start(); v=until("L.some(l=>l.id==='d9')",True,60); ok('a newly pushed chapter appears with no app update',v==True and ev('BUILD')==100,v)
    v=until('UPD.queued',101,90); ok('new version downloaded in the background',v==101,v)
    ev("setUser({id:'u1',email:'a@b.c',user_metadata:{}});1"); (lambda r:ok('explain starts at the tapped sentence',isinstance(r,list) and 0<r[0]-r[1]<9,r))(ev("""(async()=>{await openLesson('d3',0);const it=buildTutorItems(STATE.lessonsCache.d3,0),s='The Governing Body is the ILO’s executive council.',w=spokenSpot(STATE.lessonsCache.d3,it,'p2',s);explainHere('p2',s);for(let i=0;i<60&&(audioEl.paused||audioEl.currentTime<=w.sec);i++)await new Promise(r=>setTimeout(r,250));const o=[audioEl.currentTime,w.sec];stopTutor();return o})()"""))
    ok('the new chapter opens',ev("openLesson('d9',0).then(()=>!!$('.blk')&&STATE.pages.length>5)")==True)
    r=ev("""(async()=>{await openLesson('d3',2);await new Promise(r=>setTimeout(r,800));const its=buildTutorItems(STATE.lessonsCache.d3,2),k=its.filter(x=>x.mode==='explain').pop().x,w=its.findIndex(x=>x.mode==='explain'&&x.x===k);explainHere(k);await new Promise(r=>setTimeout(r,5000));return [audioEl.currentTime,AU.ctx.c[w],audioEl.paused]})()"""); ok('explain this section starts at the section',isinstance(r,list) and 0<r[0]-r[1]<6 and not r[2],r)
    home(); time.sleep(12); start(); time.sleep(5); v=ev('BUILD'); ok('no update while the tutor is talking',v==100,v)
    ev("stopTutor();openLesson('d3',1).then(()=>1)"); time.sleep(1.5)
    until("!!document.querySelector('[data-dpick=\"5:0\"]')&&!document.querySelector('.leaving')",True,30)
    p=ev("""(()=>{const f=s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]};return [f('[data-dpick="5:0"]'),f('[data-dbin="5:0"]'),devicePixelRatio,innerHeight]})()""")
    adb('shell','uiautomator','dump','/sdcard/w.xml'); m=re.search(r'class="android.webkit.WebView"[^>]*bounds="\[(\d+),(\d+)\]',adb('shell','cat','/sdcard/w.xml')); sb=int(m[2]) if m else 66
    k=p[2]; q=[p[0][0]*k,p[0][1]*k+sb,p[1][0]*k,p[1][1]*k+sb]; adb('shell','input','swipe',*[str(int(z)) for z in q],'900'); time.sleep(1.5)
    n=ev("JSON.stringify(STATE.dndPlaced['d3:5']||{})"); ok('finger drag drops the card in the box',n=='{"0":0}',f'{n} bar {sb}')
    home(); time.sleep(14); start(); time.sleep(8); v=ev('BUILD'); ok('update installed by itself',v==101,v)
    publish(102); home(); time.sleep(3); start(); v=until('UPD.queued',102,90); ok('broken version offered',v==102,v)
    home(); time.sleep(12); start(); time.sleep(32); v=until('BUILD',101,60); ok('app recovers from a broken version',v==101,v)
    time.sleep(6); r=ev("JSON.stringify([readJSON('e360badbuilds',[]),UPD.queued])"); ok('broken version is not tried again',r=='[[102],0]',r)
    adb('shell','am','force-stop',A); start(); time.sleep(10); v=ev('BUILD'); ok('still fine after a restart',v==101,v)
except Exception as e: ok('run finished',False,repr(e)[:300])
crash=adb('logcat','-b','crash','-d',t=30)[-1800:]; ev_=[l for l in adb('logcat','-b','events,system,main','-d',t=30).split('\n') if re.search(r'am_(kill|proc_died|crash|anr|proc_start|low_memory)|lowmemorykiller|has died|Force finishing|Killing|ANR in|Fatal signal|START u0.*e360|onRenderProcessGone',l) and re.search('exxplainer|lowmem|low_mem|signal|webview',l)][-25:]
log=[l for l in adb('logcat','-d',t=30).split('\n') if re.search('apgo|Capacitor',l) and re.search(' [EW] |pdat|build',l)][-14:]
esc=lambda s:s.replace('%','%25').replace('\n','%0A')
print('::notice title=Emulator::'+esc('\n'.join(out)))
cpu=[l for l in adb('logcat','-b','system,main','-d',t=30).split('\n') if re.search(r'ANR in|Load: |% \d+/|% TOTAL',l)][:24]; ok('Android never reported the app as frozen',not any('ANR in dev.exx' in l for l in cpu)); tr=adb('shell','cat /data/anr/*',t=60); i_=tr.find('"main" prio'); print('::notice title=Main thread::'+esc(tr[i_:i_+3800] if i_>=0 else 'no freeze recorded'))
print('::notice title=Emulator2::'+esc('\n'.join(out))); print('::notice title=CPU::'+esc('\n'.join(l[33:200] for l in cpu) or 'none')); print('::notice title=Crash::'+esc(crash or 'none')); print('::notice title=Process::'+esc('\n'.join(l[:230] for l in ev_)))
if any(o.startswith('FAIL') for o in out): print('::warning title=Log::'+esc('\n'.join(l[-260:] for l in log)))
