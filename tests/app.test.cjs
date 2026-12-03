const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');const http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');let browser,server,url;
before(async()=>{server=http.createServer((req,res)=>{const file=req.url.split('?')[0]==='/version.json'?'version.json':'index.html';res.setHeader('Content-Type',file.endsWith('.json')?'application/json':'text/html');res.end(fs.readFileSync(path.join(root,file)));});await new Promise(r=>server.listen(0,'127.0.0.1',r));url='http://127.0.0.1:'+server.address().port;const executablePath=process.env.CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);browser=await chromium.launch({executablePath,args:['--no-sandbox']});});
after(async()=>{await browser?.close();await new Promise(r=>server.close(r));});
async function fixture(t,options={}){const context=await browser.newContext({...options,reducedMotion:'reduce'});await context.route(/^https:\/\//,r=>r.abort());const page=await context.newPage();page.setDefaultTimeout(6000);const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => document.body.classList.add('session-ready')));await page.goto(url,{waitUntil:'load'});await page.evaluate(()=>{window.copied=[];copyTextToClipboard=async value=>{copied.push(value);return true;};});t.after(async()=>{await context.close();assert.deepEqual(errors,[],'uncaught browser errors');});return page;}
const lang=async(p,l)=>{await p.evaluate(l=>setAppLanguage(l),l);await p.waitForTimeout(20);};
const open=async(p,name)=>{await p.evaluate(name=>window[name](),name);await p.waitForTimeout(20);};
const close=async p=>p.evaluate(()=>document.querySelectorAll('.var-modal-overlay,.usm-overlay').forEach(e=>e.remove()));
const copied=p=>p.evaluate(()=>window.copied.at(-1));
async function fillTicket(p,tpl){await p.locator(`[data-tpl="${tpl}"]`).click();for(const id of ['tkPhone'])await p.locator('#'+id).fill('48999998888');for(const [id,value]of Object.entries({tkRua:'Rua Exemplo, 10',tkBairro:'Centro',tkEndEvento:'Salão exemplo',tkDataHoraEvento:'20/12/2030 19:00',tkQtdEvento:'150'}))if(await p.locator('#'+id).count())await p.locator('#'+id).fill(value);}

test('inline JavaScript compiles and version is consistent',()=>{const html=fs.readFileSync(path.join(root,'index.html'),'utf8');let count=0;for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi))if(!/\bsrc\s*=/.test(m[1])){new vm.Script(m[2]);count++;}assert.equal(count,3);assert.ok(html.includes("APP_VERSION = '3.4.1'"));assert.ok(html.includes('sidebar-brand-badge">v3.4.1'));});

test('required fields block copy, focus the missing input and retain user text',async t=>{const p=await fixture(t);await lang(p,'en');await open(p,'openTicketFormModal');await p.locator('#tkProblemaSemAcesso').fill('Manual: Cliente relata problemas de conexão.');await p.locator('#btnCopyTicket').click();assert.equal(await p.evaluate(()=>copied.length),0);assert.equal(await p.locator('#tkPhone').getAttribute('aria-invalid'),'true');assert.equal(await p.evaluate(()=>document.activeElement.id),'tkPhone');await p.locator('#tkPhone').fill('48999998888');await p.locator('#btnCopyTicket').click();assert.ok((await copied(p)).includes('Manual: Cliente relata problemas de conexão.'));await open(p,'openTestFormModal');await p.locator('#btnCopyTestOutput').click();assert.equal(await p.evaluate(()=>copied.length),1);await p.locator('#tstContato').fill('protocolo ABC123');await p.locator('#tstResumo').fill('Teste concluído manualmente');await p.locator('#btnCopyTestOutput').click();assert.ok((await copied(p)).includes('Teste concluído manualmente'));});

test('six ticket templates: UI language does not change Portuguese document output',async t=>{const p=await fixture(t);for(const tpl of ['sem_acesso','lentidao','mudanca_endereco','passagem_cabo','evento','geral']){const texts=[];for(const language of ['pt-BR','en']){await lang(p,language);await open(p,'openTicketFormModal');await fillTicket(p,tpl);await p.locator('#btnCopyTicket').click();texts.push(await copied(p));}assert.equal(texts[0],texts[1],tpl);assert.ok(!texts[0].includes('DOC_'));}});

test('English documents translate generated labels and suggestions, preserve manual multiline content and preference',async t=>{const p=await fixture(t);await lang(p,'pt-BR');await open(p,'openTicketFormModal');await fillTicket(p,'sem_acesso');await p.locator('[data-document-language]').selectOption('en');await p.locator('#tkProblemaSemAcesso').fill('Sim\n- Telefone: texto manual\nÚltima sincronização: anotação');await p.locator('#btnCopyTicket').click();const doc=await copied(p);assert.ok(doc.startsWith('NO CONNECTION'));assert.ok(doc.includes('- Phone:'));assert.ok(doc.includes('Sim\n- Telefone: texto manual\nÚltima sincronização: anotação'));assert.equal(await p.evaluate(()=>getAppLanguage()),'pt-BR');await p.reload({waitUntil:'load'});assert.equal(await p.evaluate(()=>getDocumentLanguage()),'en');await open(p,'openTicketFormModal');assert.equal(await p.locator('[data-document-language]').inputValue(),'en');});

test('technical test and side panel generate English documents without changing persisted canonical values',async t=>{const p=await fixture(t);await p.evaluate(()=>setDocumentLanguage('en'));await open(p,'openTestFormModal');await p.locator('#tstContato').fill('ABC123');await p.locator('#tstResumo').fill('Sim');await p.locator('#btnCopyTestOutput').click();const doc=await copied(p);assert.ok(doc.includes('- Restarted: Yes'));assert.ok(doc.includes('- Summary: Sim'));assert.equal(await p.evaluate(()=>testModalState.reiniciado),'Sim');await open(p,'openTicketFormModal');await p.locator('#btnToggleSideTest').click();await p.locator('#sideTstContato').fill('ABC123');await p.locator('#sideTstResumo').fill('Manual');await p.locator('#sideTstPingMedia').fill('6ms');await p.locator('#sideTstPingPerda').fill('0%');await p.locator('#btnCopySideTest').click();assert.ok((await copied(p)).includes('- Ping: average 6 loss 0%'));assert.ok(!(await copied(p)).includes('%%'));});

test('connected user/master, offline, dynamic labels, 40 language switches and personal content',async t=>{const p=await fixture(t);await p.evaluate(()=>{currentUser={uid:'fixture',email:'leogabfx@gmail.com',displayName:'Sim',emailVerified:true,providerData:[{providerId:'google.com'}]};currentUserProfile={role:'admin',displayName:'Sim'};localStorage.setItem(LAST_SYNC_TIME_KEY,'2026-11-11T14:40:36Z');updateAuthUI();toggleModoAtendimento(true);openUserAccountModal();});const originalCards=await p.locator('.item-text').allTextContents();for(let i=0;i<40;i++)await lang(p,i%2?'pt-BR':'en');await lang(p,'en');const text=await p.locator('.var-modal-overlay').innerText();assert.ok(text.includes('Master Owner'));assert.ok(text.includes('Last synchronization:'));assert.equal(await p.locator('#sidebarUserAvatarBtn .sidebar-user-name').innerText(),'Sim');assert.equal(await p.locator('#sbAtendimentoBtn .sidebar-item-label').innerText(),'Service Mode Active');assert.deepEqual(await p.locator('.item-text').allTextContents(),originalCards);await close(p);await p.evaluate(()=>{currentUser=null;currentUserProfile=null;updateAuthUI();openUserAccountModal();});await p.waitForTimeout(20);assert.ok((await p.locator('.var-modal-overlay').innerText()).includes('Offline'));});

test('comparison detects changed/moved/added/removed cards, including equal counts',async t=>{const p=await fixture(t);const result=await p.evaluate(()=>{const ws=data=>({id:'ws',name:'Support',data});const tab=(items)=>({name:'Tab',groups:[{title:'Group',items}]});const before={workspaces:[ws({tab:tab([{id:'a',text:'old'},{id:'b',text:'gone'},{id:'c',text:'same'}])})]};const after={workspaces:[ws({tab:tab([{id:'c',text:'same'},{id:'a',text:'new'},{id:'d',text:'added'}])})]};return buildSyncComparison(before,after);});assert.ok(result.entries.some(e=>e.key==='card:a'&&e.change==='changed'));assert.ok(result.entries.some(e=>e.key==='card:b'&&e.change==='removed'));assert.ok(result.entries.some(e=>e.key==='card:d'&&e.change==='added'));assert.ok(result.entries.some(e=>e.key==='card:c'&&e.change==='moved'));});

test('comparison is safe HTML, cancel writes nothing, stale confirmation is rejected',async t=>{const p=await fixture(t);await p.evaluate(()=>{window.confirmations=0;const before=buildSyncPayload();const after=JSON.parse(JSON.stringify(before));after.scratchpad='<img src=x onerror="window.xss=true">';showSyncComparison(before,after,()=>{confirmations++;});});const initial=await p.evaluate(()=>localStorage.getItem(RECOVERY_POINTS_KEY));assert.equal(await p.locator('#syncComparisonModal img').count(),0);await p.locator('[data-sync-cancel]').click();assert.equal(await p.evaluate(()=>confirmations),0);assert.equal(await p.evaluate(()=>localStorage.getItem(RECOVERY_POINTS_KEY)),initial);await p.evaluate(()=>{const before=buildSyncPayload();showSyncComparison(before,{...before,scratchpad:'new'},()=>confirmations++);localStorage.setItem(SCRATCHPAD_KEY,'edit while reviewing');});await p.locator('[data-sync-select-visible]').click();await p.locator('[data-sync-apply]').click();assert.equal(await p.evaluate(()=>confirmations),0);await close(p);await p.evaluate(()=>{const before=buildSyncPayload();showSyncComparison(before,{...before,scratchpad:'new'},()=>confirmations++);});await p.waitForTimeout(50);await p.locator('[data-sync-select-visible]').click();await p.locator('[data-sync-apply]').click();assert.equal(await p.evaluate(()=>confirmations),1);});

test('cloud graph validation rejects unsafe secondary workspaces without writes; replacement creates recovery point',async t=>{const p=await fixture(t);const result=await p.evaluate(()=>{const before=buildSyncPayload();const malformed=JSON.parse(JSON.stringify(before));malformed.workspaces.push({id:'bad',name:'Bad',data:{broken:{name:'Bad',groups:'invalid'}}});let error=false;try{applyCloudDataToLocal(malformed);}catch{error=true;}const untouched=syncFingerprint(buildSyncPayload())===syncFingerprint(before);const good=JSON.parse(JSON.stringify(before));good.scratchpad='new cloud note';applyCloudDataToLocal(good);return {error,untouched,points:getRecoveryPoints().length,scratch:localStorage.getItem(SCRATCHPAD_KEY)};});assert.deepEqual(result,{error:true,untouched:true,points:1,scratch:'new cloud note'});});

test('backup retains workspaces, variable behavior, trash, preferences and distrusts imported userscripts',async t=>{const p=await fixture(t);const result=await p.evaluate(()=>{const input={...buildSyncPayload(),type:'CENTRAL_DE_SCRIPTS_FULL_BACKUP',documentLanguage:'en',customDefaults:{nome:{val:'Sim',mode:'popup'}},trash:[{id:'trash-id',text:'Sim'}],userscripts:[{id:'test-us',name:'Sample',source:'// example',enabled:true,trusted:true}]};const validation=validateImportPayload(input);if(!validation.valid)throw new Error(validation.reason);const clean=sanitizeFullBackup(validation.sanitizedData);saveRecoveryPoint();withLocalStorageRollback(()=>restoreFullBackup(clean));return {workspaces:clean.workspaces.length,variables:getCustomDefaults(),trash:getTrashItems(),language:getDocumentLanguage(),userscripts:getUserscripts()};});assert.ok(result.workspaces>0);assert.equal(result.variables.nome.mode,'popup');assert.equal(result.variables.nome.val,'Sim');assert.equal(result.trash[0].text,'Sim');assert.equal(result.language,'en');assert.equal(result.userscripts[0].enabled,false);assert.equal(result.userscripts[0].trusted,false);});

test('write failure rolls back full application state; unsafe colors and reserved keys rejected',async t=>{const p=await fixture(t);const result=await p.evaluate(()=>{const before=buildSyncPayload();const good=JSON.parse(JSON.stringify(before));good.clients=[{name:'New',contact:'123',status:'pending',recurrence:'none'}];const native=Storage.prototype.setItem;let failed=false,threw=false;Storage.prototype.setItem=function(key,val){if(!failed&&key===CLIENTS_KEY){failed=true;throw new DOMException('full','QuotaExceededError');}return native.call(this,key,val);};try{applyCloudDataToLocal(good);}catch{threw=true;}finally{Storage.prototype.setItem=native;}const restored=syncFingerprint(buildSyncPayload())===syncFingerprint(before);const malicious=JSON.parse(JSON.stringify(before));malicious.customKeywords=[{word:'test',color:'red" onmouseover="alert(1)'}];const badColor=validateImportPayload({...malicious,type:'CENTRAL_DE_SCRIPTS_FULL_BACKUP'}).valid;const reserved=validateImportPayload(JSON.parse('{"__proto__":{"polluted":true}}')).valid;return {threw,restored,badColor,reserved};});assert.deepEqual(result,{threw:true,restored:true,badColor:false,reserved:false});});

test('loaded page works without network and language controls remain responsive at mobile width',async t=>{const p=await fixture(t);await p.context().setOffline(true);await p.setViewportSize({width:390,height:850});await lang(p,'en');await open(p,'openTicketFormModal');assert.equal(await p.locator('#tkTitleSemAcesso').inputValue(),'No Connection');assert.ok(await p.locator('[data-document-language]').isVisible());await close(p);const flag=await p.locator('#languageSelector').boundingBox();assert.ok(flag.x+flag.width<=390);});

test('all five sync states translate through fixed IDs and preserve timestamps',async t=>{const p=await fixture(t);await p.evaluate(()=>{currentUser={uid:'fixture',email:'agent@example.test',emailVerified:true,providerData:[{providerId:'google.com'}]};currentUserProfile={role:'user',displayName:'Sim'};localStorage.setItem(LAST_SYNC_TIME_KEY,'2026-11-11T14:40:36Z');updateAuthUI();openUserAccountModal();});for(const state of ['pending','error','syncing','synced','offline']){await lang(p,'en');await p.evaluate(state=>updateSyncStatusUI(state),state);await p.waitForTimeout(20);const en=await p.locator('#cloudSyncStatusNotice').innerText();assert.ok(!/Nuvem|Sincronizando|salvos|sincronização|pendente/.test(en),state);assert.ok(en.includes('Last synchronization:'));await lang(p,'pt-BR');assert.ok((await p.locator('#cloudSyncStatusNotice').innerText()).includes('Última sincronização:'));}});

test('divergent scripts stay on their respective devices while copy counts sync silently', async t => {
    const p = await fixture(t);
    const result = await p.evaluate(async () => {
        const card = payload => Object.values(payload.workspaces[0].data)[0].groups[0].items[0];
        currentUser = {uid:'fixture', email:'agent@example.test'};
        let remote = buildSyncPayload();
        const localText = card(remote).text;
        card(remote).text = 'remote edit';
        card(remote).copies = 100;
        Object.values(remote.scripts)[0].groups[0].items[0].copies = 100;
        remote.deviceId = 'other-device';
        let writes = 0;
        const ref = {collection() {return this}, doc() {return this}};
        firebaseDb = {
            collection: () => ref,
            runTransaction: async run => run({
                get: async () => ({exists:true, data:() => remote}),
                set: (_, data) => {remote = structuredClone(data); writes++;}
            })
        };
        await syncFromCloud();
        const button = document.querySelector('.item-card[data-card-id="' + card(remote).id + '"] .copy-btn');
        const domCount = Number(button.closest('.item-card').dataset.copyCount);
        await copyCardText(button);
        await syncToCloud();
        return {
            domCount, writes, paused:cloudContentPaused,
            keptLocal:card(buildSyncPayload()).text === localText,
            remoteText:card(remote).text, remoteCount:card(remote).copies
        };
    });
    assert.deepEqual(result, {domCount:100, writes:1, paused:true, keptLocal:true, remoteText:'remote edit', remoteCount:101});
    assert.equal(await p.locator('#syncComparisonModal,#conflictModal').count(), 0);
});

test('failed upload retains edits made during the transaction; stale reviewed download is rejected',async t=>{const p=await fixture(t);const result=await p.evaluate(async()=>{currentUser={uid:'fixture',email:'agent@example.test'};let release;const waiting=new Promise(resolve=>release=resolve);const remote={...buildSyncPayload(),deviceId:'remote'};const ref={collection(){return this},doc(){return this},async get(){return {exists:true,data:()=>({...remote,scratchpad:'changed after preview'})}}};firebaseDb={collection:()=>ref,runTransaction:async()=>{await waiting;throw new Error('simulated network failure')}};pendingSyncPayload=buildSyncPayload();const sending=processSyncQueue();localStorage.setItem(SCRATCHPAD_KEY,'latest local edit');markLocalChange();release();await sending;const queued=pendingSyncPayload.scratchpad;let stale=false;try{await acceptReviewedCloudData(remote);}catch{stale=true;}clearTimeout(syncRetryTimer);return {queued,stale,local:localStorage.getItem(SCRATCHPAD_KEY)};});assert.deepEqual(result,{queued:'latest local edit',stale:true,local:'latest local edit'});});

test('acknowledged remote data can be updated without repeated false conflicts',async t=>{const p=await fixture(t);const result=await p.evaluate(async()=>{currentUser={uid:'fixture',email:'agent@example.test'};let remote=buildSyncPayload();let writes=0;const ref={collection(){return this},doc(){return this},async get(){return {exists:true,data:()=>remote}}};firebaseDb={collection:()=>ref,runTransaction:async run=>run({get:async()=>({exists:true,data:()=>remote}),set:(_ref,data)=>{remote=JSON.parse(JSON.stringify(data));writes++;}})};await syncFromCloud();localStorage.setItem(SCRATCHPAD_KEY,'first edit');markLocalChange();await syncToCloud();localStorage.setItem(SCRATCHPAD_KEY,'second edit');markLocalChange();await syncToCloud();return {writes,pending:!!cloudContentPaused,remote:remote.scratchpad};});assert.deepEqual(result,{writes:2,pending:false,remote:'second edit'});});

test('verified Google session required for admin/developer affordances',async t=>{const p=await fixture(t);const roles=await p.evaluate(()=>{currentUserProfile={role:'admin'};currentUser={email:'leogabfx@gmail.com',emailVerified:false,providerData:[{providerId:'google.com'}]};const unverified=isCurrentUserAdmin()||isDeveloperUnlocked();currentUser.emailVerified=true;currentUser.providerData=[{providerId:'password'}];const nonGoogle=isCurrentUserAdmin()||isDeveloperUnlocked();currentUser.providerData=[{providerId:'google.com'}];const verified=isCurrentUserAdmin()&&isDeveloperUnlocked();return {unverified,nonGoogle,verified};});assert.deepEqual(roles,{unverified:false,nonGoogle:false,verified:true});});

test('reminder recurrence and snooze preserve local time in Sao Paulo',async t=>{const p=await fixture(t,{timezoneId:'America/Sao_Paulo'});await p.evaluate(()=>{setClientsData([{name:'Sim',contact:'123',alarm:'2030-12-01T14:30',recurrence:'weekly',status:'pending'}]);dismissAlarm(0);});assert.equal(await p.evaluate(()=>getClientsData()[0].alarm),'2030-12-08T14:30');await lang(p,'en');await p.evaluate(()=>{switchTab('tab_clients_alarm');showAlarmPopup('Sim','123',0);});await p.waitForTimeout(20);assert.ok((await p.locator('#activeAlarmPopup').innerText()).includes('REMINDER TRIGGERED'));const result=await p.evaluate(()=>{const expected=toDateTimeLocal(new Date(Date.now()+5*60000));snoozeAlarm(5);return {expected,actual:getClientsData()[0].alarm};});assert.equal(result.actual,result.expected);assert.equal(await p.locator('#activeAlarmPopup').count(),0);assert.equal(await p.evaluate(()=>getClientsData()[0].name),'Sim');});

test('equipment quote calculations and English search stay compatible',async t=>{const p=await fixture(t);const documents=[];for(const language of ['pt-BR','en']){await lang(p,language);await open(p,'openEquipBudgetModal');await p.locator('button[id*="ClearEquip"]').click();const rows=p.locator('.equip-item-row');await rows.nth(0).locator('input[type="checkbox"]').check();await rows.nth(0).locator('input[type="number"]').fill('3');await rows.nth(0).locator('input[type="number"]').dispatchEvent('input');await rows.nth(1).locator('input[type="checkbox"]').check();await p.locator('#equipGlobalPayment').selectOption('ambos');await p.locator('#equipEstimativaCheck').check();await p.locator('#btnCopyEquipBudget').click();documents.push(await copied(p));}assert.equal(documents[0],documents[1]);await open(p,'openEquipBudgetModal');await p.locator('#equipSearchInput').fill('Power Supply');assert.ok(await p.locator('.equip-item-row').count()>0);});

test('recovery UI previews and restores a snapshot with a safety point for the replaced state',async t=>{const p=await fixture(t);await p.evaluate(()=>{localStorage.setItem(SCRATCHPAD_KEY,'before');saveRecoveryPoint();localStorage.setItem(SCRATCHPAD_KEY,'after');openRecoveryPoints();});await p.locator('[data-recovery-id]').first().click();assert.equal(await p.evaluate(()=>localStorage.getItem(SCRATCHPAD_KEY)),'after');const loaded=p.waitForEvent('load');await p.locator('[data-sync-select-visible]').click();await p.locator('[data-sync-apply]').click();await loaded;assert.equal(await p.evaluate(()=>localStorage.getItem(SCRATCHPAD_KEY)),'before');assert.equal(await p.evaluate(()=>getRecoveryPoints().length),2);});

test('accepted backup data is not silently truncated: 60 Userscripts, long variables and notes',async t=>{const p=await fixture(t);const result=await p.evaluate(()=>{const input={...buildSyncPayload(),type:'CENTRAL_DE_SCRIPTS_FULL_BACKUP',scratchpad:'nota '.repeat(6000),customDefaults:{template:{val:'x'.repeat(2000),mode:'popup'}},userscripts:Array.from({length:60},(_,i)=>({id:'script-'+i,name:'Sample '+i,source:'// example',enabled:true,trusted:true}))};const checked=validateImportPayload(input);if(!checked.valid)throw new Error(checked.reason);const clean=sanitizeFullBackup(checked.sanitizedData);return {count:clean.userscripts.length,variable:clean.customDefaults.template.val.length,notes:clean.scratchpad.length};});assert.deepEqual(result,{count:60,variable:2000,notes:30000});});

test('Userscript execution requires an explicitly trusted stored source, including after source edits',async t=>{const p=await fixture(t);const result=await p.evaluate(url=>{const source='// ==UserScript==\n// @name Test\n// @match '+url+'/*\n// ==/UserScript==\nwindow.testScriptRuns=(window.testScriptRuns||0)+1;';const first=runUserscript(source).ok;setUserscripts([{id:'fixture-script',name:'Test',source,enabled:true,trusted:true}]);const approved=runUserscript(source).ok;const edited=runUserscript(source+'\n// changed').ok;return {first,approved,edited,runs:window.testScriptRuns};},url);assert.deepEqual(result,{first:false,approved:true,edited:false,runs:1});});

test('duplicated workspaces with repeated card IDs do not hide removed or changed cards',async t=>{const p=await fixture(t);const result=await p.evaluate(()=>{const data=text=>({tab:{name:'Tab',groups:[{title:'Group',items:[{id:'same-card-id',text}]}]}});const before={workspaces:[{id:'one',name:'One',data:data('first')},{id:'two',name:'Two',data:data('second')}]};const after={workspaces:[{id:'one',name:'One',data:data('changed')}]};return buildSyncComparison(before,after).entries.filter(e=>e.kind==='card');});assert.equal(result.length,2);assert.ok(result.some(e=>e.change==='changed'&&e.before.text==='first'&&e.after.text==='changed'));assert.ok(result.some(e=>e.change==='removed'&&e.before.text==='second'));});

test('friendly review shows tab, column and icons, with no JSON or internal IDs',async t=>{const p=await fixture(t);await lang(p,'en');await p.evaluate(()=>{const before={workspaces:[{id:'ws',name:'Main Support',data:{tab:{name:'Webchat',groups:[{title:'Greetings',items:[{id:'internal-card-id',text:'Hello! How can I help?',favorite:false,copies:276,tags:['support'],alarm:'2030-12-01T14:30'}]}]}}}],clients:[{name:'Maria',contact:'48999998888',alarm:'2030-12-01T14:30',recurrence:'weekly',status:'pending'}],settings:{theme:'light',activeTabId:'tab',activeWorkspaceId:'ws'}};const after=JSON.parse(JSON.stringify(before));after.workspaces[0].data.tab.groups[0].items[0].favorite=true;after.clients[0].recurrence='daily';after.settings.theme='dark';showSyncComparison(before,after,selected=>window.selectedResult=selected);});const modal=p.locator('#syncComparisonModal');const text=await modal.innerText();for(const value of ['Main Support','Webchat','Greetings','Hello! How can I help?','⭐','🔔','Maria','48999998888','Weekly','Daily'])assert.ok(text.includes(value),value);assert.ok(!text.includes('"text"'));assert.ok(!text.includes('"favorite"'));assert.ok(!text.includes('internal-card-id'));assert.equal(await modal.locator('pre').count(),0);assert.equal(await modal.locator('[data-sync-choice]:checked').count(),1);});

test('selecting one changed card preserves unchecked edits, removals and preferences',async t=>{const p=await fixture(t);await p.evaluate(()=>{const tab=items=>({name:'Webchat',groups:[{title:'Group',items}]});const before={workspaces:[{id:'ws',name:'Support',data:{tab:tab([{id:'one',text:'Old first'},{id:'two',text:'Keep second'},{id:'gone',text:'Do not delete me'}])}}],settings:{theme:'light',activeWorkspaceId:'ws',activeTabId:'tab'}};const after=JSON.parse(JSON.stringify(before));after.workspaces[0].data.tab.groups[0].items=[{id:'one',text:'New first'},{id:'two',text:'New second'}];after.settings.theme='dark';showSyncComparison(before,after,selected=>window.selectedResult=selected);});await p.locator('[data-sync-clear]').click();const first=p.locator('[data-sync-entry]').filter({hasText:'New first'});await first.locator('[data-sync-choice]').check();await p.locator('[data-sync-apply]').click();const result=await p.evaluate(()=>selectedResult);assert.equal(result.settings.theme,'light');assert.deepEqual(result.workspaces[0].data.tab.groups[0].items,[{id:'one',text:'New first'},{id:'two',text:'Keep second'},{id:'gone',text:'Do not delete me'}]);});

test('new card brings required structure only, and unchecked cards from a removed workspace survive',async t=>{const p=await fixture(t);const result=await p.evaluate(()=>{const ws=(id,items)=>({id,name:id,data:{tab:{name:'Tab',groups:[{title:'Group',items}]}}});const before={workspaces:[ws('old',[{id:'one',text:'Move me'},{id:'stay',text:'Keep me'}])]};const after={workspaces:[ws('new',[{id:'one',text:'Move me'},{id:'added',text:'New card'}])]};const diff=buildSyncComparison(before,after);const moved=mergeSelectedSyncChanges(before,after,['card:one'],diff);return {moved,none:mergeSelectedSyncChanges(before,after,[],diff),all:mergeSelectedSyncChanges(before,after,diff.entries.map(e=>e.key),diff)};});assert.equal(result.moved.workspaces.find(ws=>ws.id==='old').data.tab.groups[0].items[0].id,'stay');assert.deepEqual(result.moved.workspaces.find(ws=>ws.id==='new').data.tab.groups[0].items,[{id:'one',text:'Move me'}]);assert.equal(result.none.workspaces[0].id,'old');assert.deepEqual(result.all.workspaces.map(ws=>ws.id),['new']);});

test('partial legacy-string removal does not remove identical unchecked cards elsewhere',async t=>{const p=await fixture(t);const result=await p.evaluate(()=>{const ws=(id,items)=>({id,name:id,data:{tab:{name:'Tab',groups:[{title:'Group',items}]}}});const before={workspaces:[ws('a',['same','same']),ws('b',['same'])]};const after={workspaces:[ws('a',['same']),ws('b',['same'])]};const diff=buildSyncComparison(before,after);const removal=diff.entries.find(e=>e.kind==='card'&&e.change==='removed');return mergeSelectedSyncChanges(before,after,[removal.key],diff);});assert.deepEqual(result.workspaces[0].data.tab.groups[0].items,['same']);assert.deepEqual(result.workspaces[1].data.tab.groups[0].items,['same']);});

test('settings and client reminder selections are independent and readable',async t=>{const p=await fixture(t);await p.evaluate(()=>{const base=buildSyncPayload();base.clients=[{id:'client-a',name:'Ana',contact:'111',alarm:'2030-12-01T14:30',recurrence:'weekly',status:'pending'},{id:'client-b',name:'Bruno',contact:'222',recurrence:'none',status:'pending'}];const after=JSON.parse(JSON.stringify(base));after.clients[0].recurrence='daily';after.clients[1].contact='333';after.settings.theme=base.settings.theme==='light'?'dark':'light';showSyncComparison(base,after,selected=>window.selectedResult=selected);window.originalReviewTheme=base.settings.theme;});await p.locator('[data-sync-clear]').click();await p.locator('[data-sync-entry]').filter({hasText:'Ana'}).locator('[data-sync-choice]').check();await p.locator('[data-sync-apply]').click();const result=await p.evaluate(()=>({result:selectedResult,theme:originalReviewTheme}));assert.equal(result.result.clients[0].recurrence,'daily');assert.equal(result.result.clients[1].contact,'222');assert.equal(result.result.settings.theme,result.theme);});

test('search/select-visible/clear/keep-current work without applying hidden choices',async t=>{const p=await fixture(t);await p.evaluate(()=>{const before=buildSyncPayload();const after=JSON.parse(JSON.stringify(before));after.scratchpad='New note';after.settings.scale=1.2;showSyncComparison(before,after,selected=>window.selectedResult=selected);window.originalReview=before;});assert.equal(await p.locator('[data-sync-apply]').isDisabled(),true);await p.locator('[data-sync-search]').fill('Rascunho');await p.locator('[data-sync-select-visible]').click();assert.equal(await p.locator('[data-sync-choice]:checked').count(),1);await p.locator('[data-sync-clear]').click();await p.locator('[data-sync-keep-current]').click();assert.equal(await p.evaluate(()=>syncFingerprint(selectedResult)===syncFingerprint(originalReview)),true);});

test('incoming cloud acceptance applies the selection, not the whole remote snapshot',async t=>{const p=await fixture(t);await p.evaluate(()=>{window.originalReview=buildSyncPayload();const remote=JSON.parse(JSON.stringify(originalReview));const item=remote.workspaces[0].data[Object.keys(remote.workspaces[0].data)[0]].groups[0].items[0];item.text='Chosen cloud card';remote.scratchpad='Unchecked remote note';currentUser={uid:'fixture',email:'agent@example.test'};const ref={collection(){return this},doc(){return this},get:async()=>({exists:true,data:()=>remote})};firebaseDb={collection:()=>ref};showSyncComparison(originalReview,remote,selected=>acceptReviewedCloudData(remote,false,selected),{cloudReview:true});});await p.locator('[data-sync-apply]').click();assert.equal(await p.evaluate(()=>getAppData()[Object.keys(getAppData())[0]].groups[0].items[0].text),'Chosen cloud card');assert.equal(await p.evaluate(()=>localStorage.getItem(SCRATCHPAD_KEY)||''),await p.evaluate(()=>originalReview.scratchpad));assert.equal(await p.evaluate(()=>getRecoveryPoints().length),1);});

test('manual upload uses explicit confirmation and rejects a concurrent remote edit', async t => {
    const p = await fixture(t);
    await p.evaluate(() => {
        currentUser = {uid:'fixture', email:'agent@example.test'};
        localStorage.setItem(SCRATCHPAD_KEY,'Local note');
        window.fakeRemote = {...buildSyncPayload(), scratchpad:'Cloud note'};
        window.cloudWrites = 0;
        const ref = {collection() {return this}, doc() {return this}, get:async () => ({exists:true, data:() => fakeRemote})};
        firebaseDb = {collection:() => ref, runTransaction:async run => run({
            get:async () => ({exists:true, data:() => fakeRemote}),
            set:(_, data) => {fakeRemote = structuredClone(data); cloudWrites++;}
        })};
        openCloudUploadPreviewModal();
    });
    assert.equal(await p.evaluate(() => cloudWrites), 0);
    await p.locator('#btnConfirmUploadAction').click();
    await p.waitForFunction(() => cloudWrites === 1);
    assert.equal(await p.locator('#syncComparisonModal').count(), 0);
    assert.equal(await p.evaluate(() => fakeRemote.scratchpad), 'Local note');
    assert.equal(await p.evaluate(async () => {
        const expected = syncFingerprint(fakeRemote);
        fakeRemote.scratchpad = 'Concurrent change';
        try {await commitReviewedUpload(expected, buildSyncPayload());}
        catch {return cloudWrites === 1 && fakeRemote.scratchpad === 'Concurrent change';}
        return false;
    }), true);
});

test('review is side by side on desktop and stacked on mobile; language changes keep selections',async t=>{const p=await fixture(t);await p.setViewportSize({width:1280,height:900});await p.evaluate(()=>{const before=buildSyncPayload();before.clients=[{name:'Ana',contact:'123',recurrence:'weekly',status:'pending'}];const after=JSON.parse(JSON.stringify(before));after.clients[0].recurrence='daily';after.settings.theme='light';showSyncComparison(before,after,()=>{});});await p.locator('[data-sync-entry]').filter({hasText:'Ana'}).locator('[data-sync-choice]').check();const columns=p.locator('.sync-preview-columns').first();let boxes=await columns.locator(':scope > section').evaluateAll(es=>es.map(e=>({x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y,width:e.getBoundingClientRect().width})));assert.ok(boxes[1].x>=boxes[0].x+boxes[0].width-1);assert.ok(Math.abs(boxes[0].y-boxes[1].y)<2);assert.notEqual(await p.locator('.sync-change-card').first().evaluate(e=>getComputedStyle(e).borderTopStyle),'none');await lang(p,'en');const text=await p.locator('#syncComparisonModal').innerText();assert.ok(text.includes('Weekly'));assert.ok(text.includes('Daily'));assert.ok(!text.includes('Semanalmente'));assert.equal(await p.locator('[data-sync-choice]:checked').count(),1);await lang(p,'pt-BR');assert.ok((await p.locator('#syncComparisonModal').innerText()).includes('Semanalmente'));assert.equal(await p.locator('[data-sync-choice]:checked').count(),1);await p.setViewportSize({width:390,height:850});boxes=await columns.locator(':scope > section').evaluateAll(es=>es.map(e=>({x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y,width:e.getBoundingClientRect().width})));assert.ok(Math.abs(boxes[1].x-boxes[0].x)<2);assert.ok(boxes[1].y>boxes[0].y);assert.ok(await p.locator('[data-sync-apply]').isVisible());});

test('recovery applies only checked changes and leaves other saved data untouched',async t=>{const p=await fixture(t);await p.evaluate(()=>{localStorage.setItem(SCRATCHPAD_KEY,'Recovered note');saveRecoveryPoint();localStorage.setItem(SCRATCHPAD_KEY,'Current note');changeTheme('light',true);openRecoveryPoints();});await p.locator('[data-recovery-id]').first().click();await p.locator('[data-sync-clear]').click();await p.locator('[data-sync-entry]').filter({hasText:'Recovered note'}).locator('[data-sync-choice]').check();const loaded=p.waitForEvent('load');await p.locator('[data-sync-apply]').click();await loaded;assert.equal(await p.evaluate(()=>localStorage.getItem(SCRATCHPAD_KEY)),'Recovered note');assert.equal(await p.evaluate(()=>localStorage.getItem(THEME_KEY)),'light');});

test('review commits once and locks selection while the confirmed operation is running',async t=>{const p=await fixture(t);await p.evaluate(()=>{window.reviewCalls=0;const before=buildSyncPayload();showSyncComparison(before,{...before,scratchpad:'New note'},async()=>{reviewCalls++;await new Promise(resolve=>window.releaseReview=resolve);});});await p.locator('[data-sync-select-visible]').click();await p.locator('[data-sync-apply]').click();assert.equal(await p.locator('[data-sync-keep-current]').isDisabled(),true);assert.equal(await p.locator('[data-sync-search]').isDisabled(),true);await p.evaluate(()=>{document.querySelector('[data-sync-keep-current]').onclick();releaseReview();});await p.waitForTimeout(30);assert.equal(await p.evaluate(()=>reviewCalls),1);assert.equal(await p.locator('#syncComparisonModal').count(),0);});

test('selecting an open tab in another workspace also selects its required workspace preference',async t=>{const p=await fixture(t);await p.evaluate(()=>{const ws=(id,tab)=>({id,name:id,data:{[tab]:{name:tab,groups:[{title:'Group',items:[{id:'card-'+id,text:id}]}]}}});const before={workspaces:[ws('Support','Webchat'),ws('Finance','Billing')],activeWorkspaceId:'Support',settings:{activeWorkspaceId:'Support',activeTabId:'Webchat'}};const after=JSON.parse(JSON.stringify(before));after.activeWorkspaceId='Finance';after.settings.activeWorkspaceId='Finance';after.settings.activeTabId='Billing';showSyncComparison(before,after,selected=>window.selectedResult=selected);});await p.locator('[data-sync-entry]').filter({hasText:'📑 Aba aberta'}).locator('[data-sync-choice]').check();assert.equal(await p.locator('[data-sync-choice]:checked').count(),2);await p.locator('[data-sync-apply]').click();assert.equal(await p.evaluate(()=>selectedResult.activeWorkspaceId),'Finance');assert.equal(await p.evaluate(()=>selectedResult.settings.activeTabId),'Billing');assert.equal(await p.evaluate(()=>selectedResult.workspaces.find(ws=>ws.id==='Support').data.Webchat.groups[0].items[0].text),'Support');});

test('legacy clients without IDs are matched by identity, not by shifted array position',async t=>{const p=await fixture(t);const result=await p.evaluate(()=>{const before={clients:[{name:'Ana',contact:'111',status:'pending'},{name:'Bruno',contact:'222',status:'pending'}]};const after={clients:[{name:'Bruno',contact:'222',status:'done'}]};const comparison=buildSyncComparison(before,after);const changed=comparison.entries.find(entry=>entry.kind==='client'&&entry.change==='changed');const selected=mergeSelectedSyncChanges(before,after,[changed.key],comparison);return {entries:comparison.entries.filter(entry=>entry.kind==='client').map(entry=>({change:entry.change,name:entry.name})),clients:selected.clients};});assert.ok(result.entries.some(entry=>entry.name==='Ana'&&entry.change==='removed'));assert.ok(result.entries.some(entry=>entry.name==='Bruno'&&entry.change==='changed'));assert.deepEqual(result.clients,[{name:'Bruno',contact:'222',status:'done'},{name:'Ana',contact:'111',status:'pending'}]);});

test('copy counts do not create content differences and merge by maximum for every selection',async t=>{const p=await fixture(t);const result=await p.evaluate(()=>{const payload=n=>({workspaces:[{id:'ws',name:'Support',data:{tab:{name:'Chat',groups:[{title:'Group',items:[{id:'card',text:'Hello',copies:n}]}]}}}],activeWorkspaceId:'ws'});const a=payload(158),b=payload(157);const only=buildSyncComparison(a,b);const fingerprint=syncFingerprint(a)===syncFingerprint(b);b.workspaces[0].data.tab.groups[0].items[0].text='Updated';const diff=buildSyncComparison(a,b);const count=v=>v.workspaces[0].data.tab.groups[0].items[0].copies;return {only:only.entries.length,fingerprint,changed:diff.entries.length,none:count(mergeSelectedSyncChanges(a,b,[],diff)),all:count(mergeSelectedSyncChanges(a,b,diff.entries.map(e=>e.key),diff)),reverse:count(mergeCardCopyCounts(b,a)),late:count(mergeCardCopyCounts(b,payload(170))),original:a.workspaces[0].data.tab.groups[0].items[0].copies};});assert.deepEqual(result,{only:0,fingerprint:true,changed:1,none:158,all:158,reverse:158,late:170,original:158});});

test('counter merge respects duplicate IDs and does not resurrect removed cards',async t=>{const p=await fixture(t);const r=await p.evaluate(()=>{const ws=(id,copies)=>({id,data:{tab:{groups:[{items:[{id:'duplicate',text:id,copies}]}]}}});const a={workspaces:[ws('one',10),ws('two',90)]};const b={workspaces:[ws('one',20),ws('two',80)]};const merged=mergeCardCopyCounts(a,b);return {counts:merged.workspaces.map(w=>w.data.tab.groups[0].items[0].copies),empty:mergeCardCopyCounts({workspaces:[],scripts:{}},b)};});assert.deepEqual(r.counts,[20,90]);assert.deepEqual(r.empty,{workspaces:[],scripts:{}});});

test('cloud counters synchronize automatically by maximum without review despite device and time differences',async t=>{const p=await fixture(t);const r=await p.evaluate(async()=>{currentUser={uid:'fixture',email:'agent@example.test'};let remote=buildSyncPayload();const card=payload=>payload.workspaces[0].data[Object.keys(payload.workspaces[0].data)[0]].groups[0].items[0];card(remote).copies=900;remote.deviceId='other';remote.updatedAt='2000-01-01T00:00:00Z';const ref={collection(){return this},doc(){return this},get:async()=>({exists:true,data:()=>remote})};firebaseDb={collection:()=>ref,runTransaction:async run=>run({get:async()=>({exists:true,data:()=>remote}),set:(_ref,data)=>{remote=JSON.parse(JSON.stringify(data));}})};await syncFromCloud();const first=card(buildSyncPayload()).copies;const local=buildSyncPayload();card(local).copies=950;localStorage.setItem(WORKSPACES_STORAGE_KEY,JSON.stringify(local.workspaces));localStorage.setItem(STORAGE_KEY,JSON.stringify(local.workspaces[0].data));await syncFromCloud();return {first,local:card(buildSyncPayload()).copies,remote:card(remote).copies,review:!!cloudContentPaused};});assert.deepEqual(r,{first:900,local:950,remote:950,review:false});});

test('Microsoft login and linking use the same provider, preserving the signed-in UID', async t => {
    const p = await fixture(t);
    const result = await p.evaluate(async () => {
        const providers = [];
        class Provider {
            constructor(id = 'google.com') {this.providerId = id;}
            setCustomParameters() {}
        }
        window.firebase = {auth:{GoogleAuthProvider:Provider, OAuthProvider:Provider}};
        firebaseAuth = {signInWithPopup:async provider => providers.push(provider.providerId)};
        openUserAccountModal();
        const buttons = document.querySelectorAll('.var-modal-overlay [data-i18n="account.microsoft"]').length;
        await loginWithGoogle();
        await loginWithMicrosoft();
        currentUser = {
            uid:'existing-user',
            email:'fixture@example.test',
            linkWithPopup:async provider => providers.push(provider.providerId)
        };
        const button = document.createElement('button');
        await linkMicrosoftAccount(button);
        return {providers, buttons, uid:currentUser.uid, linked:button.dataset.i18n};
    });
    assert.deepEqual(result, {
        providers:['google.com','microsoft.com','microsoft.com'],
        buttons:2, uid:'existing-user', linked:'account.microsoftLinked'
    });
});

test('compressed card image survives reload, cloud serialization and selective backup import', async t => {
    const p = await fixture(t);
    const result = await p.evaluate(async () => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1100;
        const ctx = canvas.getContext('2d');
        const noise = ctx.createImageData(canvas.width, canvas.height);
        crypto.getRandomValues(noise.data.subarray(0, 65536));
        for (let i = 0; i < noise.data.length; i += 4) {
            noise.data[i] = noise.data[i % 65536];
            noise.data[i + 3] = 255;
        }
        ctx.putImageData(noise, 0, 0);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        const image = await compressCardImage(new File([blob], 'picture.png', {type:'image/png'}));
        const card = document.querySelector('.tab-content.active .item-card');
        setCardImage(card, image);
        const payload = compactCloudPayload(buildSyncPayload());
        const cloud = validateCloudPayload(payload);
        const getImage = data => Object.values(data).flatMap(tab => tab.groups.flatMap(group => group.items)).find(item => item.id === card.dataset.cardId)?.image;
        window.imageBackup = {...cloud, type:'CENTRAL_DE_SCRIPTS_FULL_BACKUP'};
        const invalid = structuredClone(cloud.scripts);
        Object.values(invalid)[0].groups[0].items[0].image = 'data:image/svg+xml;base64,PHN2Zz4=';
        return {image, fits:image.length <= CARD_IMAGE_LIMIT, smaller:image.length < blob.size,
            cloud:getImage(cloud.scripts) === image, invalid:!validateImportPayload(invalid).valid};
    });
    assert.equal(result.fits && result.smaller && result.cloud && result.invalid, true);
    const backup = await p.evaluate(() => JSON.stringify(imageBackup));
    await p.reload();
    assert.equal(await p.locator('.item-card .card-image').first().getAttribute('src'), result.image);
    await p.evaluate(() => setCardImage(document.querySelector('.item-card:has(.card-image)'), ''));
    assert.equal(await p.locator('.item-card .card-image').count(), 0);
    await p.evaluate(backup => importScripts({target:{files:[new File([backup],'backup.json')], value:''}}), backup);
    await p.locator('#syncComparisonModal .card-image').waitFor();
    await p.locator('[data-sync-apply]').click();
    assert.equal(await p.locator('.item-card .card-image').first().getAttribute('src'), result.image);
});

test('attachment is available through the card menu on mobile', async t => {
    const p = await fixture(t, {viewport:{width:390,height:850}});
    const card = p.locator('.tab-content.active .item-card').first();
    await card.locator('.card-more-btn').click();
    const picker = p.waitForEvent('filechooser');
    await p.getByRole('button', {name:'Anexar imagem'}).click();
    const encoded = await p.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 4;
        canvas.getContext('2d').fillRect(0, 0, 4, 4);
        return canvas.toDataURL().split(',')[1];
    });
    const png = Buffer.from(encoded, 'base64');
    await (await picker).setFiles({name:'pixel.png', mimeType:'image/png', buffer:png});
    await card.locator('.card-image').waitFor();
    assert.equal(await card.locator('.card-image').getAttribute('src'), 'data:image/png;base64,' + png.toString('base64'));
    await card.locator('.card-more-btn').click();
    await p.getByRole('button', {name:'Remover imagem'}).click();
    assert.equal(await card.locator('.card-image').count(), 0);
});

test('legacy scripts-only cloud snapshots sync counters without replacing local workspace content', async t => {
    const p = await fixture(t);
    const result = await p.evaluate(async () => {
        const first = data => Object.values(data)[0].groups[0].items[0];
        currentUser = {uid:'fixture', email:'fixture@example.test'};
        const local = buildSyncPayload();
        let remote = {...local, scripts:structuredClone(local.scripts)};
        delete remote.workspaces;
        delete first(remote.scripts).id;
        first(remote.scripts).copies = 500;
        remote.deviceId = 'legacy-device';
        const ref = {collection() {return this;}, doc() {return this;}};
        firebaseDb = {collection:() => ref, runTransaction:async run => run({
            get:async () => ({exists:true, data:() => remote}),
            set:(_, payload) => {remote = structuredClone(payload);}
        })};
        await syncFromCloud();
        const localCount = first(buildSyncPayload().scripts).copies;
        const button = document.querySelector('.item-card .copy-btn');
        await copyCardText(button);
        await syncToCloud();
        return {localCount, remoteCount:first(remote.scripts).copies, paused:cloudContentPaused, legacy:!remote.workspaces};
    });
    assert.deepEqual(result, {localCount:500, remoteCount:501, paused:false, legacy:true});
});

test('login gate requires an active profile and separates browser storage by UID', async () => {
    const context = await browser.newContext();
    try {
        await context.route(/^https:\/\//, route => route.abort());
        const page = await context.newPage();
        await page.goto(url);
        await page.locator('#loginGate').waitFor();
        assert.equal(await page.locator('.item-card').first().isVisible(), false);
        await page.keyboard.press('Control+k');
        assert.equal(await page.locator('.var-modal-overlay:visible').count(), 0);
        const result = await page.evaluate(async () => {
            localStorage.setItem(SCRATCHPAD_KEY, 'First user notes');
            firebaseDb = {
                collection: () => ({doc: uid => ({
                    get: async () => ({exists:true,data:() => ({email:uid+'@example.test',status:uid === 'blocked' ? 'blocked' : 'active',createdAt:'2026-12-03'})}),
                    update: async () => {}
                })})
            };
            firebaseAuth = {signOut:async () => {}};
            syncFromCloud = async () => {};
            const user = uid => ({uid,email:uid+'@example.test'});
            await handleAuthStateChanged(user('first'));
            const first = appStorage.getItem(SCRATCHPAD_KEY);
            const unlocked = document.body.classList.contains('session-ready');
            await handleAuthStateChanged(null);
            const locked = !document.body.classList.contains('session-ready');
            await handleAuthStateChanged(user('second'));
            const second = appStorage.getItem(SCRATCHPAD_KEY);
            window.alert = () => {};
            await handleAuthStateChanged(user('blocked'));
            return {first,unlocked,locked,second,blocked:!document.body.classList.contains('session-ready')};
        });
        assert.deepEqual(result, {first:'First user notes',unlocked:true,locked:true,second:null,blocked:true});
    } finally {
        await context.close();
    }
});

test('blocked Google popup provides retry instructions without starting a redirect', async t => {
    const p = await fixture(t);
    const login = await p.evaluate(async () => {
        let popupCalls = 0;
        let redirectCalls = 0;
        const alerts = [];
        class GoogleProvider { setCustomParameters() {} }
        window.firebase = {auth:{GoogleAuthProvider:GoogleProvider}};
        firebaseAuth = {
            signInWithPopup:async () => {
                if (++popupCalls === 1) throw {code:'auth/popup-blocked'};
            },
            signInWithRedirect:async () => { redirectCalls++; }
        };
        appAlert = message => alerts.push(message);
        await loginWithGoogle();
        await loginWithGoogle();
        return {popupCalls,redirectCalls,alerts};
    });
    assert.equal(login.popupCalls, 2);
    assert.equal(login.redirectCalls, 0);
    assert.equal(login.alerts.length, 1);
    assert.match(login.alerts[0], /Permita pop-ups|Allow pop-ups/);
});

test('general team templates exclude private workspaces and personal backup data', async t => {
    const p = await fixture(t);
    const result = await p.evaluate(() => {
        const workspaces = getWorkspaces();
        const personal = structuredClone(workspaces[0]);
        personal.id = 'n1_pf_internal';
        personal.name = 'Private N1';
        workspaces[0].history = [{data:personal.data}];
        setWorkspaces([...workspaces, personal]);
        appStorage.setItem(ACTIVE_WORKSPACE_KEY, personal.id);
        appStorage.setItem(SCRATCHPAD_KEY, 'Private scratchpad');
        appStorage.setItem(CLIENTS_KEY, JSON.stringify([{name:'Private customer'}]));
        const payload = buildGeneralTeamTemplate();
        return {
            workspaces:payload.workspaces.map(ws => ws.id),
            active:payload.activeWorkspaceId,
            history:payload.workspaces.some(ws => 'history' in ws),
            clients:payload.clients,
            scratchpad:payload.scratchpad,
            hasTrash:'trash' in payload,
            hasDefaults:'customDefaults' in payload
        };
    });
    assert.ok(result.workspaces.length);
    assert.ok(result.workspaces.includes(result.active));
    assert.ok(result.workspaces.every(id => !id.startsWith('n1_pf_')));
    assert.deepEqual(result.clients, []);
    assert.equal(result.scratchpad, '');
    assert.equal(result.history || result.hasTrash || result.hasDefaults, false);
});
