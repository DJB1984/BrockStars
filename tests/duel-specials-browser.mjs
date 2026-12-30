// Use the real keyboard binding on both sides of a multiplayer ring.
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser = await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-features=WebRtcHideLocalIpsWithMdns']});
const base = process.env.TEST_BASE_URL ?? 'http://localhost:5174';
const errors = [], failed = [];
const cases = [
  ['bigred','sprintSlam',48,900],
  ['mason','grapple',23,3150],
  ['mark','squisher',20,2000],
  ['james','bellow',110,950],
  ['titus','takedown',25,1200],
  ['ben','guzzle',65,1200],
  ['clayton','enraged',75,900],
  ['anand','randomThrow',72,1200],
  ['tj','personalConduct',25,1000],
  ['anand','randomThrow',60,1950,0.5],
  ['anand','randomThrow',65,1200,0.8],
];
try {
  for (const [index,[character,move,gap,wait,roll=0]] of cases.entries()) {
    const pages = await Promise.all([0,1].map(async i => {
      const page = await browser.newPage({viewport:{width:1280,height:720}});
      page.setDefaultTimeout(10000);
      page.on('pageerror',e => { errors.push(e.message); console.log(e.message); });
      const char = i === index%2 ? character : 'titus';
      await page.goto(base+'/?level=brock_basement&character='+char);
      await page.waitForFunction(() => !!window.pixelforgePlay?.player?.combat);
      if (char==='tj') {
        await page.evaluate(async () => {
          const url = p => performance.getEntriesByType('resource').find(e=>new URL(e.name).pathname===p)?.name ?? p;
          const {tjUnlock,TJ_FLOORS} = await import(url('/src/tjUnlock.js'));
          const {levelShowers} = await import(url('/src/showers.js'));
          for (const level of TJ_FLOORS) tjUnlock.visitFloor(level);
          tjUnlock.recordDamage(50);
          const {showers}=levelShowers('brock3');
          for (const s of showers.filter(s=>s.room===showers[0].room)) tjUnlock.recordShower('brock3',s.id);
          tjUnlock.finishMeeting();
          pixelforgePlay.scene.scene.restart({level:'brock_basement',character:'tj'});
        });
      }
      await page.waitForFunction(c=>pixelforgePlay.player.texture.key===c,char);
      return page;
    }));
    const [host,guest]=pages, attacker=pages[index%2], target=pages[1-index%2];
    const room=await host.evaluate(async roll=>{
      await brockNet.host({name:'West',level:'brock_basement'});
      brockNet.arena.anandThrows.random=()=>roll;
      return brockNet.room;
    },roll);
    await guest.evaluate(room=>brockNet.join({name:'East',room}),room);
    for (const [i,page] of pages.entries()) {
      await page.waitForFunction(()=>brockNet.count===2);
      await page.evaluate(i=>pixelforgePlay.player.body.reset(535+i*80,400),i);
      await host.waitForFunction(n=>brockNet.combatState.ring.length===n,i+1);
    }
    for (const [i,page] of pages.entries()) {
      await page.waitForFunction(()=>brockNet.combatState.duel?.elapsed>120);
      await page.evaluate(x=>pixelforgePlay.player.body.reset(x,400),576+(i-0.5)*gap);
    }
    const source = await attacker.evaluate(()=>brockNet.id);
    const victim = await target.evaluate(()=>brockNet.id);
    await host.waitForTimeout(350);
    await Promise.all(pages.map(page=>page.evaluate(({source,victim})=>{
      window.results={};
      brockNet.on('combat',s=>{
        const a=s.fighters[source], b=s.fighters[victim];
        if(!a || !b) return;
        const r=window.results;
        if(a.attack) r.attack=a.attack.name;
        if(a.enraged) r.enraged=true;
        if(a.guzzle) r.guzzle=true;
        if(b.stun) r.stun=true;
        if(b.held) r.held=true;
        if(b.bruise) r.bruised=true;
        if(b.knockdown) r.down=true;
        if(b.attackLock) r.lock=true;
        if(s.anandThrows?.impacts.length) r.impact=s.anandThrows.impacts[0].kind;
        r.damage=b.maxHealth-b.health;
      });
    },{source,victim})));
    await attacker.keyboard.down('s');
    await attacker.waitForTimeout(140);
    await attacker.keyboard.up('s');
    await attacker.waitForTimeout(Math.min(wait-140,move==='randomThrow'?180:550));
    await attacker.screenshot({path:'previews/duel-'+move+(roll||'')+'.png'});
    await attacker.waitForTimeout(Math.max(200,wait-680));
    const results=await Promise.all(pages.map(page=>page.evaluate(()=>window.results)));
    console.log(move,JSON.stringify(results));
    for (const r of results) {
      const ok={sprintSlam:r.stun && r.damage>0,grapple:r.held && r.damage>0,bellow:r.stun && r.damage>0,
        squisher:r.held && r.bruised && r.damage===15,
        takedown:r.down && r.damage>0,guzzle:r.guzzle,enraged:r.enraged,randomThrow:r.impact===['pizza','soda','macbook'][Math.floor(roll*3)] && r.damage>0,personalConduct:r.lock};
      if (r.attack!==move || !ok[move]) failed.push(move);
    }
    for (const page of pages.reverse()) await page.close();
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(failed,[]);
} finally { await browser.close(); }
