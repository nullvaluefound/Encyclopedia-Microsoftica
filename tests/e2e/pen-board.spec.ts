import {expect,test,type Page} from '@playwright/test';
import {startAtlas} from './navigation';
import {createRequire} from 'node:module';

const axePath=createRequire(import.meta.url).resolve('axe-core/axe.min.js');
async function audit(page:Page){
  const issues=await page.evaluate(async()=>{
    const {axe}=window as unknown as {axe:{run(root:Document,options:{runOnly:string[]}):Promise<{
      violations:{id:string;nodes:{target:string[];failureSummary:string}[]}[]
    }>}};
    const {violations}=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']});
    return violations.map(v=>[v.id,v.nodes.slice(0,2).map(n=>[n.target,n.failureSummary])]);
  });
  expect(issues).toEqual([]);
}


async function home(page:Page,width:number,plain=false,manual=true){
  test.setTimeout(70000);
  await page.setViewportSize({width,height:width>825?768:740});
  await page.emulateMedia({reducedMotion:manual?'reduce':'no-preference'});
  await page.addInitScript({path:axePath});
  await startAtlas(page);
  if(plain)await page.getByRole('button',{name:'Plain editor',exact:true}).click();
  const panel=page.locator('dialog[open]');
  const search=page.locator('#global-search');
  await search.fill('drawing board');
  await expect(page.locator('#search-results [role=option]').first()).toContainText('GDI drawing');
  await search.press('Enter');
  const board=panel.locator('.pen-board');
  await expect(board).toBeVisible();
  const button=(name:string)=>board.getByRole('button',{name,exact:true});
  const option=(name:string)=>board.getByRole('combobox',{name,exact:true});
  const drawing=board.locator('.pb-draw');
  const code=board.getByLabel('Drawing code',{exact:true});
  const status=board.getByRole('status');
  const source=()=>plain?code.inputValue():code.textContent();
  const choose=async(x:number,y:number)=>{
    const dimensions=await drawing.evaluate(el=>[el.clientWidth,el.clientHeight] as const);
    await drawing.click({position:{x:(x+.5)*dimensions[0]/9,y:(y+.5)*dimensions[1]/9}});
  };
  const check=async()=>{
    await expect(panel).toHaveCount(1);
    expect(await panel.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    const problems=await board.locator('button:visible,select:visible,a:visible,summary:visible').evaluateAll(nodes=>nodes.flatMap(el=>{
      const box=el.getBoundingClientRect();
      if(Math.min(box.width,box.height)>=43.95&&el.scrollWidth-el.clientWidth<=1)return [];
      return [el.getAttribute('aria-label')??el.textContent];
    }));
    expect(problems).toEqual([]);
    await audit(page);
  };
  return {panel,board,button,option,drawing,code,status,source,choose,check};
}

for(const width of [1366,320]){
  test('draw, edit and replay the same GDI calls in every binding at '+width,async({page})=>{
    const {panel,board,button,option,drawing,code,status,source,choose,check}=await home(page,width);
    await expect(code).toContainText('LineTo');
    await expect(status).toContainText('2 lines');
    await expect(button('Replay')).toHaveCount(0);
    await check();
    await option('Drawing example').selectOption('Blank');
    await expect(status).toContainText('Starting position');
    await expect(button('Move')).toHaveAttribute('aria-pressed','true');
    await choose(1,7);
    await expect(status).toContainText('MoveToEx');
    await expect(button('Line')).toHaveAttribute('aria-pressed','true');
    await choose(4,1);
    await choose(7,7);
    await choose(1,7);
    await expect(drawing.locator('.pb-stroke')).toHaveCount(3);
    await button('Read position').click();
    const draft=await source();
    expect(draft).toContain('gdi32.MoveToEx(dc, 1, 7');
    await expect(status).toContainText('(1, 7)');
    await expect(button('Check goal')).toBeEnabled();
    await expect(board).not.toContainText('Goal met');
    for(const language of ['c','rust','csharp','powershell','python']){
      await option('Drawing language').selectOption(language);
      await expect(drawing.locator('.pb-stroke')).toHaveCount(3);
      await expect(status).toContainText('GetCurrentPositionEx');
      await expect(status).toContainText('Step 5 / 5');
      await expect.poll(source).toContain('LineTo');
    }
    await expect.poll(source).toBe(draft);
    await option('Drawing step').selectOption('1');
    await button('Replace step').click();
    await option('Y').selectOption('7');
    await button('Replace (4, 7)').click();
    await expect.poll(source).toContain('4, 7');
    await button('Check goal').click();
    await expect(status).toContainText('Try three connected sides');
    await button('Undo').click();
    await expect.poll(source).toBe(draft);
    await button('Check goal').click();
    await expect(status).toContainText('Goal reached');
    await expect(board).toContainText('Goal met');
    await button('Restart drawing').click();
    await expect(drawing.locator('.pb-stroke')).toHaveCount(0);
    await button('Step').press('Enter');
    await expect(drawing.locator('.pb-lift')).toBeVisible();
    await button('Step').press('Enter');
    await expect(drawing.locator('.pb-stroke')).toHaveCount(1);
    await button('Previous step').press('Enter');
    await expect(status).toContainText('Step 1 / 5');
    await board.locator('summary').click();
    await expect(board.getByRole('link')).toHaveCount(5);
    await check();
    await button('Open pen program').click();
    await expect(panel.getByLabel('Multi-call lab',{exact:true})).toHaveValue('text');
    await expect(panel.getByLabel('Program editor')).toHaveText(draft??'');
    await panel.getByRole('button',{name:'Draw on grid'}).click();
    await expect(board).toBeVisible();
    await option('Drawing example').selectOption('House');
    await expect(status).toContainText('Step 12 / 12');
    await check();
    await button('Back to program').click();
    await expect(panel.getByRole('button',{name:'Draw on grid'})).toBeFocused();
    await expect(panel.getByLabel('Program editor')).toContainText('dc, 5, 5');
    await panel.getByRole('button',{name:'Undo',exact:true}).click();
    await expect(panel.getByLabel('Program editor')).toHaveText(draft??'');
  });
}

test('the grid follows the keyboard and the plain editor protects invalid code until fixed',async({page})=>{
  const {board,button,option,drawing,code,status,source,check}=await home(page,1366,true);
  await option('Drawing example').selectOption('Blank');
  await drawing.focus();
  await drawing.press('Home');
  await drawing.press('ArrowUp');
  await drawing.press('Space');
  await expect.poll(source).toContain('dc, 0, 6');
  await drawing.press('End');
  await drawing.press('ArrowDown');
  await drawing.press('Enter');
  await expect.poll(source).toContain('dc, 8, 7');
  await expect(status).toContainText('1 line');
  const prior=await source();
  await code.fill('gdi32.LineTo(dc, 8, 9)');
  await expect(board.getByRole('alert')).toContainText('Y 0–8');
  await expect(drawing).toHaveAttribute('aria-disabled','true');
  await expect(option('Drawing language')).toBeDisabled();
  await drawing.press('Enter');
  await expect(code).toHaveValue('gdi32.LineTo(dc, 8, 9)');
  await check();
  await code.press('Control+z');
  await expect(code).toHaveValue(prior??'');
  await code.fill('gdi32.LineTo(dc, 7, 2)');
  await expect(status).toContainText('TRUE · (7, 2)');
  await expect(drawing.locator('.pb-stroke')).toHaveCount(1);
  await button('Read position').click();
  await expect(status).toContainText('Step 2 / 2');
  await code.press('Control+Enter');
  await expect(status).toContainText('Try three connected sides');
  await code.fill(Array(16).fill('gdi32.LineTo(dc, 7, 2)').join('\n'));
  await expect(button('Read position')).toBeDisabled();
  await expect(drawing).toHaveAttribute('aria-disabled','true');
  await button('Replace step').click();
  await button('Read position').click();
  await expect(status).toContainText('15 lines');
  await expect(status).toContainText('Step 16 / 16');
  await check();
});

test('GDI playback pauses during editing and switches to manual steps with reduced motion',async({page})=>{
  const {button,option,status,drawing,code}=await home(page,390,false,false);
  await option('Drawing example').selectOption('Spiral');
  await option('Drawing speed').selectOption('2');
  await button('Replay').click();
  await expect(button('Pause')).toBeVisible();
  // Horizontal SVG strokes have a zero-height bounding box. Inspect the
  // visible drawing surface and the painted segment's actual geometry.
  await expect(drawing).toBeVisible();
  const first=drawing.locator('.pb-stroke').first();
  await expect(first).toBeAttached();
  await expect(first).toHaveAttribute('x2','340');
  expect(await first.evaluate(el=>(el as SVGLineElement).getTotalLength())).toBe(320);
  await expect(first).toHaveCSS('visibility','visible');
  await expect(first).not.toHaveCSS('stroke','none');
  await code.focus();
  await expect(button('Play')).toBeVisible();
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(button('Play')).toHaveCount(0);
  await option('Drawing example').selectOption('Star');
  await button('Restart drawing').click();
  await button('Step').click();
  await expect(status).toContainText('Step 1 / 7');
  await button('Step').click();
  await expect(drawing.locator('.pb-stroke')).toHaveCount(1);
  await expect(drawing.locator('.pb-stroke')).toHaveCSS('animation-name','none');
});
