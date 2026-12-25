const SUPABASE_URL="https://qnkddysjbiauplefuxaq.supabase.co";
const SUPABASE_KEY=null;
const ADMIN_GATEWAY=SUPABASE_URL+"/functions/v1/admin-gateway";
const ADMIN_TOKEN=(location.hash||"").replace(/^#/,"");
let ADMIN_SESSION_ID=sessionStorage.getItem("mh_admin_session_id");
if(!ADMIN_SESSION_ID){ADMIN_SESSION_ID=crypto.randomUUID();sessionStorage.setItem("mh_admin_session_id",ADMIN_SESSION_ID)}
let profile=null,settings=null,currentView="orders",lockTimer=null,orderMonitorTimer=null,orderMonitorBusy=false,knownOrderIds=null,notificationPermission="default";
let orderAudioContext=null;
const $=s=>document.querySelector(s);
const money=n=>Number(n||0).toFixed(2)+" EGP";
function toast(m){const e=$("#toast");if(!e)return;e.textContent=m;e.classList.add("show");setTimeout(()=>e.classList.remove("show"),2600)}
function label(s){return({new:"جديد 🔔",confirmed:"تم التأكيد",preparing:"قيد التحضير",ready:"جاهز",on_the_way:"في الطريق للزبون 🚚",served:"تم التقديم",completed:"مكتمل",cancelled:"ملغي"})[s]||s}
function fmt(d){return d?new Date(d).toLocaleString("ar-EG",{dateStyle:"short",timeStyle:"short"}):"—"}
function displayOrderNumber(value){const raw=String(value||"");const parts=raw.split("-");if(parts.length===3&&parts[0]==="20G")return {short:parts[2],reference:raw};return {short:raw||"—",reference:""};}
const ADMIN_TAB_TITLE="TIBA · الإدارة";
function updateAdminTabBadge(count){
 const n=Math.max(0,Number(count)||0);
 document.title=(n>0?"("+n+") ":"")+ADMIN_TAB_TITLE;
 let icon=document.querySelector('link[rel~="icon"][data-admin-tab-icon]');
 if(!icon){icon=document.createElement("link");icon.rel="icon";icon.type="image/png";icon.dataset.adminTabIcon="true";document.head.appendChild(icon)}
 const canvas=document.createElement("canvas");canvas.width=64;canvas.height=64;
 const ctx=canvas.getContext("2d");
 ctx.fillStyle="#20352d";ctx.beginPath();ctx.roundRect(4,4,56,56,14);ctx.fill();
 ctx.fillStyle="#f7f2e8";ctx.font="bold 35px Arial";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText("20",32,34);
 if(n>0){ctx.fillStyle="#d62828";ctx.beginPath();ctx.arc(49,15,14,0,Math.PI*2);ctx.fill();ctx.fillStyle="#fff";ctx.font="bold 17px Arial";ctx.fillText(n>99?"99+":String(n),49,15)}
 icon.href=canvas.toDataURL("image/png");
}

let notificationRequestPending=false;
const NOTIFICATIONS_ENABLED_KEY="20grams_order_notifications_enabled";
function areOrderNotificationsEnabled(){return localStorage.getItem(NOTIFICATIONS_ENABLED_KEY)==="true"}
async function requestOrderNotifications(){
 const b=$("#enableNotifications");
 if(!("Notification" in window)){toast("المتصفح لا يدعم إشعارات الطلبات");updateNotificationButton();return}
 if(notificationRequestPending)return;
 if(Notification.permission==="granted"){notificationPermission="granted";localStorage.setItem(NOTIFICATIONS_ENABLED_KEY,"true");updateNotificationButton();toast("تم تشغيل إشعارات الطلبات");return}
 if(Notification.permission==="denied"){notificationPermission="denied";updateNotificationButton();toast("الإشعارات محظورة؛ فعّلها من إعدادات الموقع في المتصفح");return}
 notificationRequestPending=true;
 if(b){b.disabled=true;b.textContent="⏳ جارٍ طلب إذن الإشعارات..."}
 try{
  const permission=await Notification.requestPermission();
  notificationPermission=permission;
  if(permission==="granted")localStorage.setItem(NOTIFICATIONS_ENABLED_KEY,"true");
  toast(permission==="granted"?"تم تشغيل إشعارات الطلبات":permission==="denied"?"الإشعارات محظورة؛ فعّلها من إعدادات الموقع في المتصفح":"لم يتم منح إذن الإشعارات");
 }catch(error){
  console.warn("Notification permission request failed",error);
  toast("تعذر طلب إذن الإشعارات؛ راجع إعدادات الموقع في المتصفح");
 }finally{
  notificationRequestPending=false;
  updateNotificationButton();
 }
}
function updateNotificationButton(){
 const b=$("#enableNotifications");if(!b)return;
 if(!("Notification" in window)){b.textContent="الإشعارات غير مدعومة";b.disabled=true;return}
 notificationPermission=Notification.permission;
 if(notificationRequestPending){b.textContent="⏳ جارٍ طلب إذن الإشعارات...";b.disabled=true;return}
 b.disabled=false;
 if(notificationPermission==="granted"){
  b.textContent=areOrderNotificationsEnabled()?"🔕 إيقاف الإشعارات":"🔔 تشغيل الإشعارات";
 }else{
  b.textContent=notificationPermission==="denied"?"🔕 الإشعارات محظورة":"🔔 تفعيل إشعارات الطلبات";
 }
 b.classList.toggle("notifications-on",notificationPermission==="granted"&&areOrderNotificationsEnabled());
}

async function announceNewOrder(order){
 const number=order.order_number||"—";
 toast("🔔 وصل طلب جديد #"+number);
 try{if("Notification" in window&&Notification.permission==="granted"&&areOrderNotificationsEnabled()){const n=new Notification("طلب جديد — TIBA",{body:"وصل طلب جديد رقم #"+number,tag:"mh-order-"+order.id,renotify:false});n.onclick=()=>{window.focus();currentView="orders";renderView();n.close()}}}catch(e){console.warn("Notification unavailable",e)}
 try{const C=window.AudioContext||window.webkitAudioContext;if(C){if(!orderAudioContext)orderAudioContext=new C();const ctx=orderAudioContext;if(ctx.state==="suspended")await ctx.resume();[1175].forEach((hz,i)=>{const osc=ctx.createOscillator(),gain=ctx.createGain(),start=ctx.currentTime+i*.24;osc.type="square";osc.frequency.value=hz;gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(1,start+.015);gain.gain.setValueAtTime(.95,start+.72);gain.gain.exponentialRampToValueAtTime(.0001,start+.78);osc.connect(gain);gain.connect(ctx.destination);osc.start(start);osc.stop(start+.8)})}}catch(e){console.warn("Order alert sound unavailable",e)}
}
async function checkForNewOrders(initial=false){
 // Prevent overlapping one-second polls: an older, slower response must never overwrite a newer badge count.
 if(orderMonitorBusy)return;
 orderMonitorBusy=true;
 try{
  const r=await db.from("orders").select("id,order_number,created_at,status").order("created_at",{ascending:false}).limit(1000);
  if(r.error||!Array.isArray(r.data)){
   console.warn("Order counter refresh failed",r.error?.message||"Invalid response");
   return;
  }
  const current=new Set(r.data.map(o=>String(o.id)));
  const newCount=r.data.filter(o=>o.status==="new").length;
  updateAdminTabBadge(newCount);
  if(knownOrderIds===null||initial){knownOrderIds=current;return}
  const fresh=r.data.filter(o=>!knownOrderIds.has(String(o.id))).sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));
  knownOrderIds=current;
  if(fresh.length){fresh.forEach(announceNewOrder);invalidateAdminView("orders");if(currentView==="orders")await orders()}
 }catch(error){
  console.warn("Order monitor error",error);
 }finally{
  orderMonitorBusy=false;
 }
}
function startOrderMonitor(){
 updateNotificationButton();
 if(orderMonitorTimer)clearInterval(orderMonitorTimer);
 orderMonitorBusy=false;
 checkForNewOrders(true);
 orderMonitorTimer=setInterval(()=>checkForNewOrders(false),1000);
}


async function gateway(body){
  if(!ADMIN_TOKEN)return{data:null,error:{message:"رابط الإدارة غير صالح."}};
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),20000);
  try{
    const response=await fetch(ADMIN_GATEWAY,{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...body,token:ADMIN_TOKEN,sessionId:ADMIN_SESSION_ID}),
      cache:"no-store",
      signal:controller.signal
    });
    let result=null;
    try{result=await response.json()}catch(_){}
    if(!response.ok)return{data:null,error:{message:result?.error||result?.reason||("تعذر الاتصال بخادم الإدارة ("+response.status+")."),status:response.status}};
    return{data:result?.data??result?.ok??null,error:result?.error?{message:result.error}:null};
  }catch(error){
    const message=error?.name==="AbortError"?"انتهت مهلة الاتصال بخادم الإدارة.":"تعذر الاتصال بخادم الإدارة: "+(error?.message||"خطأ غير معروف.");
    return{data:null,error:{message}};
  }finally{
    clearTimeout(timer);
  }
}

class AdminQuery{
  constructor(table){this.body={table,action:"select",columns:"*",filters:[],orders:[]}}
  select(columns="*"){this.body.action="select";this.body.columns=columns;return this}
  insert(data){this.body.action="insert";this.body.data=data;return this}
  update(data){this.body.action="update";this.body.data=data;return this}
  upsert(data,options={}){this.body.action="upsert";this.body.data=data;this.body.options=options;return this}
  delete(){this.body.action="delete";return this}
  eq(column,value){this.body.filters.push({op:"eq",column,value});return this}
  neq(column,value){this.body.filters.push({op:"neq",column,value});return this}
  ilike(column,value){this.body.filters.push({op:"ilike",column,value});return this}
  is(column,value){this.body.filters.push({op:"is",column,value});return this}
  in(column,value){this.body.filters.push({op:"in",column,value});return this}
  gt(column,value){this.body.filters.push({op:"gt",column,value});return this}
  gte(column,value){this.body.filters.push({op:"gte",column,value});return this}
  lt(column,value){this.body.filters.push({op:"lt",column,value});return this}
  lte(column,value){this.body.filters.push({op:"lte",column,value});return this}
  order(column,opts={}){this.body.orders.push({column,ascending:opts.ascending!==false});return this}
  limit(n){this.body.limit=n;return this}
  maybeSingle(){this.body.maybeSingle=true;return this}
  then(resolve,reject){return gateway(this.body).then(resolve,reject)}
  catch(reject){return gateway(this.body).catch(reject)}
}
const db={
  from(table){return new AdminQuery(table)},
  rpc(name,args={}){return gateway({op:"rpc",name,args})},
  channel(){return{on(){return this},subscribe(){return this},unsubscribe(){return Promise.resolve()}}},
  functions:{invoke:async(name,opts)=>({data:null,error:{message:"هذه العملية غير متاحة في نظام الإدارة الجديد"}})}
};

async function lock(action){
  const r=await gateway({op:"lock",action});
  if(action==="acquire"||action==="heartbeat")return !!r.data;
  return !!r.data;
}
function logoutAdmin(){
  sessionStorage.removeItem("20grams_admin_password_ok");
  if(orderMonitorTimer){clearInterval(orderMonitorTimer);orderMonitorTimer=null}
  orderMonitorBusy=false;
  knownOrderIds=null;
  updateAdminTabBadge(0);
  showPasswordLogin("تم تسجيل الخروج بنجاح. أدخل كلمة مرور الإدارة للدخول مرة أخرى.");
}
function showMessage(title,text){
  $("#loginView").classList.remove("hidden");$("#appView").classList.add("hidden");
  $("#loginTitle").textContent=title;$("#loginText").textContent=text;
}
function showPasswordLogin(message="أدخل كلمة مرور الإدارة للمتابعة."){
  $("#loginView").classList.remove("hidden");$("#appView").classList.add("hidden");
  $("#loginView").innerHTML='<div class="login-card"><img class="brand-logo-image login-logo" src="tiba-logo.svg?v=2026122501" alt="Tiba Patisserie"><h1>دخول الإدارة</h1><p id="loginText">'+message+'</p><form id="adminLoginForm"><label>كلمة مرور الإدارة<input name="password" type="password" autocomplete="current-password" required autofocus></label><button class="primary-btn" type="submit">دخول</button></form></div>';
  $("#adminLoginForm").onsubmit=async e=>{
    e.preventDefault();
    const input=String(new FormData(e.target).get("password")||"");
    const s=await db.from("cafe_settings").select("id,admin_login_password_hash").limit(1).maybeSingle();
    if(s.error||!s.data){$("#loginText").textContent="تعذر التحقق من كلمة المرور. حاول مرة أخرى.";return}
    const saved=s.data.admin_login_password_hash||"8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92";
    if(await passwordHash(input)!==saved){$("#loginText").textContent="كلمة المرور غير صحيحة.";e.target.reset();return}
    sessionStorage.setItem("20grams_admin_password_ok","1");
    boot(true);
  };
}
async function boot(passwordPassed=false){
  try{
    if(!ADMIN_TOKEN){
      showMessage("رابط الإدارة غير صالح","يجب فتح صفحة الإدارة باستخدام رابط المدير الخاص.");
      return;
    }
    if(!passwordPassed&&sessionStorage.getItem("20grams_admin_password_ok")!=="1"){
      showPasswordLogin();
      return;
    }
    // لوحة الإدارة تسمح الآن بفتحها من أكثر من جهاز في نفس الوقت.
    await enter();
  }catch(error){
    showMessage("تعذر تشغيل لوحة الإدارة","حدث خطأ أثناء تشغيل الصفحة: "+(error?.message||"خطأ غير معروف."));
  }
}
async function enter(){
  const r=await db.from("staff_profiles").select("*").eq("active",true).eq("role","owner").order("created_at",{ascending:true}).limit(1).maybeSingle();
  profile=r.data||{user_id:null,full_name:"مدير TIBA",role:"owner",active:true};
  if(r.error){toast("تعذر قراءة بيانات المدير: "+r.error.message);return}
  const s=await db.from("cafe_settings").select("*").limit(1).maybeSingle();
  settings=s.data||null;
  $("#staffName").textContent=profile.full_name||"مدير TIBA";
  $("#roleName").textContent="OWNER";
  $("#loginView").classList.add("hidden");$("#appView").classList.remove("hidden");renderView();startOrderMonitor();
}
const adminViewCache=new Map();
const ADMIN_VIEW_CACHE_MS=20000;
let adminViewRequest=0;
let reportsRefreshTimer=null,reportsRefreshBusy=false,reportsDataSignature=null;
async function renderView(force=false){
 const requestId=++adminViewRequest,target=currentView,t={orders:"الطلبات",reports:"التقارير",products:"المنتجات",categories:"الأقسام",settings:"الإعدادات"};
 $("#viewTitle").textContent=t[target]||"الإدارة";
 document.querySelectorAll("[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===target));
 const view=$("#view"),cached=adminViewCache.get(target);
 if(!force&&cached&&Date.now()-cached.time<ADMIN_VIEW_CACHE_MS){view.replaceChildren(cached.node);return;}
 adminViewCache.delete(target);
 view.innerHTML='<div class="notice section-loading">جارٍ تحميل القسم…</div>';
 try{
  if(target==="orders")await orders();else if(target==="reports")await reportsView();else if(target==="products")await products();else if(target==="categories")await categories();else await settingsView();
  if(requestId!==adminViewRequest||target!==currentView)return;
  const node=document.createElement("div");node.className="admin-cached-view";while(view.firstChild)node.appendChild(view.firstChild);view.appendChild(node);adminViewCache.set(target,{node,time:Date.now()});
 }catch(error){if(requestId===adminViewRequest)view.innerHTML='<div class="notice">تعذر تحميل القسم: '+(error.message||"خطأ غير معروف")+'</div>';}
}
function invalidateAdminView(name){adminViewCache.delete(name)}
function invalidateAllAdminViews(){adminViewCache.clear()}
async function orders(){
 invalidateAdminView("orders");
 const r=await db.from("orders").select("*").order("created_at",{ascending:false}).limit(1000);
 if(r.error)return $("#view").innerHTML='<div class="notice">تعذر تحميل الطلبات: '+(r.error.message||"")+"</div>";
 const rows=r.data||[],orderIds=rows.map(o=>o.id).filter(Boolean);let items=[],mods=[];
 if(orderIds.length){
  const ir=await db.from("order_items").select("id,order_id,product_name,price_unit,unit_price,quantity,line_total,notes,created_at").in("order_id",orderIds).order("created_at",{ascending:true});
  if(ir.error)return $("#view").innerHTML='<div class="notice">تعذر تحميل تفاصيل المنتجات: '+ir.error.message+"</div>";
  items=ir.data||[];const itemIds=items.map(i=>i.id).filter(Boolean);
  if(itemIds.length){const mr=await db.from("order_item_modifiers").select("order_item_id,modifier_name,price_delta").in("order_item_id",itemIds);if(mr.error)return $("#view").innerHTML='<div class="notice">تعذر تحميل إضافات المنتجات: '+mr.error.message+"</div>";mods=mr.data||[]}
 }
 const byOrder=new Map();items.forEach(i=>{if(!byOrder.has(i.order_id))byOrder.set(i.order_id,[]);byOrder.get(i.order_id).push(i)});
 const modsByItem=new Map();mods.forEach(m=>{if(!modsByItem.has(m.order_item_id))modsByItem.set(m.order_item_id,[]);modsByItem.get(m.order_item_id).push(m)});
 const open=rows.filter(x=>x.status!=="completed"&&x.status!=="cancelled");
 const cairoDateKey=value=>{const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(value);const part=type=>parts.find(p=>p.type===type)?.value||"";return part("year")+"-"+part("month")+"-"+part("day")};
 const todayCairo=cairoDateKey(new Date()),utcToday=new Date().toISOString().slice(0,10);
 let savedFrom=localStorage.getItem("as_cafe_sales_from"),savedTo=localStorage.getItem("as_cafe_sales_to");
 if(savedFrom===utcToday&&savedTo===utcToday&&utcToday!==todayCairo){savedFrom=todayCairo;savedTo=todayCairo;localStorage.setItem("as_cafe_sales_from",savedFrom);localStorage.setItem("as_cafe_sales_to",savedTo)}
 savedFrom=savedFrom||todayCairo;savedTo=savedTo||todayCairo;
 const inPeriod=rows.filter(x=>{const d=new Date(x.created_at);return !Number.isNaN(d.getTime())&&cairoDateKey(d)>=savedFrom&&cairoDateKey(d)<=savedTo&&x.status==="completed"});
 const rev=inPeriod.reduce((s,x)=>s+Number(x.total||0),0);
 let html='<div class="accounting-period"><strong>📊 مدة المحاسبة</strong><label>من <input type="date" id="salesFrom" value="'+savedFrom+'"></label><label>إلى <input type="date" id="salesTo" value="'+savedTo+'"></label><button class="primary-btn" id="applySalesPeriod">حساب</button><span class="period-count">'+inPeriod.length+' طلب مكتمل داخل الفترة</span></div><div class="stats"><div class="stat"><small>إجمالي الطلبات</small><b>'+rows.length+'</b></div><div class="stat"><small>طلبات مفتوحة</small><b>'+open.length+'</b></div><div class="stat"><small>جاهزة</small><b>'+rows.filter(x=>x.status==="ready").length+'</b></div><div class="stat"><small>إجمالي المبيعات للفترة</small><b>'+money(rev)+'</b></div></div><div class="toolbar"><button class="danger-btn" id="clearOrderHistory">🗑 مسح سجل الطلبات بالكامل</button></div><div class="orders">';
 html+=rows.length?rows.map(o=>{
  const orderItems=byOrder.get(o.id)||[];
  const itemsHtml=orderItems.length?orderItems.map(i=>{
   const itemMods=(modsByItem.get(i.id)||[]).map(m=>'<span class="invoice-mod">'+String(m.modifier_name||"")+(Number(m.price_delta)?' · +'+money(m.price_delta):"")+"</span>").join("");
   const note=i.notes?'<div class="invoice-note">ملاحظة: '+String(i.notes)+"</div>":"";
   return '<div class="item-row invoice-item"><div><strong>'+(i.price_unit==="kg"?Number(i.quantity||0).toFixed(1)+" كجم":Number(i.quantity||0)+" قطعة")+" × "+String(i.product_name||"منتج")+'</strong><div class="invoice-sub">'+money(i.unit_price)+(i.price_unit==="kg"?" للكيلو":" للقطعة")+" "+itemMods+"</div>"+note+'</div><b>'+money(i.line_total)+"</b></div>";
  }).join(""):'<div class="invoice-note">لا توجد تفاصيل منتجات محفوظة لهذا الطلب.</div>';
  const opts=["new","confirmed","preparing","ready","on_the_way","served","completed","cancelled"].map(s=>'<option value="'+s+'" '+(s===o.status?"selected":"")+'>'+label(s)+"</option>").join("");
  const orderDisplay=displayOrderNumber(o.order_number);
  return '<article class="order-card"><div class="order-top"><div><div class="order-no">طلب #'+orderDisplay.short+'</div>'+(orderDisplay.reference?'<small class="order-reference">الرقم المرجعي: '+orderDisplay.reference+'</small>':'')+'<span class="table-tag">تيك أواي</span></div><span class="price">'+money(o.total)+'</span></div><div class="order-meta"><span>📅 '+fmt(o.created_at)+'</span><span>🕐 '+(o.created_at?new Date(o.created_at).toLocaleTimeString("ar-EG",{hour:"2-digit",minute:"2-digit"}):"—")+'</span><span>👤 الزبون: '+(o.customer_name||"—")+(o.customer_phone?" · "+o.customer_phone:"")+'</span>'+(o.pickup_at?'<span>📦 موعد الاستلام: '+fmt(o.pickup_at)+'</span>':'<span>📦 الاستلام: في أقرب وقت</span>')+'</div><div class="items"><div class="invoice-title">تفاصيل الفاتورة</div>'+itemsHtml+'<div class="invoice-totals"><div><span>المجموع الفرعي</span><b>'+money(o.subtotal)+'</b></div><div><span>الضريبة ('+Number(o.tax_percent||0)+"%)</span><b>"+money(o.tax_amount)+'</b></div><div><span>الخدمة ('+Number(o.service_percent||0)+"%)</span><b>"+money(o.service_amount)+'</b></div><div class="invoice-total"><span>الإجمالي</span><strong>'+money(o.total)+'</strong></div></div>'+(o.customer_note?'<div class="invoice-note order-note">ملاحظة الطلب: '+o.customer_note+"</div>":"")+'</div><div class="status-row"><select class="status-select" data-status="'+o.id+'">'+opts+'</select><input class="eta-select" type="number" min="1" max="1440" step="1" inputmode="numeric" placeholder="عدد الدقائق" aria-label="عدد دقائق التجهيز" data-eta-minutes="'+o.id+'"><button type="button" class="btn-small" data-eta-save="'+o.id+'">حفظ الوقت</button></div><div class="eta-line">'+(o.estimated_ready_at?"موعد متوقع: <b>"+fmt(o.estimated_ready_at)+"</b>":"يمكن ترك الوقت فارغًا.")+"</div></article>";
 }).join(""):'<div class="notice">لا توجد طلبات حتى الآن.</div>';
 $("#view").innerHTML=html+"</div>";
 const applyPeriod=()=>{const a=$("#salesFrom").value,b=$("#salesTo").value;if(!a||!b)return toast("اختار تاريخ البداية والنهاية");if(a>b)return toast("تاريخ البداية يجب أن يكون قبل تاريخ النهاية");localStorage.setItem("as_cafe_sales_from",a);localStorage.setItem("as_cafe_sales_to",b);orders()};
 $("#applySalesPeriod").onclick=applyPeriod;

 document.querySelector("#clearOrderHistory").onclick=async()=>{if(!confirm("سيتم حذف سجل الطلبات بالكامل. هل أنت متأكد؟"))return;const entered=prompt("اكتب كلمة مرور تعديل النظام للمتابعة:");if(entered===null)return;const hash=await passwordHash(entered);if(hash!==(settings?.admin_delete_password_hash||"8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92"))return toast("كلمة المرور غير صحيحة");const d=await db.from("orders").delete().neq("id","00000000-0000-0000-0000-000000000000");if(d.error)return toast("تعذر مسح سجل الطلبات: "+d.error.message);toast("تم مسح سجل الطلبات فقط");orders()};document.querySelectorAll("[data-status]").forEach(s=>s.onchange=async()=>{const rr=await db.from("orders").update({status:s.value,updated_at:new Date().toISOString()}).eq("id",s.dataset.status);if(rr.error){toast("تعذر تحديث الحالة: "+rr.error.message);orders()}else{invalidateAdminView("reports");toast("تم تحديث حالة الطلب");orders()}});
 document.querySelectorAll("[data-eta-minutes]").forEach(input=>{const order=rows.find(x=>x.id===input.dataset.etaMinutes);if(order?.estimated_ready_at){const remaining=Math.ceil((new Date(order.estimated_ready_at)-Date.now())/60000);input.value=remaining>0?String(remaining):""}});document.querySelectorAll("[data-eta-save]").forEach(button=>button.onclick=async()=>{const input=document.querySelector('[data-eta-minutes="'+button.dataset.etaSave+'"]');const raw=String(input?.value||"").trim();let iso=null;if(raw!==""){const minutes=Number(raw);if(!Number.isInteger(minutes)||minutes<1||minutes>1440){toast("اكتب عدد دقائق صحيح من 1 إلى 1440");return}iso=new Date(Date.now()+minutes*60000).toISOString()}button.disabled=true;const rr=await db.from("orders").update({estimated_ready_at:iso,updated_at:new Date().toISOString()}).eq("id",button.dataset.etaSave);button.disabled=false;if(rr.error)toast("تعذر حفظ الوقت: "+rr.error.message);else{toast(iso?"تم ضبط العداد التنازلي للطلب":"تم إلغاء الوقت التقديري");orders()}});
}

async function reportsView(silent=false){
 if(!silent){invalidateAdminView("reports");reportsDataSignature=null;}
 const now=new Date();
 const cairoParts=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
 const defaultFrom=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(Date.now()-29*86400000));
 const savedFrom=localStorage.getItem("20grams_reports_from")||defaultFrom;
 const savedTo=localStorage.getItem("20grams_reports_to")||cairoParts;
 const dateKey=value=>new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(value));
 if(!silent){$("#view").innerHTML='<div class="report-toolbar"><div><label>من <input type="date" id="reportFrom" value="'+savedFrom+'"></label><label>إلى <input type="date" id="reportTo" value="'+savedTo+'"></label><button class="primary-btn" id="runReports">تحديث التقارير</button></div><button class="secondary-btn" id="exportReports">تصدير Excel</button></div><div id="reportsContent"><div class="notice">جارٍ تحميل بيانات التقارير…</div></div>';}
 if(!silent)$("#runReports").onclick=()=>{const a=$("#reportFrom").value,b=$("#reportTo").value;if(!a||!b||a>b)return toast("راجع تاريخ البداية والنهاية");localStorage.setItem("20grams_reports_from",a);localStorage.setItem("20grams_reports_to",b);reportsView()};
 const cairoMidnightIso=day=>{
  const [year,month,date]=day.split("-").map(Number);
  const utc=Date.UTC(year,month-1,date);
  const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(new Date(utc));
  const part=type=>Number(parts.find(x=>x.type===type).value);
  const represented=Date.UTC(part("year"),part("month")-1,part("day"),part("hour"),part("minute"),part("second"));
  return new Date(utc-(represented-utc)).toISOString();
 };
 const nextReportDay=new Date(savedTo+"T00:00:00Z");nextReportDay.setUTCDate(nextReportDay.getUTCDate()+1);
 const reportEndDay=nextReportDay.toISOString().slice(0,10);
 const [result,customerResult]=await Promise.all([
  db.from("orders").select("id,order_number,status,total,created_at,customer_name").gte("created_at",cairoMidnightIso(savedFrom)).lt("created_at",cairoMidnightIso(reportEndDay)).order("created_at",{ascending:true}).limit(5000),
  db.rpc("get_customer_order_frequency")
 ]);
 if(result.error){if(!silent)$("#reportsContent").innerHTML='<div class="notice">تعذر تحميل بيانات التقارير: '+(result.error.message||"")+'</div>';else console.warn("Silent report refresh failed",result.error);return}
 if(customerResult.error){if(!silent)$("#reportsContent").innerHTML='<div class="notice">تعذر تحميل تقرير العملاء: '+customerResult.error.message+'</div>';else console.warn("Silent customer report refresh failed",customerResult.error);return}
 const all=result.data||[];
 const customerRows=(customerResult.data||[]).map(c=>({name:c.customer_name||"—",phone:c.customer_phone,count:Number(c.order_count||0)}));
 const rows=all.filter(o=>{const d=dateKey(o.created_at);return d>=savedFrom&&d<=savedTo});
 const completed=rows.filter(o=>o.status==="completed");
 const revenue=completed.reduce((sum,o)=>sum+Number(o.total||0),0);
 const avg=completed.length?revenue/completed.length:0;
 const daily=new Map();
 rows.forEach(o=>{const key=dateKey(o.created_at);if(!daily.has(key))daily.set(key,{orders:0,revenue:0});const v=daily.get(key);v.orders++;if(o.status==="completed")v.revenue+=Number(o.total||0)});
 const days=Array.from(daily.entries()).sort((a,b)=>a[0].localeCompare(b[0]));
 const statuses=[["جديد","new"],["تم التأكيد","confirmed"],["قيد التحضير","preparing"],["جاهز","ready"],["تم التقديم","served"],["مكتمل","completed"],["ملغي","cancelled"]].map(([name,key])=>({name,count:rows.filter(o=>o.status===key).length}));
 const ids=rows.map(o=>o.id).filter(Boolean);
 let topProducts=[];
 if(ids.length){
  const itemResult=await db.from("order_items").select("order_id,product_name,quantity,line_total").in("order_id",ids);
  if(itemResult.error){if(!silent)$("#reportsContent").innerHTML='<div class="notice">تعذر تحميل تفاصيل المنتجات للتقرير: '+itemResult.error.message+'</div>';else console.warn("Silent product report refresh failed",itemResult.error);return}
  const completedIds=new Set(completed.map(o=>String(o.id))),totals=new Map();
  (itemResult.data||[]).forEach(item=>{if(!completedIds.has(String(item.order_id)))return;const name=item.product_name||"منتج";if(!totals.has(name))totals.set(name,{name,quantity:0,revenue:0});const p=totals.get(name);p.quantity+=Number(item.quantity||0);p.revenue+=Number(item.line_total||0)});
  topProducts=Array.from(totals.values()).sort((a,b)=>b.quantity-a.quantity).slice(0,5);
 }
 // Build a continuous Cairo-calendar series so days with zero sales remain visible.
 const chartDays=[];
 const startDay=new Date(savedFrom+"T00:00:00Z");
 const endDay=new Date(savedTo+"T00:00:00Z");
 for(let cursor=new Date(startDay);cursor<=endDay;cursor.setUTCDate(cursor.getUTCDate()+1)){
  const key=cursor.toISOString().slice(0,10);
  const value=daily.get(key)||{orders:0,revenue:0};
  chartDays.push({day:key,revenue:value.revenue,orders:value.orders});
 }
 const chartWidth=Math.max(760,chartDays.length*92),chartHeight=350,pad={left:104,right:34,top:48,bottom:58};
 const plotW=chartWidth-pad.left-pad.right,plotH=chartHeight-pad.top-pad.bottom,maxRevenue=Math.max(1,...chartDays.map(x=>x.revenue));
 const px=i=>pad.left+(chartDays.length<2?plotW/2:i*plotW/(chartDays.length-1)),py=v=>pad.top+plotH-v/maxRevenue*plotH;
 const numberText=v=>Math.round(v).toLocaleString("en-US");
 const grid=[0,1,2,3,4].map(n=>{const v=maxRevenue*n/4,y=py(v);return '<line x1="'+pad.left+'" y1="'+y+'" x2="'+(chartWidth-pad.right)+'" y2="'+y+'" stroke="#9aa7b51f" stroke-width="1.2"/><text x="'+(pad.left-14)+'" y="'+(y+5)+'" fill="#e0e6ed" font-size="13" font-weight="600" text-anchor="end">'+numberText(v)+'</text>'}).join("");
 const coords=chartDays.map((d,i)=>px(i)+','+py(d.revenue)).join(' ');
 const areaPoints=pad.left+','+(pad.top+plotH)+' '+coords+' '+(chartWidth-pad.right)+','+(pad.top+plotH);
 const labels=chartDays.map((d,i)=>'<text x="'+px(i)+'" y="'+(chartHeight-19)+'" fill="#d4dbe3" font-size="12" font-weight="600" text-anchor="middle">'+d.day.slice(5)+'</text>').join("");
 const dots=chartDays.map((d,i)=>'<g><circle cx="'+px(i)+'" cy="'+py(d.revenue)+'" r="6" fill="#42c7d9" stroke="#10202a" stroke-width="2.5"/><text x="'+px(i)+'" y="'+Math.max(20,py(d.revenue)-15)+'" fill="#ffffff" font-size="12" font-weight="700" text-anchor="middle" paint-order="stroke" stroke="#111820" stroke-width="4" stroke-linejoin="round">'+numberText(d.revenue)+'</text><title>'+d.day+' - '+money(d.revenue)+' - '+d.orders+' طلبات</title></g>').join("");
 const revenueChart=chartDays.length?'<div class="report-chart-legend"><span><i></i> المبيعات المكتملة بالجنيه</span><b>الأرقام فوق النقاط توضح قيمة مبيعات كل يوم</b></div><div class="report-line-wrap"><svg class="report-line-chart" viewBox="0 0 '+chartWidth+' '+chartHeight+'" role="img" aria-label="الرسم البياني للمبيعات اليومية بالجنيه"><defs><linearGradient id="salesAreaGradient" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#42c7d9" stop-opacity=".28"/><stop offset="100%" stop-color="#42c7d9" stop-opacity=".015"/></linearGradient></defs><g>'+grid+'</g><polygon points="'+areaPoints+'" fill="url(#salesAreaGradient)"/><polyline points="'+coords+'" fill="none" stroke="#42c7d9" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>'+dots+labels+'</svg></div>':'<div class="empty">لا توجد بيانات في الفترة المحددة.</div>';
 const maxStatus=Math.max(1,...statuses.map(x=>x.count));
 const statusBars=statuses.map(x=>'<div class="report-status-row"><span>'+x.name+'</span><div><i style="width:'+(x.count/maxStatus*100)+'%"></i></div><b>'+x.count+'</b></div>').join("");
 const nextReportsSignature=JSON.stringify({rows:rows.map(o=>[o.id,o.status,o.total,o.created_at]),customers:customerRows,products:topProducts});
 if(silent&&nextReportsSignature===reportsDataSignature)return;
 reportsDataSignature=nextReportsSignature;
 const productRows=topProducts.length?topProducts.map((p,i)=>'<tr><td>'+(i+1)+'</td><td>'+String(p.name).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))+'</td><td>'+p.quantity+'</td><td>'+money(p.revenue)+'</td></tr>').join(""):'<tr><td colspan="4">لا توجد مبيعات مكتملة للمنتجات في هذه الفترة.</td></tr>';
 $("#reportsContent").innerHTML='<div class="stats report-stats"><div class="stat"><small>إجمالي المبيعات المكتملة</small><b>'+money(revenue)+'</b></div><div class="stat"><small>الطلبات المكتملة</small><b>'+completed.length+'</b></div><div class="stat"><small>متوسط قيمة الطلب المكتمل</small><b>'+money(avg)+'</b></div><div class="stat"><small>كل الطلبات خلال الفترة</small><b>'+rows.length+'</b></div></div><div class="report-grid"><section class="form-card report-card"><h3>📈 المبيعات اليومية</h3><p>يُحتسب الإيراد من الطلبات المكتملة فقط.</p>'+revenueChart+'</section><section class="form-card report-card"><h3>حالات الطلبات</h3><div class="report-status-list">'+statusBars+'</div></section></div><section class="form-card report-card customer-frequency-card"><h3>👥 تقرير تكرار العملاء</h3><p>عدد مرات الطلب لكل رقم هاتف من إجمالي الطلبات المسجلة.</p><input id="customerReportSearch" class="customer-report-search" type="search" placeholder="ابحث باسم العميل أو رقم الهاتف..." autocomplete="off"><div class="table-wrap"><table class="data-table"><thead><tr><th>اسم العميل</th><th>رقم الهاتف</th><th>عدد الطلبات</th></tr></thead><tbody id="customerReportRows">'+(customerRows.length?customerRows.map(c=>'<tr><td>'+String(c.name).replace(/[&<>"]/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]))+'</td><td dir="ltr" style="text-align:right">'+String(c.phone).replace(/[&<>"]/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]))+'</td><td><strong>'+c.count+'</strong></td></tr>').join(""):'<tr><td colspan="3">لا توجد بيانات عملاء بأرقام هواتف.</td></tr>')+'</tbody></table></div><small id="customerReportCount" class="report-customer-count">عدد العملاء: '+customerRows.length+'</small></section><section class="form-card report-card"><h3>🏆 أكثر المنتجات مبيعًا</h3><div class="table-wrap"><table class="data-table"><thead><tr><th>#</th><th>المنتج</th><th>الكمية</th><th>قيمة المبيعات</th></tr></thead><tbody>'+productRows+'</tbody></table></div></section><div class="notice report-footnote">التقارير تعتمد على الطلبات المسجلة في قاعدة البيانات خلال الفترة المختارة. المبيعات تشمل الطلبات التي حالتها «مكتمل» فقط، ولا تشمل الملغاة أو غير المكتملة.</div>';
 const customerSearch=$("#customerReportSearch");
 if(customerSearch)customerSearch.oninput=()=>{const term=customerSearch.value.trim().toLocaleLowerCase();let shown=0;document.querySelectorAll("#customerReportRows tr").forEach(row=>{const match=row.textContent.toLocaleLowerCase().includes(term);row.style.display=match?"":"none";if(match)shown++});$("#customerReportCount").textContent="العملاء الظاهرون: "+shown+" من "+customerRows.length};
 // Keep the report chart and totals synchronized with orders changed by this or another device.
 if(!reportsRefreshTimer)reportsRefreshTimer=setInterval(async()=>{
  if(currentView!=="reports"||reportsRefreshBusy)return;
  reportsRefreshBusy=true;
  const searchValue=$("#customerReportSearch")?.value||"";
  try{await reportsView(true);const search=$("#customerReportSearch");if(search){search.value=searchValue;search.dispatchEvent(new Event("input"))}}
  catch(error){console.warn("Automatic report refresh failed",error)}
  finally{reportsRefreshBusy=false}
 },15000);
 $("#exportReports").onclick=async()=>{
  const button=$("#exportReports");
  if(!window.ExcelJS){toast("مكتبة Excel لم تُحمّل. حدّث الصفحة وحاول مرة أخرى.");return}
  button.disabled=true;button.textContent="جارٍ تجهيز ملف Excel…";
  try{
   const workbook=new ExcelJS.Workbook();
   workbook.creator="TIBA Patisserie";
   workbook.subject="تقرير الطلبات";
   workbook.title="TIBA Reports";
   workbook.created=new Date();
   const sheet=workbook.addWorksheet("تقرير الطلبات",{properties:{tabColor:{argb:"FFE58B55"}},views:[{rightToLeft:true,state:"frozen",ySplit:5}]});
   sheet.columns=[{width:17},{width:20},{width:30},{width:24},{width:19}];
   sheet.mergeCells("A1:E1");
   const title=sheet.getCell("A1");title.value="TIBA PATISSERIE";title.font={name:"Cairo",size:20,bold:true,color:{argb:"FFFFFFFF"}};title.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF29483D"}};title.alignment={horizontal:"center",vertical:"middle"};
   sheet.getRow(1).height=38;
   sheet.mergeCells("A2:E2");
   const period=sheet.getCell("A2");period.value="تقرير الطلبات من "+savedFrom+" إلى "+savedTo;period.font={name:"Cairo",size:12,bold:true,color:{argb:"FF29483D"}};period.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFFFE8D8"}};period.alignment={horizontal:"center",vertical:"middle"};
   sheet.getRow(2).height=27;
   sheet.mergeCells("A3:E3");
   const completedTotal=completed.reduce((sum,o)=>sum+Number(o.total||0),0);
   const info=sheet.getCell("A3");info.value="عدد الطلبات: "+rows.length+"    |    الطلبات المكتملة: "+completed.length+"    |    مبيعات الطلبات المكتملة: "+completedTotal.toFixed(2)+" جنيه";info.font={name:"Cairo",size:11,color:{argb:"FF555555"}};info.alignment={horizontal:"center",vertical:"middle"};
   sheet.getRow(3).height=25;
   sheet.addRow([]);
   const exportRows=rows.map(o=>[dateKey(o.created_at),String(o.order_number||""),String(o.customer_name||"—"),label(o.status),Number(o.total||0)]);
   sheet.addTable({name:"TibaOrdersReport",ref:"A5",headerRow:true,totalsRow:false,style:{theme:"TableStyleMedium2",showRowStripes:true,showColumnStripes:false},columns:[{name:"التاريخ"},{name:"رقم الطلب"},{name:"العميل"},{name:"الحالة"},{name:"الإجمالي (جنيه)"}],rows:exportRows});
   const header=sheet.getRow(5);header.height=30;
   header.eachCell(cell=>{cell.font={name:"Cairo",size:11,bold:true,color:{argb:"FFFFFFFF"}};cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFB9683E"}};cell.alignment={horizontal:"center",vertical:"middle"};cell.border={top:{style:"thin",color:{argb:"FFD8B49D"}},bottom:{style:"medium",color:{argb:"FF29483D"}},left:{style:"thin",color:{argb:"FFE5D7CC"}},right:{style:"thin",color:{argb:"FFE5D7CC"}}}});
   for(let rowIndex=6;rowIndex<6+exportRows.length;rowIndex++){
    const row=sheet.getRow(rowIndex);row.height=24;
    row.eachCell(cell=>{cell.font={name:"Cairo",size:10,color:{argb:"FF303030"}};cell.alignment={vertical:"middle",horizontal:cell.col===5?"center":"right"};cell.border={bottom:{style:"hair",color:{argb:"FFE7DED7"}}}});
    row.getCell(5).numFmt='#,##0.00 "جنيه"';
    row.getCell(2).alignment={horizontal:"center",vertical:"middle"};
    row.getCell(1).alignment={horizontal:"center",vertical:"middle"};
   }
   sheet.autoFilter={from:"A5",to:"E"+Math.max(5,5+exportRows.length)};
   sheet.pageSetup={orientation:"landscape",fitToPage:true,fitToWidth:1,fitToHeight:0,paperSize:9};
   sheet.pageSetup.margins={left:0.25,right:0.25,top:0.5,bottom:0.5,header:0.2,footer:0.2};
   const buffer=await workbook.xlsx.writeBuffer();
   const bytes=buffer instanceof Uint8Array?buffer:new Uint8Array(buffer);
   if(bytes.length<4||bytes[0]!==0x50||bytes[1]!==0x4b)throw new Error("ملف Excel الناتج غير مكتمل");
   const mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
   const blob=new Blob([bytes],{type:mime});
   const url=URL.createObjectURL(blob),a=document.createElement("a");
   a.href=url;a.download="TIBA-Orders-Report-"+savedFrom+"-to-"+savedTo+".xlsx";a.type=mime;a.style.display="none";
   document.body.appendChild(a);a.click();
   setTimeout(()=>{a.remove();URL.revokeObjectURL(url)},60000);
   toast("تم تجهيز ملف Excel بنجاح");
  }catch(error){console.error("Excel export failed",error);toast("تعذر إنشاء ملف Excel: "+(error?.message||"خطأ غير معروف"))}
  finally{button.disabled=false;button.textContent="تصدير Excel"}
 };
}

async function products(){
 invalidateAdminView("products");
 const r=await Promise.all([db.from("products").select("*,categories(name)").order("sort_order"),db.from("categories").select("id,name").eq("active",true).order("sort_order")]),rows=r[0].data||[],cats=(r[1].data||[]).filter(c=>!["العروض والباقات","العروض"].includes(String(c.name||"").trim()));
 let html='<div class="toolbar"><button class="primary-btn" id="newProduct">+ إضافة منتج</button><input id="productSearch" placeholder="بحث…"></div><div class="table-wrap"><table class="data-table"><thead><tr><th>المنتج</th><th>القسم</th><th>السعر</th><th>وحدة السعر</th><th>الحالة</th><th>الملاحظات</th><th>إجراءات</th></tr></thead><tbody>';
 html+=rows.map(x=>'<tr><td>'+x.name+'</td><td>'+(x.categories?x.categories.name:"—")+'</td><td class="price">'+(x.discount_price!=null?'<del class="old-product-price">'+money(x.price)+'</del><br><strong>'+money(x.discount_price)+'</strong>':money(x.price))+'</td><td>'+(x.price_unit==="kg"?"للكيلو":"للقطعة")+'</td><td>'+(x.active?"نشط":"مخفي")+'</td><td>'+(x.notes_enabled?"مفعلة":"مقفولة")+'</td><td><button class="btn-small" data-edit-product="'+x.id+'">تعديل</button> <button class="btn-small" data-toggle="'+x.id+'" data-active="'+x.active+'">'+(x.active?"إخفاء":"تفعيل")+'</button> <button class="btn-small" data-notes-toggle="'+x.id+'" data-notes-enabled="'+x.notes_enabled+'">'+(x.notes_enabled?"إيقاف الملاحظات":"تفعيل الملاحظات")+'</button> <button class="btn-small" data-delete-product="'+x.id+'" style="background:#a83232;color:#fff;border-color:#a83232">🗑 حذف</button></td></tr>').join("")+"</tbody></table></div>";
 $("#view").innerHTML=html;$("#newProduct").onclick=()=>productForm(cats);$("#productSearch").oninput=e=>document.querySelectorAll("tbody tr").forEach(r=>r.style.display=r.textContent.includes(e.target.value)?"":"none");document.querySelectorAll("[data-edit-product]").forEach(b=>b.onclick=()=>productForm(cats,rows.find(x=>x.id===b.dataset.editProduct)));document.querySelectorAll("[data-toggle]").forEach(b=>b.onclick=async()=>{if(!await requireDeletePassword("لتغيير حالة المنتج"))return;const r=await db.from("products").update({active:b.dataset.active!=="true",updated_at:new Date().toISOString()}).eq("id",b.dataset.toggle);if(r.error)return toast("تعذر تغيير حالة المنتج");products()});document.querySelectorAll("[data-notes-toggle]").forEach(b=>b.onclick=async()=>{if(!await requireDeletePassword("لتغيير إعدادات ملاحظات المنتج"))return;const r=await db.from("products").update({notes_enabled:b.dataset.notesEnabled!=="true",updated_at:new Date().toISOString()}).eq("id",b.dataset.notesToggle);if(r.error)return toast("تعذر تغيير إعداد الملاحظات");products()});document.querySelectorAll("[data-delete-product]").forEach(b=>b.onclick=async()=>{const product=rows.find(x=>String(x.id)===b.dataset.deleteProduct);if(!product)return;if(!confirm('هل أنت متأكد من حذف المنتج "'+product.name+'" نهائيًا؟'))return;if(!await requireDeletePassword("لحذف المنتج"))return;b.disabled=true;const result=await db.from("products").delete().eq("id",b.dataset.deleteProduct);if(result.error){b.disabled=false;return toast("تعذر حذف المنتج؛ قد يكون مرتبطًا بسجل طلبات. يمكنك إخفاؤه بدلًا من حذفه. "+result.error.message)}toast("تم حذف المنتج");products()});
}
function productForm(cats,item){
  const opts=cats.map(function(c){return "<option value=\"" + c.id + "\" " + (item&&item.category_id===c.id?"selected":"") + ">" + c.name + "</option>";}).join("");
  const currentImage=item&&item.image_url?item.image_url:"";
  $("#view").innerHTML='<div class="form-card"><div class="notice">'+(item?"تعديل بيانات المنتج.":"إضافة منتج جديد للمنيو.")+'</div><form id="pf" class="form-grid"><label>اسم المنتج<input name="name" value="'+(item?item.name:"")+'" required></label><label>السعر قبل الخصم<input name="price" type="number" min="0" step=".01" value="'+(item?item.price:"")+'" required></label><div class="discount-editor"><button type="button" class="secondary-btn" id="toggleProductDiscount">'+(item&&item.discount_price!=null?"إلغاء الخصم":"🏷 إضافة خصم")+'</button><label id="discountPriceWrap" class="'+(item&&item.discount_price!=null?"":"hidden")+'">السعر بعد الخصم<input name="discount_price" type="number" min="0" step=".01" value="'+(item&&item.discount_price!=null?item.discount_price:"")+'"></label></div><label>السعر محسوب على<select name="price_unit"><option value="piece" '+(!item||item.price_unit!=="kg"?"selected":"")+ '>القطعة / العدد الواحد</option><option value="kg" '+(item&&item.price_unit==="kg"?"selected":"")+ '>الكيلو</option></select></label><label>القسم<select name="category_id">'+opts+'</select></label><label>صورة الغلاف<input name="image" type="file" accept="image/jpeg,image/png,image/webp,image/gif"><small style="color:var(--muted);display:block;margin-top:6px">الصورة الرئيسية للمنتج · حتى 5MB</small>'+(currentImage?'<img id="productImagePreview" src="'+currentImage+'" style="width:100px;height:100px;object-fit:cover;border-radius:12px;margin-top:10px;border:1px solid var(--line)">':'<img id="productImagePreview" class="hidden" style="width:100px;height:100px;object-fit:cover;border-radius:12px;margin-top:10px;border:1px solid var(--line)">')+'</label><label>صور إضافية للمنتج<input name="gallery_images" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple><small style="color:var(--muted);display:block;margin-top:6px">يمكن اختيار أكثر من صورة · كل صورة حتى 5MB. الصور الحالية محفوظة.</small><div id="existingGalleryPreview" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">'+((item&&Array.isArray(item.image_urls)?item.image_urls:[]).map(function(url){return '<img src="'+url+'" style="width:64px;height:64px;object-fit:cover;border-radius:9px;border:1px solid var(--line)">' }).join(""))+'</div></label><label>الوصف التفصيلي<textarea name="description" rows="4" placeholder="اكتب وصف المنتج ومكوناته وتفاصيله...">'+(item&&item.description||"")+'</textarea></label><div><button class="primary-btn">'+(item?"حفظ التعديلات":"حفظ المنتج")+'</button> <button type="button" class="secondary-btn" id="cancelProduct">إلغاء</button></div></form></div>';
  $("#cancelProduct").onclick=products;
  const discountToggle=$("#toggleProductDiscount"),discountWrap=$("#discountPriceWrap"),discountInput=document.querySelector('#pf input[name="discount_price"]');
  discountToggle.onclick=()=>{const opening=discountWrap.classList.contains("hidden");discountWrap.classList.toggle("hidden",!opening);discountToggle.textContent=opening?"إلغاء الخصم":"🏷 إضافة خصم";if(!opening)discountInput.value=""};
  const imageInput=document.querySelector('#pf input[name="image"]'), preview=$("#productImagePreview");
  imageInput.onchange=()=>{const file=imageInput.files&&imageInput.files[0];if(!file)return;if(file.size>5242880){imageInput.value="";return toast("حجم الصورة يجب ألا يتجاوز 5 ميجابايت");}if(!/^image\/(jpeg|png|webp|gif)$/.test(file.type)){imageInput.value="";return toast("نوع الصورة غير مدعوم");}preview.src=URL.createObjectURL(file);preview.classList.remove("hidden")};
  $("#pf").onsubmit=async e=>{
    e.preventDefault();
    if(!await requireDeletePassword(item?"لتعديل المنتج":"لإضافة المنتج"))return;
    const f=new FormData(e.target),id=item?.id||crypto.randomUUID();
    const basePrice=Number(f.get("price")),discountText=String(f.get("discount_price")||"").trim(),discountPrice=discountWrap.classList.contains("hidden")||discountText===""?null:Number(discountText);
    if(!Number.isFinite(basePrice)||basePrice<0)return toast("اكتب السعر قبل الخصم بشكل صحيح");
    if(discountPrice!==null&&(!Number.isFinite(discountPrice)||discountPrice<0||discountPrice>=basePrice))return toast("السعر بعد الخصم يجب أن يكون أقل من السعر قبل الخصم");
    const data={name:f.get("name"),price:basePrice,discount_price:discountPrice,price_unit:f.get("price_unit")==="kg"?"kg":"piece",category_id:f.get("category_id")||null,description:f.get("description")||null};
    const file=imageInput.files&&imageInput.files[0];
    const galleryInput=document.querySelector('#pf input[name="gallery_images"]');
    const galleryFiles=Array.from(galleryInput.files||[]);
    if(galleryFiles.some(function(x){return x.size>5242880||!/^image\/(jpeg|png|webp|gif)$/.test(x.type)}))return toast("راجع الصور الإضافية: الصيغ المدعومة JPG / PNG / WEBP / GIF والحد 5 ميجابايت للصورة");
    let imageUrl=item?.image_url||null;
    if(file){
      const base64=await new Promise((resolve,reject)=>{const rd=new FileReader();rd.onload=()=>resolve(rd.result);rd.onerror=reject;rd.readAsDataURL(file)});
      const up=await gateway({op:"upload_product_image",action:"upload_product_image",operation:"upload_product_image",base64,mimeType:file.type});
      if(up.error)return toast("تعذر رفع الصورة: "+up.error.message);
      imageUrl=up.data?.url||null;
    }
    const imageUrls=Array.isArray(item?.image_urls)?item.image_urls.slice():[];
    for(const galleryFile of galleryFiles){
      const base64=await new Promise((resolve,reject)=>{const rd=new FileReader();rd.onload=()=>resolve(rd.result);rd.onerror=reject;rd.readAsDataURL(galleryFile)});
      const up=await gateway({op:"upload_product_image",action:"upload_product_image",operation:"upload_product_image",base64,mimeType:galleryFile.type});
      if(up.error)return toast("تعذر رفع إحدى الصور الإضافية: "+up.error.message);
      if(up.data?.url)imageUrls.push(up.data.url);
    }
    data.image_url=imageUrl;
    data.image_urls=imageUrls;
    const r=item?await db.from("products").update({...data,updated_at:new Date().toISOString()}).eq("id",id):await db.from("products").insert({id,...data,active:true,notes_enabled:false});
    if(r.error)return toast("تعذر حفظ المنتج: "+r.error.message);
    toast(item?"تم تعديل المنتج":"تمت إضافة المنتج");products()
  };
}
async function categories(){
 invalidateAdminView("categories");const r=await db.from("categories").select("*").order("sort_order"),rows=r.data||[];$("#view").innerHTML='<div class="toolbar"><button class="primary-btn" id="newCat">+ إضافة قسم</button></div><div class="table-wrap"><table class="data-table"><thead><tr><th>القسم</th><th>الاسم الإنجليزي</th><th>الحالة</th><th>إجراءات</th></tr></thead><tbody>'+rows.map(x=>"<tr><td>"+(x.icon||"•")+" "+x.name+"</td><td>"+(x.name_en||"—")+"</td><td>"+(x.active?"نشط":"مخفي")+'</td><td><button class="btn-small" data-edit-cat="'+x.id+'">تعديل</button> <button class="btn-small" data-delete-cat="'+x.id+'" style="background:#a83232;color:#fff;border-color:#a83232">🗑 حذف</button></td></tr>').join("")+"</tbody></table></div>";$("#newCat").onclick=()=>categoryForm();document.querySelectorAll("[data-edit-cat]").forEach(b=>b.onclick=()=>categoryForm(rows.find(x=>x.id===b.dataset.editCat)));document.querySelectorAll("[data-delete-cat]").forEach(b=>b.onclick=async()=>{const category=rows.find(x=>String(x.id)===b.dataset.deleteCat);if(!category)return;if(!confirm('هل أنت متأكد من حذف القسم "'+category.name+'"؟'))return;b.disabled=true;const linked=await db.from("products").select("id").eq("category_id",category.id);if(linked.error){b.disabled=false;return toast("تعذر التحقق من منتجات القسم: "+linked.error.message)}if((linked.data||[]).length){b.disabled=false;return toast("لا يمكن حذف القسم لأنه يحتوي على منتجات. انقل المنتجات لقسم آخر أو احذفها أولًا.")}if(!await requireDeletePassword("لحذف القسم")){b.disabled=false;return}const result=await db.from("categories").delete().eq("id",category.id);if(result.error){b.disabled=false;return toast("تعذر حذف القسم: "+result.error.message)}toast("تم حذف القسم");categories()})}
function categoryForm(item){$("#view").innerHTML='<div class="form-card"><div class="notice">'+(item?"تعديل بيانات القسم.":"إضافة قسم جديد.")+'</div><form id="cf" class="form-grid"><label>اسم القسم<input name="name" value="'+(item?item.name:"")+'" required></label><label>الاسم الإنجليزي<input name="name_en" value="'+(item&&item.name_en||"")+'"></label><label>الأيقونة<input name="icon" value="'+(item&&item.icon||"")+'"></label><div><button class="primary-btn">'+(item?"حفظ التعديلات":"حفظ القسم")+'</button> <button type="button" class="secondary-btn" id="cancelCat">إلغاء</button></div></form></div>';$("#cancelCat").onclick=categories;$("#cf").onsubmit=async e=>{e.preventDefault();if(!await requireDeletePassword(item?"لتعديل القسم":"لإضافة القسم"))return;const f=new FormData(e.target),data={name:f.get("name"),name_en:f.get("name_en")||null,icon:f.get("icon")||null};const r=item?await db.from("categories").update(data).eq("id",item.id):await db.from("categories").insert({...data,active:true});if(r.error)return toast("تعذر حفظ القسم: "+r.error.message);toast(item?"تم تعديل القسم":"تمت إضافة القسم");categories()}}
async function passwordHash(value){const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(String(value)));return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,"0")).join("")}
async function requireDeletePassword(action="لإتمام التعديل"){const entered=prompt("اكتب كلمة مرور تعديل النظام "+action+":");if(entered===null)return false;const saved=settings?.admin_delete_password_hash||"8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92";if(await passwordHash(entered)!==saved){toast("كلمة المرور غير صحيحة");return false}return true}
async function settingsView(){
 invalidateAdminView("settings");
 if(!settings){const r=await db.from("cafe_settings").select("*").limit(1).maybeSingle();settings=r.data}
 if(!settings)return $("#view").innerHTML='<div class="notice">تعذر تحميل الإعدادات.</div>';
 const safe=v=>String(v??"").replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");
 $("#view").innerHTML='<div class="form-card"><h3>إعدادات المكان والفاتورة</h3><form id="sf" class="form-grid"><label>اسم المحل<input name="cafe_name" value="'+safe(settings.cafe_name||"TIBA")+'"></label><label>اسم صاحب المكان<input name="owner_name" value="'+safe(profile?.full_name||"")+'" required></label><label>العملة<input name="currency" value="'+safe(settings.currency||"EGP")+'"></label><label>الضريبة %<input name="tax_percent" type="number" min="0" step=".01" value="'+settings.tax_percent+'"></label><label>الخدمة %<input name="service_percent" type="number" min="0" step=".01" value="'+settings.service_percent+'"></label><div class="settings-form-actions"><button class="primary-btn">حفظ إعدادات المكان</button></div></form></div><div class="form-card"><h3>🔐 تغيير كلمة مرور دخول الإدارة</h3><p>تُطلب كلمة المرور عند فتح لوحة الإدارة. أدخل الحالية ثم الجديدة والتأكيد.</p><form id="adminPasswordForm" class="form-grid"><label>كلمة المرور الحالية<input name="current_password" type="password" autocomplete="current-password" required></label><label>كلمة المرور الجديدة<input name="new_password" type="password" autocomplete="new-password" minlength="6" required></label><label>تأكيد كلمة المرور الجديدة<input name="confirm_password" type="password" autocomplete="new-password" minlength="6" required></label><div class="settings-form-actions"><button class="primary-btn" type="submit">تغيير كلمة مرور الدخول</button></div></form></div><div class="form-card"><h3>🔐 تغيير كلمة مرور تعديل النظام</h3><p>اكتب كلمة المرور الحالية ثم كلمة المرور الجديدة وأعد كتابتها للتأكيد.</p><form id="passwordForm" class="form-grid"><label>كلمة المرور الحالية<input name="current_password" type="password" autocomplete="current-password" required></label><label>كلمة المرور الجديدة<input name="new_password" type="password" autocomplete="new-password" minlength="6" required></label><label>تأكيد كلمة المرور الجديدة<input name="confirm_password" type="password" autocomplete="new-password" minlength="6" required></label><div class="settings-form-actions"><button class="primary-btn" type="submit">تغيير كلمة المرور</button></div></form></div>';
 $("#sf").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),ownerName=String(f.get("owner_name")||"").trim(),cafeName=String(f.get("cafe_name")||"").trim(),currency=String(f.get("currency")||"EGP").trim(),tax=Number(f.get("tax_percent")),service=Number(f.get("service_percent"));if(!ownerName||!cafeName||!currency||!Number.isFinite(tax)||tax<0||!Number.isFinite(service)||service<0)return toast("راجع الاسم والعملة ونسب الضريبة والخدمة");if(!profile?.id)return toast("تعذر تحديد سجل صاحب المكان");const ownerResult=await db.from("staff_profiles").update({full_name:ownerName}).eq("id",profile.id);if(ownerResult.error)return toast("تعذر حفظ اسم صاحب المكان: "+ownerResult.error.message);const patch={cafe_name:cafeName,currency:currency,tax_percent:tax,service_percent:service,updated_at:new Date().toISOString()};const r=await db.from("cafe_settings").update(patch).eq("id",settings.id);if(r.error)return toast("تعذر حفظ إعدادات الفاتورة: "+r.error.message);profile={...profile,full_name:ownerName};$("#staffName").textContent=ownerName;settings={...settings,...patch};toast("تم حفظ إعدادات المكان")};
 $("#adminPasswordForm").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),current=String(f.get("current_password")||""),next=String(f.get("new_password")||""),confirmNext=String(f.get("confirm_password")||""),savedHash=settings.admin_login_password_hash||"8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92";if(await passwordHash(current)!==savedHash)return toast("كلمة مرور الإدارة الحالية غير صحيحة");if(next.length<6)return toast("كلمة المرور الجديدة يجب ألا تقل عن 6 أحرف أو أرقام");if(next!==confirmNext)return toast("تأكيد كلمة المرور غير مطابق");const newHash=await passwordHash(next),r=await db.from("cafe_settings").update({admin_login_password_hash:newHash,updated_at:new Date().toISOString()}).eq("id",settings.id);if(r.error)return toast("تعذر تغيير كلمة مرور الإدارة: "+r.error.message);settings={...settings,admin_login_password_hash:newHash};sessionStorage.removeItem("20grams_admin_password_ok");e.target.reset();toast("تم تغيير كلمة مرور الإدارة. ستُطلب الجديدة عند فتحها مرة أخرى")};
 $("#passwordForm").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),current=String(f.get("current_password")||""),next=String(f.get("new_password")||""),confirmNext=String(f.get("confirm_password")||""),savedHash=settings.admin_delete_password_hash||"8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92";if(await passwordHash(current)!==savedHash)return toast("كلمة المرور الحالية غير صحيحة");if(next.length<6)return toast("كلمة المرور الجديدة يجب ألا تقل عن 6 أحرف أو أرقام");if(next!==confirmNext)return toast("تأكيد كلمة المرور غير مطابق");const newHash=await passwordHash(next),r=await db.from("cafe_settings").update({admin_delete_password_hash:newHash,updated_at:new Date().toISOString()}).eq("id",settings.id);if(r.error)return toast("تعذر تغيير كلمة المرور: "+r.error.message);settings={...settings,admin_delete_password_hash:newHash};e.target.reset();toast("تم تغيير كلمة المرور بنجاح")};
}
document.addEventListener("DOMContentLoaded",()=>{
  document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>{currentView=b.dataset.view;renderView()}));
  const notificationButton=$("#enableNotifications");if(notificationButton)notificationButton.addEventListener("click",async()=>{try{const C=window.AudioContext||window.webkitAudioContext;if(C){if(!orderAudioContext)orderAudioContext=new C();if(orderAudioContext.state==="suspended")await orderAudioContext.resume()}}catch(e){}if("Notification" in window&&Notification.permission==="granted"){localStorage.setItem(NOTIFICATIONS_ENABLED_KEY,String(!areOrderNotificationsEnabled()));updateNotificationButton();toast(areOrderNotificationsEnabled()?"تم تشغيل إشعارات الطلبات":"تم إيقاف إشعارات الطلبات");return}requestOrderNotifications()});
  const logoutButton=$("#logoutAdmin");if(logoutButton)logoutButton.addEventListener("click",logoutAdmin);
  updateNotificationButton();
  boot();
});
