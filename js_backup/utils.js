export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const $=(s,r=document)=>r.querySelector(s);
export const $$=(s,r=document)=>[...r.querySelectorAll(s)];
export const fmt=d=>d?new Date(d).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}):'';
export const fmtD=d=>d?new Date(d).toLocaleDateString('en-GB',{dateStyle:'medium'}):'';
export const LEVELS=['Nursery','Primary','JSS','SSS'];
export const TERMS=['First Term','Second Term','Third Term'];
export const uniq=a=>[...new Set(a)];
// Grading: change these two to change the school's scale.
export const GRADES=[[80,'A','Excellent'],[70,'B','Very Good'],[60,'C','Good'],[50,'D','Credit'],[40,'E','Pass'],[0,'F','Fail']];
export const grade=t=>{const g=GRADES.find(x=>t>=x[0]);return{g:g[1],remark:g[2]}};
export const MAX={ca1:20,ca2:20,ca3:20,exam:40};
export function toast(msg,bad){const t=document.createElement('div');t.className='toast'+(bad?' bad':'');t.textContent=msg;($('#toasts')||document.body).append(t);setTimeout(()=>t.remove(),3500)}
export const field=(l,n,v='',t='text',x='')=>`<label>${esc(l)}<input name="${n}" type="${t}" value="${esc(v)}" ${x}></label>`;
export const select=(l,n,o,v='',x='')=>`<label>${esc(l)}<select name="${n}" ${x}>${o.map(a=>`<option value="${esc(a[0])}"${String(a[0])===String(v)?' selected':''}>${esc(a[1])}</option>`).join('')}</select></label>`;
export const table=(cols,rows,empty='No records found.')=>rows.length?`<div class="tw"><table class="stack"><thead><tr>${cols.map(c=>`<th>${esc(c[0])}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${cols.map(c=>`<td data-label="${esc(c[0])}">${c[1](r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:`<div class="empty">${esc(empty)}</div>`;
export const pager=(t,p,s)=>`<div class="pager"><span>${t} record(s)</span><span class="sp"></span><button class="btn ghost sm" data-p="${p-1}" ${p<=1?'disabled':''}>Prev</button><span>Page ${p} of ${Math.max(1,Math.ceil(t/s))}</span><button class="btn ghost sm" data-p="${p+1}" ${p*s>=t?'disabled':''}>Next</button></div>`;
export const dl=o=>`<dl>${Object.entries(o).map(([k,v])=>`<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`;
/**
 * Disable a button and show a spinner with a label such as "Saving...".
 * Returns a function that puts the button back to normal.
 */
export function startBusy(button, label) {
  if (!button || button.dataset.original !== undefined) return () => {};

  button.dataset.original = button.innerHTML;
  button.disabled = true;
  button.classList.add('is-busy');
  button.innerHTML = `<span class="spin"></span> ${esc(label || 'Working...')}`;

  return () => {
    button.innerHTML = button.dataset.original;
    delete button.dataset.original;
    button.disabled = false;
    button.classList.remove('is-busy');
  };
}

export const busyLabel = (ok) => ({
  Save: 'Saving...', Post: 'Posting...', Assign: 'Assigning...', Import: 'Importing...',
  Confirm: 'Working...', 'Reset password': 'Resetting...',
})[ok] || `${ok}...`;


export function modal(title,body,onSubmit,o={}){
 const d=document.createElement('div');d.className='overlay';
 d.innerHTML=`<form class="modal" novalidate><h3>${esc(title)}</h3><div class="mbody">${body}</div><p class="err" hidden></p><div class="mfoot"><button type="button" class="btn ghost" data-x>${onSubmit?'Cancel':'Close'}</button>${onSubmit?`<button class="btn">${esc(o.ok||'Save')}</button>`:''}</div></form>`;
 document.body.append(d);const f=d.firstChild;
 const close=()=>{d.remove();o.onClose&&o.onClose()};
 $('[data-x]',f).onclick=close;d.onmousedown=e=>{if(e.target===d)close()};
 f.onsubmit=async e=>{e.preventDefault();const er=$('.err',f);er.hidden=true;if(!onSubmit)return close();
  const data={},fd=new FormData(f);for(const k of new Set(fd.keys())){const a=fd.getAll(k);data[k]=a.length>1?a:a[0]}
  const submit=$('.mfoot button:not([data-x])',f),done=startBusy(submit,o.busy||busyLabel(o.ok||'Save'));
  try{const r=await onSubmit(data,f);if(r!==false)close()}catch(x){er.textContent=x.message;er.hidden=false}finally{done()}};
 return{el:f,close};
}
export const confirmBox=msg=>new Promise(r=>modal('Please confirm',`<p>${esc(msg)}</p>`,()=>{r(true)},{ok:'Confirm',onClose:()=>r(false)}));
export const years=y=>{const a=+String(y).slice(0,4);return[`${a-1}/${a}`,y,`${a+1}/${a+2}`]};
export const debounce=(f,ms=300)=>{let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>f(...a),ms)}};
// Wraps a click handler: shows errors as a toast, and if the clicked button has
// data-busy="Saving..." it is disabled with a spinner until the work finishes.
export const safe = (fn) => async (...args) => {
  const event = args[0];
  const button = event?.target?.closest?.('button[data-busy]');

  // The busy label below replaces the button's contents, which would leave event.target
  // pointing at a removed label (and "event.target.closest('button')" finding nothing).
  // Point it at the button itself, which stays on the page.
  if (button) {
    try { Object.defineProperty(event, 'target', { value: button, configurable: true }); } catch { /* keep the original */ }
  }

  const done = startBusy(button, button?.dataset.busy);

  try {
    return await fn(...args);
  } catch (error) {
    toast(error.message, true);
  } finally {
    done();
  }
};
export function xlsx(){if(window.XLSX)return window.XLSX;toast('Excel library (SheetJS) could not load. Check your internet connection and refresh.',true);return null}
