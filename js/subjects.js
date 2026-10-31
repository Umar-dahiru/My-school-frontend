import {boot} from './app.js';
import {get,post,put,del} from './api.js';
import {esc,$,modal,confirmBox,toast,field,table,pager,dl,debounce,safe,LEVELS} from './utils.js';
boot('subjects',['admin'],async m=>{
 const S={q:'',level:'',p:1},SIZE=15;let rows=[];
 m.innerHTML=`<div class="bar"><h2>Subjects</h2><span class="sp"></span><button class="btn" id="add" data-ic="plus">Add subject</button></div><div class="filters"><input id="q" placeholder="Search name or code" aria-label="Search"><select id="l"><option value="">All levels</option>${LEVELS.map(l=>`<option>${l}</option>`).join('')}</select></div><div id="t"></div>`;
 const load=safe(async()=>{rows=(await get('/subjects',{q:S.q,level:S.level})).data;draw()});
 const draw=()=>{$('#t').innerHTML=table([['Subject',s=>esc(s.name)],['Code',s=>esc(s.code)],['Levels',s=>s.levels.map(l=>`<span class="tag">${esc(l)}</span>`).join('')],['Status',s=>`<span class="tag ${s.status==='active'?'ok':'no'}">${s.status}</span>`],['Actions',s=>`<button class="btn ghost sm" data-a="v" data-id="${s.id}">Classes</button> <button class="btn ghost sm" data-a="e" data-id="${s.id}" data-ic="edit" data-iconly>Edit</button> <button class="btn dn sm" data-a="d" data-id="${s.id}" data-ic="trash" data-iconly>Delete</button>`]],rows.slice((S.p-1)*SIZE,S.p*SIZE),'No subjects match your search.')+pager(rows.length,S.p,SIZE)};
 $('#q').oninput=debounce(e=>{S.q=e.target.value;S.p=1;load()});$('#l').onchange=e=>{S.level=e.target.value;S.p=1;load()};
 const open=s=>modal(s?'Edit subject':'Add subject',field('Subject name','name',s?.name)+field('Subject code','code',s?.code)+field('Description','description',s?.description)+`<label>Status<select name="status"><option value="active"${s?.status!=='inactive'?' selected':''}>Active</option><option value="inactive"${s?.status==='inactive'?' selected':''}>Inactive</option></select></label><div><b class="small mu">Applicable levels</b><br>${LEVELS.map(l=>`<label style="display:inline-flex;flex-direction:row;gap:5px;margin-right:12px"><input type="checkbox" name="levels" value="${l}"${s?.levels.includes(l)?' checked':''}>${l}</label>`).join('')}</div>`,async d=>{
  d.levels=[].concat(d.levels||[]);s?await put('/subjects/'+s.id,d):await post('/subjects',d);toast('Subject saved.');load()});
 m.onclick=async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.p){S.p=+b.dataset.p;return draw()}
  const s=rows.find(x=>x.id===b.dataset.id);if(!s)return;
  if(b.dataset.a==='e')open(s);
  if(b.dataset.a==='v')safe(async()=>{const cs=(await get(`/subjects/${s.id}/classes`)).data;modal(s.name,dl({Code:esc(s.code),Levels:esc(s.levels.join(', '))})+`<div><h4>Classes offering this subject</h4>${cs.length?cs.map(c=>`<span class="tag">${esc(c.name)}</span>`).join(''):'<p class="mu">Not offered by any class yet.</p>'}</div>`)})();
  if(b.dataset.a==='d'&&await confirmBox(`Permanently delete ${s.name}? Subjects linked to classes, teachers, students, exams or academic records must be marked inactive instead.`))safe(async()=>{await del('/subjects/'+s.id);toast('Subject deleted.');load()})()};
 $('#add').onclick=()=>open();
 if(new URLSearchParams(location.search).get('add'))open();
 load();
});
