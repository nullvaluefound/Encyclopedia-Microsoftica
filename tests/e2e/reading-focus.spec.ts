import {expect,test,type Page} from '@playwright/test';
import {startAtlas} from './navigation';

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
const paints=(page:Page)=>page.evaluate(async()=>{
  for(let frame=0;frame<4;frame++){
    await new Promise<void>(done=>requestAnimationFrame(()=>done()));
  }
});

test('a section chosen while the reading layout changes wins over an old position',async({page})=>{
  await page.setViewportSize({width:1366,height:768});
  await startAtlas(page);
  // Hold the notification, not the CSS layout. WebKit can paint the new layout
  // several times before dispatching the matching media query event.
  await page.evaluate(()=>{
    const match=window.matchMedia.bind(window);
    window.matchMedia=(query:string)=>{
      const media=match(query);
      if(query!=='(width < 1199.5px)')return media;
      const callbacks:Event[]=[];
      const hold=(event:Event)=>{
        event.stopImmediatePropagation();
        callbacks.push(new Event(event.type));
      };
      media.addEventListener('change',hold,true);
      window.addEventListener('release-reading-layout',()=>{
        media.removeEventListener('change',hold,true);
        for(const event of callbacks)media.dispatchEvent(event);
      },{once:true});
      return media;
    };
  });
  await button(page,'Read article').click();
  const menu=page.getByRole('combobox',{name:'Article section'});
  const step=page.locator('#reading-step-5');
  await menu.selectOption('step-1');
  await expect(page.locator('#reading-step-1')).toBeInViewport();
  await paints(page);
  await page.setViewportSize({width:390,height:768});
  await menu.selectOption('step-5');
  await expect(step).toBeFocused();
  await paints(page);
  await page.evaluate(()=>window.dispatchEvent(new Event('release-reading-layout')));
  await paints(page);
  await expect(step).toBeFocused();
  await expect(menu).toHaveValue('step-5');
  const gap=()=>step.evaluate(el=>el.getBoundingClientRect().top-(document.querySelector('.read-place')?.getBoundingClientRect().bottom??0));
  await expect.poll(gap).toBeGreaterThanOrEqual(0);
  await expect.poll(gap).toBeLessThan(34);
  await menu.press('ArrowDown');
  await expect(menu).toBeFocused();
  await expect(menu).toHaveValue('step-6');
  await expect(page.locator('#reading-step-6')).toBeInViewport();
  await expect(page.locator('#article [aria-current=step]')).toHaveId('reading-step-0');
  await page.setViewportSize({width:1366,height:768});
  await paints(page);
  await expect(page.locator('#reading-step-6')).toBeInViewport();
  await expect(menu).toHaveValue('step-6');
});

test('the tour does not take back keyboard focus after announcing an instruction',async({page})=>{
  await page.setViewportSize({width:1280,height:720});
  await startAtlas(page);
  await button(page,'Help').press('Enter');
  const begin=button(page,'Start workbench tour');
  await begin.focus();
  // Move focus without another key or pointer event as assistive software can.
  // Delayed focus work from opening the tour must leave this choice alone.
  await page.evaluate(()=>{
    document.addEventListener('focusin',function announce(event){
      if(!(event.target instanceof HTMLElement)||!event.target.matches('.tour-copy'))return;
      document.removeEventListener('focusin',announce);
      queueMicrotask(()=>document.querySelector<HTMLElement>('.tour-choices .primary')?.focus());
    });
  });
  await begin.press('Enter');
  const find=button(page,'Find component');
  await expect(find).toBeVisible();
  await paints(page);
  await expect(find).toBeFocused();
  await page.keyboard.press('Enter');
  const target=page.locator('[data-tour-target]');
  await expect(target).toBeFocused();
  await expect(target).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region',{name:'Workbench tour'})).toHaveAttribute('data-achieved','true');
  await page.keyboard.press('Shift+F2');
  await expect(button(page,'Continue')).toBeFocused();
});

test('returning to a phone story keeps a partly occluded action row usable',async({page})=>{
  await page.setViewportSize({width:320,height:720});
  await startAtlas(page,'file-open');
  await button(page,'Read article').press('Enter');
  const story=page.locator('.reading-story').first();
  const row=page.locator('.reading-intro > .actions');
  await expect(story).toBeVisible();
  await paints(page);
  const gap=()=>row.evaluate(el=>el.getBoundingClientRect().top-(document.querySelector('.read-place')?.getBoundingClientRect().bottom??0));
  await story.focus();
  await row.evaluate(el=>window.scrollBy(0,el.getBoundingClientRect().top-
    (document.querySelector('.read-place')?.getBoundingClientRect().bottom??0)+31));
  await paints(page);
  await expect(story).toBeInViewport({ratio:.99});
  expect(await gap()).toBeLessThan(0);
  await story.press('Enter');
  await expect(page.getByRole('dialog',{name:'Windows stories'})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(story).toBeFocused();
  await expect(story).toBeInViewport({ratio:.99});
  await expect.poll(gap).toBeGreaterThanOrEqual(0);
  const exposed=await row.locator('button').evaluateAll(nodes=>nodes.every(el=>{
    const rect=el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
  }));
  expect(exposed).toBe(true);
});

test('reopening the index immediately after navigating to an API keeps the new selection',async({page})=>{
  await page.setViewportSize({width:1366,height:768});
  await startAtlas(page);
  const opener=page.getByRole('button',{name:'Encyclopedia index',exact:true});
  await opener.press('Enter');
  await page.getByRole('button',{name:'APIs',exact:true}).click();
  await page.getByLabel('Find APIs').fill('dwShareMode');
  const reference=page.locator('[data-entry="workflow.file-open"]').getByRole('button',{name:'Reference'});
  await reference.evaluate(async button=>{
    if(!(button instanceof HTMLButtonElement))throw new Error('Expected a reference action');
    button.click();
    await Promise.resolve();
    const trigger=document.querySelector<HTMLButtonElement>('.open-index');
    if(!trigger||document.querySelector('dialog[open]'))throw new Error('Index did not close');
    trigger.focus({preventScroll:true});
    await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
  });
  await expect(page.locator('#api-reference .argument-title code')).toHaveText('dwShareMode');
  await expect(opener).toBeFocused({timeout:1600});
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog',{name:'Encyclopedia index'})).toBeVisible();
});
