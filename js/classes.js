import {boot} from './app.js';
import {get,post,put,del} from './api.js';
import {esc,$,modal,confirmBox,toast,field,select,table,pager,dl,debounce,safe,LEVELS} from './utils.js';
boot('classes',['admin'],async m=>{
 const S={q:'',p:1},SIZE=15;let rows=[];
 m.innerHTML=`<div class="bar"><h2>Classes</h2><span class="sp"></span><button class="btn" id="add" data-ic="plus">Add class</button></div><div class="filters"><input id="q" placeholder="Search classes" aria-label="Search"></div><div id="t"></div>`;
 const load=safe(async()=>{rows=(await get('/classes',{q:S.q})).data;draw()});
 const draw=()=>{$('#t').innerHTML=table([['Class',c=>esc(c.name)],['Level',c=>esc(c.level)],['Class teacher',c=>esc(c.classTeacherName||'-')],['Students',c=>c.studentCount],['Status',c=>`<span class="tag ${c.status==='active'?'ok':'no'}">${c.status}</span>`],['Actions',c=>`<button class="btn ghost sm" data-a="v" data-id="${c.id}" data-ic="eye" data-iconly>View</button> <button class="btn ghost sm" data-a="e" data-id="${c.id}" data-ic="edit" data-iconly>Edit</button> <button class="btn dn sm" data-a="d" data-id="${c.id}" data-ic="trash" data-iconly>Delete</button>`]],rows.slice((S.p-1)*SIZE,S.p*SIZE),'No classes match your search.')+pager(rows.length,S.p,SIZE)};
 $('#q').oninput=debounce(e=>{S.q=e.target.value;S.p=1;load()});
 const open=safe(async c=>{const t=(await get('/teachers',{status:'active'})).data;
  modal(c?'Edit class':'Add class',field('Class name','name',c?.name)+select('Level','level',LEVELS.map(l=>[l,l]),c?.level)+select('Class teacher','classTeacherId',[['','None'],...t.map(x=>[x.id,x.name])],c?.classTeacherId||'')+select('Status','status',[['active','Active'],['inactive','Inactive']],c?.status||'active'),async d=>{
   d.classTeacherId=d.classTeacherId||null;c?await put('/classes/'+c.id,d):await post('/classes',d);toast('Class saved.');load()})});
 const subjectsModal=safe(async c=>{const [all,cur]=await Promise.all([get('/subjects',{level:c.level,status:'active'}),get('/classes/'+c.id)]),on=new Map(cur.subjects.map(s=>[s.id,s.type||'general']));
  const body=`<p class="mu small">Every student takes General subjects. Each student must select exactly one Elective when the class has elective options.</p><div class="table-wrap"><table><thead><tr><th>Offer subject</th><th>Subject</th><th>Type</th></tr></thead><tbody>${all.data.map(s=>`<tr><td><input type="checkbox" name="subjectIds" value="${s.id}"${on.has(s.id)?' checked':''}></td><td>${esc(s.name)}</td><td><select name="type_${s.id}"><option value="general"${on.get(s.id)!=='elective'?' selected':''}>General</option><option value="elective"${on.get(s.id)==='elective'?' selected':''}>Elective</option></select></td></tr>`).join('')}</tbody></table></div>`;
  modal('Subjects offered by '+c.name,body,async d=>{const ids=[].concat(d.subjectIds||[]);const subjects=ids.map(subjectId=>({subjectId,type:d['type_'+subjectId]||'general'}));await put(`/classes/${c.id}/subjects`,{subjects});toast('Subjects and types updated.')})});
 m.onclick=async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.p){S.p=+b.dataset.p;return draw()}
  const c=rows.find(x=>x.id===b.dataset.id);if(!c)return;
  if(b.dataset.a==='e')open(c);
  if(b.dataset.a==='v')safe(async()=>{const d=await get('/classes/'+c.id);
   const mo=modal(c.name,dl({Level:esc(d.level),'Class teacher':esc(d.classTeacherName||'-'),Students:d.students.length})+`<div><h4>Subjects and teachers</h4>${table([['Subject',a=>esc(a.subjectName)],['Teacher',a=>esc(a.teacherName)]],d.teachers,'No teachers assigned.')}<p><button type="button" class="btn ghost sm" data-sub="1">Set offered subjects</button></p><h4>Students</h4>${table([['Admission no.',s=>esc(s.admissionNo)],['Name',s=>esc(s.name)]],d.students,'No students enrolled.')}</div>`);
   mo.el.onclick=ev=>{if(ev.target.dataset.sub){mo.close();subjectsModal(c)}}})();
  if(b.dataset.a==='d'){if(c.studentCount)return toast(`${c.name} has ${c.studentCount} student(s). Move or delete them first.`,1);
   if(await confirmBox(`Permanently delete ${c.name}? Classes with academic, attendance, exam or report history must be marked inactive instead.`))safe(async()=>{await del('/classes/'+c.id);toast('Class deleted.');load()})()}};
 $('#add').onclick=()=>open();
 if(new URLSearchParams(location.search).get('add'))open();
 load();
});
