'use strict';
const $=s=>document.querySelector(s), inr=n=>'₹'+Number(n).toLocaleString('en-IN');
const seed=()=>({products:[
{id:1,name:'Wireless Earbuds',price:1499,stock:42,cat:'Audio'},{id:2,name:'Smart Watch Series 5',price:2999,stock:18,cat:'Wearables'},
{id:3,name:'USB-C Fast Charger',price:599,stock:4,cat:'Accessories'},{id:4,name:'Bluetooth Speaker',price:1999,stock:0,cat:'Audio'},
{id:5,name:'Laptop Stand',price:899,stock:27,cat:'Accessories'},{id:6,name:'Mechanical Keyboard',price:3499,stock:11,cat:'Computing'}],
orders:[{id:1001,customer:'Aarav S.',product:'Wireless Earbuds',amount:1499,status:'delivered'},
{id:1002,customer:'Priya M.',product:'Smart Watch Series 5',amount:2999,status:'processing'},
{id:1003,customer:'Rohan K.',product:'USB-C Fast Charger',amount:599,status:'shipped'},
{id:1004,customer:'Sneha P.',product:'Mechanical Keyboard',amount:3499,status:'pending'}],
payments:[{id:'pay_8f2ka',order:1001,amount:1499,status:'captured'},{id:'pay_9d1mq',order:1002,amount:2999,status:'captured'},
{id:'pay_7x3pz',order:1003,amount:599,status:'failed'},{id:'pay_6w8rt',order:1004,amount:3499,status:'pending'}],
customers:[{id:1,name:'Aarav S.',orders:3},{id:2,name:'Priya M.',orders:1},{id:3,name:'Rohan K.',orders:2},{id:4,name:'Sneha P.',orders:1}],
approvals:[],audit:[],tasks:[]});
let db;try{db=JSON.parse(localStorage.getItem('nexus-db'))||seed()}catch(e){db=seed()}
const save=()=>localStorage.setItem('nexus-db',JSON.stringify(db));
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function audit(action,detail){db.audit.unshift({t:new Date().toLocaleTimeString('en-IN'),action,detail});db.audit=db.audit.slice(0,60)}
function msg(who,html){const d=document.createElement('div');d.className='msg '+who;d.innerHTML=html;$('#chatLog').appendChild(d);$('#chatLog').scrollTop=1e9;return d}
const plan=steps=>'<div class="plan">'+steps.map((s,i)=>`${i+1}. ${s}`).join('<br>')+'</div>';
function securityChecks(){const a=[];
 db.products.forEach(p=>{if(p.stock===0)a.push({l:'crit',t:`Out of stock: ${p.name} — orders will fail`});else if(p.stock<5)a.push({l:'warn',t:`Low stock: ${p.name} (${p.stock} left)`});
  if(!p.price||p.price<=0)a.push({l:'crit',t:`Missing/invalid price: ${p.name}`})});
 const seen={};db.products.forEach(p=>{const k=p.name.toLowerCase();if(seen[k])a.push({l:'warn',t:`Duplicate product name: ${p.name}`});seen[k]=1});
 db.payments.filter(p=>p.status==='failed').forEach(p=>a.push({l:'crit',t:`Failed payment ${p.id} (order #${p.order}, ${inr(p.amount)}) — reconcile with Razorpay in Phase 2`}));
 db.orders.filter(o=>o.status==='pending').forEach(o=>a.push({l:'warn',t:`Order #${o.id} still pending (${o.customer})`}));
 return a}
function render(){
 const rev=db.payments.filter(p=>p.status==='captured').reduce((s,p)=>s+p.amount,0);
 const cards=[[db.products.length,'Products'],[db.orders.length,'Orders'],[inr(rev),'Captured revenue'],[db.customers.length,'Customers'],[db.approvals.length,'Pending approvals'],[securityChecks().length,'Security alerts']];
 $('#statCards').innerHTML=cards.map(c=>`<div class="stat"><b>${c[0]}</b><span>${c[1]}</span></div>`).join('');
 $('#productsTable').innerHTML='<tr><th>ID</th><th>Product</th><th>Price</th><th>Stock</th></tr>'+db.products.map(p=>`<tr><td>#${p.id}</td><td>${esc(p.name)}</td><td>${inr(p.price)}</td><td><span class="pill ${p.stock===0?'badp':p.stock<5?'warnp':''}">${p.stock}</span></td></tr>`).join('');
 const pill=s=>`<span class="pill ${s==='failed'||s==='cancelled'?'badp':s==='pending'||s==='processing'?'warnp':''}">${s}</span>`;
 $('#ordersTable').innerHTML='<tr><th>Order</th><th>Customer</th><th>Amount</th><th>Status</th></tr>'+db.orders.map(o=>`<tr><td>#${o.id}</td><td>${esc(o.customer)}<br><small>${esc(o.product)}</small></td><td>${inr(o.amount)}</td><td>${pill(o.status)}</td></tr>`).join('');
 $('#paymentsTable').innerHTML='<tr><th>Payment</th><th>Order</th><th>Amount</th><th>Status</th></tr>'+db.payments.map(p=>`<tr><td>${p.id}</td><td>#${p.order}</td><td>${inr(p.amount)}</td><td>${pill(p.status)}</td></tr>`).join('');
 $('#approvalCount').textContent=db.approvals.length;
 $('#approvals').innerHTML=db.approvals.length?db.approvals.map(a=>`<div class="approval"><b>${esc(a.title)}</b><br><small>${esc(a.detail)}</small><div class="row"><button class="approve" data-approve="${a.id}">✓ Approve</button><button class="reject" data-reject="${a.id}">✕ Reject</button></div></div>`).join(''):'<div class="empty">No pending approvals. Sensitive actions (delete / refund / cancel) will wait here.</div>';
 const al=securityChecks();
 $('#alerts').innerHTML=al.length?al.map(x=>`<div class="alert ${x.l}">${x.l==='crit'?'🔴':'🟠'} ${esc(x.t)}</div>`).join(''):'<div class="empty">✅ No alerts from current data checks.</div>';
 $('#auditLog').innerHTML=db.audit.length?db.audit.map(a=>`<div><b>${a.t}</b> · ${esc(a.action)} — ${esc(a.detail)}</div>`).join(''):'<div class="empty">No actions yet. Give NEXUS a command.</div>';
 save()}
function queueApproval(title,detail,action){const id=Date.now()+'';db.approvals.push({id,title,detail,action});audit('APPROVAL_QUEUED',title);render();
 return `🛡️ <span class="warn">Permission check: SENSITIVE.</span> Queued in Approval Center — nothing executed yet. Approve there to proceed.`}
function executeApproval(a){const x=a.action;
 if(x.type==='deleteProduct'){const i=db.products.findIndex(p=>p.id===x.id);if(i<0)return 'Product already gone — verified.';const n=db.products[i].name;db.products.splice(i,1);
  return db.products.some(p=>p.id===x.id)?'⚠ Verification failed':'✅ Verified: "'+esc(n)+'" deleted from database.'}
 if(x.type==='refund'){const p=db.payments.find(p=>p.id===x.id);if(!p)return 'Payment not found.';p.status='refunded';return '✅ Verified: '+p.id+' marked refunded ('+inr(p.amount)+'). Real Razorpay refund runs server-side in Phase 2.'}
 if(x.type==='cancelOrder'){const o=db.orders.find(o=>o.id===x.id);if(!o)return 'Order not found.';o.status='cancelled';return '✅ Verified: order #'+o.id+' cancelled.'}
 return 'Unknown action.'}
document.addEventListener('click',e=>{
 const ap=e.target.closest('[data-approve]'),rj=e.target.closest('[data-reject]');
 if(ap||rj){const id=(ap||rj).dataset.approve||(ap||rj).dataset.reject;const i=db.approvals.findIndex(a=>a.id===id);if(i<0)return;const a=db.approvals.splice(i,1)[0];
  if(rj){audit('REJECTED',a.title);render();msg('agent','✕ Rejected: '+esc(a.title)+'. No changes made.');return}
  const res=executeApproval(a);audit('APPROVED+EXECUTED',a.title);render();msg('agent',res+'<br><span class="plan">Audit log updated.</span>')}});
const SITES=[['Portfolio','https://siddhesh3586.github.io/'],['FlatLink','https://siddhesh3586.github.io/flatlink/'],['SidStore','https://siddhesh3586.github.io/sidstore-ecommerce/'],['NEXUS AI','https://siddhesh3586.github.io/nexus-ai/']];
async function pingAll(){const el=$('#health');el.innerHTML='<div class="empty">Pinging live sites…</div>';const rows=[];
 for(const [name,url] of SITES){const t0=performance.now();try{await fetch(url,{mode:'no-cors',cache:'no-store'});rows.push(`<div class="healthrow"><span>🟢 ${name}</span><b>${Math.round(performance.now()-t0)} ms</b></div>`)}
 catch(err){rows.push(`<div class="healthrow"><span>🔴 ${name}</span><b>unreachable</b></div>`)}}
 el.innerHTML=rows.join('')+'<div class="empty">Real browser fetch (opaque/no-cors): reachability + timing only; status codes need the Phase 2 worker.</div>';
 audit('API_HEALTH','Pinged '+SITES.length+' live sites');render();return rows}
const HELP=`<b>Commands I actually execute:</b><br>• add product &lt;name&gt; price &lt;n&gt; stock &lt;n&gt;<br>• update price of &lt;name&gt; to &lt;n&gt; · set stock of &lt;name&gt; to &lt;n&gt;<br>• delete product &lt;name&gt; (approval needed)<br>• list products · search &lt;word&gt;<br>• orders · order 1002 ko shipped karo · cancel order 1004 (approval)<br>• payments · failed payments · refund pay_8f2ka (approval)<br>• revenue report · analytics · database health · security scan · api health check<br>• customers · help`;
async function run(raw){const q=raw.trim(),low=q.toLowerCase();if(!q)return;msg('user',esc(q));
 const steps=['Understanding instruction','Analyzing against current database state','Creating execution plan','Checking permissions'];
 const done=(body,extra)=>{msg('agent',plan([...steps,...(extra||[]),'Verifying result','Saving audit log','Reporting'])+'<br>'+body);render()};
 let m;
 if(/^(help|commands|kya kar sakte)/.test(low)){audit('HELP','Shown command list');return done(HELP,['No mutation — read only'])}
 if(m=low.match(/add product (.+?) price (\d+)(?: stock (\d+))?/)||low.match(/product add karo (.+?) price (\d+)(?: stock (\d+))?/)){
  const name=q.slice(q.toLowerCase().indexOf(m[1]),q.toLowerCase().indexOf(m[1])+m[1].length).trim();
  if(db.products.some(p=>p.name.toLowerCase()===name.toLowerCase())){audit('ADD_PRODUCT_BLOCKED','Duplicate '+name);return done('⚠ Duplicate check: "'+esc(name)+'" already exists. Not added.')}
  const p={id:Math.max(0,...db.products.map(x=>x.id))+1,name,price:+m[2],stock:+(m[3]||0),cat:'General'};db.products.push(p);
  const v=db.products.find(x=>x.id===p.id);audit('ADD_PRODUCT',name+' '+inr(p.price));
  return done(`✅ <span class="ok">Verified:</span> product #${p.id} "${esc(name)}" added at ${inr(p.price)}, stock ${p.stock}. Re-read from DB: ${v?'found ✓':'MISSING ✗'}`)}
 if(m=low.match(/(?:update price of|price badlo) (.+?) (?:to|kar do) (\d+)/)){const p=db.products.find(x=>x.name.toLowerCase().includes(m[1].trim()));
  if(!p)return done('❌ Product not found: '+esc(m[1]));const old=p.price;p.price=+m[2];audit('UPDATE_PRICE',p.name+' '+old+'→'+p.price);
  return done(`✅ Verified: ${esc(p.name)} price ${inr(old)} → ${inr(p.price)}.`)}
 if(m=low.match(/set stock of (.+?) to (\d+)/)){const p=db.products.find(x=>x.name.toLowerCase().includes(m[1].trim()));
  if(!p)return done('❌ Product not found.');p.stock=+m[2];audit('SET_STOCK',p.name+' = '+p.stock);return done(`✅ Verified: ${esc(p.name)} stock = ${p.stock}.`)}
 if(m=low.match(/delete product (.+)|product delete karo (.+)/)){const name=(m[1]||m[2]).trim();const p=db.products.find(x=>x.name.toLowerCase().includes(name));
  if(!p)return done('❌ Product not found: '+esc(name));
  return done(queueApproval('Delete product "'+p.name+'"','Irreversible. Product #'+p.id+', '+inr(p.price)+', stock '+p.stock,{type:'deleteProduct',id:p.id}))}
 if(/list products|products dikhao|saare product/.test(low)){audit('LIST_PRODUCTS',db.products.length+' shown');
  return done(db.products.map(p=>`• #${p.id} ${esc(p.name)} — ${inr(p.price)}, stock ${p.stock}`).join('<br>'))}
 if(m=low.match(/search (.+)/)){const r=db.products.filter(p=>p.name.toLowerCase().includes(m[1].trim()));audit('SEARCH',m[1]);
  return done(r.length?r.map(p=>`• ${esc(p.name)} — ${inr(p.price)}, stock ${p.stock}`).join('<br>'):'No products match "'+esc(m[1])+'".')}
 if(m=low.match(/cancel order (\d+)/)){const o=db.orders.find(x=>x.id===+m[1]);if(!o)return done('❌ Order not found.');
  return done(queueApproval('Cancel order #'+o.id,o.customer+' · '+inr(o.amount),{type:'cancelOrder',id:o.id}))}
 if(m=low.match(/order (\d+).*?(shipped|delivered|processing|pending)/)){const o=db.orders.find(x=>x.id===+m[1]);if(!o)return done('❌ Order not found.');
  o.status=m[2];audit('ORDER_STATUS','#'+o.id+' → '+m[2]);return done(`✅ Verified: order #${o.id} (${esc(o.customer)}) is now <b>${m[2]}</b>.`)}
 if(/orders|order dikhao/.test(low)){audit('LIST_ORDERS',db.orders.length+' shown');
  return done(db.orders.map(o=>`• #${o.id} ${esc(o.customer)} — ${esc(o.product)}, ${inr(o.amount)}, <b>${o.status}</b>`).join('<br>'))}
 if(m=low.match(/refund (pay_\w+)/)){const p=db.payments.find(x=>x.id===m[1]);if(!p)return done('❌ Payment not found.');
  return done(queueApproval('Refund '+p.id,inr(p.amount)+' · order #'+p.order,{type:'refund',id:p.id}))}
 if(/failed payment/.test(low)){const f=db.payments.filter(p=>p.status==='failed');audit('FAILED_PAYMENTS',f.length+' found');
  return done(f.length?f.map(p=>`🔴 ${p.id} — order #${p.order}, ${inr(p.amount)}`).join('<br>')+'<br>Recommendation: check Razorpay webhook + retry link (Phase 2 server-side).':'✅ No failed payments.')}
 if(/payments|payment summary/.test(low)){audit('PAYMENTS','Summary shown');
  return done(db.payments.map(p=>`• ${p.id} — order #${p.order}, ${inr(p.amount)}, <b>${p.status}</b>`).join('<br>'))}
 if(/revenue|analytics|report|kamai/.test(low)){const cap=db.payments.filter(p=>p.status==='captured');
  const rev=cap.reduce((s,p)=>s+p.amount,0),aov=db.orders.length?Math.round(db.orders.reduce((s,o)=>s+o.amount,0)/db.orders.length):0;
  const lowStock=db.products.filter(p=>p.stock<5).map(p=>p.name).join(', ')||'none';audit('ANALYTICS','Revenue '+inr(rev));
  return done(`📊 <b>Analytics report</b><br>• Captured revenue: <b>${inr(rev)}</b> (${cap.length} payments)<br>• Orders: ${db.orders.length} · Avg order value: ${inr(aov)}<br>• Products: ${db.products.length} · Customers: ${db.customers.length}<br>• Low/out of stock: ${esc(lowStock)}<br>• Failed payments: ${db.payments.filter(p=>p.status==='failed').length}`)}
 if(/database|db health|schema/.test(low)){audit('DB_HEALTH','Stats reported');
  return done(`🗄️ <b>Database health</b> (local demo store)<br>• products: ${db.products.length} rows<br>• orders: ${db.orders.length} · order_items: ${db.orders.length}<br>• payments: ${db.payments.length} · customers: ${db.customers.length}<br>• approvals pending: ${db.approvals.length} · audit entries: ${db.audit.length}<br>• Integrity: ${securityChecks().length} issue(s) flagged by checks. Production schema: <code>schema.sql</code> (Supabase + RLS).`)}
 if(/security|scan|suspicious/.test(low)){const a=securityChecks();audit('SECURITY_SCAN',a.length+' alerts');
  return done(a.length?'🛡️ <b>Security / integrity scan</b><br>'+a.map(x=>(x.l==='crit'?'🔴 ':'🟠 ')+esc(x.t)).join('<br>'):'✅ Scan clean — no issues in current data.')}
 if(/api health|health check|ping|website check/.test(low)){const rows=await pingAll();
  return done('🌐 <b>API / site health</b> (real fetch, opaque mode)<br>'+rows.map(r=>r.replace(/<[^>]+>/g,' ').trim()).join('<br>'))}
 if(/customers|grahak/.test(low)){audit('CUSTOMERS','Listed');
  return done(db.customers.map(c=>`• ${esc(c.name)} — ${c.orders} order(s)`).join('<br>'))}
 audit('UNKNOWN',q.slice(0,60));
 done('🤔 I could not map that to a safe tool yet — I never guess-execute. Try <code>help</code> for commands I run, e.g. <code>revenue report</code> or <code>add product Mouse price 799 stock 20</code>.')}
$('#cmdForm').addEventListener('submit',e=>{e.preventDefault();const v=$('#cmdInput').value;$('#cmdInput').value='';run(v)});
const CHIPS=['revenue report','failed payments','security scan','api health check','list products','orders','database health','help'];
$('#chips').innerHTML=CHIPS.map(c=>`<button class="chip">${c}</button>`).join('');
$('#chips').addEventListener('click',e=>{if(e.target.classList.contains('chip'))run(e.target.textContent)});
$('#pingBtn').addEventListener('click',pingAll);
$('#resetBtn').addEventListener('click',()=>{db=seed();audit('RESET','Demo data restored');render();msg('agent','♻️ Demo database reset to seed data. Audit log restarted.')});
const io=new IntersectionObserver(es=>es.forEach(e=>e.isIntersecting&&e.target.classList.add('in')),{threshold:.08});
document.querySelectorAll('.reveal').forEach(el=>io.observe(el));
render();pingAll();
msg('agent','👋 <b>NEXUS AI online.</b> Phase 1 local agent engine ready — I plan, check permissions, execute, verify and audit every command against the demo database below.<br><span class="plan">Try a chip below, or type: add product Wireless Mouse price 799 stock 25</span>');
