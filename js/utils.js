export const esc=s=>String(s??'').replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const $=(s,r=document)=>r.querySelector(s);
export const $$=(s,r=document)=>[...r.querySelectorAll(s)];
export const fmt=d=>d?new Date(d).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}):'';
export const fmtD=d=>d?new Date(d).toLocaleDateString('en-GB',{dateStyle:'medium'}):'';
export const LEVELS=['Nursery','Primary','JSS','SS'];
export const TERMS=['First Term','Second Term','Third Term'];
export const uniq=a=>[...new Set(a)];
// Grading: change these two to change the school's scale.
export const GRADES=[[80,'A','Excellent'],[70,'B','Very Good'],[60,'C','Good'],[50,'D','Credit'],[40,'E','Pass'],[0,'F','Fail']];
export const grade=t=>{const g=GRADES.find(x=>t>=x[0]);return{g:g[1],remark:g[2]}};
export const MAX={ca1:10,ca2:10,ca3:10,exam:70};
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
