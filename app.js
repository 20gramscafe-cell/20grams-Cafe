const SUPABASE_URL="https://qnkddysjbiauplefuxaq.supabase.co";
const SUPABASE_KEY="";
function restBuilder(table,method="GET",payload=null){
 let selectText="*";let filters=[];let orderText="";let limitValue=null;let wantSingle=false;let returnRep=false;
 async function run(){
  try{
   let url=SUPABASE_URL+"/rest/v1/"+table;
   const q=[];
   if(method==="GET")q.push("select="+encodeURIComponent(selectText));
   filters.forEach(x=>q.push(x));if(orderText)q.push("order="+orderText);if(limitValue)q.push("limit="+limitValue);
   if(q.length)url+="?"+q.join("&");
   const headers={"Content-Type":"application/json"};
   if(method==="POST")headers.Prefer=returnRep?"return=representation":"return=minimal";
   const res=await fetch(url,{method,headers,body:method==="POST"?JSON.stringify(payload):undefined});
   const raw=await res.text();let data=raw?JSON.parse(raw):null;
   if(!res.ok)return {data:null,error:{message:data?.message||data?.error||raw||("HTTP "+res.status),code:data?.code}};
   if(wantSingle&&Array.isArray(data)){
    if(data.length===0)return {data:null,error:null};
    if(data.length>1)return {data:null,error:{message:"Multiple rows returned"}};
    data=data[0];
   }
   return {data,error:null};
  }catch(error){return {data:null,error}};
 }
 const api={
  select(cols="*"){selectText=cols;if(method==="POST")returnRep=true;return api},
  eq(col,val){filters.push(col+"=eq."+encodeURIComponent(String(val)));return api},
  is(col,val){filters.push(col+"=is."+String(val));return api},
  order(col,opts={}){orderText=col+(opts.ascending===false?".desc":".asc");return api},
  limit(n){limitValue=n;return api},
  maybeSingle(){wantSingle=true;return run()},
  single(){wantSingle=true;return run()},
  then(resolve,reject){return run().then(resolve,reject)}
 };
 return api;
}
const db={
 from(table){
  return {
   select(cols="*"){return restBuilder(table,"GET").select(cols)},
   insert(payload){return restBuilder(table,"POST",payload)}
  };
 },
 functions:{async invoke(name,{body}={}){try{const res=await fetch(SUPABASE_URL+"/functions/v1/"+name,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const data=await res.json().catch(()=>null);return res.ok?{data,error:null}:{data:null,error:{message:data?.error||"Function request failed"}}}catch(error){return {data:null,error}}}}
};
let demoMode=false,demoSession=null;
const state={settings:null,categories:[],products:[],groups:[],modifiers:[],links:[],category:null,cart:[],trackingToken:null,trackingTimer:null,trackingTokens:[],myOrdersSignature:null,notificationTimer:null,knownStatuses:{}};
function requestCustomerNotifications(){if(!("Notification" in window))return Promise.resolve("unsupported");return Notification.permission==="granted"?Promise.resolve("granted"):Notification.requestPermission().catch(()=>Notification.permission)}
function playCustomerAlert(){try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const ctx=new C();[880,660,880].forEach((hz,i)=>{const osc=ctx.createOscillator(),gain=ctx.createGain(),start=ctx.currentTime+i*.22;osc.type="sine";osc.frequency.value=hz;gain.gain.setValueAtTime(.001,start);gain.gain.exponentialRampToValueAtTime(.14,start+.025);gain.gain.exponentialRampToValueAtTime(.001,start+.18);osc.connect(gain);gain.connect(ctx.destination);osc.start(start);osc.stop(start+.19);osc.onended=()=>{if(i===2)ctx.close()}})}catch(e){}}
function notifyCustomerReady(order){const number=order.order_number||"—";toast("🔔 طلبك #"+number+" جاهز للاستلام!");playCustomerAlert();try{if("Notification" in window&&Notification.permission==="granted"){const n=new Notification("20grams Cafe — طلبك جاهز ☕",{body:"طلبك رقم #"+number+" جاهز للاستلام. بالهنا والشفا!",tag:"20grams-ready-"+(order.id||number),renotify:false});n.onclick=()=>{window.focus();n.close()}}}catch(e){console.warn("Customer notification unavailable",e)}}
async function monitorCustomerOrders(initial=false){if(!state.trackingTokens.length){renderTrackingBadge(0);updateCountdownDisplays();return}const rows=await Promise.all(state.trackingTokens.map(async entry=>({entry,order:await fetchTrackedOrder(entry)})));const valid=rows.filter(item=>item.order);renderTrackingBadge(valid.length);for(const item of valid){const o=item.order;const key=String(o.id||item.entry.token);const previous=state.knownStatuses[key];if(previous===undefined){state.knownStatuses[key]=o.status;continue}if(previous!=="ready"&&o.status==="ready")notifyCustomerReady(o);state.knownStatuses[key]=o.status}updateCountdownDisplays()}
function startCustomerOrderMonitor(){if(state.notificationTimer)clearInterval(state.notificationTimer);monitorCustomerOrders(true);state.notificationTimer=setInterval(()=>monitorCustomerOrders(false),1000)}

function loadTrackingTokens(){state.trackingTokens=[];try{sessionStorage.removeItem("20gramscafe_customer_order_tokens_v1");localStorage.removeItem("20gramscafe_customer_order_tokens_v1")}catch(e){}}
function saveTrackingToken(token,orderNumber){if(!token)return;state.trackingTokens=[{token:token,order_number:orderNumber||null},...state.trackingTokens.filter(function(x){return x.token!==token})].slice(0,20);renderTrackingBadge()}
function countdownText(value,status=""){
 if(status==="ready")return "طلبك جاهز للاستلام";
 if(status==="completed")return "تم استلام الطلب";
 if(status==="cancelled")return "تم إلغاء الطلب";
 if(!value)return "لم يتم تحديده";
 const remaining=new Date(value).getTime()-Date.now();
 if(!Number.isFinite(remaining))return "لم يتم تحديده";
 if(remaining<=0)return "الوقت المتوقع انتهى";
 const total=Math.ceil(remaining/1000),hours=Math.floor(total/3600),minutes=Math.floor((total%3600)/60),seconds=total%60;
 return hours>0?hours+" س "+String(minutes).padStart(2,"0")+" د "+String(seconds).padStart(2,"0")+" ث":minutes+" د "+String(seconds).padStart(2,"0")+" ث";
}
function updateCountdownDisplays(){
 document.querySelectorAll("[data-countdown]").forEach(el=>{
  el.textContent=countdownText(el.dataset.countdown,el.dataset.countdownStatus||"");
 });
}
function renderTrackingBadge(count=state.trackingTokens.length){const b=$("#ordersCount");if(b)b.textContent=String(Math.max(0,Number(count)||0))}
async function fetchTrackedOrder(entry){const r=await db.functions.invoke("customer-gateway",{body:{action:"get_order",token:entry.token}});return r.error||!r.data?.order?null:r.data.order}
async function renderMyOrders(){
 const box=$("#myOrdersList");if(!box)return;
 const rows=await Promise.all(state.trackingTokens.map(fetchTrackedOrder));
 const valid=rows.map(function(o,n){return {order:o,entry:state.trackingTokens[n]}}).filter(function(x){return x.order});
 const signature=JSON.stringify(valid.map(function(x){const o=x.order;return {token:x.entry.token,order_number:o.order_number||x.entry.order_number||"----",status:o.status,created_at:o.created_at,estimated_ready_at:o.estimated_ready_at||null}}));
 if(signature===state.myOrdersSignature)return;
 state.myOrdersSignature=signature;
 if(!valid.length){
  box.innerHTML='<div class="empty">مفيش طلبات محفوظة على الجهاز لحد دلوقتي.<br>بعد ما تعمل طلب هتلاقيه هنا تلقائيًا.</div>';
  return;
 }
 box.innerHTML=valid.map(function(x){const o=x.order;return '<article class="tracked-order"><div class="tracked-order-head"><strong>#'+esc(o.order_number||x.entry.order_number||"----")+'</strong><span>تيك أواي</span></div><div class="tracked-status">'+esc(statusLabel(o.status))+'</div><div class="tracked-meta"><span>وقت الطلب<br><b>'+new Date(o.created_at).toLocaleString("ar-EG",{dateStyle:"short",timeStyle:"short"})+'</b></span><span>الوقت المتبقي<br><b data-countdown="'+esc(o.estimated_ready_at||"")+'" data-countdown-status="'+esc(o.status||"")+'">'+countdownText(o.estimated_ready_at,o.status)+'</b></span></div><button class="track-open" data-token="'+esc(x.entry.token)+'">متابعة الطلب</button></article>'}).join("");
 box.querySelectorAll("[data-token]").forEach(function(b){b.onclick=function(){state.trackingToken=b.dataset.token;closeModal("myOrdersModal");$("#customerInvoice").innerHTML="";$("#successModal").classList.remove("hidden");refreshCustomerOrder();if(state.trackingTimer)clearInterval(state.trackingTimer);state.trackingTimer=setInterval(refreshCustomerOrder,1000)}});
}
async function refreshMyOrders(){if(!$("#myOrdersModal")||$("#myOrdersModal").classList.contains("hidden"))return;await renderMyOrders()}
function openMyOrders(){renderMyOrders();$("#myOrdersModal").classList.remove("hidden");if(state.trackingTimer)clearInterval(state.trackingTimer);state.trackingTimer=setInterval(refreshMyOrders,1000)}
const $=s=>document.querySelector(s);
const money=n=>Number(n||0).toFixed(2)+" EGP";
function toast(msg){const el=$("#toast");el.textContent=msg;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2400)}
function imgUrl(p){return p.image_url||"https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=900&q=80"}
function esc(s){return String(s||"").replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]})}
async function loadQuery(label,query){
 try{
  const result=await Promise.race([
   query,
   new Promise(function(resolve){setTimeout(function(){resolve({data:null,error:{message:"انتهت مهلة تحميل "+label}})},10000)})
  ]);
  if(result.error)console.error("20grams Cafe load failure:",label,result.error);
  return {label:label,data:result.data,error:result.error||null};
 }catch(error){console.error("20grams Cafe load exception:",label,error);return {label:label,data:null,error:error}}
}
async function init(){
 loadTrackingTokens();renderTrackingBadge();
 const demoMatch=location.hash.match(/(?:^#|&)demo=([a-f0-9]{64})(?:&|$)/);let menuRequest;
 // A consumed demo URL is removed from the address bar, so preserve its state for this tab.
 // This prevents refresh from silently falling back to the live customer storefront.
 const demoMarkerKey="20grams_demo_preview_state_v1";
 if(!demoMatch){
  let priorDemo=null;try{priorDemo=JSON.parse(sessionStorage.getItem(demoMarkerKey)||"null")}catch(e){}
  if(priorDemo&&priorDemo.expiresAt){
   const expired=Date.now()>=Number(priorDemo.expiresAt);
   document.body.innerHTML='<main style="min-height:100vh;display:grid;place-items:center;background:#090807;color:#f4eadb;text-align:center;padding:24px"><div><h2>'+(expired?"انتهت صلاحية المعاينة":"تم استخدام رابط المعاينة")+'</h2><p>هذا الرابط مخصص للاستخدام مرة واحدة. اطلب رابطًا جديدًا من الإدارة.</p></div></main>';
   return;
  }
 }
 if(demoMatch){
  const used=await db.functions.invoke("demo-gateway",{body:{action:"consume",token:demoMatch[1]}});history.replaceState(null,"",location.pathname+location.search);
  if(used.error||!used.data?.session||used.data.page_type!=="customer"){document.body.innerHTML='<main style="min-height:100vh;display:grid;place-items:center;background:#090807;color:#f4eadb;text-align:center;padding:24px"><div><h2>رابط المعاينة غير صالح</h2><p>قد يكون استُخدم أو انتهت صلاحيته.</p></div></main>';return}
  demoMode=true;demoSession=used.data.session;const demoExpiresAt=Date.now()+180000;try{sessionStorage.setItem(demoMarkerKey,JSON.stringify({expiresAt:demoExpiresAt,token:demoMatch[1]}))}catch(e){}setTimeout(()=>{document.body.innerHTML='<main style="min-height:100vh;display:grid;place-items:center;background:#090807;color:#f4eadb;text-align:center;padding:24px"><div><h2>انتهت صلاحية المعاينة</h2><p>اطلب رابطًا جديدًا من الإدارة.</p></div></main>'},180000);document.body.classList.add("demo-preview");const demoStyle=document.createElement("style");demoStyle.textContent=".demo-preview .product{cursor:default}.demo-preview #sendOrder{opacity:.72;cursor:not-allowed}.demo-preview #toast{z-index:10001;top:76px;max-width:calc(100vw - 28px);width:max-content;text-align:center}";document.head.appendChild(demoStyle);const banner=document.createElement("div");banner.textContent="وضع المعاينة — تصفح المنيو والسلة وطلباتي متاح، وإرسال الطلبات معطّل";banner.style.cssText="position:sticky;top:0;z-index:9999;background:#b98a4b;color:#160f08;text-align:center;padding:10px;font-weight:800";document.body.prepend(banner);
  menuRequest=db.functions.invoke("demo-gateway",{body:{action:"customer_menu",session:demoSession}}).then(r=>r.error?{data:null,error:r.error}:{data:r.data?.data||null,error:null});
 }else{menuRequest=db.functions.invoke("customer-gateway",{body:{action:"get_menu"}}).then(r=>r.error?{data:null,error:r.error}:{data:r.data||null,error:null})}
 const menuResult=await loadQuery("المنيو",menuRequest);
 state.settings=menuResult.data?.settings||{tax_percent:14,service_percent:8,cafe_name:"20grams Cafe"};
 state.categories=menuResult.data?.categories||[];state.products=menuResult.data?.products||[];state.groups=menuResult.data?.groups||[];state.modifiers=menuResult.data?.modifiers||[];state.links=menuResult.data?.links||[];
 $("#taxRate").textContent=state.settings.tax_percent;$("#serviceRate").textContent=state.settings.service_percent;
 renderCategories();renderProducts();updateCart();
 if(menuResult.error){console.error("20grams Cafe data loading failures:",[menuResult]);toast("تعذر تحميل المنيو بالكامل؛ حاول تحديث الصفحة.");}
}
function renderCategories(){
 let html='<button class="chip '+(!state.category?"active":"")+'" data-cat="">الكل</button>';
 html+=state.categories.map(function(c){return '<button class="chip '+(state.category===c.id?"active":"")+'" data-cat="'+c.id+'">'+esc(c.icon||"•")+" "+esc(c.name)+"</button>"}).join("");
 $("#categories").innerHTML=html;
 document.querySelectorAll("[data-cat]").forEach(function(b){b.onclick=function(){state.category=b.dataset.cat||null;renderCategories();renderProducts()}});
}
function renderProducts(){
 const list=state.products.filter(function(p){return !state.category||p.category_id===state.category});
 $("#products").innerHTML=list.length?list.map(function(p){
  const image=imgUrl(p).replace(/'/g,"%27");
  const discounted=p.discount_price!==null&&p.discount_price!==undefined&&Number(p.discount_price)<Number(p.price);
  const shownPrice=discounted?Number(p.discount_price):Number(p.price);
  return `
   <article class="product">
    <div class="product-img" style="background-image:url('${image}')"></div>
    <div class="product-body">
     <h3>${esc(p.name)}</h3>
     <p>${esc(p.description||"اختيار فاخر من 20grams Cafe.")}</p>
     <div class="price-row"><span class="price">${discounted?`<del class="customer-old-price">${money(p.price)}</del><strong class="customer-sale-price">${money(shownPrice)}</strong>`:money(shownPrice)}${p.price_unit==="kg"?" / كجم":""}</span><button class="add" data-product="${p.id}">+</button></div>
    </div>
   </article>`;
 }).join(""):'<div class="empty">لا توجد منتجات في هذا القسم.</div>';
 $("#products").onclick=function(e){const b=e.target.closest("[data-product]");if(!b)return;e.preventDefault();e.stopPropagation();openProduct(b.dataset.product)};
}
function openProduct(id){
 const p=state.products.find(function(x){return x.id===id}); if(!p)return;
 const groupIds=state.links.filter(function(x){return x.product_id===id}).map(function(x){return x.group_id});
 const groups=state.groups.filter(function(g){return groupIds.includes(g.id)}), hasModifiers=groups.length>0;
 const basePrice=p.discount_price!==null&&p.discount_price!==undefined&&Number(p.discount_price)<Number(p.price)?Number(p.discount_price):Number(p.price);
 const groupsHtml=groups.map(function(g){const opts=state.modifiers.filter(function(m){return m.group_id===g.id && m.active!==false}).map(function(m){return '<button type="button" class="mod-option" data-group="'+g.id+'" data-mod="'+m.id+'" data-min="'+Number(g.min_select||0)+'">'+esc(m.name)+' · '+money(basePrice+Number(m.price_delta||0))+(p.price_unit==="kg"?" / كجم":"")+"</button>"}).join("");return '<div class="mod-group"><div class="mod-head"><b>'+esc(g.name)+'</b><small>'+(Number(g.min_select||0)>0?"إجباري":"اختياري")+(g.max_select===1?" · اختيار واحد":" · اختيارات")+'</small></div><div class="mod-options">'+opts+"</div></div>"}).join("");
 const qtyHtml='<div class="product-qty"><span>'+(p.price_unit==="kg"?"الوزن بالكيلو":"الكمية")+'</span><div class="qty"><button type="button" id="productQtyMinus">−</button><b id="productQty">'+(p.price_unit==="kg"?"0.1":"1")+'</b><button type="button" id="productQtyPlus">+</button></div></div>';
 const noteHtml=p.notes_enabled?'<label class="product-note"><span>ملاحظات على المنتج (اختياري)</span><textarea id="productNote" maxlength="500" placeholder="مثلاً: بدون سكر، سخن، ..."></textarea></label>':"";
 $("#productModalBody").innerHTML='<div class="modal-product-img" style="background-image:url(\''+imgUrl(p).replace(/\\x27/g,"%27")+'\')"></div><span class="eyebrow">20grams Cafe SELECTION</span><h2>'+esc(p.name)+'</h2><p>'+esc(p.description||"اختيار فاخر من 20grams Cafe.")+'</p>'+groupsHtml+qtyHtml+noteHtml+'<button class="primary-btn" id="addConfigured">إضافة للسلة · '+money(basePrice)+"</button>";
 function refreshConfiguredPrice(){const selected=[...document.querySelectorAll(".mod-option.selected")].map(function(x){return state.modifiers.find(function(m){return m.id===x.dataset.mod})}).filter(Boolean);const total=basePrice+selected.reduce(function(s,m){return s+Number(m.price_delta||0)},0);const addButton=$("#addConfigured");if(addButton)addButton.textContent="إضافة للسلة · "+money(total)+(p.price_unit==="kg"?" / كجم":"")}document.querySelectorAll(".mod-option").forEach(function(btn){btn.onclick=function(){const g=state.groups.find(function(x){return x.id===btn.dataset.group});if(g.max_select===1)document.querySelectorAll('[data-group="'+g.id+'"]').forEach(function(x){x.classList.remove("selected")});btn.classList.toggle("selected");refreshConfiguredPrice()}});
 let qty=p.price_unit==="kg"?0.1:1;const qtyStep=p.price_unit==="kg"?0.1:1;$("#productQtyMinus").onclick=function(){qty=Math.max(qtyStep,Math.round((qty-qtyStep)*10)/10);$("#productQty").textContent=Number(qty.toFixed(1))};$("#productQtyPlus").onclick=function(){qty=Math.min(50,Math.round((qty+qtyStep)*10)/10);$("#productQty").textContent=Number(qty.toFixed(1))};
 $("#addConfigured").onclick=function(){const selected=[...document.querySelectorAll(".mod-option.selected")].map(function(x){return state.modifiers.find(function(m){return m.id===x.dataset.mod})}).filter(Boolean);const requiredGroups=groups.filter(function(g){return Number(g.min_select||0)>0});const missing=requiredGroups.some(function(g){return !selected.some(function(m){return m.group_id===g.id})});if(missing){toast("اختار حجم العبوة الأول");return}const total=basePrice+selected.reduce(function(s,m){return s+Number(m.price_delta||0)},0);state.cart.push({key:(crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random()),product:p,qty:qty,mods:selected,unit:total,note:p.notes_enabled?(($("#productNote").value||"").trim()):""});updateCart();closeModal("productModal");toast("تمت الإضافة إلى السلة")};
 $("#productModal").classList.remove("hidden");
}
function closeModal(id){$("#"+id).classList.add("hidden")}
function updateCart(){
 $("#cartCount").textContent=state.cart.length;
 const subtotal=state.cart.reduce(function(s,i){return s+i.unit*i.qty},0);
 const tax=subtotal*Number(state.settings?.tax_percent||0)/100;
 const service=subtotal*Number(state.settings?.service_percent||0)/100;
 $("#subtotal").textContent=money(subtotal);$("#tax").textContent=money(tax);$("#service").textContent=money(service);$("#total").textContent=money(subtotal+tax+service);
 $("#cartItems").innerHTML=state.cart.length?state.cart.map(function(i){
  return `
   <div class="cart-item">
    <div class="cart-item-top"><div><h4>${esc(i.product.name)}</h4><small>${esc(i.product.price_unit==="kg"?"سعر الكيلو · "+money(i.unit):money(i.unit))} · ${esc(i.mods.map(function(m){return m.name}).join(" · ")||"بدون إضافات")}${i.note?" · "+esc(i.note):""}</small></div><b>${money(i.unit*i.qty)}</b></div>
    <div class="qty">${i.mods.length?"<b>1</b>":"<button data-minus=\""+i.key+"\">−</button><b>"+i.qty+"</b><button data-plus=\""+i.key+"\">+</button>"}<button data-remove="${i.key}" style="margin-right:auto;color:#e88989">حذف</button></div>
   </div>`;
 }).join(""):'<div class="empty">السلة فارغة.<br>اختار حاجة تحبها من المنيو ☕</div>';
 document.querySelectorAll("[data-minus]").forEach(function(b){b.onclick=function(){changeQty(b.dataset.minus,-1)}});
 document.querySelectorAll("[data-plus]").forEach(function(b){b.onclick=function(){changeQty(b.dataset.plus,1)}});
 document.querySelectorAll("[data-remove]").forEach(function(b){b.onclick=function(){state.cart=state.cart.filter(function(x){return x.key!==b.dataset.remove});updateCart()}});
}
function changeQty(key,d){const i=state.cart.find(function(x){return x.key===key});if(!i)return;const step=i.product.price_unit==="kg"?0.1:1;i.qty=Math.round((i.qty+d*step)*10)/10;if(i.qty<step)i.qty=step;updateCart()}
function openCart(){$("#cartDrawer").classList.add("open");$("#drawerBackdrop").classList.add("show")}
function closeCart(){$("#cartDrawer").classList.remove("open");$("#drawerBackdrop").classList.remove("show")}
function statusLabel(s){return({new:"جديد — وصل للكاشير",confirmed:"تم تأكيد الطلب",preparing:"جاري التحضير",ready:"الطلب جاهز",served:"تم التقديم",completed:"مكتمل",cancelled:"تم إلغاء الطلب"})[s]||s}
function renderCustomerInvoice(order, cartItems){
 const box=$("#customerInvoice"); if(!box)return;
 const items=Array.isArray(cartItems)?cartItems:[];
 const subtotal=items.reduce(function(s,i){return s+Number(i.unit||0)*Number(i.qty||1)},0);
 const taxPercent=Number(order?.tax_percent ?? state.settings?.tax_percent ?? 0);
 const servicePercent=Number(order?.service_percent ?? state.settings?.service_percent ?? 0);
 const tax=Number(order?.tax_amount ?? subtotal*taxPercent/100);
 const service=Number(order?.service_amount ?? subtotal*servicePercent/100);
 const total=Number(order?.total ?? subtotal+tax+service);
 const rows=items.map(function(i){
  const mods=i.mods&&i.mods.length?'<div class="customer-invoice-mod">'+i.mods.map(function(m){return esc(m.name)+(Number(m.price_delta)?' · +'+money(m.price_delta):"")}).join(" · ")+'</div>':"";
  const note=i.note?'<div class="customer-invoice-note">ملاحظة: '+esc(i.note)+'</div>':"";
  return '<div class="customer-invoice-item"><div><b>'+esc(i.product.name)+'</b><small>'+(i.product.price_unit==="kg"?Number(i.qty||0).toFixed(1)+" كجم":Number(i.qty||1)+" ×")+' × '+money(i.unit)+'</small>'+mods+note+'</div><strong>'+money(Number(i.unit)*Number(i.qty||1))+'</strong></div>';
 }).join("");
 const orderNumber=esc(order?.order_number||"----");
 const orderDate=order?.created_at?new Date(order.created_at).toLocaleDateString("ar-EG"):"—";
 const orderTime=order?.created_at?new Date(order.created_at).toLocaleTimeString("ar-EG",{hour:"2-digit",minute:"2-digit"}):"—";
 box.innerHTML='<div class="customer-invoice-title">🧾 تفاصيل الفاتورة</div><div class="customer-invoice-meta"><span>رقم الطلب <b>#'+orderNumber+'</b></span><span>📅 '+orderDate+'</span><span>🕐 '+orderTime+'</span></div>'+rows+'<div class="customer-invoice-totals"><div><span>المجموع الفرعي</span><b>'+money(subtotal)+'</b></div><div><span>الضريبة ('+taxPercent+'%)</span><b>'+money(tax)+'</b></div><div><span>الخدمة ('+servicePercent+'%)</span><b>'+money(service)+'</b></div><div class="customer-invoice-total"><span>الإجمالي</span><strong>'+money(total)+'</strong></div></div>';
}
async function refreshCustomerOrder(){if(!state.trackingToken)return;const r=await db.functions.invoke("customer-gateway",{body:{action:"get_order",token:state.trackingToken}});if(r.error||!r.data?.order)return;const o=r.data.order;const statusKey=String(o.id||state.trackingToken);const previousStatus=state.knownStatuses[statusKey];if(previousStatus!==undefined&&previousStatus!=="ready"&&o.status==="ready")notifyCustomerReady(o);state.knownStatuses[statusKey]=o.status;$("#successNumber").textContent="#"+(o.order_number||"----");$("#customerStatus").textContent=statusLabel(o.status);$("#customerStaff").textContent=(o.assigned_staff_name||"لم يبدأ التجهيز بعد")+(o.assigned_at?" · "+new Date(o.assigned_at).toLocaleString("ar-EG",{dateStyle:"short",timeStyle:"short"}):"");$("#customerCreated").textContent=new Date(o.created_at).toLocaleString("ar-EG",{dateStyle:"short",timeStyle:"short"});$("#customerEta").dataset.countdown=o.estimated_ready_at||"";$("#customerEta").dataset.countdownStatus=o.status||"";updateCountdownDisplays();if(o.status==="completed"||o.status==="cancelled"){clearInterval(state.trackingTimer);state.trackingTimer=null}}
function normalizeEgyptianPhone(value){
 const arabicDigits={"٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9","۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9"};
 let phone=String(value||"").replace(/[٠-٩۰-۹]/g,ch=>arabicDigits[ch]).replace(/\s|[().-]/g,"");
 if(phone.startsWith("+20"))phone="0"+phone.slice(3);
 else if(phone.startsWith("0020"))phone="0"+phone.slice(4);
 else if(phone.startsWith("20"))phone="0"+phone.slice(2);
 return /^01[0125][0-9]{8}$/.test(phone)?phone:null;
}
async function sendOrder(){if(demoMode)return toast("تنبيه: لم يتم إرسال الطلب — رابط المعاينة مخصص للعرض فقط ولا يستقبل طلبات حقيقية.");
 if(!state.cart.length)return toast("السلة فارغة");
 if("Notification" in window&&Notification.permission==="default"){requestCustomerNotifications().then(p=>{if(p==="granted")toast("تم تفعيل إشعارات جاهزية الطلب")})}
 const customerName=$("#customerName").value.trim();
 if(!customerName)return toast("اسم الزبون مطلوب قبل تأكيد الطلب");
 const rawPhone=$("#customerPhone").value.trim();
 const customerPhone=normalizeEgyptianPhone(rawPhone);
 if(!rawPhone)return toast("رقم التليفون المصري مطلوب");
 if(!customerPhone)return toast("اكتب رقم موبايل مصري صحيح: 01xxxxxxxxx");
 const btn=$("#sendOrder");btn.disabled=true;btn.textContent="جاري إرسال الطلب…";

 const payload={
  action:"create_order",
  customer_name:customerName,
  customer_phone:customerPhone,
  customer_note:$("#orderNote").value.trim()||null,
  items:state.cart.map(function(i){return {
   product_id:i.product.id,
   quantity:i.qty,
   modifier_ids:i.mods.map(function(m){return m.id}),notes:i.note||null
  }})
 };

 const created=await db.functions.invoke("customer-gateway",{body:payload});
 if(created.error||!created.data?.order){
  console.error(created.error||created.data);
  btn.disabled=false;btn.textContent="إرسال الطلب →";
  return toast(created.error?.message||created.data?.error||"حصل خطأ أثناء إرسال الطلب");
 }

 closeCart();
 $("#successNumber").textContent="#"+created.data.order.order_number; renderCustomerInvoice(created.data.order, state.cart);
 state.trackingToken=created.data.tracking_token;
 saveTrackingToken(created.data.tracking_token,created.data.order.order_number);
 $("#successModal").classList.remove("hidden");
 state.cart=[];$("#orderNote").value="";$("#customerName").value="";$("#customerPhone").value="";
 updateCart();btn.disabled=false;btn.textContent="إرسال الطلب →";
 await refreshCustomerOrder();
 if(state.trackingTimer)clearInterval(state.trackingTimer);
 state.trackingTimer=setInterval(refreshCustomerOrder,4000);
}
$("#cartBtn").onclick=openCart;$("#closeCart").onclick=closeCart;$("#drawerBackdrop").onclick=closeCart;$("#sendOrder").onclick=sendOrder;function dismissOrderReceipt(){closeModal("successModal");state.trackingToken=null;if(state.trackingTimer)clearInterval(state.trackingTimer);state.trackingTimer=null;}$("#newOrder").onclick=dismissOrderReceipt;const doneOrderButton=$("#doneOrder");if(doneOrderButton)doneOrderButton.onclick=dismissOrderReceipt;$("#ordersBtn").onclick=openMyOrders;$("#closeMyOrders").onclick=function(){closeModal("myOrdersModal");if(state.trackingTimer)clearInterval(state.trackingTimer);state.trackingTimer=null;};$("#closeProduct").onclick=function(){closeModal("productModal")};init().then(startCustomerOrderMonitor).catch(function(error){console.error('20grams Cafe initialization failed:',error);toast('تعذر تشغيل الصفحة بالكامل؛ حاول تحديث الصفحة.');});