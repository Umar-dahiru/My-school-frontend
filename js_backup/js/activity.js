import {boot} from './app.js';
import {get} from './api.js';
import {esc,$,fmt,table,pager,debounce,safe} from './utils.js';
const ACTIONS=['Login','Logout','Student created','Student updated','Student deleted','Teacher created','Teacher updated','Teacher deleted','Class created','Class updated','Class deleted','Subject created','Subject updated','Subject deleted','Teacher assigned','Assessment submitted','Assessment updated','Report generated','Excel import','Settings updated','Attendance saved','Exam paper saved','Exam paper submitted','Exam paper reopened','Exam paper deleted','Exam paper exported','School report downloaded','Announcement posted','Announcement emailed','Announcement deleted','Students promoted','Students graduated','Admin created','Admin disabled','Admin enabled','Admin deleted','Password changed','Teacher password reset','Demo database reset'];
boot('activity',['admin','teacher'],m=>{
 const S={q:'',action:'',page:1},SIZE=20;
 m.innerHTML=`<div class="bar"><h2>Activity log</h2></div><div class="filters"><input id="q" placeholder="Search user or details" aria-label="Search"><select id="a"><option value="">All actions</option>${ACTIONS.map(x=>`<option>${x}</option>`).join('')}</select></div><div id="t"></div>`;
 const draw=safe(async()=>{const r=await get('/activity',{...S,limit:SIZE});
  $('#t').innerHTML=table([['When',l=>fmt(l.createdAt)],['User',l=>esc(l.userName)],['Role',l=>esc(l.role)],['Action',l=>esc(l.action)],['Details',l=>esc(l.details)]],r.data,'No activity matches your filters.')+pager(r.total,S.page,SIZE)});
 $('#q').oninput=debounce(e=>{S.q=e.target.value;S.page=1;draw()});$('#a').onchange=e=>{S.action=e.target.value;S.page=1;draw()};
 m.onclick=e=>{const b=e.target.closest('[data-p]');if(b){S.page=+b.dataset.p;draw()}};draw();
});
