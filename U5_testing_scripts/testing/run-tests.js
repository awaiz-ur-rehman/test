const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3000';
const EV = process.env.EV || path.join(__dirname,'extra-ui-evidence')+'/';
const SHOTS = process.env.SHOTS || path.join(__dirname,'screenshots')+'/';
const results = [];
const cov = {}; // url -> {src, covered:Uint8Array, fnTotal, fnHit:Set}

async function newPage(browser, opts) {
  const context = await browser.newContext(opts || {});
  const page = await context.newPage();
  await page.coverage.startJSCoverage({ resetOnNavigation: false });
  page._errors = [];
  const origGoto = page.goto.bind(page);
  page.goto = async (...a) => { await snap(page); return origGoto(...a); };
  page.on('pageerror', e => page._errors.push(String(e)));
  return page;
}
function merge(entries) {
    for (const e of entries) {
      if (!e.url.includes('/assets/js/')) continue;
      const name = e.url.split('/assets/js/')[1];
      const src = e.source || '';
      if (!cov[name]) cov[name] = { src, covered: new Uint8Array(src.length), fnKeys: new Map() };
      const c = cov[name];
      const run = new Uint8Array(src.length);
      e.functions.forEach(fn => {
        fn.ranges.forEach(r => { for (let i = r.startOffset; i < Math.min(r.endOffset, src.length); i++) run[i] = r.count > 0 ? 1 : 0; });
        const key = fn.functionName + '@' + fn.ranges[0].startOffset;
        c.fnKeys.set(key, (c.fnKeys.get(key) || false) || fn.ranges[0].count > 0);
      });
      for (let i = 0; i < src.length; i++) if (run[i]) c.covered[i] = 1;
    }
}
async function snap(page) { try { merge(await page.coverage.stopJSCoverage()); await page.coverage.startJSCoverage({ resetOnNavigation: false }); } catch (e) {} }
async function done(page) {
  try { merge(await page.coverage.stopJSCoverage()); } catch (e) {}
  await page.context().close();
}
async function login(page, id, pw) {
  await page.goto(BASE + '/login.html');
  await page.fill('#login-id', id);
  await page.fill('#login-password', pw);
  await page.click('button[type=submit]');
}
async function loginOk(page, id, pw, dash) {
  await login(page, id, pw);
  await page.waitForURL('**' + dash);
}
async function T(id, type, tech, title, steps, expected, fn) {
  const browser = T.browser;
  const page = await newPage(browser);
  let actual, pass;
  try {
    const r = await fn(page);
    actual = r.actual; pass = r.pass;
  } catch (e) { actual = 'Test crashed: ' + String(e).slice(0, 200); pass = false; }
  try {
    await page.evaluate((d) => {
      const box = document.createElement('div');
      box.setAttribute('style', 'position:fixed;left:0;right:0;bottom:0;z-index:2147483647;background:#0f172a;color:#fff;font:12px/1.4 Arial,sans-serif;padding:8px 12px;border-top:4px solid ' + (d.pass ? '#16a34a' : '#dc2626') + ';max-height:45%;overflow:hidden');
      const rows = [['TEST', d.id + ' · ' + d.title + '  [' + d.tech + ']'], ['EXPECTED', d.expected], ['ACTUAL', d.actual], ['STATUS', d.pass ? 'PASS' : 'FAIL']];
      rows.forEach(r => { const p = document.createElement('div'); const b = document.createElement('b'); b.textContent = r[0] + ': '; p.appendChild(b); p.appendChild(document.createTextNode(String(r[1]).slice(0, 380))); box.appendChild(p); });
      document.body.appendChild(box);
    }, { id, title, tech, expected, actual: String(actual), pass });
    await page.screenshot({ path: SHOTS + id + '.png' });
  } catch (e) { console.log('shot failed ' + id + ' ' + e); }
  await done(page);
  results.push({ id, type, tech, title, steps, expected, actual, status: pass ? 'Pass' : 'Fail' });
  console.log((pass ? 'PASS ' : 'FAIL ') + id + ' ' + title + ' -> ' + actual);
}
const txt = async (page, sel) => ((await page.locator(sel).first().textContent().catch(() => '')) || '').trim();

(async () => {
  const browser = await chromium.launch();
  T.browser = browser;

  /* ================= BLACK BOX ================= */
  await T('BB-01','Positive','Use-case based','Student logs in with valid credentials',
    'Open login.html; enter 25F-6503 / student123; click Sign in','Redirected to student/dashboard.html',
    async p => { await loginOk(p,'25F-6503','student123','/student/dashboard.html'); await p.waitForSelector('.content, main', {timeout:5000});
      await p.screenshot({path:EV+'bb01-student-dashboard.png'}); return {actual:'Redirected to '+new URL(p.url()).pathname, pass:p.url().endsWith('/student/dashboard.html')}; });

  await T('BB-02','Positive','Use-case based','Driver and Administrator log in and reach role dashboards',
    'Log in as D-101/driver123, then (new session) A-001/admin123','Driver → /driver/dashboard.html; Admin → /admin/dashboard.html',
    async p => { await loginOk(p,'D-101','driver123','/driver/dashboard.html'); const a=new URL(p.url()).pathname;
      await p.evaluate(()=>localStorage.removeItem('unitransit.session.v1'));
      await loginOk(p,'A-001','admin123','/admin/dashboard.html'); const b=new URL(p.url()).pathname;
      await p.screenshot({path:EV+'bb02-admin-dashboard.png'});
      return {actual:a+' ; '+b, pass:a==='/driver/dashboard.html'&&b==='/admin/dashboard.html'}; });

  await T('BB-03','Negative','Equivalence partitioning (invalid: empty)','Login with both fields empty',
    'Open login.html; click Sign in with empty fields','"User ID is required." and "Password is required." shown; no login',
    async p => { await p.goto(BASE+'/login.html'); await p.click('button[type=submit]');
      const a=await txt(p,'[data-error-for=userId]'), b=await txt(p,'[data-error-for=password]');
      await p.screenshot({path:EV+'bb03-empty-login.png'});
      return {actual:a+' | '+b+' | URL '+new URL(p.url()).pathname, pass:a==='User ID is required.'&&b==='Password is required.'&&p.url().includes('login.html')}; });

  await T('BB-04','Negative','Equivalence partitioning (invalid: wrong password)','Login with correct ID and wrong password',
    'Enter 25F-6503 / wrong123; click Sign in','Alert "Incorrect password. Please try again."; stays on login',
    async p => { await login(p,'25F-6503','wrong123'); await p.waitForSelector('.form-alert');
      const t=await txt(p,'.form-alert'); await p.screenshot({path:EV+'bb04-wrong-password.png'});
      return {actual:t, pass:/Incorrect password/.test(t)&&p.url().includes('login.html')}; });

  await T('BB-05','Negative','Equivalence partitioning (invalid: unknown / deactivated)','Unknown ID and deactivated account are refused',
    'Login as NOUSER/abc123; then login as 25F-9900/student123 (deactivated)','"No account was found…" and "This account has been deactivated…"',
    async p => { await login(p,'NOUSER','abc123'); await p.waitForSelector('.form-alert'); const a=await txt(p,'.form-alert');
      await login(p,'25F-9900','student123'); await p.waitForSelector('.form-alert'); const b=await txt(p,'.form-alert');
      return {actual:a.slice(0,60)+' | '+b.slice(0,70), pass:/No account was found/.test(a)&&/deactivated/.test(b)}; });

  await T('BB-06','Negative','Error handling / access control','Student cannot open an Administrator page',
    'Login as student; manually open /admin/dashboard.html','Redirected to the student dashboard (no admin data shown)',
    async p => { await loginOk(p,'25F-6503','student123','/student/dashboard.html'); await p.goto(BASE+'/admin/dashboard.html');
      await p.waitForURL('**/student/dashboard.html',{timeout:5000}).catch(()=>{}); return {actual:'Final URL '+new URL(p.url()).pathname, pass:p.url().endsWith('/student/dashboard.html')}; });

  await T('BB-07','Negative','Error handling / access control','Protected page without a session',
    'With empty storage open /driver/dashboard.html directly','Redirected to login.html?reason=session with "Sign in required" notice',
    async p => { await p.goto(BASE+'/driver/dashboard.html'); await p.waitForURL('**/login.html**',{timeout:5000}).catch(()=>{});
      const t=await txt(p,'#login-banner'); return {actual:p.url().replace(BASE,'')+' | '+t.slice(0,40), pass:p.url().includes('reason=session')&&/Sign in required/.test(t)}; });

  await T('BB-08','Boundary','Boundary value analysis (30-minute session timeout)','Session expiry at 29 min and 31 min of inactivity',
    'Login; set lastActivity to now−29 min, reload; then set now−31 min, reload','29 min: stays logged in; 31 min: session ended and user redirected to login.html',
    async p => { await loginOk(p,'25F-6503','student123','/student/dashboard.html');
      await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('unitransit.session.v1'));s.lastActivity=Date.now()-29*60000;localStorage.setItem('unitransit.session.v1',JSON.stringify(s));});
      await p.goto(BASE+'/student/dashboard.html'); const stay=p.url().endsWith('/student/dashboard.html');
      await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('unitransit.session.v1'));s.lastActivity=Date.now()-31*60000;localStorage.setItem('unitransit.session.v1',JSON.stringify(s));});
      await p.goto(BASE+'/student/dashboard.html'); await p.waitForURL('**/login.html**',{timeout:5000}).catch(()=>{});
      return {actual:'29 min stays='+stay+'; 31 min → '+p.url().replace(BASE,''), pass:stay&&p.url().includes('login.html')}; });

  // Admin add-student boundary tests (one test, many partitions)
  await T('BB-09','Boundary','BVA + Equivalence partitioning (Add student form)','Add student: roll no. 2/3 chars, name 2/3 chars, password 3/4 chars, duplicate',
    'Admin → Students → Add student; try values at/around each limit','Invalid values rejected with message; valid minimum values (ABC / Ali / 4-char password) accepted; duplicate roll number rejected',
    async p => {
      await loginOk(p,'A-001','admin123','/admin/dashboard.html'); await p.goto(BASE+'/admin/students.html'); await p.waitForSelector('#add-student');
      const out=[]; let ok=true;
      async function attempt(roll,name,pw){
        await p.click('#add-student'); await p.waitForSelector('.modal form');
        await p.fill('.modal [name=studentId]',roll); await p.fill('.modal [name=name]',name); await p.fill('.modal [name=password]',pw);
        await p.click('.modal button[type=submit]'); await p.waitForTimeout(250);
        const open=await p.locator('.modal').count()>0;
        const errs=(await p.locator('.modal .field-error').allTextContents()).filter(Boolean).join(' / ');
        if(open) await p.click('.modal [data-close]'); await p.waitForTimeout(150);
        return {accepted:!open,errs};
      }
      const cases=[['AB','Ali Khan','pass1',false],['ABC','Al','pass1',false],['ABD','Ali Khan','abc',false],['25F-6503','Ali Khan','pass1',false],['ABC','Ali','abcd',true]];
      for(const [r,n,pw,exp] of cases){ const res=await attempt(r,n,pw); out.push(`${r}/${n.length}c/${pw.length}c→${res.accepted?'accepted':'rejected'}`); if(res.accepted!==exp) ok=false; }
      await p.screenshot({path:EV+'bb09-add-student.png'});
      return {actual:out.join('; '), pass:ok}; });

  await T('BB-10','Use case','Use-case based (end-to-end)','Newly created student can log in and sees the account',
    'Admin creates student ZZ-100 / "Test Student" / pw "test1"; logout; login with the new account','New student reaches student dashboard',
    async p => {
      await loginOk(p,'A-001','admin123','/admin/dashboard.html'); await p.goto(BASE+'/admin/students.html'); await p.waitForSelector('#add-student');
      await p.click('#add-student'); await p.fill('.modal [name=studentId]','zz-100'); await p.fill('.modal [name=name]','Test Student'); await p.fill('.modal [name=password]','test1');
      await p.click('.modal button[type=submit]'); await p.waitForTimeout(400);
      await p.evaluate(()=>localStorage.removeItem('unitransit.session.v1'));
      await loginOk(p,'ZZ-100','test1','/student/dashboard.html');
      return {actual:'Logged in, URL '+new URL(p.url()).pathname, pass:p.url().endsWith('/student/dashboard.html')}; });

  await T('BB-11','Boundary','Boundary value analysis (bus capacity 10–120)','Add bus: capacity 9, 10, 120, 121, 0, empty',
    'Admin → Buses → Add bus; enter capacities 9,10,120,121,0 and empty','9, 121, 0 and empty rejected; 10 and 120 accepted',
    async p => {
      await loginOk(p,'A-001','admin123','/admin/dashboard.html'); await p.goto(BASE+'/admin/buses.html'); await p.waitForSelector('#add-bus');
      const out=[]; let ok=true; let n=1;
      for(const [cap,exp] of [['9',false],['10',true],['120',true],['121',false],['0',false],['',false]]){
        await p.click('#add-bus'); await p.waitForSelector('.modal form');
        await p.fill('.modal [name=busNumber]','BX'+(n++)); await p.fill('.modal [name=registrationNumber]','REG-'+n);
        await p.evaluate(v=>{document.querySelector('.modal [name=capacity]').value=v;},cap); await p.click('.modal button[type=submit]'); await p.waitForTimeout(250);
        const open=await p.locator('.modal').count()>0; const acc=!open;
        out.push(cap+'→'+(acc?'accepted':'rejected')); if(acc!==exp) ok=false;
        if(open) await p.click('.modal [data-close]'); await p.waitForTimeout(150);
      }
      await p.screenshot({path:EV+'bb11-bus-capacity.png'});
      return {actual:out.join('; '), pass:ok}; });

  await T('BB-12','Boundary','Boundary value analysis (issue description 15–500 chars)','Student issue report: 14, 15, 500, 501 characters; empty category (value set directly to bypass the textarea maxlength)',
    'Student → Issues; submit description lengths 14,15,500,501; and no category','14, 501 and missing category rejected; 15 and 500 accepted',
    async p => {
      await loginOk(p,'25F-6503','student123','/student/dashboard.html'); await p.goto(BASE+'/student/issues.html'); await p.waitForSelector('#issue-form');
      const out=[]; let ok=true;
      for(const [len,cat,exp] of [[14,'Delay',false],[15,'Delay',true],[500,'Delay',true],[501,'Delay',false],[20,'',false]]){
        await p.waitForSelector('#issue-form');
        if(cat) await p.selectOption('#issue-form [name=category]',cat); else await p.selectOption('#issue-form [name=category]','');
        await p.evaluate(v=>{document.querySelector('#issue-form [name=description]').value=v;},'x'.repeat(len));
        const before=await p.evaluate(()=>JSON.parse(localStorage.getItem('unitransit.db.v1')).issueReports.length);
        await p.click('#issue-form button[type=submit]'); await p.waitForTimeout(300);
        const after=await p.evaluate(()=>JSON.parse(localStorage.getItem('unitransit.db.v1')).issueReports.length);
        const acc=after===before+1; out.push(`${len}c/${cat||'no-cat'}→${acc?'saved':'rejected'}`); if(acc!==exp) ok=false;
      }
      await p.screenshot({path:EV+'bb12-issue-report.png'});
      return {actual:out.join('; '), pass:ok}; });

  await T('BB-13','Use case','Use-case based / integration (Driver → Student)','Driver starts trip, checks in with status Delayed; student sees notification and tracking update',
    'Driver D-101: Start trip → confirm → Arrived at stop with status Delayed + occupancy High; then student 25F-3037 (route R-01) opens Notifications and Tracking','Check-in saved; notification "Bus … Delayed" appears for R-01 student; tracking shows last reported stop',
    async p => {
      await loginOk(p,'D-101','driver123','/driver/dashboard.html'); await p.goto(BASE+'/driver/my-route.html'); await p.waitForSelector('[data-start]');
      await p.click('[data-start]'); await p.waitForSelector('.modal button[type=submit]'); await p.click('.modal button[type=submit]'); await snap(p);
      await p.waitForURL('**/active-trip.html',{timeout:6000});
      await p.waitForSelector('#checkin-form');
      await p.selectOption('#checkin-form [name=busStatus]','Delayed'); await p.selectOption('#checkin-form [name=occupancy]','High');
      await p.click('#checkin-form button[type=submit]'); await p.waitForTimeout(500);
      await p.screenshot({path:EV+'bb13-driver-checkin.png'});
      const st=await p.evaluate(()=>{const d=JSON.parse(localStorage.getItem('unitransit.db.v1'));return {ci:d.stopCheckIns.length,bus:d.buses.find(b=>b.busId==='B-01'),notes:d.notifications.filter(n=>n.type==='delay'&&n.targetRouteId==='R-01').length};});
      await p.evaluate(()=>localStorage.removeItem('unitransit.session.v1'));
      await loginOk(p,'25F-3037','student123','/student/dashboard.html'); await p.goto(BASE+'/student/notifications.html'); await p.waitForTimeout(400);
      const body=await p.locator('body').innerText(); await p.screenshot({path:EV+'bb13-student-notification.png'});
      await p.goto(BASE+'/student/tracking.html'); await p.waitForTimeout(400); const tr=await p.locator('body').innerText();
      const ok=st.ci>=1&&st.bus.busStatus==='Delayed'&&st.bus.occupancyLevel==='High'&&st.notes>=1&&/Delayed/.test(body)&&/Main Gate/.test(tr);
      return {actual:`check-ins=${st.ci}, bus=${st.bus.busStatus}/${st.bus.occupancyLevel}, delay notification=${st.notes}, student sees "Delayed"=${/Delayed/.test(body)}, tracking shows Main Gate=${/Main Gate/.test(tr)}`, pass:ok}; });

  await T('BB-14','Negative','Error handling (XSS / script injection in input)','Script tag in issue report is escaped, not executed',
    'Student submits description "<img src=x onerror=window.__xss=1>" (padded to 15+ chars); view reports','Text shown literally; window.__xss stays undefined',
    async p => {
      await loginOk(p,'25F-6503','student123','/student/dashboard.html'); await p.goto(BASE+'/student/issues.html'); await p.waitForSelector('#issue-form');
      await p.selectOption('#issue-form [name=category]','Other'); await p.fill('#issue-form [name=description]','<img src=x onerror=window.__xss=1> padding text');
      await p.click('#issue-form button[type=submit]'); await p.waitForTimeout(500);
      const x=await p.evaluate(()=>window.__xss); const shown=await p.locator('body').innerText();
      return {actual:'window.__xss='+x+'; literal text displayed='+shown.includes('<img src=x'), pass:x===undefined&&shown.includes('<img src=x')}; });

  await T('BB-15','Boundary','Responsive layout (360 px mobile viewport)','Pages have no horizontal overflow at 360×740',
    'Open login, student dashboard, tracking, admin monitoring at 360 px width','document width ≤ viewport width on all pages',
    async p => { await p.setViewportSize({width:360,height:740}); const res=[]; let ok=true;
      await p.goto(BASE+'/login.html'); res.push(['login',await p.evaluate(()=>document.documentElement.scrollWidth)]);
      await loginOk(p,'25F-6503','student123','/student/dashboard.html'); await p.waitForTimeout(400);
      res.push(['student',await p.evaluate(()=>document.documentElement.scrollWidth)]);
      await p.screenshot({path:EV+'bb15-mobile-student.png'});
      await p.goto(BASE+'/student/tracking.html'); await p.waitForTimeout(400); res.push(['tracking',await p.evaluate(()=>document.documentElement.scrollWidth)]);
      await p.evaluate(()=>localStorage.removeItem('unitransit.session.v1'));
      await loginOk(p,'A-001','admin123','/admin/dashboard.html'); await p.goto(BASE+'/admin/monitoring.html'); await p.waitForTimeout(400); res.push(['monitoring',await p.evaluate(()=>document.documentElement.scrollWidth)]);
      res.forEach(r=>{if(r[1]>361) ok=false;});
      return {actual:res.map(r=>r[0]+'='+r[1]+'px').join(', '), pass:ok}; });

  /* ================= WHITE BOX (executed inside the page, real modules) ================= */
  const wb = async (id, tech, title, steps, expected, evalFn) => T(id,'White-box',tech,title,steps,expected, async p => {
    await loginOk(p,'A-001','admin123','/admin/dashboard.html');
    const r = await p.evaluate(evalFn); return r; });

  await wb('WB-01','Branch / path coverage (ETA.delayFor)','Delay calculation incl. midnight wrap and invalid input',
    'Call ETA.delayFor with: +8 late, 5 early, 23:55→00:05 (next day), 00:05→23:55, invalid date','+8, −5, +10, −10, 0',
    () => { const d=(h,m,day)=>new Date(2026,11,day||1,h,m); const a=[ETA.delayFor('08:00',d(8,8)),ETA.delayFor('08:00',d(7,55)),ETA.delayFor('23:55',d(0,5,2)),ETA.delayFor('00:05',d(23,55)),ETA.delayFor('08:00','garbage')];
      return {actual:a.join(', '),pass:JSON.stringify(a)==='[8,-5,10,-10,0]'}; });

  await wb('WB-02','Statement + boundary (ETA.addMinutes / toClock)','ETA = scheduled time + delay across midnight',
    'addMinutes("23:50",20), addMinutes("00:10",−20), addMinutes("08:30",0), toClock(1440), toClock(−1)','00:10, 23:50, 08:30, 00:00, 23:59',
    () => { const a=[ETA.addMinutes('23:50',20),ETA.addMinutes('00:10',-20),ETA.addMinutes('08:30',0),ETA.toClock(1440),ETA.toClock(-1)];
      return {actual:a.join(', '),pass:a.join()==='00:10,23:50,08:30,00:00,23:59'}; });

  await wb('WB-03','Boundary + condition coverage (Utils.parseTimeToMinutes, Validation.isTime)','Time parser limits',
    'Parse 00:00, 23:59, 24:00, 12:60, "abc", ""','0, 1439, null, null, null, null',
    () => { const a=['00:00','23:59','24:00','12:60','abc',''].map(x=>String(Utils.parseTimeToMinutes(x))); const t=[Validation.isTime('23:59'),Validation.isTime('24:00'),Validation.isTime('7:30')];
      return {actual:a.join(', ')+' | isTime: '+t.join(','),pass:a.join()==='0,1439,null,null,null,null'&&t.join()==='true,false,false'}; });

  await wb('WB-04','Branch coverage (Utils password hashing)','Salted hash verify: correct, wrong, malformed, unique salt',
    'createPasswordHash("pw"); verify "pw", "PW", with malformed stored value; hash twice','true, false, false; two hashes differ; plain text not stored',
    () => { const h=Utils.createPasswordHash('secret1'); const h2=Utils.createPasswordHash('secret1');
      const r=[Utils.verifyPassword('secret1',h),Utils.verifyPassword('Secret1',h),Utils.verifyPassword('secret1','garbage'),Utils.verifyPassword('secret1',''),h!==h2,!h.includes('secret1')];
      return {actual:r.join(', '),pass:r.join()==='true,false,false,false,true,true'}; });

  await wb('WB-05','Branch coverage (Trips.start)','Start-trip guard clauses',
    'Call Trips.start for: missing schedule, wrong driver, bus/driver already active, valid, then duplicate start','Each guard returns its own error; valid start creates "In Progress" trip',
    () => { const o=[]; const r1=Trips.start('SCH-99','D-101'); const r2=Trips.start('SCH-01','D-102'); const r3=Trips.start('SCH-02','D-102');
      const r4=Trips.start('SCH-01','D-101'); const r5=Trips.start('SCH-01','D-101');
      const ok=!r1.ok&&/no longer exists/.test(r1.error)&&!r2.ok&&/not assigned/.test(r2.error)&&!r3.ok&&r4.ok&&r4.trip.tripState==='In Progress'&&!r5.ok&&/already started/.test(r5.error);
      return {actual:[r1.error,r2.error,r3.error||'ok',r4.ok?'started':r4.error,r5.error].join(' | '),pass:ok}; });

  await wb('WB-06','Branch / path coverage (Trips.checkIn)','Stop check-in order, duplicate, delay and disruption path',
    'Start SCH-01; check in stop 3 first (out of order); stop 1 OK; stop 1 again; stop 2 with Breakdown; unknown stop','Out-of-order rejected; duplicate rejected; Breakdown sets trip "Delayed / Disrupted" and raises a notification',
    () => { Trips.start('SCH-01','D-101'); const t=Trips.activeForDriver('D-101'); const route=Routes.get('R-01');
      const a=Trips.checkIn({tripId:t.tripId,stopId:route.stops[2]}); const b=Trips.checkIn({tripId:t.tripId,stopId:route.stops[0]});
      const c=Trips.checkIn({tripId:t.tripId,stopId:route.stops[0]}); const n0=DB.getAllRecords('notifications').length;
      const d=Trips.checkIn({tripId:t.tripId,stopId:route.stops[1],busStatus:'Breakdown'}); const n1=DB.getAllRecords('notifications').length;
      const e=Trips.checkIn({tripId:t.tripId,stopId:'S-99'});
      const ok=!a.ok&&/travelling order/.test(a.error)&&b.ok&&!c.ok&&/already been recorded/.test(c.error)&&d.ok&&d.trip.tripState==='Delayed / Disrupted'&&n1===n0+1&&!e.ok;
      return {actual:`out-of-order:${a.ok}; first:${b.ok}; duplicate:${c.ok}; breakdown state:${d.trip&&d.trip.tripState}; notifications +${n1-n0}; unknown stop:${e.ok}`,pass:ok}; });

  await wb('WB-07','Loop testing (Trips.checkIn / nextStop over all stops)','Loop over route stops: 0, 1, many and all iterations',
    'Start SCH-01 (5 stops); check in every stop in order; then try a 6th check-in and end trip','nextStop null after 5; 6th check-in rejected; end succeeds; second end rejected',
    () => { Trips.start('SCH-01','D-101'); const t=Trips.activeForDriver('D-101'); const route=Routes.get('R-01'); const idx=[Trips.nextStop(t).index];
      route.stops.forEach(s=>{const r=Trips.checkIn({tripId:t.tripId,stopId:s}); if(!r.ok) throw new Error(r.error); const n=Trips.nextStop(Trips.get(t.tripId)); idx.push(n?n.index:'null');});
      const extra=Trips.checkIn({tripId:t.tripId}); const e1=Trips.end(t.tripId); const e2=Trips.end(t.tripId);
      return {actual:'nextStop index sequence '+idx.join('→')+'; extra:'+(extra.ok?'accepted':'rejected')+'; end:'+e1.ok+'/'+e2.ok,pass:idx.join()==='0,1,2,3,4,null'&&!extra.ok&&e1.ok&&!e2.ok}; });

  await wb('WB-08','Condition coverage (Trips.checkIn disrupted flag, Notifications.busStatusChanged)','Each bus status ⇒ notification type; unchanged status ⇒ none',
    'Call busStatusChanged for Delayed, Breakdown, Not in Service, On Time and an unchanged Delayed→Delayed','delay, breakdown, service notifications; none for On Time and unchanged',
    () => { const base=DB.getRecordById('buses','B-01'); const mk=s=>Object.assign({},base,{busStatus:s});
      const r=[Notifications.busStatusChanged(mk('Delayed'),'On Time'),Notifications.busStatusChanged(mk('Breakdown'),'On Time'),Notifications.busStatusChanged(mk('Not in Service'),'On Time'),Notifications.busStatusChanged(mk('On Time'),'Delayed'),Notifications.busStatusChanged(mk('Delayed'),'Delayed')];
      const types=r.map(x=>x?x.type:'none');
      return {actual:types.join(', '),pass:types.join()==='delay,breakdown,service,none,none'}; });

  await wb('WB-09','Boundary + branch (Schedules.conflicts)','Double-booking window: 29 min conflict, 30 min no conflict, midnight wrap',
    'Keep only SCH-01 (bus/driver at T) so other seeded entries cannot interfere; test new entries at T+29, T+30 on a shared day; and 23:50 vs 00:10','Conflict at 29 min, none at 30 min; midnight pair (20 min apart) conflicts',
    () => { ['SCH-02','SCH-03','SCH-04','SCH-05'].forEach(id=>DB.deleteRecord('schedules',id)); const s=Schedules.get('SCH-01'); const days=s.operatingDays; const f=m=>Schedules.conflicts({operatingDays:days,departureTime:ETA.addMinutes(s.departureTime,m),busId:s.busId,driverId:s.driverId});
      const c29=f(29), c30=f(30); DB.updateRecord('schedules','SCH-01',{departureTime:'23:50'});
      const mid=Schedules.conflicts({operatingDays:days,departureTime:'00:10',busId:s.busId,driverId:s.driverId});
      const ok=!!c29.bus&&!!c29.driver&&!c30.bus&&!c30.driver&&!!mid.bus;
      return {actual:`29 min: bus=${!!c29.bus},driver=${!!c29.driver}; 30 min: bus=${!!c30.bus},driver=${!!c30.driver}; midnight: ${!!mid.bus}`,pass:ok}; });

  await wb('WB-10','Branch coverage (Routes.addStop/moveStop/removeStop/remove)','Route stop management and delete protection',
    'moveStop first stop "up"; addStop duplicate; remove stop; delete route used by schedules/students','Top move rejected; duplicate rejected; removed stop also removed from schedule times; route delete blocked',
    () => { const up=Routes.moveStop('R-01','S-01','up'); const dup=Routes.addStop('R-01','S-01'); const rm=Routes.removeStop('R-01','S-10');
      const sch=Schedules.get('SCH-01'); const del=Routes.remove('R-01');
      const ok=!up.ok&&!dup.ok&&rm.ok&&!('S-10' in sch.stopTimes)&&!del.ok;
      return {actual:`move-up:${up.ok}; duplicate:${dup.ok}; removeStop timetable cleaned:${!('S-10' in sch.stopTimes)}; delete used route:${del.ok} (${del.error})`,pass:ok}; });

  await wb('WB-11','Statement + loop coverage (DB.nextId / createRecord / updateRecord / deleteRecord)','Data layer CRUD and ID generation loop (0, 1, many records)',
    'On empty collection call nextId; create 2 records; duplicate ID; update/delete missing ID','ID-001 → ID-002 → ID-003; duplicate throws; missing update=null; missing delete=false',
    () => { const a=DB.nextId('zzTest'); DB.createRecord('zzTest',{}); const b=DB.nextId('zzTest'); DB.createRecord('zzTest',{}); const c=DB.nextId('zzTest');
      let threw=false; try{DB.createRecord('zzTest',{id:'ID-001'});}catch(e){threw=true;}
      const u=DB.updateRecord('zzTest','NOPE',{x:1}); const d=DB.deleteRecord('zzTest','NOPE');
      return {actual:[a,b,c].join('→')+'; duplicate throws='+threw+'; update missing='+u+'; delete missing='+d,pass:a==='ID-001'&&b==='ID-002'&&c==='ID-003'&&threw&&u===null&&d===false}; });

  await wb('WB-12','Branch coverage (DB.readDocument error path)','Corrupted Local Storage is handled without crashing',
    'Write invalid JSON into the DB key; call DB.loadData(true); then hasData','loadData returns null, no exception thrown',
    () => { localStorage.setItem('unitransit.db.v1','{not json'); let threw=false,res; const orig=console.error; console.error=()=>{}; try{res=DB.loadData(true);}catch(e){threw=true;} console.error=orig;
      return {actual:'loadData='+res+', exception='+threw,pass:res===null&&!threw}; });

  await wb('WB-13','Path coverage (Auth.login)','All login branches: empty id, empty pw, unknown, deactivated, wrong pw, success, case-insensitive ID',
    'Call Auth.login with each input class','Seven distinct results; success stores session',
    () => { const r=[Auth.login('', 'x'),Auth.login('A-001',''),Auth.login('ghost','x'),Auth.login('25F-9900','student123'),Auth.login('A-001','bad'),Auth.login('a-001','admin123')];
      const ok=!r[0].ok&&!r[1].ok&&/No account/.test(r[2].error)&&/deactivated/.test(r[3].error)&&/Incorrect/.test(r[4].error)&&r[5].ok&&!!DB.getSession();
      return {actual:r.map(x=>x.ok?'OK':x.error.slice(0,22)).join(' | '),pass:ok}; });

  await wb('WB-14','Branch coverage (Utils.formatDuration/formatDays/relativeTime)','Formatting helpers incl. invalid values',
    'formatDuration(0,5,−5,75,−120); formatDays all/weekdays/empty/weekend; to12Hour("00:00","12:00","bad")','On schedule,+5 min,−5 min,+1 h 15 min,−2 h; Every day,Weekdays,No days selected,Weekends; 12:00 AM,12:00 PM,—',
    () => { const a=[0,5,-5,75,-120].map(Utils.formatDuration).join(','); const b=[Utils.formatDays(Utils.DAY_KEYS),Utils.formatDays(['Mon','Tue','Wed','Thu','Fri']),Utils.formatDays([]),Utils.formatDays(['Sat','Sun'])].join(','); const c=['00:00','12:00','bad'].map(Utils.to12Hour).join(',');
      return {actual:a+' ; '+b+' ; '+c,pass:a==='On schedule,+5 min,−5 min,+1 h 15 min,−2 h'&&b==='Every day,Weekdays,No days selected,Weekends'&&c==='12:00 AM,12:00 PM,—'}; });

  await wb('WB-15','Condition coverage (ETA.isStale, ETA.isOperatingToday)','Stale-update rule: 4 min fresh, 6 min stale, no timestamp stale',
    'isStale at now−4 min, now−6 min, null; isOperatingToday for listed/unlisted day','false, true, true; true/false',
    () => { const t=m=>new Date(Date.now()-m*60000).toISOString(); const a=[ETA.isStale(t(4)),ETA.isStale(t(6)),ETA.isStale(null)]; const s={operatingDays:['Mon']}; const b=[ETA.isOperatingToday(s,'Mon'),ETA.isOperatingToday(s,'Tue')];
      return {actual:a.join(',')+' ; '+b.join(','),pass:a.join()==='false,true,true'&&b.join()==='true,false'}; });

  await wb('WB-16','Statement coverage (Trips.cancelForSchedule / Schedules.cancel)','Cancelling a schedule with an active trip',
    'Start SCH-01; cancel SCH-01 via Schedules.cancel; cancel again; try to start cancelled schedule','Trip becomes Cancelled; notification raised; second cancel rejected; start rejected',
    () => { Trips.start('SCH-01','D-101'); const t=Trips.activeForDriver('D-101'); const n0=DB.getAllRecords('notifications').length; const c1=Schedules.cancel('SCH-01','test'); const c2=Schedules.cancel('SCH-01','test'); const st=Trips.get(t.tripId).tripState; const r=Trips.start('SCH-01','D-101'); const n1=DB.getAllRecords('notifications').length;
      return {actual:`cancel1=${c1.ok}; cancel2=${c2.ok}; trip=${st}; notifications +${n1-n0}; start cancelled=${r.ok}`,pass:c1.ok&&!c2.ok&&st==='Cancelled'&&n1>n0&&!r.ok}; });

  await T('BB-16','Boundary','Boundary value analysis (announcement message 10–500 chars)','Admin announcement: message 9 and 10 chars; student sees it',
    'Admin → Announcements; publish message of 9 chars, then 10 chars to All students; login as student and open Notifications','9 chars rejected; 10 chars published and visible to student',
    async p => {
      await loginOk(p,'A-001','admin123','/admin/dashboard.html'); await p.goto(BASE+'/admin/announcements.html'); await p.waitForSelector('#announce-form');
      await p.fill('#announce-form [name=title]','Exam day'); await p.fill('#announce-form [name=message]','123456789'); await p.click('#announce-form button[type=submit]');
      const e9=await txt(p,'#announce-form [data-error-for=message]');
      await p.fill('#announce-form [name=message]','Bus 14 will leave 10 min early'); await p.click('#announce-form button[type=submit]'); await p.waitForTimeout(400);
      await p.screenshot({path:EV+'bb16-announcement.png'});
      await p.evaluate(()=>localStorage.removeItem('unitransit.session.v1'));
      await loginOk(p,'25F-6503','student123','/student/dashboard.html'); await p.goto(BASE+'/student/notifications.html'); await p.waitForTimeout(400);
      const seen=(await p.locator('body').innerText()).includes('Exam day');
      return {actual:'9 chars error="'+e9+'"; student sees announcement='+seen, pass:/at least 10/.test(e9)&&seen}; });

  await T('BB-17','Use case','Use-case based (Issue reporting life-cycle)','Student reports issue; Administrator responds; student sees status and response',
    'Student submits report; Admin → Issue reports → Review → status Resolved + response; student reopens Issues page','Report stored as Open; after review student sees Resolved and the response text',
    async p => {
      await loginOk(p,'25F-6503','student123','/student/dashboard.html'); await p.goto(BASE+'/student/issues.html'); await p.waitForSelector('#issue-form');
      await p.selectOption('#issue-form [name=category]','Crowding'); await p.fill('#issue-form [name=description]','The bus on route R-02 was overcrowded at the Main Gate.');
      await p.click('#issue-form button[type=submit]'); await p.waitForTimeout(400);
      const st=await p.evaluate(()=>{const r=JSON.parse(localStorage.getItem('unitransit.db.v1')).issueReports; return r[r.length-1].status;});
      await p.evaluate(()=>localStorage.removeItem('unitransit.session.v1'));
      await loginOk(p,'A-001','admin123','/admin/dashboard.html'); await p.goto(BASE+'/admin/issues.html'); await p.waitForSelector('[data-review]');
      await p.locator('[data-review]').first().click(); await p.waitForSelector('.modal form');
      await p.selectOption('.modal [name=status]','Resolved'); await p.fill('.modal [name=response]','Extra bus added in the morning.'); await p.click('.modal button[type=submit]'); await p.waitForTimeout(400);
      await p.evaluate(()=>localStorage.removeItem('unitransit.session.v1'));
      await loginOk(p,'25F-6503','student123','/student/dashboard.html'); await p.goto(BASE+'/student/issues.html'); await p.waitForTimeout(400);
      const body=await p.locator('body').innerText(); await p.screenshot({path:EV+'bb17-issue-resolved.png'});
      return {actual:'initial status='+st+'; student sees Resolved='+/Resolved/.test(body)+'; sees response='+body.includes('Extra bus added'), pass:st==='Open'&&/Resolved/.test(body)&&body.includes('Extra bus added')}; });

  await T('BB-18','Positive','Smoke test (all screens)','All 18 screens (student 5, driver 3, admin 10) load without script errors',
    'Login as each role and open every page of that role','No JavaScript exception; page shell rendered on every screen',
    async p => {
      const pages={'25F-6503/student123':['student/dashboard','student/routes','student/tracking','student/notifications','student/issues'],'D-101/driver123':['driver/dashboard','driver/my-route','driver/active-trip'],'A-001/admin123':['admin/dashboard','admin/students','admin/drivers','admin/buses','admin/routes','admin/stops','admin/schedules','admin/monitoring','admin/announcements','admin/issues']};
      let n=0,bad=[];
      for(const k of Object.keys(pages)){ const [id,pw]=k.split('/'); await p.goto(BASE+'/login.html'); await p.evaluate(()=>localStorage.removeItem('unitransit.session.v1')); await p.goto(BASE+'/login.html');
        await p.fill('#login-id',id); await p.fill('#login-password',pw); await p.click('button[type=submit]'); await p.waitForURL('**/dashboard.html');
        for(const pg of pages[k]){ p._errors.length=0; await p.goto(BASE+'/'+pg+'.html'); await p.waitForTimeout(350); n++;
          const shell=await p.locator('.content, main, .shell, #shell > *').count(); if(p._errors.length||!shell||!p.url().includes(pg)) bad.push(pg+(p._errors.length?' ['+p._errors[0]+']':'')); } }
      return {actual:n+' pages opened; failures: '+(bad.length?bad.join('; '):'none'), pass:bad.length===0}; });

  await browser.close();

  /* ---------- coverage summary ---------- */
  const rows=[]; let tc=0,tt=0,fh=0,ft=0;
  Object.keys(cov).sort().forEach(n=>{ const c=cov[n]; let tot=0,hit=0; for(let i=0;i<c.src.length;i++){ if(!/\s/.test(c.src[i])){tot++; if(c.covered[i])hit++;} }
    let f=0,fhit=0; c.fnKeys.forEach(v=>{f++; if(v)fhit++;}); rows.push({file:n,statementsPct:+(100*hit/tot).toFixed(1),functions:f,functionsHit:fhit,functionsPct:f?+(100*fhit/f).toFixed(1):100});
    tc+=hit;tt+=tot;fh+=fhit;ft+=f; });
  const summary={totalPct:+(100*tc/tt).toFixed(1),functionsPct:+(100*fh/ft).toFixed(1),files:rows};
  fs.writeFileSync(path.join(__dirname,'results.json'),JSON.stringify({results,coverage:summary},null,2));
  const p=results.filter(r=>r.status==='Pass').length; console.log(`\nTOTAL ${results.length}  PASS ${p}  FAIL ${results.length-p}`); console.log(JSON.stringify(summary,null,1));
})();
