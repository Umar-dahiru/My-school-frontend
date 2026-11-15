import { boot } from './app.js';
import { get, post, put, patch } from './api.js';
import { $, esc, toast, safe, table } from './utils.js';
import { ic } from './icons.js';

const money = value => '₦' + Number(value || 0).toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2});
const terms = ['First Term','Second Term','Third Term'];
const levels = ['Nursery','Primary','JSS','SSS'];
let students=[],categories=[],invoices=[],structures=[],payments=[],activeTab='overview';

function field(label,id,value='',type='text'){
 return `<label>${label}<input id="${id}" type="${type}" value="${esc(value)}"></label>`;
}
function selectField(label,id,options){
 return `<label>${label}<select id="${id}">${options.map(o=>`<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('')}</select></label>`;
}
function panel(title,content){
 return `<section class="panel" style="margin-bottom:14px"><h3>${title}</h3>${content}</section>`;
}
function status(value){return `<span class="finance-status">${esc(value||'—')}</span>`;}
function tab(name,label){return `<button type="button" data-tab="${name}" class="${activeTab===name?'on':''}">${label}</button>`;}

boot('finance',['admin','bursar','cashier'],async(main,user)=>{
 const manager=['admin','bursar'].includes(user.role);
 const isAdmin=user.role==='admin';
 const [studentResult,categoryResult,invoiceResult,structureResult,paymentResult,overview,settings]=await Promise.all([
  get('/students',{limit:2000}),get('/finance/categories'),get('/finance/invoices'),get('/finance/structures'),get('/finance/payments'),get('/finance/overview'),get('/finance/settings')
 ]);
 students=studentResult.data||[];categories=categoryResult.data||[];invoices=invoiceResult.data||[];
 structures=structureResult.data||[];payments=paymentResult.data||[];
 render(main,user,overview,settings,manager,isAdmin);
});

async function render(main,user,overview,settings,manager,isAdmin){
 const s=overview.summary||{};
 main.innerHTML=`
  <div class="bar"><div><h2>Fees and Financial Management</h2><div class="finance-muted">Manage section fees, student invoices, payments and financial records.</div></div><span class="sp"></span><span class="finance-muted">Signed in as ${esc(user.role)}</span></div>
  <div class="finance-tabs">
   ${tab('overview','Overview')}${tab('categories','Fee categories')}${tab('structures','Fee structures')}${tab('invoices','Invoices')}${tab('payments','Payments')}${tab('statement','Student statement')}${tab('settings','Settings')}
   ${isAdmin?tab('staff','Finance staff'):''}
  </div>
  <div id="finance-content"></div>`;
 main.querySelectorAll('[data-tab]').forEach(b=>b.onclick=safe(async()=>{activeTab=b.dataset.tab;main.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('on',x.dataset.tab===activeTab));await renderSection(user,overview,settings,manager,isAdmin);}));
 await renderSection(user,overview,settings,manager,isAdmin);
}

async function renderSection(user,overview,settings,manager,isAdmin){
 const root=$('#finance-content');if(!root)return;
 const s=overview.summary||{};
 if(activeTab==='overview'){
  root.innerHTML=`
   <div class="finance-grid">
    <div class="stat"><div><div class="finance-muted">Total billed</div><div class="finance-kpi">${money(s.billed)}</div></div></div>
    <div class="stat"><div><div class="finance-muted">Collected</div><div class="finance-kpi">${money(s.collected)}</div></div></div>
    <div class="stat"><div><div class="finance-muted">Outstanding</div><div class="finance-kpi">${money(s.outstanding)}</div></div></div>
    <div class="stat"><div><div class="finance-muted">Invoices with balances</div><div class="finance-kpi">${s.owingCount||0}</div></div></div>
   </div>
   ${panel('Recent payments',table([['Receipt',r=>esc(r.receiptNo)],['Student',r=>esc(r.studentName)],['Admission No.',r=>esc(r.admissionNo)],['Amount',r=>money(r.amount)],['Method',r=>esc(r.method)],['Date',r=>new Date(r.paidAt).toLocaleDateString()]],overview.recentPayments||[]))}
   ${panel('Workflow',`<p class="finance-muted">1. Create fee categories. 2. Configure one fee structure for each section and term. 3. Publish the structure. 4. Generate student invoices. 5. Record payments and issue receipts.</p>`)}
  `;
 }else if(activeTab==='categories'){
  root.innerHTML=`
   ${manager?panel('Add fee category',`<form id="category-form" class="finance-form">
    ${field('Category name','cat-name')}${field('Description','cat-description')}
    <label><span>Instalments allowed</span><select id="cat-installments"><option value="true">Yes</option><option value="false">No — full payment required</option></select></label>
    <div><button class="btn" type="submit">Save category</button></div>
   </form>`):''}
   ${panel('Fee categories',table([['Category',r=>esc(r.name)],['Description',r=>esc(r.description)],['Instalments',r=>r.allowInstallments?'Allowed':'Not allowed'],['Status',r=>r.isActive?'Active':'Inactive'],...(manager?[['Action',r=>`<button class="btn sm ghost" data-toggle-cat="${r.id}" data-active="${r.isActive}">${r.isActive?'Disable':'Enable'}</button>`]]:[])],categories))}
  `;
  $('#category-form')?.addEventListener('submit',safe(async e=>{e.preventDefault();await post('/finance/categories',{name:$('#cat-name').value,description:$('#cat-description').value,allowInstallments:$('#cat-installments').value==='true'});toast('Fee category saved.');location.reload();}));
  root.querySelectorAll('[data-toggle-cat]').forEach(b=>b.onclick=safe(async()=>{await patch('/finance/categories/'+b.dataset.toggleCat,{isActive:b.dataset.active!=='true'});toast('Category updated.');location.reload();}));
 }else if(activeTab==='structures'){
  const catOptions=categories.filter(c=>c.isActive).map(c=>({value:c.id,label:c.name}));
  root.innerHTML=`
   ${manager?panel('Configure section fee structure',`<form id="structure-form">
    <div class="finance-form">
     ${selectField('Section','st-level',levels.map(v=>({value:v,label:v})))}
     ${field('Academic year','st-year',new Date().getFullYear()+'/'+(new Date().getFullYear()+1))}
     ${selectField('Term','st-term',terms.map(v=>({value:v,label:v})))}
     ${field('Structure title','st-title','School fees')}
     ${field('Payment due date','st-due','', 'date')}
    </div>
    <h4 style="margin:18px 0 8px">Fee items</h4>
    <div id="structure-items"></div>
    <div class="finance-actions"><button class="btn ghost" id="add-item" type="button">Add fee item</button><button class="btn" type="submit">Save draft structure</button></div>
   </form>`):''}
   ${panel('Existing fee structures',table([['Section',r=>esc(r.level)],['Academic year',r=>esc(r.academicYear)],['Term',r=>esc(r.term)],['Title',r=>esc(r.title)],['Items',r=>r.items?.length||0],['Status',r=>status(r.status)],['Total',r=>money((r.items||[]).reduce((a,x)=>a+Number(x.amount),0))],...(manager?[['Action',r=>r.status==='published'?'Published':`<button class="btn sm" data-publish="${r.id}">Publish</button>`]]:[])],structures))}
  `;
  const itemRoot=$('#structure-items');
  const addItem=()=>{const div=document.createElement('div');div.className='finance-item';div.innerHTML=`
   <label>Category<select class="item-category">${catOptions.map(c=>`<option value="${c.value}">${esc(c.label)}</option>`).join('')}</select></label>
   <label>Description<input class="item-description" placeholder="Optional details"></label>
   <label>Amount (₦)<input class="item-amount" type="number" min="0.01" step="0.01" required></label>
   <label>Instalments<select class="item-installments"><option value="true">Allowed</option><option value="false">Not allowed</option></select></label>
   <button class="btn dn sm remove-item" type="button">Remove</button>`;
   div.querySelector('.remove-item').onclick=()=>div.remove();itemRoot.append(div);};
  $('#add-item')?.addEventListener('click',addItem);if(catOptions.length)addItem();
  $('#structure-form')?.addEventListener('submit',safe(async e=>{e.preventDefault();const items=[...itemRoot.querySelectorAll('.finance-item')].map(x=>({categoryId:x.querySelector('.item-category').value,description:x.querySelector('.item-description').value,amount:Number(x.querySelector('.item-amount').value),allowInstallments:x.querySelector('.item-installments').value==='true'}));if(!items.length||items.some(x=>!x.categoryId||!Number.isFinite(x.amount)||x.amount<=0))throw new Error('Add at least one valid fee item.');const body={level:$('#st-level').value,academicYear:$('#st-year').value,term:$('#st-term').value,title:$('#st-title').value,dueDate:$('#st-due').value||null,items};await post('/finance/structures',body);toast('Fee structure saved as draft.');location.reload();}));
  root.querySelectorAll('[data-publish]').forEach(b=>b.onclick=safe(async()=>{await post('/finance/structures/'+b.dataset.publish+'/publish');toast('Fee structure published.');location.reload();}));
 }else if(activeTab==='invoices'){
  root.innerHTML=`
   ${manager?panel('Generate student invoices',`<form id="generate-form" class="finance-form">
    ${selectField('Section','gen-level',levels.map(v=>({value:v,label:v})))}
    ${field('Academic year','gen-year',new Date().getFullYear()+'/'+(new Date().getFullYear()+1))}
    ${selectField('Term','gen-term',terms.map(v=>({value:v,label:v})))}
    <label>Optional class<select id="gen-class"><option value="">All classes in section</option>${[...new Set(students.map(s=>s.className))].sort().map(n=>`<option>${esc(n)}</option>`).join('')}</select></label>
    <div><button class="btn" type="submit">Generate invoices</button></div>
   </form><p class="finance-muted">Existing invoices are skipped. Invoice amounts are snapshotted from the published fee structure.</p>`):''}
   ${panel('Student invoices',`<div class="filters"><input id="invoice-search" placeholder="Search student or admission number"><select id="invoice-level"><option value="">All sections</option>${levels.map(x=>`<option>${x}</option>`).join('')}</select></div><div id="invoice-table" class="finance-table"></div>`)}
   <div id="invoice-detail"></div>
  `;
  const draw=()=>{const q=$('#invoice-search').value.toLowerCase(),level=$('#invoice-level').value;const rows=invoices.filter(r=>(!level||r.level===level)&&(!q||r.studentName.toLowerCase().includes(q)||r.admissionNo.toLowerCase().includes(q)));$('#invoice-table').innerHTML=table([['Invoice',r=>esc(r.invoiceNo)],['Student',r=>esc(r.studentName)],['Admission',r=>esc(r.admissionNo)],['Class',r=>esc(r.className)],['Term',r=>esc(r.term)],['Total',r=>money(r.totalAmount)],['Paid',r=>money(r.amountPaid)],['Balance',r=>money(r.balance)],['Status',r=>status(r.status)],['Details',r=>`<button class="btn sm ghost" data-invoice="${r.id}">View</button>`]],rows);$('#invoice-table').querySelectorAll('[data-invoice]').forEach(b=>b.onclick=safe(async()=>{const d=await get('/finance/invoices/'+b.dataset.invoice);$('#invoice-detail').innerHTML=panel('Invoice '+esc(d.invoice.invoiceNo),`<p><b>${esc(d.invoice.studentName)}</b> · ${esc(d.invoice.admissionNo)} · ${esc(d.invoice.className)}</p><p>Total: <b>${money(d.invoice.totalAmount)}</b> &nbsp; Paid: <b>${money(d.invoice.amountPaid)}</b> &nbsp; Balance: <b>${money(d.invoice.balance)}</b></p>${table([['Charge',x=>esc(x.categoryName)],['Description',x=>esc(x.description)],['Amount',x=>money(x.amount)]],d.items)}`); }));};
  $('#invoice-search').oninput=draw;$('#invoice-level').onchange=draw;draw();
  $('#generate-form')?.addEventListener('submit',safe(async e=>{e.preventDefault();const className=$('#gen-class').value;const classRow=students.find(s=>s.className===className);const result=await post('/finance/invoices/generate',{level:$('#gen-level').value,academicYear:$('#gen-year').value,term:$('#gen-term').value,...(classRow?{classId:classRow.classId}:{})});toast(`Invoices created: ${result.created}; skipped: ${result.skipped}.`);location.reload();}));
 }else if(activeTab==='payments'){
  root.innerHTML=`
   ${panel('Record a payment',`<form id="payment-form" class="finance-form">
    <label class="wide">Student<select id="pay-student" required><option value="">Choose student</option>${students.map(s=>`<option value="${s.id}">${esc(s.admissionNo)} — ${esc(s.name)}</option>`).join('')}</select></label>
    <label class="wide">Invoice (optional)<select id="pay-invoice"><option value="">No invoice — record as student credit</option></select></label>
    ${field('Amount (₦)','pay-amount','','number')}
    ${selectField('Payment method','pay-method',['Cash','Bank transfer','POS','Cheque','Other'].map(v=>({value:v,label:v})))}
    ${field('Bank / POS reference','pay-reference')}
    <label class="wide">Notes<input id="pay-notes" maxlength="500"></label>
    <div><button class="btn" type="submit">Record payment and issue receipt</button></div>
   </form>`)}
   ${panel('Payment history',table([['Receipt',r=>esc(r.receiptNo)],['Student',r=>esc(r.studentName)],['Admission',r=>esc(r.admissionNo)],['Amount',r=>money(r.amount)],['Unallocated credit',r=>money(r.unallocatedAmount)],['Method',r=>esc(r.method)],['Date',r=>new Date(r.paidAt).toLocaleString()],['Status',r=>status(r.status)],...(manager?[['Action',r=>r.status==='posted'?`<button class="btn sm dn" data-reverse="${r.id}">Reverse</button>`:'—']]:[])],payments))}
  `;
  const invoiceSelect=()=>{const studentId=$('#pay-student').value;$('#pay-invoice').innerHTML='<option value="">No invoice — record as student credit</option>'+invoices.filter(i=>i.studentId===studentId&&Number(i.balance)>0).map(i=>`<option value="${i.id}">${esc(i.invoiceNo)} · ${esc(i.term)} · balance ${money(i.balance)}</option>`).join('');};
  // The invoice list is filtered by student; the API invoice response exposes the studentId through detail only.
  const studentInvoices=await get('/finance/invoices');
  const allInv=studentInvoices.data||[];
  $('#pay-student').onchange=()=>{const sid=$('#pay-student').value;$('#pay-invoice').innerHTML='<option value="">No invoice — record as student credit</option>'+allInv.filter(i=>i.studentId===sid&&Number(i.balance)>0).map(i=>`<option value="${i.id}">${esc(i.invoiceNo)} · ${esc(i.term)} · balance ${money(i.balance)}</option>`).join('');};
  $('#payment-form').addEventListener('submit',safe(async e=>{e.preventDefault();const studentId=$('#pay-student').value,invoiceId=$('#pay-invoice').value;const result=await post('/finance/payments',{studentId,...(invoiceId?{invoiceId}:{}),amount:Number($('#pay-amount').value),method:$('#pay-method').value,reference:$('#pay-reference').value,notes:$('#pay-notes').value,idempotencyKey:crypto.randomUUID()});toast(`Payment saved. Receipt: ${result.receiptNo}`);const w=window.open('','_blank');if(w){w.document.write(`<h2>Ibno Abbas Center for Islamic Education</h2><h3>OFFICIAL PAYMENT RECEIPT</h3><p>Receipt: ${esc(result.receiptNo)}</p><p>Student: ${esc(students.find(s=>s.id===studentId)?.name||'')}</p><p>Amount: ${money(result.amount)}</p><p>Method: ${esc($('#pay-method').value)}</p><p>Thank you.</p>`);w.document.close();w.print();}location.reload();}));
  root.querySelectorAll('[data-reverse]').forEach(b=>b.onclick=safe(async()=>{const reason=prompt('Reason for reversing this payment (required):');if(!reason||reason.trim().length<5)return;await post('/finance/payments/'+b.dataset.reverse+'/reverse',{reason});toast('Payment reversed and audit record saved.');location.reload();}));
 }else if(activeTab==='statement'){
  root.innerHTML=panel('Student account statement',`<div class="filters"><select id="statement-student"><option value="">Choose student</option>${students.map(s=>`<option value="${s.id}">${esc(s.admissionNo)} — ${esc(s.name)}</option>`).join('')}</select><button class="btn" id="load-statement">Load statement</button></div><div id="statement-result"></div>`);
  $('#load-statement').onclick=safe(async()=>{const id=$('#statement-student').value;if(!id)throw new Error('Choose a student first.');const d=await get('/finance/students/'+id+'/statement');$('#statement-result').innerHTML=`<h4>${esc(d.student.fullName)} · ${esc(d.student.admissionNo)} · ${esc(d.student.className)}</h4><p>Unallocated credit: <b>${money(d.unallocatedCredit)}</b></p><h4>Invoices</h4>${table([['Invoice',r=>esc(r.invoiceNo)],['Session',r=>esc(r.academicYear)],['Term',r=>esc(r.term)],['Total',r=>money(r.totalAmount)],['Paid',r=>money(r.amountPaid)],['Balance',r=>money(r.balance)],['Status',r=>status(r.status)]],d.invoices)}<h4 style="margin-top:16px">Payments</h4>${table([['Receipt',r=>esc(r.receiptNo)],['Amount',r=>money(r.amount)],['Unallocated',r=>money(r.unallocatedAmount)],['Method',r=>esc(r.method)],['Date',r=>new Date(r.paidAt).toLocaleDateString()],['Status',r=>status(r.status)]],d.payments)}`;});
 }else if(activeTab==='settings'){
  root.innerHTML=panel('Arrears handling',`<p class="finance-muted">The bursar chooses the school's policy for unpaid balances.</p><form id="arrears-form" class="finance-form"><label>Policy<select id="arrears-policy" ${manager?'':'disabled'}><option value="manual_review">Manual review — bursar reviews arrears before new billing</option><option value="carry_forward">Carry forward — retain outstanding balances for follow-up</option><option value="block_new_invoice">Block new invoice — require arrears review before next invoice</option></select></label><div><button class="btn" type="submit" ${manager?'':'disabled'}>Save policy</button></div></form>`);
  $('#arrears-policy').value=settings.arrearsPolicy||'manual_review';
  $('#arrears-form').onsubmit=safe(async e=>{e.preventDefault();await put('/finance/settings',{arrearsPolicy:$('#arrears-policy').value});toast('Arrears policy saved.');});
 }else if(activeTab==='staff'&&isAdmin){
  const staff=await get('/finance/staff');
  root.innerHTML=`
   ${panel('Create finance staff account',`<form id="staff-form" class="finance-form">
    ${field('Full name','staff-name')}${field('Email','staff-email','','email')}
    ${field('Phone','staff-phone')}${field('Temporary password','staff-password','','password')}
    ${selectField('Role','staff-role',[{value:'bursar',label:'Bursar'},{value:'cashier',label:'Cashier'}])}
    <div><button class="btn" type="submit">Create account</button></div>
   </form><p class="finance-muted">The user signs in through the normal school login page. Share temporary passwords securely and ask staff to change them after first sign-in.</p>`)}
   ${panel('Finance staff',table([['Name',r=>esc(r.name)],['Email',r=>esc(r.email)],['Phone',r=>esc(r.phone)],['Role',r=>esc(r.role)],['Status',r=>esc(r.status)]],staff.data))}
  `;
  $('#staff-form').onsubmit=safe(async e=>{e.preventDefault();await post('/finance/staff',{name:$('#staff-name').value,email:$('#staff-email').value,phone:$('#staff-phone').value,password:$('#staff-password').value,role:$('#staff-role').value});toast('Finance staff account created.');location.reload();});
 }
}
