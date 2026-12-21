// NEXUS AI — Cloudflare Worker (Phase 2 backend)
// Secrets live ONLY in Worker env vars (wrangler secret put ...), never in frontend/repo:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, LLM_API_KEY, LLM_MODEL (optional),
//   RAZORPAY_WEBHOOK_SECRET, ADMIN_TOKEN
// Without them, every endpoint returns a clear not-configured response — nothing is faked.

const json=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json','access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,OPTIONS'}});
const configured=env=>env.SUPABASE_URL&&env.SUPABASE_SERVICE_ROLE_KEY;
async function sb(env,path,opts={}){ // Supabase REST, service key server-side only
  const r=await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`,{...opts,headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,authorization:`Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,'content-type':'application/json',prefer:'return=representation',...(opts.headers||{})}});
  if(!r.ok)throw new Error('supabase '+r.status+': '+(await r.text()).slice(0,200));return r.json();}
async function audit(env,action,detail){try{await sb(env,'audit_logs',{method:'POST',body:JSON.stringify({actor:'nexus-agent',action,detail})})}catch(e){}}
const TOOLS=[ // LLM tool definitions; destructive tools are approval-gated below
 {name:'list_products',description:'List/search products',parameters:{type:'object',properties:{query:{type:'string'}}}},
 {name:'add_product',description:'Create a product',parameters:{type:'object',required:['name','price'],properties:{name:{type:'string'},price:{type:'number'},stock:{type:'integer'}}}},
 {name:'delete_product',description:'Delete a product (APPROVAL REQUIRED)',parameters:{type:'object',required:['id'],properties:{id:{type:'integer'}}}},
 {name:'list_orders',description:'List orders',parameters:{type:'object',properties:{status:{type:'string'}}}},
 {name:'update_order_status',description:'Update order status; cancelled needs approval',parameters:{type:'object',required:['id','status'],properties:{id:{type:'integer'},status:{type:'string'}}}},
 {name:'payment_summary',description:'Payments incl. failed',parameters:{type:'object',properties:{}}},
 {name:'analytics_report',description:'Revenue/orders report',parameters:{type:'object',properties:{}}}];
const SENSITIVE=new Set(['delete_product']);
async function runTool(env,name,args){
  if(SENSITIVE.has(name)||(name==='update_order_status'&&args.status==='cancelled')){
    const [row]=await sb(env,'approvals',{method:'POST',body:JSON.stringify({title:name,detail:JSON.stringify(args),action:{tool:name,args},status:'pending'})});
    await audit(env,'APPROVAL_QUEUED',name+' #'+row.id);
    return {queued_for_approval:true,approval_id:row.id,message:'Sensitive action queued. Nothing executed before human approval.'};}
  switch(name){
    case 'list_products':return sb(env,'products?select=*'+(args.query?`&name=ilike.*${encodeURIComponent(args.query)}*`:''));
    case 'add_product':{const [r]=await sb(env,'products',{method:'POST',body:JSON.stringify(args)});
      const check=await sb(env,`products?id=eq.${r.id}&select=id`);await audit(env,'ADD_PRODUCT',r.name);
      return {created:r,verified:check.length===1};}
    case 'list_orders':return sb(env,'orders?select=*'+(args.status?`&status=eq.${args.status}`:''));
    case 'update_order_status':{const [r]=await sb(env,`orders?id=eq.${args.id}`,{method:'PATCH',body:JSON.stringify({status:args.status})});
      await audit(env,'ORDER_STATUS','#'+args.id+' → '+args.status);return {updated:r,verified:r&&r.status===args.status};}
    case 'payment_summary':return sb(env,'payments?select=*&order=created_at.desc&limit=50');
    case 'analytics_report':{const pays=await sb(env,'payments?select=amount,status');
      return {captured_revenue:pays.filter(p=>p.status==='captured').reduce((s,p)=>s+ +p.amount,0),
              failed:pays.filter(p=>p.status==='failed').length,total_payments:pays.length};}
    default:throw new Error('unknown tool '+name);}}
async function llmPlan(env,instruction){ // OpenAI-compatible chat completions w/ tool calling
  if(!env.LLM_API_KEY)return null;
  const r=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',
    headers:{authorization:`Bearer ${env.LLM_API_KEY}`,'content-type':'application/json'},
    body:JSON.stringify({model:env.LLM_MODEL||'gpt-4o-mini',messages:[
      {role:'system',content:'You are NEXUS AI, a backend agent. Use tools only; never invent data. Destructive actions are approval-gated by the system.'},
      {role:'user',content:instruction}],
      tools:TOOLS.map(t=>({type:'function',function:t})),tool_choice:'auto'})});
  if(!r.ok)throw new Error('llm '+r.status);return r.json();}
async function hmacHex(secret,data){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const sig=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(data));
  return [...new Uint8Array(sig)].map(b=>b.toString(16).padStart(2,'0')).join('');}
export default{async fetch(req,env){const url=new URL(req.url);
  if(req.method==='OPTIONS')return json({});
  if(url.pathname==='/health')return json({service:'nexus-ai',configured:!!configured(env),llm:!!env.LLM_API_KEY,razorpay:!!env.RAZORPAY_WEBHOOK_SECRET,ts:new Date().toISOString()});
  if(url.pathname==='/webhooks/razorpay'&&req.method==='POST'){
    if(!env.RAZORPAY_WEBHOOK_SECRET)return json({error:'not_configured',need:['RAZORPAY_WEBHOOK_SECRET']},503);
    const body=await req.text(),sig=req.headers.get('x-razorpay-signature')||'';
    if(await hmacHex(env.RAZORPAY_WEBHOOK_SECRET,body)!==sig)return json({error:'bad_signature'},400);
    const evt=JSON.parse(body);if(configured(env))await audit(env,'RAZORPAY_WEBHOOK',evt.event||'unknown');
    return json({ok:true,event:evt.event});}
  if(!configured(env))return json({error:'not_configured',message:'Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY as Worker secrets. Phase 1 demo runs in-browser meanwhile.',need:['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY']},503);
  if(req.headers.get('authorization')!==`Bearer ${env.ADMIN_TOKEN}`)return json({error:'unauthorized'},401);
  try{
    if(url.pathname==='/agent/command'&&req.method==='POST'){const {instruction}=await req.json();
      if(!instruction)return json({error:'instruction required'},400);
      const plan=await llmPlan(env,instruction);
      if(!plan)return json({error:'llm_not_configured',need:['LLM_API_KEY']},503);
      const calls=plan.choices?.[0]?.message?.tool_calls||[];const results=[];
      for(const c of calls)results.push({tool:c.function.name,result:await runTool(env,c.function.name,JSON.parse(c.function.arguments||'{}'))});
      await audit(env,'COMMAND',instruction.slice(0,200));
      return json({instruction,tool_calls:results,reply:plan.choices?.[0]?.message?.content||null});}
    if(url.pathname==='/approvals'&&req.method==='GET')return json(await sb(env,'approvals?status=eq.pending&select=*'));
    if(url.pathname==='/approvals/decide'&&req.method==='POST'){const {id,approve}=await req.json();
      const [a]=await sb(env,`approvals?id=eq.${id}&select=*`);if(!a||a.status!=='pending')return json({error:'not pending'},409);
      await sb(env,`approvals?id=eq.${id}`,{method:'PATCH',body:JSON.stringify({status:approve?'approved':'rejected'})});
      if(!approve){await audit(env,'REJECTED',a.title);return json({ok:true,executed:false});}
      const {tool,args}=a.action;let result;
      if(tool==='delete_product')result=await sb(env,`products?id=eq.${args.id}`,{method:'DELETE'});
      else if(tool==='update_order_status')result=await sb(env,`orders?id=eq.${args.id}`,{method:'PATCH',body:JSON.stringify({status:args.status})});
      await audit(env,'APPROVED+EXECUTED',a.title);return json({ok:true,executed:true,result});}
    return json({error:'not_found'},404);
  }catch(e){return json({error:String(e.message||e)},500);}}};
