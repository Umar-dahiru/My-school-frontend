import { mkdir } from 'node:fs/promises';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const output='artifacts/report-card-settings';
await mkdir(output,{recursive:true});
const settings={
  version:1,
  designByLevel:{nursery:'nursery-ratings',primary:'classic-green',jss:'classic-green',sss:'classic-green'},
  look:{accent:'#2f7a5f',textSize:'normal'},
  show:{photo:false,verificationQr:false,stamp:false,watermark:false,pageBorder:false,attendance:true,resultSummary:true,gradeKey:true,schoolSummary:false,affective:false,psychomotor:false,comments:true,nextTermAndFees:true,position:true,promotion:true,classSize:true,classAverage:false,subjectPosition:false,remarkColumn:true,ca3Column:true},
  footerText:'',
};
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
      if(route.request().method()==='PUT'){
        const body=route.request().postDataJSON();
        await route.fulfill({status:200,contentType:'application/json',headers:cors,body:JSON.stringify({...body,version:2})});
      }else await route.fulfill({status:200,contentType:'application/json',headers:cors,body:JSON.stringify({sections:['Nursery','Primary','JSS','SSS'],reportCardSettings:settings,period:{year:'2026/2027',term:'First Term'},fees:{}})});
      return;
    }
    if(url.pathname.endsWith('/settings')){await route.fulfill({status:200,contentType:'application/json',headers:cors,body:JSON.stringify({logo:null,schoolName:'Sample School'})});return;}
    if(url.pathname.includes('/public/branding')){await route.fulfill({status:200,contentType:'application/json',headers:cors,body:JSON.stringify({logo:null})});return;}
    await route.continue();
  });
  await page.goto('http://127.0.0.1:4173/scripts/report-card-settings-screenshot.html');
  await page.getByText('Report cards',{exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelectorAll('[data-testid="report-design-thumbnail"]').length===4,{timeout:60000});
  await page.screenshot({path:output+'/settings-top-360.png'});
  const levelSelect=page.locator('label').filter({hasText:'Primary'}).locator('select');
  await levelSelect.selectOption('classic-green');
  await page.getByText('Behaviour',{exact:true}).scrollIntoViewIfNeeded();
  await page.screenshot({path:output+'/settings-middle-360.png'});
  await page.getByText('Look',{exact:true}).scrollIntoViewIfNeeded();
  await page.screenshot({path:output+'/settings-bottom-360.png'});
  await page.getByRole('switch',{name:'Attendance summary'}).click();
  await page.getByTestId('report-card-preview').click();
  await page.getByRole('button',{name:'Preview with a real student'}).waitFor({timeout:30000});
  await page.locator('canvas').first().waitFor({timeout:10000}).catch(()=>{});
  await page.screenshot({path:output+'/preview-attendance-off-360.png'});
}finally{
  await browser.close();
  await vite.close();
}
