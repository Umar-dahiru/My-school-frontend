import { API_URL } from './config.js';

const TOKEN_KEY = 'nextech_platform_token';
const USER_KEY = 'nextech_platform_user';
const token = localStorage.getItem(TOKEN_KEY);
const user = (() => { try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch { return null; } })();
const view = document.querySelector('#view');
const notice = document.querySelector('#notice');
const dialog = document.querySelector('#dialog');
const dialogForm = document.querySelector('#dialog-form');
let schools = [];
let features = [];
let auditLogs = [];
let activeView = 'overview';

if (!token || !user?.isPlatformAdmin) location.replace('platform-login.html');

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const money = (value, currency='NGN') => new Intl.NumberFormat('en-NG',{style:'currency',currency,maximumFractionDigits:2}).format(Number(value || 0));
const date = (value) => value ? new Date(value).toLocaleString() : '—';
const api = async (path, options={}) => {
  const response = await fetch(new URL(path.replace(/^\//,''), API_URL.endsWith('/') ? API_URL : API_URL + '/'), {
    method: options.method || 'GET',
    headers: {'Content-Type':'application/json', Authorization:'Bearer '+token},
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const result = await response.json().catch(()=>({}));
  if (response.status === 401) { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); location.replace('platform-login.html'); throw new Error('Platform session expired.'); }
  if (!response.ok) throw new Error(result.error || 'The request failed.');
  return result;
};
function message(text, bad=false) { notice.textContent=text; notice.classList.toggle('bad',bad); notice.hidden=false; window.scrollTo({top:0,behavior:'smooth'}); }
function status(value) { return '<span class="status '+esc(value)+'">'+esc(String(value).replaceAll('_',' '))+'</span>'; }
function table(headers, rows, empty='No records found.') {
  if (!rows.length) return '<div class="empty">'+esc(empty)+'</div>';
  return '<div class="table-wrap"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
}
function head(title, description, action='') { return '<div class="page-head"><div><h1>'+title+'</h1><p>'+description+'</p></div>'+action+'</div>'; }
function openDialog(title, fields, submitLabel, callback) {
  document.querySelector('#dialog-title').textContent=title;
  document.querySelector('#dialog-fields').innerHTML=fields;
  const submit=document.querySelector('#dialog-submit'); submit.textContent=submitLabel; submit.disabled=false;
  dialogForm.onsubmit=async (event)=>{event.preventDefault();submit.disabled=true;try{const data=Object.fromEntries(new FormData(dialogForm));await callback(data);dialog.close();}catch(error){message(error.message,true);}finally{submit.disabled=false;}};
  dialog.showModal();
}
const field=(label,name,type='text',required=true,help='')=>'<label class="field">'+esc(label)+'<input name="'+esc(name)+'" type="'+esc(type)+'" '+(required?'required':'')+'>'+ (help?'<small>'+esc(help)+'</small>':'')+'</label>';
const selectField=(label,name,options)=>'<label class="field">'+esc(label)+'<select name="'+esc(name)+'">'+options.map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join('')+'</select></label>';
async function loadBase() {
  const [schoolResult,featureResult,auditResult]=await Promise.all([
    api('/platform/schools?limit=100'),api('/platform/features'),api('/platform/audit-logs?limit=20')
  ]);
  schools=schoolResult.data||[]; features=featureResult.data||[]; auditLogs=auditResult.data||[];
}
async function loadOrders() {
  const result=await Promise.all(schools.map(async school=>{
    try { const orders=await api('/platform/schools/'+encodeURIComponent(school.id)+'/feature-orders'); return (orders.data||[]).filter(order=>order.status==='pending_review').map(order=>({...order,schoolId:school.id,schoolName:school.name,schoolCode:school.schoolCode})); }
    catch { return []; }
  }));
  return result.flat().sort((a,b)=>new Date(a.submittedAt||0)-new Date(b.submittedAt||0));
}
function renderOverview() {
  const active=schools.filter(s=>s.status==='active').length;
  const pending=auditLogs.filter(x=>x.action==='feature_order.approved'||x.action==='feature_order.rejected').length;
  view.innerHTML=head('Platform overview','School operations, subscriptions and platform activity')+
    '<section class="stats"><article class="stat"><span>Total schools</span><strong>'+schools.length+'</strong></article><article class="stat"><span>Active schools</span><strong>'+active+'</strong></article><article class="stat"><span>Feature catalogue</span><strong>'+features.length+'</strong></article><article class="stat"><span>Recent payment decisions</span><strong>'+pending+'</strong></article></section>'+
    '<section class="panel"><h2>Recently provisioned schools</h2>'+table(['School','School code','Status','Created'],schools.slice(0,6).map(s=>'<tr><td>'+esc(s.name)+'</td><td>'+esc(s.schoolCode)+'</td><td>'+status(s.status)+'</td><td>'+date(s.createdAt)+'</td></tr>'))+'</section>'+
    '<section class="panel"><h2>Recent platform actions</h2>'+table(['Action','Entity','Date'],auditLogs.slice(0,8).map(a=>'<tr><td>'+esc(a.action)+'</td><td>'+esc(a.entityType)+'</td><td>'+date(a.createdAt)+'</td></tr>'))+'</section>';
}
function renderSchools() {
  view.innerHTML=head('Schools','Provision tenants, manage access and rotate school codes','<button class="primary" id="new-school">Provision school</button>')+
    '<div class="filters"><input id="school-search" placeholder="Search school name or code"><select id="school-status"><option value="">All statuses</option><option>active</option><option>suspended</option><option>archived</option></select></div><div id="school-table"></div>';
  const draw=()=>{const q=document.querySelector('#school-search').value.toLowerCase();const state=document.querySelector('#school-status').value;const rows=schools.filter(s=>(!state||s.status===state)&&(!q||(s.name+' '+s.schoolCode).toLowerCase().includes(q)));document.querySelector('#school-table').innerHTML=table(['School','Code','Status','Created','Actions'],rows.map(s=>'<tr><td><b>'+esc(s.name)+'</b></td><td>'+esc(s.schoolCode)+'</td><td>'+status(s.status)+'</td><td>'+date(s.createdAt)+'</td><td><div class="actions"><button class="action" data-action="status" data-id="'+esc(s.id)+'">'+(s.status==='active'?'Suspend':'Activate')+'</button><button class="action" data-action="rotate" data-id="'+esc(s.id)+'">Rotate code</button><button class="action" data-action="members" data-id="'+esc(s.id)+'">Members</button><button class="action" data-action="orders" data-id="'+esc(s.id)+'">Feature orders</button></div></td></tr>'));};
  document.querySelector('#school-search').addEventListener('input',draw);document.querySelector('#school-status').addEventListener('change',draw);draw();
  document.querySelector('#new-school').onclick=()=>openDialog('Provision a school',
    field('School name','name')+field('Academic year','academicYear')+field('Address','address', 'text',false)+field('Principal','principal','text',false)+field('Initial administrator name','adminName')+field('Administrator email','adminEmail','email')+field('Initial password (12+ characters)','adminPassword','password',true,'For an existing global email, the existing account password is retained.'),
    'Create school',async data=>{const result=await api('/platform/schools',{method:'POST',body:data});message('School created. School code: '+result.school.schoolCode);await refresh();});
  document.querySelector('#school-table').onclick=async event=>{const btn=event.target.closest('button[data-action]');if(!btn)return;const school=schools.find(s=>s.id===btn.dataset.id);if(!school)return;
    if(btn.dataset.action==='status'){const next=school.status==='active'?'suspended':'active';const reason=prompt('Reason for changing school status:');if(!reason||reason.trim().length<3)return;await api('/platform/schools/'+school.id+'/status',{method:'PATCH',body:{status:next,reason}});message(school.name+' is now '+next+'.');await refresh();}
    if(btn.dataset.action==='rotate'){const reason=prompt('Reason for rotating this school code:');if(!reason||reason.trim().length<3)return;const result=await api('/platform/schools/'+school.id+'/rotate-code',{method:'POST',body:{reason}});message('New school code: '+result.schoolCode);await refresh();}
    if(btn.dataset.action==='members'){await openSchoolMembers(school);}
    if(btn.dataset.action==='orders'){activeView='payments';document.querySelectorAll('.nav-item').forEach(n=>n.classList.toggle('active',n.dataset.view==='payments'));await renderPayments(school.id);}
  };
}
async function openSchoolMembers(school) {
  const [detail, result] = await Promise.all([
    api('/platform/schools/'+school.id),
    api('/platform/schools/'+school.id+'/memberships?limit=100'),
  ]);
  const rows=(result.data||[]).map(member=>'<tr><td>'+esc(member.name)+'</td><td>'+esc(member.email)+'</td><td>'+esc(member.role)+'</td><td>'+status(member.status)+'</td><td>'+(member.role==='school_admin'&&member.status==='active'?'—':'<button type="button" class="action" data-member-action="'+(member.status==='active'?'disable':'enable')+'" data-id="'+esc(member.membershipId)+'">'+(member.status==='active'?'Disable':'Enable')+'</button>')+'</td></tr>');
  const fields='<div class="panel"><h3>'+esc(detail.name)+'</h3><p>Code: <b>'+esc(detail.schoolCode)+'</b> · Status: '+status(detail.status)+'</p><p>Memberships: '+Number(detail.counts?.memberships||0)+' · Active administrators: '+Number(detail.counts?.activeAdmins||0)+' · Active teachers: '+Number(detail.counts?.activeTeachers||0)+'</p></div><h3>School memberships</h3>'+table(['Name','Email','Role','Status','Access'],rows,'No memberships found.');
  openDialog('School details and memberships',fields,'Close',async()=>{});
  document.querySelector('#dialog-fields').onclick=async event=>{
    const button=event.target.closest('button[data-member-action]');if(!button)return;
    const member=(result.data||[]).find(item=>item.membershipId===button.dataset.id);if(!member)return;
    const reason=prompt('Reason for changing '+member.name+' access:');if(!reason||reason.trim().length<3)return;
    const next=button.dataset.memberAction==='disable'?'disabled':'active';
    try {
      await api('/platform/schools/'+school.id+'/memberships/'+member.membershipId+'/status',{method:'PATCH',body:{status:next,reason}});
      message('Membership access updated.');
      dialog.close();
      await openSchoolMembers(school);
    } catch(error) { message(error.message,true); }
  };
}
function renderFeatures() {
  view.innerHTML=head('Feature catalogue','Set per-term prices and availability for optional school modules','<button class="primary" id="new-feature">Add feature</button>')+
    table(['Feature','Key','Price per term','Currency','Availability','Actions'],features.map(f=>'<tr><td><b>'+esc(f.name)+'</b><br><small>'+esc(f.description)+'</small></td><td>'+esc(f.featureKey)+'</td><td>'+money(f.pricePerTerm,f.currency)+'</td><td>'+esc(f.currency)+'</td><td>'+status(f.isActive?'active':'disabled')+'</td><td><button class="action" data-feature="'+esc(f.id)+'">Edit</button></td></tr>'));
  document.querySelector('#new-feature').onclick=()=>featureForm();
  view.querySelectorAll('[data-feature]').forEach(btn=>btn.onclick=()=>featureForm(features.find(f=>f.id===btn.dataset.feature)));
}
function featureForm(feature=null) {
  const f=feature||{featureKey:'',name:'',description:'',pricePerTerm:'',currency:'NGN',isActive:true};
  const fields=(feature
    ? '<label class="field">Feature key<input name="featureKey" value="'+esc(f.featureKey)+'" readonly required><small>Feature keys are immutable after creation.</small></label>'
    : field('Feature key','featureKey','text',true,'Use lowercase snake_case.'))
    + '<label class="field">Display name<input name="name" value="'+esc(f.name)+'" required></label>'
    + '<label class="field">Description<textarea name="description">'+esc(f.description)+'</textarea></label>'
    + '<label class="field">Price per term<input name="pricePerTerm" type="number" min="0" max="100000000" step="0.01" value="'+esc(f.pricePerTerm)+'" required></label>'
    + '<label class="field">Currency (ISO 4217)<input name="currency" value="'+esc(f.currency)+'" required></label>'
    + selectField('Availability','isActive',[['true','Active'],['false','Inactive']]);
  openDialog(feature?'Edit feature':'Add feature',fields,feature?'Save changes':'Create feature',async data=>{data.pricePerTerm=Number(data.pricePerTerm);data.isActive=data.isActive==='true';await api(feature?'/platform/features/'+feature.id:'/platform/features',{method:feature?'PUT':'POST',body:data});message('Feature catalogue saved.');await refresh();});
  const availability=document.querySelector('#dialog-fields select[name="isActive"]');
  if(availability) availability.value=String(f.isActive);
}
async function renderPayments(schoolId=null) {
  const orders=await loadOrders();
  const filtered=schoolId?orders.filter(o=>o.schoolId===schoolId):orders;
  view.innerHTML=head('Payment reviews','Review submitted payments before activating optional features')+
    table(['School','Period','Requested features','Total','Reference','Submitted','Decision'],filtered.map(o=>'<tr><td><b>'+esc(o.schoolName)+'</b><br><small>'+esc(o.schoolCode)+'</small></td><td>'+esc(o.academicYear)+'<br>'+esc(o.term)+'</td><td>'+o.items.map(i=>esc(i.featureName)).join(', ')+'</td><td>'+money(o.total,o.currency)+'</td><td>'+esc(o.paymentReference)+'</td><td>'+date(o.submittedAt)+'</td><td><div class="actions"><button class="action" data-review="approve" data-school="'+esc(o.schoolId)+'" data-order="'+esc(o.id)+'">Approve</button><button class="action danger" data-review="reject" data-school="'+esc(o.schoolId)+'" data-order="'+esc(o.id)+'">Reject</button></div></td></tr>'),'No payments are waiting for review.');
  view.querySelectorAll('[data-review]').forEach(btn=>btn.onclick=()=>{const approve=btn.dataset.review==='approve';const fields=approve?field('Feature access expiry date','expiresAt','date'):'';openDialog(approve?'Approve payment':'Reject payment',fields+'<label class="field">Decision note<textarea name="note" '+(approve?'':'required minlength="3"')+'></textarea></label>',approve?'Approve and activate':'Reject payment',async data=>{await api('/platform/schools/'+btn.dataset.school+'/feature-orders/'+btn.dataset.order+'/decision',{method:'POST',body:{decision:btn.dataset.review,note:data.note||'',...(approve?{expiresAt:data.expiresAt}:{})}});message(approve?'Payment approved and features activated.':'Payment rejected; no features were activated.');await refresh();});});
}
function renderAudit() {
  view.innerHTML=head('Platform audit trail','Review recorded platform administration actions')+
    table(['Action','Entity','Entity ID','Actor','Details','Date'],auditLogs.map(a=>'<tr><td>'+esc(a.action)+'</td><td>'+esc(a.entityType)+'</td><td>'+esc(a.entityId||'—')+'</td><td>'+esc(a.actorUserId||'—')+'</td><td><code>'+esc(JSON.stringify(a.details||{}))+'</code></td><td>'+date(a.createdAt)+'</td></tr>'));
}
async function refresh() { await loadBase(); await render(); }
async function render() { if(activeView==='overview')renderOverview();else if(activeView==='schools')renderSchools();else if(activeView==='features')renderFeatures();else if(activeView==='payments')await renderPayments();else renderAudit(); }
document.querySelector('#operator-name').textContent=user?.name||'Platform administrator';
document.querySelector('#sign-out').onclick=()=>{localStorage.removeItem(TOKEN_KEY);localStorage.removeItem(USER_KEY);location.replace('platform-login.html');};
document.querySelectorAll('.nav-item').forEach(btn=>btn.onclick=async()=>{activeView=btn.dataset.view;document.querySelectorAll('.nav-item').forEach(n=>n.classList.toggle('active',n===btn));try{await render();}catch(error){message(error.message,true);}});
try { const me=await api('/auth/me');if(!me.user?.isPlatformAdmin)throw new Error('This session is not a platform administrator.');await refresh(); }
catch(error){message(error.message,true);if(!token)location.replace('platform-login.html');}
