const lessons=[...document.querySelectorAll('.lesson')];
const menu=[...document.querySelectorAll('.list [data-show]')];
const which=one('#which');
const review=one('#course-review');
const bar=one('#course-tools progress');
let current=0;
function showLesson(id,focus=true){
  const target=lessons.findIndex(node=>node.dataset.unit===id);
  if(target<0)return;
  current=target;
  which.value=id;
  for(const [i,lesson] of lessons.entries()){
    lesson.hidden=i!==current;
    if(i===current)menu[i].setAttribute('aria-current','step');
    else menu[i].removeAttribute('aria-current');
  }
  if(focus){
    const title=lessons[current].querySelector('h3');
    title.focus({preventScroll:true});
    const target=which.getClientRects().length?one('#choose-lesson'):one('.field');
    target.scrollIntoView({block:'start'});
  }
  score();
}
function nextLesson(){
  const rotated=[...lessons.slice(current+1),...lessons.slice(0,current+1)];
  return rotated.find(item=>item.dataset.result==='miss')??rotated.find(item=>!item.dataset.result);
}
function score(){
  let complete=0;
  for(const [i,lesson] of lessons.entries()){
    const solved=lesson.dataset.result==='correct';
    if(solved)complete++;
    menu[i].querySelector('.done').hidden=!solved;
  }
  const next=nextLesson();
  review.disabled=!next;
  review.textContent=next?next.dataset.result?'Revisit a miss':'Next unanswered':'All correct';
  one('#tally').textContent=complete+' of '+lessons.length+' correct';
  bar.value=complete;
}
review.addEventListener('click',()=>{
  const next=nextLesson();
  if(next){
    showLesson(next.dataset.unit);
    if(next.dataset.result==='miss')next.querySelector('.again').click();
  }
});
for(const button of document.querySelectorAll('button[data-show]')){
  button.addEventListener('click',()=>showLesson(button.dataset.show));
}
which.addEventListener('change',()=>showLesson(which.value,false));
for(const lesson of lessons){
  const choices=[...lesson.querySelectorAll('.answers button')];
  const correct=choices[Number(lesson.dataset.answer)];
  const response=lesson.querySelector('.feedback');
  response.hidden=true;
  const again=lesson.querySelector('.again');
  for(const button of choices){
    button.addEventListener('click',()=>{
      const matched=correct===button;
      lesson.dataset.result=matched?'correct':'miss';
      for(const option of choices){
        option.disabled=true;
        option.dataset.pick=option===correct?'correct':option===button?'miss':'other';
        option.querySelector('.mark').textContent=option===correct?'✓':option===button?'×':'';
      }
      response.querySelector('.verdict').textContent=matched?'Correct':'Compare the inputs';
      const explanation=response.querySelector('.alternative');
      explanation.textContent=matched?'':'Your choice matches the “'+button.dataset.label+'” case.';
      explanation.hidden=matched;
      again.hidden=matched;
      response.hidden=false;
      score();
      response.focus({preventScroll:true});
      response.scrollIntoView({block:'nearest'});
    });
  }
  again.addEventListener('click',()=>{
    delete lesson.dataset.result;
    for(const option of choices){
      option.disabled=false;
      delete option.dataset.pick;
      option.querySelector('.mark').textContent='';
    }
    response.hidden=true;
    score();
    choices[0].focus();
  });
  const steps=[...lesson.querySelectorAll('.stop')];
  const readings=[...lesson.querySelectorAll('.stop-text')];
  for(const step of steps)step.addEventListener('click',()=>{
    for(const button of steps)button.setAttribute('aria-pressed',String(button===step));
    for(const reading of readings)reading.hidden=reading.dataset.order!==step.dataset.order;
  });
  steps[0].click();
}
showLesson(lessons[0].dataset.unit,false);
one('#choose-lesson').hidden=false;
one('#course-tools').hidden=false;
document.documentElement.classList.add('enhanced');

function printCourse(){
  dismissAddress();
  document.documentElement.classList.add('printing');
  window.print();
}
one('#print-course').addEventListener('click',printCourse);
window.addEventListener('afterprint',()=>document.documentElement.classList.remove('printing'));

const form = one('#topics');
const query = one('#find');
const subject = one('#subject');
const count = one('#count');
const link = one('#first-match');
const areas = [...document.querySelectorAll('#directory details')];
const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[^a-z0-9.+#]+/g, ' ').trim();
const sections = areas.map(group => ({
  group,
  entries: [...group.querySelectorAll('a')].map(a => [a,normalize(group.dataset.title+' '+a.dataset.name+' '+a.textContent)]),
}));
let free = areas.map(area => area.open);
let filtering = false;
function filter(){
  const words=normalize(query.value).split(' ').filter(Boolean);
  const narrowed = words.length > 0 || subject.value !== '';
  if (!filtering && narrowed) free = areas.map(area => area.open);
  let total = 0;
  let first;
  sections.forEach(({group,entries},i) => {
    const show=!subject.value || subject.value===group.id;
    let matches=0;
    for (const [a,title] of entries) {
      const visible=show && words.every(term => title.includes(term));
      a.parentElement.hidden=!visible;
      if (visible) { first ??= a; matches++; }
    }
    total += matches;
    group.hidden = !matches;
    group.open = narrowed ? matches>0 : free[i];
    group.querySelector('small').textContent = matches;
  });
  filtering = narrowed;
  link.hidden = !first || !narrowed;
  link.nextElementSibling.hidden=link.hidden;
  if (first && narrowed) {
    link.href=first.getAttribute('href');
    link.textContent=first.querySelector('b').textContent+' ↗';
  }
  count.textContent=total ? total+(total===1?' question':' questions') : 'No questions found. Try an API name or clear the filters.';
}
query.addEventListener('input',filter);
subject.addEventListener('change',filter);
one('#reset').addEventListener('click',()=>{
  query.value='';
  subject.value='';
  filter();
  query.focus();
});
form.addEventListener('submit',event=>{
  event.preventDefault();
  if(!link.hidden)link.click();
});
form.hidden=false;
filter();
const video=one('video');
const chapters=[...document.querySelectorAll('#chapters button')];
const lines=[...document.querySelectorAll('#transcript li')];
const embedded=one('track');
function captionFallback(){
  if(typeof video.addTextTrack!=='function'||typeof VTTCue!=='function')return;
  if(embedded.track)embedded.track.mode='disabled';
  const track=video.addTextTrack('captions','English','en');
  for (const li of lines) track.addCue(new VTTCue(Number(li.dataset.start),Number(li.dataset.stop),li.querySelector('span').textContent));
  track.mode='hidden';
}
const caption=one('#now');
function highlight(){
  const active=chapters.findLast(btn=>video.currentTime+0.001>=Number(btn.dataset.at));
  for (const btn of chapters) {
    if (active===btn) btn.setAttribute('aria-current','true');
    else btn.removeAttribute('aria-current');
  }
  for (const li of lines) {
    const now=video.currentTime;
    const current=now>=Number(li.dataset.start)&&now<Number(li.dataset.stop);
    li.classList.toggle('now',current);
    const line=li.querySelector('span').textContent;
    if(current && caption.textContent!==line)caption.textContent=line;
  }
}
if(embedded.readyState===3)captionFallback();
else {
  embedded.addEventListener('error',captionFallback,{once:true});
  if(embedded.track.mode==='disabled')embedded.track.mode='hidden';
}
video.addEventListener('timeupdate',highlight);
video.addEventListener('seeked',highlight);
for (const btn of document.querySelectorAll('button[data-at]')) {
  btn.disabled=false;
  btn.addEventListener('click',()=>{
    video.currentTime=Number(btn.dataset.at);
    video.scrollIntoView({block:'nearest'});
    video.focus({preventScroll:true});
    video.play().catch(()=>{one('#video-note').hidden=false;});
  });
}
highlight();
