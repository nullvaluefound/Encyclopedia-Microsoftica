const one = (selector) => {
  const element = document.querySelector(selector);
  if (!element) throw Error('Missing reading control');
  return element;
};
const address=one('#address');
const fragment=one('#fragment');
const receipt=one('#copied');
let author;
function showAddress(button){
  const source=button.previousElementSibling;
  // Only take the non-personal fragment of an authored local link.
  if(!source?.hash?.startsWith('#/'))return;
  author=button;
  fragment.value=source.hash;
  one('#address-caption').textContent=(source.querySelector('b')?.textContent??source.textContent).replace(/↗$/,'').trim();
  receipt.textContent='';
  address.showModal();
  fragment.focus();
  fragment.select();
}
for(const copy of document.querySelectorAll('button.address')){
  copy.hidden=false;
  copy.addEventListener('click',()=>showAddress(copy));
}
// Native close events may arrive after the learner has already moved
// to the next Copy link. Return focus as part of the close itself.
function dismissAddress(){
  if(!address.open)return;
  const origin=author;
  author=undefined;
  address.close();
  origin?.focus({preventScroll:true});
}
one('#dismiss').addEventListener('click',dismissAddress);
address.addEventListener('cancel',event=>{
  event.preventDefault();
  dismissAddress();
});
fragment.addEventListener('click',()=>fragment.select());
one('#copy-fragment').addEventListener('click',async()=>{
  const selected=fragment.value;
  receipt.textContent='';
  try {
    await navigator.clipboard.writeText(selected);
    if(address.open&&fragment.value===selected)receipt.textContent='Copied. Paste it in atlas search.';
  } catch {
    if(!address.open||fragment.value!==selected)return;
    fragment.focus();
    fragment.select();
    receipt.textContent='Use Ctrl+C or your device’s Copy command.';
  }
});
