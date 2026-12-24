import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
const {chromium,expect}=await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright/test');
const url=process.env.DXFER_QA_URL ?? 'http://127.0.0.1:5049';
assert.ok(['127.0.0.1','dxferdev.sync.harrisonmetals.com'].includes(new URL(url).hostname));
const output=process.env.DXFER_SCREENSHOTS ?? '/tmp/dxfer-clipboard';await mkdir(output,{recursive:true});
const native=text=>{const a=text.trim().split(/\r?\n/);let hex='';for(let i=0;i<a.length;i+=2)if(a[i].trim()==='310')hex+=a[i+1].trim();return JSON.parse(Buffer.from(hex,'hex'));};

const browser=await chromium.launch({headless:true});
try {
 const page=await browser.newPage({viewport:{width:1430,height:980},extraHTTPHeaders:{'X-DXFER-API-Key':process.env.DXFER_QA_API_KEY}});
 page.setDefaultTimeout(10000);page.on('dialog',d=>d.accept());
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error' && /unhandled|circuit|exception/i.test(m.text()))errors.push(m.text());});
 await page.goto(url);await page.waitForFunction(()=>document.querySelector('input[type=file]')?._blazorInputFileNextFileId!==undefined);
 const canvas=page.locator('canvas.drawing-canvas');
 const tool=async name=>{await page.getByRole('button',{name,exact:true}).click();await page.waitForTimeout(150);};
 const menu=async name=>{await tool('Open application menu');await page.getByRole('button',{name:'File',exact:true}).hover();await tool(name);};
 const load=async(buffer,count=4)=>{await menu('New drawing');await expect(canvas).toHaveAttribute('data-entity-count','0');await page.locator('input[type=file]').setInputFiles({name:'clipboard.dxf',mimeType:'application/dxf',buffer:Buffer.from(buffer)});await expect(canvas).toHaveAttribute('data-entity-count',String(count));await tool('Fit extents');await expect(canvas).toHaveAttribute('data-active-tool','select');};
 const download=async name=>{const pending=page.waitForEvent('download');await menu('Download DXF');const text=await readFile(await(await pending).path(),'utf8');await writeFile(`${output}/${name}.dxf`,text);return {text,doc:native(text)};};
 const screen=p=>canvas.evaluate((c,p)=>({x:c.getBoundingClientRect().left+p.x*+c.dataset.scale+ +c.dataset.offsetX,y:c.getBoundingClientRect().top-p.y*+c.dataset.scale+ +c.dataset.offsetY}),p);
 const click=async(p,button='left')=>{const s=await screen(p);await page.mouse.click(s.x,s.y,{button});await page.waitForTimeout(240);};

 const shot=name=>page.screenshot({path:`${output}/${name}.png`});
 const count=n=>expect(canvas).toHaveAttribute('data-entity-count',String(n));
 const selected=n=>expect(canvas).toHaveAttribute('data-selected-count',String(n));
 const panel=page.getByRole('group',{name:'Paste anchor'});
 const preview=async()=>{await page.keyboard.press('Control+v');await expect(panel).toBeVisible();await expect(canvas).toHaveAttribute('data-active-tool','paste');};
 const near=async(p,place=true)=>{const s=await screen(p);await page.mouse.move(s.x+2,s.y+3,{steps:5});if(place)await page.mouse.click(s.x+2,s.y+3);};
 const same=(point,x,y)=>assert.ok(Math.hypot(point.x-x,point.y-y)<1e-6,`${JSON.stringify(point)} expected (${x},${y})`);
 const fixture=[0,'SECTION',2,'HEADER',9,'$INSUNITS',70,1,0,'ENDSEC',0,'SECTION',2,'ENTITIES',
  0,'LINE',8,'PARTS',10,2,20,2,11,8,21,6,
  0,'CIRCLE',8,'0',10,16,20,10,40,1,
  0,'POINT',8,'0',10,0,20,0,0,'POINT',8,'0',10,22,20,14,
  0,'ENDSEC',0,'EOF',''].join('\n');
 try {
  console.log(await page.locator('.app-brand').getAttribute('title'));
  await load(fixture);
  await click({x:3.5,y:3});
  await selected(1);
  await page.keyboard.press('Control+c');
  await preview();
  await expect(panel.getByRole('button',{name:'Center anchor',exact:true})).toHaveAttribute('aria-pressed','true');
  await near({x:16,y:10},false);
  await shot('ghost');
  await count(4);
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await count(4);
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
  await preview();
  await tool('Top left anchor');
  await near({x:16,y:10});
  await count(5);
  await expect(panel).toHaveCount(0);
  await selected(1);
  const first=await download('top-left');
  const line=first.doc.entities.at(-1);
  same(line.start,16,6);same(line.end,22,10);
  same(first.doc.entities[0].start,2,2);same(first.doc.entities[0].end,8,6);
  assert.equal(first.doc.constraints.length,0);
  await tool('Undo');await count(4);
  await tool('Redo');await count(5);
  await tool('Undo');await count(4);
  await tool('Paste');
  await tool('Pick anchor on preview');
  await near({x:8,y:6},false);
  await shot('pick');
  await near({x:8,y:6});await count(4);
  await expect(panel).toBeVisible();
  await near({x:16,y:10},false);
  await shot('move');
  await near({x:16,y:10});
  await count(5);
  await selected(1);
  const custom=await download('custom');
  same(custom.doc.entities.at(-1).start,10,6);same(custom.doc.entities.at(-1).end,16,10);
  await load(custom.text,5);
  const reopened=await download('reopened');
  assert.deepEqual(reopened.doc.entities,custom.doc.entities);
  console.log('PASS imported edge, cancel, snapped preset, single Undo/Redo, picked endpoint and native reopen');

  assert.equal(custom.doc.metadata.entityStyles[custom.doc.entities.at(-1).id].layerName,'PARTS');
  await tool('Layer PARTS');
  const field=page.getByRole('textbox',{name:'Layer name',exact:true});
  await field.focus();
  await page.keyboard.press('Control+a');await page.keyboard.press('Control+c');await page.keyboard.press('Control+v');
  await expect(field).toBeFocused();await expect(panel).toHaveCount(0);
  await count(5);
  await tool('Select all on layer');await selected(2);
  await expect(page.locator('[aria-label="Selected: 2"]')).toBeVisible();
  await tool('Copy');await preview();await tool('Cancel paste');
  await count(5);await expect(panel).toHaveCount(0);
  await tool('Tool hotkeys');
  const settings=page.getByRole('dialog',{name:'Tool hotkey settings'});
  for (const [label,key] of [['Copy','Ctrl+C'],['Paste','Ctrl+V']]) {
    await settings.getByRole('searchbox',{name:'Search hotkeys'}).fill(label.toLowerCase());
    await expect(settings.getByRole('textbox',{name:label+' hotkey',exact:true})).toHaveValue(key);
  }
  await tool('Close tool hotkey settings');
  await expect(settings).toHaveCount(0);
  console.log('PASS text editing, selected count, toolbar copy/cancel and discoverable shortcuts');
  await page.setViewportSize({width:910,height:768});
  await menu('New drawing');await count(0);
  await tool('Line');await click({x:-3,y:-1});await click({x:3,y:2});
  await count(1);await page.keyboard.press('Escape');await expect(canvas).toHaveAttribute('data-active-tool','select');
  await expect(page.locator('.dxfer-command-prompt')).toContainText('Selection active');
  await click({x:-1.5,y:-.25});
  await selected(1);await page.keyboard.press('Control+c');await preview();
  const bounds=await panel.boundingBox(),area=await canvas.boundingBox();
  assert.ok(bounds.x>=area.x && bounds.y>=area.y && bounds.x+bounds.width<=area.x+area.width && bounds.y+bounds.height<=area.y+area.height);
  await near({x:0,y:0},false);
  await shot('narrow');
  await page.keyboard.press('Control+z');
  await expect(panel).toHaveCount(0);await count(1);
  await preview();await near({x:0,y:0});await count(2);await selected(1);
  const pasted=await download('native');
  const [a,b]=pasted.doc.entities;
  assert.notEqual(a.id,b.id);
  same({x:b.start.x+b.end.x,y:b.start.y+b.end.y},0,0);
  same({x:b.end.x-b.start.x,y:b.end.y-b.start.y},a.end.x-a.start.x,a.end.y-a.start.y);
  await tool('Undo');await count(1);
  await tool('Redo');await count(2);
  console.log('PASS native line, narrow layout, Ctrl+Z cancel, center snap to origin and Undo/Redo');
  assert.deepEqual(errors,[]);
 } catch(e) {
  console.log('errors',errors,await canvas.evaluate(c=>[c.dataset.selectedKeys,c.dataset.activeTool,c.dataset.lastDotnetCallback]));
  await shot('failure');
  throw e;
 }
} finally {await browser.close();}
