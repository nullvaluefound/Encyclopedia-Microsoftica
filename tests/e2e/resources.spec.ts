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

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});

const examples=[
  {id:'caching',model:'sharedRead',at:1,state:'Sharing conflict',answer:'ERROR_SHARING_VIOLATION',
    before:'None',last:'End confirmed',maximum:6,language:'python'},
  {id:'memory',model:'reservation',at:4,state:'RegionSize from page 0 · 8 KiB',answer:'MEM_COMMIT · 8 KiB',
    before:'use VirtualQuery to inspect it',last:'No pages held',maximum:7,language:'rust'},
  {id:'registry',model:'settingRead',at:2,state:'2 of 4 B',answer:'ERROR_MORE_DATA',
    before:'DestinationEmpty',last:'125%',maximum:4,language:'powershell'},
  {id:'stream-reads',model:'streamEnd',at:1,state:'Queue · ATLAS',answer:'AT · peek',
    before:'Last receive',last:'0 B',maximum:5,language:'csharp'},
];

for(const width of [320,1366])test('resource boards follow the edited program, step back and close at '+width,async({page})=>{
  test.setTimeout(100_000);
  await page.setViewportSize({width,height:width===320?640:768});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript({path:axePath});
  await startAtlas(page);
  await page.evaluate(()=>{location.hash='#/program/caching.python';});
  const lab=page.getByRole('dialog',{name:'Multi-call labs'});
  const menu=lab.getByLabel('Multi-call lab',{exact:true});
  await expect(menu).toHaveValue('caching');
  const language=lab.getByLabel('Program language',{exact:true});
  const feedback=lab.locator('.program-feedback');
  const trace=lab.locator('.program-trace button');
  let goals=0;
  for(const item of examples){
    if(goals)await menu.selectOption(item.id);
    await language.selectOption(item.language);
    const board=lab.locator('.flow-board[data-flow="'+item.model+'"]');
    await expect(board).toBeVisible();
    await button(page,'Simulate program').click();
    await expect(feedback).toContainText('Try another sequence');
    await lab.locator('summary').filter({hasText:'Worked solution'}).press('Enter');
    await button(page,'Load solution').click();
    await expect(trace).toHaveCount(item.maximum);
    await trace.nth(item.at-1).click();
    await expect(board).toContainText(item.state);
    await expect(feedback).toContainText(item.answer);
    await button(page,'Previous call').click();
    await expect(board).toContainText(item.before);
    await button(page,'Next call').click();
    await expect(board).toContainText(item.state);
    await expect(feedback).toContainText(item.answer);
    await board.evaluate(el=>el.scrollIntoView({block:'center'}));
    expect(await board.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    await audit(page);
    await button(page,'Simulate program').click();
    goals++;
    await expect(board).toContainText(item.last);
    await expect(feedback).toContainText('Goal reached');
    await expect(lab.locator('.program-choice b')).toHaveText(goals+' / 48 goals met');
    await language.selectOption('c');
    await expect(trace).toHaveCount(item.maximum);
    await trace.last().click();
    await expect(feedback).toContainText('Goal reached');
    await expect(lab.locator('.program-choice b')).toHaveText(goals+' / 48 goals met');
  }
  await page.keyboard.press('Escape');
  await expect(lab).toHaveCount(0);
});
