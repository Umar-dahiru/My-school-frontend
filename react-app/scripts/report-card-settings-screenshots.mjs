import { mkdir } from 'node:fs/promises';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const output='artifacts/report-card-settings';
await mkdir(output,{recursive:true});
const vite=await createServer({server:{host:'127.0.0.1',port:4173,strictPort:true}});
await vite.listen();
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try{
  const page=await browser.newPage({viewport:{width:360,height:800},deviceScaleFactor:1});
  page.on('pageerror',error=>console.error('Browser page error:',error.message));
  page.on('console',message=>{if(message.type()==='error')console.error('Browser console error:',message.text());});
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,PUT,OPTIONS','access-control-allow-headers':'content-type,authorization'};
    if(route.request().method()==='OPTIONS'){await route.fulfill({status:204,headers:cors});return;}
    if(url.pathname.endsWith('/report-settings')){
      await route.fulfill({status:200,contentType:'application/json',headers:cors,body:JSON.stringify({
        sections:['Nursery','Primary','JSS','SSS'],
        header:{title:'Student Report Card',motto:'Excellence in Learning',phone:'08000000000',email:'info@example.test',showLogo:true},
        period:{termBegins:'2026-09-14',schoolCloses:'2026-12-18',nextTermBegins:'2027-01-11',notice:'Welcome to the new term.'},
        fees:{Nursery:{amount:25000,note:'Pay at the school office.'},Primary:{amount:30000,note:''},JSS:{amount:35000,note:''},SSS:{amount:40000,note:''}},
        levels:{Nursery:{principalName:'Principal'},Primary:{principalName:'Principal'},JSS:{principalName:'Principal'},SSS:{principalName:'Principal'}}
      })});
      return;
    }
    if(url.pathname.endsWith('/report-settings/header')||url.pathname.endsWith('/report-settings/period')||url.pathname.includes('/report-settings/signature/')){
      await route.fulfill({status:200,contentType:'application/json',headers:cors,body:JSON.stringify({saved:true})});
      return;
    }
    await route.continue();
  });
  await page.goto('http://127.0.0.1:4173/scripts/report-card-settings-screenshot.html');
  await page.getByText('School report details',{exact:false}).first().waitFor();
  await page.screenshot({path:output+'/report-settings-collapsed-360.png'});
  await page.locator('summary').filter({hasText:'School report details'}).click();
  await page.getByText('Report heading and term dates',{exact:false}).waitFor();
  await page.screenshot({path:output+'/report-settings-header-360.png'});
  const jssSection=page.locator('details').filter({has:page.locator('summary').getByText('JSS',{exact:true})}).first();
  await jssSection.locator('summary').click();
  await jssSection.getByText('Next term school fees',{exact:false}).waitFor({state:'visible'});
  await page.screenshot({path:output+'/report-settings-jss-360.png'});
}finally{
  await browser.close();
  await vite.close();
}
