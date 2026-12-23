// All destinations and text are fixed at build time. No learner data is read.
const all=selector=>Array.from(document.querySelectorAll(selector));
const search=one('#search');
const sizes=one('#size');
const viewer=one('#viewer');
const photo=one('#photo');
const stage=one('#stage');
const hits=one('#hits');
const more=one('#more');
const contents=one('#contents');
const books=[one('#book'),one('#gallery'),one('main footer')];
const chapters=all('#contents a');
const screens=all('.screen');
const toggle=one('.controls .menu');
const small=matchMedia('(max-width: 920.5px)');
const normalize=value=>value.toLowerCase().replace(/[\s_\u2013-]+/gu,' ').trim();
const compress=value=>value.replace(/\s+/gu,' ').trim();

function menu(show,focus){
  if(show&&small.matches){
    contents.classList.add('shown');
    toggle.setAttribute('aria-expanded','true');
    one('#reader').inert=true;
    if(focus)one('.sidehead button').focus();
  }else{
    contents.classList.remove('shown');
    toggle.setAttribute('aria-expanded','false');
    one('#reader').inert=false;
    if(focus)toggle.focus();
  }
}
toggle.addEventListener('click',()=>menu(!contents.classList.contains('shown'),true));
one('.sidehead button').addEventListener('click',()=>menu(false,true));
// A resize callback may arrive after the first tap on Contents. Only
// dismiss an open compact menu when the permanent sidebar takes over.
small.addEventListener('change',()=>{if(!small.matches)menu(false,false);});
document.addEventListener('focusin',e=>{
  if(contents.classList.contains('shown')&&!contents.contains(e.target)&&toggle!==e.target)menu(false,false);
});
document.addEventListener('pointerdown',e=>{
  if(contents.classList.contains('shown')&&!contents.contains(e.target)&&!toggle.contains(e.target))menu(false,false);
});

function gallery(){
  let n=0;
  for(const item of screens){
    item.hidden=!!sizes.value&&item.dataset.size!==sizes.value;
    if(!item.hidden)n++;
  }
  for(const section of all('.collection')){
    section.hidden=!section.querySelector('.screen:not([hidden])');
  }
  one('#total').textContent=n+' of '+screens.length+' screens';
}
sizes.addEventListener('change',gallery);
const targets=[...all('#book .volume,#book .volume section'),...screens];
const searchable=targets.map(item=>{
  const image=item.matches('.screen');
  const heading=image?item.querySelector('h3'):item.querySelector(':scope > :is(h2,h3,h4)');
  const title=heading?.textContent??(item.id==='workbench-text'?'Using the workbench':'Getting started');
  const detail=image?item.querySelector('p').textContent:Array.from(item.children).filter(el=>
    !el.matches('section,h2,h3,h4,.practice')).map(el=>el.textContent).join(' ');
  const kind=image?item.dataset.size+' · Screen':item.closest('#workbench-text')?'Reference':'Guide';
  return {id:item.id,title,detail:compress(detail),kind,key:normalize(title+' '+kind+' '+detail),image};
}).filter(entry=>entry.detail);
let results=[],shown=0;
function renderBatch(){
  for(const result of results.slice(shown,shown+12)){
    const link=document.createElement('a');
    link.href='#'+result.id;
    const label=document.createElement('small');
    label.textContent=result.kind;
    const name=document.createElement('strong');
    name.textContent=result.title;
    const copy=document.createElement('span');
    const words=normalize(search.value).split(' ');
    const position=Math.max(0,normalize(result.detail).indexOf(words[0])-38);
    copy.textContent=(position>0?'…':'')+result.detail.slice(position,position+172)+(position+172<result.detail.length?'…':'');
    if(result.image){
      const icon=document.getElementById(result.id).querySelector('img').cloneNode();
      icon.alt='';
      link.append(icon);
    }
    link.append(label,name,copy);
    hits.append(link);
    shown++;
  }
  more.hidden=shown>=results.length;
  more.textContent='Show more · '+(results.length-shown)+' left';
}
more.addEventListener('click',()=>{
  const next=shown;
  renderBatch();
  hits.children[next]?.focus();
});
let retained=0;
function filter(move=true){
  const phrase=normalize(search.value);
  const on=!!phrase;
  const box=one('#matches');
  if(on&&box.hidden)retained=window.scrollY;
  const active=!box.hidden;
  box.hidden=!on;
  books.forEach(el=>{el.hidden=on;});
  one('#clear').hidden=!search.value;
  hits.replaceChildren();
  const label=one('#message');
  label.textContent='';
  if(!on){if(move&&active)window.scrollTo(0,retained);return;}
  const words=phrase.split(' ');
  const rank=item=>normalize(item.title).includes(phrase)?0:item.key.includes(phrase)?1:2;
  results=searchable.filter(item=>words.every(w=>item.key.includes(w))).sort((a,b)=>rank(a)-rank(b));
  shown=0;
  const line=results.length===0?'No matches. Try “file”, “DNS” or “watch”.':results.length+' '+(results.length===1?'match':'matches');
  label.textContent=line;
  one('#search-result').textContent=line;
  renderBatch();
  if(move)window.scrollTo(0,document.querySelector("header").offsetHeight);
}
search.addEventListener('input',e=>{if(!e.isComposing)filter();});
search.addEventListener('compositionend',()=>filter());
search.addEventListener('keydown',e=>{
  if(e.isComposing)return;
  if(e.key==='Enter'&&search.value){e.preventDefault();hits.querySelector('a')?.click();}
  else if(e.key==='ArrowDown'&&search.value){e.preventDefault();hits.querySelector('a')?.focus();}
});
function clearSearch(){
  search.value='';
  filter();
  search.focus({preventScroll:true});
}
one('#clear').addEventListener('click',clearSearch);

const byKey=key=>document.getElementById('screen-'+key);
let opener=null,subset=[],current=-1;
function zoom(toggleOn){
  viewer.classList.toggle('magnified',toggleOn);
  const button=one('#zoom');
  button.setAttribute('aria-pressed',String(toggleOn));
  button.textContent=toggleOn?'Fit':'Zoom in';
  stage.scrollTo(0,0);
}
function renderPhoto(index){
  current=(index+subset.length)%subset.length;
  const item=subset[current];
  const img=item.querySelector('img');
  photo.alt=img.alt;
  photo.width=Number(img.getAttribute('width'));
  photo.height=Number(img.getAttribute('height'));
  photo.src=img.src;
  one('#photo-title').textContent=item.querySelector('h3').textContent;
  const place=(current+1)+' / '+subset.length+' · '+item.dataset.size;
  one('#position').textContent=place;
  one('#caption').textContent=place+' · '+img.alt;
  one('#separate').href=img.src;
  zoom(false);
}
function show(link,record){
  if(!record)return;
  opener=link;
  subset=link.classList.contains('illustration')?screens:screens.filter(s=>!s.hidden);
  renderPhoto(subset.indexOf(record));
  viewer.showModal();
  one('#exit').focus();
}
function closeViewer(){
  if(!viewer.open)return;
  viewer.close();
  opener?.focus({preventScroll:true});
  opener=null;
}
function changeZoom(){
  const grow=!viewer.classList.contains('magnified');
  zoom(grow);
  if(grow)stage.focus();
}
one('#zoom').addEventListener('click',changeZoom);
photo.addEventListener('click',changeZoom);
one('#prev').addEventListener('click',()=>renderPhoto(current-1));
one('#next').addEventListener('click',()=>renderPhoto(current+1));
one('#exit').addEventListener('click',closeViewer);
viewer.addEventListener('cancel',e=>{e.preventDefault();closeViewer();});
viewer.addEventListener('keydown',e=>{
  if(e.isComposing||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return;
  if(viewer.classList.contains('magnified')){
    const vector={ArrowLeft:[-82,0],ArrowRight:[82,0],ArrowUp:[0,-82],ArrowDown:[0,82]};
    if(Object.hasOwn(vector,e.key)){e.preventDefault();stage.scrollBy(...vector[e.key]);}
    return;
  }
  const step={ArrowLeft:current-1,ArrowRight:current+1,Home:0,End:subset.length-1};
  if(Object.hasOwn(step,e.key)){e.preventDefault();renderPhoto(step[e.key]);}
});

function go(id,focus){
  const target=document.getElementById(id);
  if(!target||target.closest('dialog,header,.controls,#matches,#contents')||!target.closest('main'))return;
  if(search.value){search.value='';filter(false);}
  menu(false,false);
  if(target.hidden||target.matches('.collection[hidden]')||id==='gallery'){
    sizes.value='';
    gallery();
  }
  if(focus){
    const stop=target.querySelector(':scope > :is(h1,h2,h3,h4,.image-open),:scope > .intro > h2')??target;
    if(!stop.matches('a'))stop.tabIndex=-1;
    stop.focus({preventScroll:true});
    target.scrollIntoView({block:'start'});
  }
  for(const link of chapters){
    if(link.hash==='#'+id)link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  }
}
document.addEventListener('click',e=>{
  const link=e.target.closest('a');
  if(!link||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.button!==0)return;
  if(link.matches('.illustration,.image-open')){
    e.preventDefault();
    show(link,link.closest('.screen')??byKey(link.dataset.image));
  }else if(link.getAttribute('href')?.startsWith('#')){
    // Set up a hidden destination before native fragment navigation.
    const same=location.hash===link.hash;
    go(link.hash.slice(1),same);
  }
});
window.addEventListener('hashchange',()=>go(location.hash.slice(1)||'reader',true));
document.addEventListener('keydown',e=>{
  if(e.isComposing||viewer.open||address.open||e.altKey)return;
  if(e.key==='Escape'){
    if(contents.classList.contains('shown')){e.preventDefault();menu(false,true);}
    else if(search.value){e.preventDefault();clearSearch();}
  }else if((e.key==='/'&&document.activeElement!==search&&!e.metaKey&&!e.ctrlKey)||
    ((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k')){
    e.preventDefault();
    search.focus();search.select();
  }
});
document.documentElement.classList.add('ready');
one('.controls').hidden=false;
one('#screens').hidden=false;
gallery();
if(search.value)filter();
else if(location.hash)go(location.hash.slice(1),true);
else go('first-session',false);
