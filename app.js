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
const state={settings:null,categories:[],products:[],groups:[],modifiers:[],links:[],category:null,cart:[],trackingToken:null,trackingTimer:null,trackingTokens:[],myOrdersSignature:null,notificationTimer:null,knownStatuses:{}};
function requestCustomerNotifications(){if(!("Notification" in window))return Promise.resolve("unsupported");return Notification.permission==="granted"?Promise.resolve("granted"):Notification.requestPermission().catch(()=>Notification.permission)}
function playCustomerAlert(){try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const ctx=new C();[880,660,880].forEach((hz,i)=>{const osc=ctx.createOscillator(),gain=ctx.createGain(),start=ctx.currentTime+i*.22;osc.type="sine";osc.frequency.value=hz;gain.gain.setValueAtTime(.001,start);gain.gain.exponentialRampToValueAtTime(.14,start+.025);gain.gain.exponentialRampToValueAtTime(.001,start+.18);osc.connect(gain);gain.connect(ctx.destination);osc.start(start);osc.stop(start+.19);osc.onended=()=>{if(i===2)ctx.close()}})}catch(e){}}
function notifyCustomerReady(order){const number=order.order_number||"—";toast("🔔 طلبك #"+number+" جاهز!");playCustomerAlert();try{if("Notification" in window&&Notification.permission==="granted"){const n=new Notification("TIBA — طلبك جاهز",{body:"طلبك رقم #"+number+" جاهز.",tag:"tiba-ready-"+(order.id||number),renotify:false});n.onclick=()=>{window.focus();n.close()}}}catch(e){console.warn("Customer notification unavailable",e)}}
function notifyCustomerOnWay(order){const number=order.order_number||"—";toast("🚚 طلبك #"+number+" في الطريق إليك!");playCustomerAlert();try{if("Notification" in window&&Notification.permission==="granted"){const n=new Notification("TIBA — طلبك في الطريق 🚚",{body:"طلبك رقم #"+number+" خرج للتوصيل وهو في الطريق إليك.",tag:"tiba-on-way-"+(order.id||number),renotify:false});n.onclick=()=>{window.focus();n.close()}}}catch(e){console.warn("Customer notification unavailable",e)}}
async function monitorCustomerOrders(initial=false){if(!state.trackingTokens.length){renderTrackingBadge(0);updateCountdownDisplays();return}const rows=await Promise.all(state.trackingTokens.map(async entry=>({entry,order:await fetchTrackedOrder(entry)})));const valid=rows.filter(item=>item.order);renderTrackingBadge(valid.length);for(const item of valid){const o=item.order;const key=String(o.id||item.entry.token);const previous=state.knownStatuses[key];if(previous===undefined){state.knownStatuses[key]=o.status;continue}if(previous!=="ready"&&o.status==="ready")notifyCustomerReady(o);if(previous!=="on_the_way"&&o.status==="on_the_way")notifyCustomerOnWay(o);state.knownStatuses[key]=o.status}updateCountdownDisplays()}
function startCustomerOrderMonitor(){if(state.notificationTimer)clearInterval(state.notificationTimer);monitorCustomerOrders(true);state.notificationTimer=setInterval(()=>monitorCustomerOrders(false),1000)}

function loadTrackingTokens(){state.trackingTokens=[];try{sessionStorage.removeItem("20gramscafe_customer_order_tokens_v1");localStorage.removeItem("20gramscafe_customer_order_tokens_v1")}catch(e){}}
function saveTrackingToken(token,orderNumber){if(!token)return;state.trackingTokens=[{token:token,order_number:orderNumber||null},...state.trackingTokens.filter(function(x){return x.token!==token})].slice(0,20);renderTrackingBadge()}
function countdownText(value,status=""){
 if(status==="on_the_way")return "طلبك في الطريق إليك 🚚";
 if(status==="ready")return "طلبك جاهز للاستلام";
 if(status==="completed")return "تم استلام الطلب";
 if(status==="cancelled")return "تم إلغاء الطلب";
 if(!value)return "لم يتم تحديده";
 const remaining=new Date(value).getTime()-Date.now();
 if(!Number.isFinite(remaining))return "لم يتم تحديده";
 if(remaining<=0)return "الوقت المتوقع انتهى";
 const total=Math.floor(remaining/1000),hours=Math.floor(total/3600),minutes=Math.floor((total%3600)/60),seconds=total%60;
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
 const signature=JSON.stringify(valid.map(function(x){const o=x.order;return {token:x.entry.token,order_number:o.order_number||x.entry.order_number||"----",status:o.status,created_at:o.created_at,estimated_ready_at:o.estimated_ready_at||null,pickup_at:o.pickup_at||null}}));
 if(signature===state.myOrdersSignature)return;
 state.myOrdersSignature=signature;
 if(!valid.length){
  box.innerHTML='<div class="empty">مفيش طلبات محفوظة على الجهاز لحد دلوقتي.<br>بعد ما تعمل طلب هتلاقيه هنا تلقائيًا.</div>';
  return;
 }
 box.innerHTML=valid.map(function(x){const o=x.order;return '<article class="tracked-order"><div class="tracked-order-head"><strong>#'+esc(o.order_number||x.entry.order_number||"----")+'</strong><span>تيك أواي</span></div><div class="tracked-status">'+esc(statusLabel(o.status))+'</div>'+trackingTimeline(o.status)+'<div class="tracked-meta"><span>موعد الاستلام<br><b>'+(o.pickup_at?new Date(o.pickup_at).toLocaleString("ar-EG",{dateStyle:"short",timeStyle:"short"}):"في أقرب وقت")+'</b></span><span>الوقت المتوقع<br><b data-countdown="'+esc(o.estimated_ready_at||"")+'" data-countdown-status="'+esc(o.status||"")+'">'+countdownText(o.estimated_ready_at,o.status)+'</b></span></div><button class="track-open" data-token="'+esc(x.entry.token)+'">متابعة الطلب</button></article>'}).join("");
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
  if(result.error)console.error("TIBA load failure:",label,result.error);
  return {label:label,data:result.data,error:result.error||null};
 }catch(error){console.error("TIBA load exception:",label,error);return {label:label,data:null,error:error}}
}
async function init(){
 loadTrackingTokens();renderTrackingBadge();initializePickupFields();
  const menuRequest=db.functions.invoke("customer-gateway",{body:{action:"get_menu"}}).then(r=>r.error?{data:null,error:r.error}:{data:r.data||null,error:null});
 const menuResult=await loadQuery("المنيو",menuRequest);
 state.settings=menuResult.data?.settings||{tax_percent:14,service_percent:8,cafe_name:"TIBA"};
 state.categories=menuResult.data?.categories||[];state.products=menuResult.data?.products||[];state.groups=menuResult.data?.groups||[];state.modifiers=menuResult.data?.modifiers||[];state.links=menuResult.data?.links||[];
 $("#taxRate").textContent=state.settings.tax_percent;$("#serviceRate").textContent=state.settings.service_percent;
 renderCategories();renderProducts();updateCart();
 if(menuResult.error){console.error("TIBA data loading failures:",[menuResult]);toast("تعذر تحميل المنيو بالكامل؛ حاول تحديث الصفحة.");}
}
function renderCategories(){
 const offersKey="__tiba_offers__";
 const visibleCategories=state.categories.filter(function(c){return !["العروض والباقات","العروض"].includes(String(c.name||"").trim())});
 let html='<button class="chip '+(!state.category?"active":"")+'" data-cat="">الكل</button>';
 html+=visibleCategories.map(function(c){return '<button class="chip '+(state.category===c.id?"active":"")+'" data-cat="'+c.id+'">'+esc(c.icon||"•")+" "+esc(c.name)+"</button>"}).join("");
 html+='<button class="chip '+(state.category===offersKey?"active":"")+'" data-cat="'+offersKey+'">🏷️ العروض والباقات</button>';
 $("#categories").innerHTML=html;
 document.querySelectorAll("[data-cat]").forEach(function(b){b.onclick=function(){state.category=b.dataset.cat||null;renderCategories();renderProducts()}});
}
function renderProducts(){
 const offersKey="__tiba_offers__";
 const fixedOfferNames=["كعك","بسكوت","بتي فور","بيتي فور","غريبة","كوكيز"];
 const isOffer=function(p){const discounted=p.discount_price!==null&&p.discount_price!==undefined&&Number(p.discount_price)<Number(p.price);const legacyOffer=fixedOfferNames.some(function(name){return String(p.name||"").trim().includes(name)});const bundle=/عرض|الطبق الشرقي/.test(String(p.name||""));return discounted||legacyOffer||bundle};
 const list=state.products.filter(function(p){return !state.category||(state.category===offersKey?isOffer(p):p.category_id===state.category)});
 $("#products").innerHTML=list.length?list.map(function(p){
  const image=imgUrl(p).replace(/'/g,"%27");
  const discounted=p.discount_price!==null&&p.discount_price!==undefined&&Number(p.discount_price)<Number(p.price);
  const fixedDiscountNames=["كعك","بسكوت","بيتي فور","غريبة","كوكيز"];
  const showDiscountBadge=fixedDiscountNames.some(function(name){return String(p.name||"").trim().includes(name)});
  const shownPrice=discounted?Number(p.discount_price):Number(p.price);
  return `
   <article class="product">
    <div class="product-img ${showDiscountBadge?"has-discount-badge":""}" data-open-product="${p.id}" role="button" tabindex="0" aria-label="عرض تفاصيل ${esc(p.name)}" style="background-image:url('${image}')">${showDiscountBadge?'<span class="discount-badge">خصم 10%</span>':""}</div>
    <div class="product-body">
     <h3 data-open-product="${p.id}" class="product-title-link">${esc(p.name)}</h3>
     <p>${esc(p.description||"اختيار فاخر من TIBA.")}</p>
     <div class="price-row"><span class="price">${discounted?`<del class="customer-old-price">${money(p.price)}</del><strong class="customer-sale-price">${money(shownPrice)}</strong>`:money(shownPrice)}${p.price_unit==="kg"?" / كجم":""}</span><button class="add" data-product="${p.id}">+</button></div>
    </div>
   </article>`;
 }).join(""):'<div class="empty">لا توجد منتجات في هذا القسم.</div>';
 $("#products").onclick=function(e){const detail=e.target.closest("[data-open-product]");if(detail){e.preventDefault();openProductPage(detail.dataset.openProduct);return}const b=e.target.closest("[data-product]");if(!b)return;e.preventDefault();e.stopPropagation();openProduct(b.dataset.product)};$("#products").onkeydown=function(e){const detail=e.target.closest("[data-open-product]");if(detail&&(e.key==="Enter"||e.key===" ")){e.preventDefault();openProductPage(detail.dataset.openProduct)}};
}
function productGalleryImages(p){
 const extras=Array.isArray(p.image_urls)?p.image_urls:[];
 return [...new Set([p.image_url,...extras].filter(Boolean))];
}
function openProductPage(id){
 const p=state.products.find(function(x){return String(x.id)===String(id)});if(!p)return;
 const images=productGalleryImages(p),shownImages=images.length?images:[imgUrl(p)];
 const discounted=p.discount_price!==null&&p.discount_price!==undefined&&Number(p.discount_price)<Number(p.price);
 const price=discounted?Number(p.discount_price):Number(p.price);
 const gallery=shownImages.map(function(url,index){return '<button type="button" class="detail-thumb '+(index===0?'active':'')+'" data-gallery-index="'+index+'" aria-label="الصورة '+(index+1)+'"><img src="'+esc(url)+'" alt="'+esc(p.name)+' - '+(index+1)+'"></button>'}).join("");
 const page=$("#productPage"),menu=$("#menuSection");
 page.innerHTML='<div class="product-detail-wrap"><button type="button" class="detail-back" id="backToMenu">← الرجوع للقائمة</button><div class="product-detail-layout"><div class="detail-gallery"><div class="detail-main-image" id="detailMainImage" role="button" tabindex="0" aria-label="تكبير صورة المنتج" style="background-image:url(\''+esc(shownImages[0])+'\')"><span class="detail-zoom-hint">اضغط لتكبير الصورة</span></div>'+(shownImages.length>1?'<div class="detail-thumbnails">'+gallery+'</div>':'')+'</div><div class="detail-info"><span class="eyebrow">TIBA PRODUCT DETAILS</span><h1>'+esc(p.name)+'</h1><div class="detail-price">'+(discounted?'<del>'+money(p.price)+'</del> ':'')+'<strong>'+money(price)+'</strong>'+(p.price_unit==="kg"?' <small>/ كجم</small>':'')+'</div><div class="detail-description-title">وصف المنتج</div><p class="detail-description">'+esc(p.description||"اختيار فاخر من TIBA، تم اختياره بعناية ليقدم لك مذاقًا مميزًا.")+'</p><div class="detail-highlights"><span>✦ جودة مختارة بعناية</span><span>✦ تحضير طازج</span></div><button type="button" class="primary-btn detail-add" id="detailAddToCart">اختيار الكمية والإضافات · إضافة للسلة</button><small class="detail-note">يمكنك تحديد الكمية والإضافات والملاحظات قبل الإضافة.</small></div></div></div>';
 menu.classList.add("hidden");page.classList.remove("hidden");window.scrollTo({top:0,behavior:"smooth"});
 history.pushState({tibaProduct:String(id)},"","#product-"+encodeURIComponent(id));
 $("#backToMenu").onclick=()=>{if(location.hash.startsWith("#product-"))history.back();else showMenuPage()};
 let current=0;
 function selectImage(index){current=(index+shownImages.length)%shownImages.length;const main=$("#detailMainImage");main.style.backgroundImage="url('"+shownImages[current].replace(/'/g,"%27")+"')";page.querySelectorAll("[data-gallery-index]").forEach(function(b){b.classList.toggle("active",Number(b.dataset.galleryIndex)===current)})}
 page.querySelectorAll("[data-gallery-index]").forEach(function(b){b.onclick=()=>selectImage(Number(b.dataset.galleryIndex))});
 const zoom=()=>{const overlay=document.createElement("div");overlay.className="detail-lightbox";overlay.innerHTML='<button type="button" aria-label="إغلاق">×</button><img src="'+esc(shownImages[current])+'" alt="'+esc(p.name)+'">';overlay.onclick=()=>overlay.remove();document.body.appendChild(overlay)};
 $("#detailMainImage").onclick=zoom;$("#detailMainImage").onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();zoom()}};
 $("#detailAddToCart").onclick=()=>openProduct(id);
}
function showMenuPage(){
 $("#productPage").classList.add("hidden");$("#menuSection").classList.remove("hidden");window.scrollTo({top:0,behavior:"smooth"});
}
window.addEventListener("popstate",function(){if(!location.hash.startsWith("#product-"))showMenuPage()});
function openProduct(id){
 const p=state.products.find(function(x){return x.id===id}); if(!p)return;
 const groupIds=state.links.filter(function(x){return x.product_id===id}).map(function(x){return x.group_id});
 const groups=state.groups.filter(function(g){return groupIds.includes(g.id)}), hasModifiers=groups.length>0;
 const basePrice=p.discount_price!==null&&p.discount_price!==undefined&&Number(p.discount_price)<Number(p.price)?Number(p.discount_price):Number(p.price);
 const groupsHtml=groups.map(function(g){const opts=state.modifiers.filter(function(m){return m.group_id===g.id && m.active!==false}).map(function(m){return '<button type="button" class="mod-option" data-group="'+g.id+'" data-mod="'+m.id+'" data-min="'+Number(g.min_select||0)+'">'+esc(m.name)+' · '+money(basePrice+Number(m.price_delta||0))+(p.price_unit==="kg"?" / كجم":"")+"</button>"}).join("");return '<div class="mod-group"><div class="mod-head"><b>'+esc(g.name)+'</b><small>'+(Number(g.min_select||0)>0?"إجباري":"اختياري")+(g.max_select===1?" · اختيار واحد":" · اختيارات")+'</small></div><div class="mod-options">'+opts+"</div></div>"}).join("");
 const qtyHtml='<div class="product-qty"><span>'+(p.price_unit==="kg"?"الوزن بالكيلو":"الكمية")+'</span><div class="qty"><button type="button" id="productQtyMinus">−</button><b id="productQty">'+(p.price_unit==="kg"?"0.1":"1")+'</b><button type="button" id="productQtyPlus">+</button></div></div>';
 const noteHtml=p.notes_enabled?'<label class="product-note"><span>ملاحظات على المنتج (اختياري)</span><textarea id="productNote" maxlength="500" placeholder="مثلاً: بدون سكر، سخن، ..."></textarea></label>':"";
 $("#productModalBody").innerHTML='<div class="modal-product-img" style="background-image:url(\''+imgUrl(p).replace(/\\x27/g,"%27")+'\')"></div><span class="eyebrow">TIBA SELECTION</span><h2>'+esc(p.name)+'</h2><p>'+esc(p.description||"اختيار فاخر من TIBA.")+'</p>'+groupsHtml+qtyHtml+noteHtml+'<button class="primary-btn" id="addConfigured">إضافة للسلة · '+money(basePrice)+"</button>";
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
    <div class="cart-item-actions"><div class="qty">${i.mods.length?"<b>1</b>":"<button type=\"button\" data-minus=\""+i.key+"\" aria-label=\"تقليل الكمية\">−</button><b>"+i.qty+"</b><button type=\"button\" data-plus=\""+i.key+"\" aria-label=\"زيادة الكمية\">+</button>"}</div><button type="button" class="cart-item-remove" data-remove="${i.key}">حذف المنتج</button></div>
   </div>`;
 }).join(""):'<div class="empty">السلة فارغة.<br>اختار حلوى تحبها من المنيو 🍰</div>';
 updateSendOrderButton();
 document.querySelectorAll("[data-minus]").forEach(function(b){b.onclick=function(){changeQty(b.dataset.minus,-1)}});
 document.querySelectorAll("[data-plus]").forEach(function(b){b.onclick=function(){changeQty(b.dataset.plus,1)}});
 document.querySelectorAll("[data-remove]").forEach(function(b){b.onclick=function(){state.cart=state.cart.filter(function(x){return x.key!==b.dataset.remove});updateCart()}});
}
function changeQty(key,d){const i=state.cart.find(function(x){return x.key===key});if(!i)return;const step=i.product.price_unit==="kg"?0.1:1;i.qty=Math.round((i.qty+d*step)*10)/10;if(i.qty<step)i.qty=step;updateCart()}
function openCart(){$("#cartDrawer").classList.add("open");$("#drawerBackdrop").classList.add("show")}
function closeCart(){$("#cartDrawer").classList.remove("open");$("#drawerBackdrop").classList.remove("show")}
function statusLabel(s){return({new:"تم استلام الطلب",confirmed:"تم تأكيد الطلب",preparing:"جاري التحضير",ready:"الطلب جاهز للاستلام",on_the_way:"طلبك في الطريق إليك 🚚",served:"تم التقديم",completed:"تم استلام الطلب",cancelled:"تم إلغاء الطلب"})[s]||s}
function trackingTimeline(status){
 const steps=[["new","تم استلام الطلب","✓"],["confirmed","تم التأكيد","✓"],["preparing","قيد التحضير","♨"],["ready","جاهز للاستلام","★"],["on_the_way","في الطريق","➜"],["completed","تم الاستلام","✓"]];
 if(status==="cancelled")return '<div class="tracking-cancelled">✕ تم إلغاء الطلب</div>';
 const rank={new:0,confirmed:1,preparing:2,ready:3,on_the_way:4,served:3,completed:5};
 const current=rank[status]??0;
 return '<div class="tracking-timeline" aria-label="مراحل الطلب">'+steps.map((step,i)=>'<div class="tracking-step '+(i<current?'done':i===current?'current':'')+'"><span class="tracking-dot">'+(i<=current?step[2]:String(i+1))+'</span><small>'+step[1]+'</small></div>').join("")+'</div>';
}
function initializePickupFields(){
 const mode=$("#pickupMode"),wrap=$("#pickupSchedule"),date=$("#pickupDate"),time=$("#pickupTime");
 if(!mode||!date||!time)return;
 const now=new Date(),pad=n=>String(n).padStart(2,"0");
 const today=now.getFullYear()+"-"+pad(now.getMonth()+1)+"-"+pad(now.getDate());
 const next=new Date(now.getTime()+30*60000);next.setMinutes(Math.ceil(next.getMinutes()/15)*15,0,0);
 const nextDate=next.getFullYear()+"-"+pad(next.getMonth()+1)+"-"+pad(next.getDate());
 date.min=today;date.value=nextDate;
 time.value=pad(next.getHours())+":"+pad(next.getMinutes());
 time.min=nextDate===today?pad(now.getHours())+":"+pad(now.getMinutes()):"00:00";
 date.onchange=()=>{time.min=date.value===today?pad(new Date().getHours())+":"+pad(new Date().getMinutes()):"00:00"};
 mode.onchange=()=>{const scheduled=mode.value==="scheduled";wrap.classList.toggle("hidden",!scheduled);date.required=scheduled;time.required=scheduled;updateSendOrderButton()};
 [mode,date,time,$("#customerName"),$("#customerPhone")].filter(Boolean).forEach(el=>{el.addEventListener("input",updateSendOrderButton);el.addEventListener("change",updateSendOrderButton)});
 mode.onchange();
}
function updateSendOrderButton(){
 const btn=$("#sendOrder");if(!btn)return;
 const name=($("#customerName")?.value||"").trim();
 const phone=normalizeEgyptianPhone($("#customerPhone")?.value||"");
 let pickupValid=true;
 if($("#pickupMode")?.value==="scheduled"){try{selectedPickupAt()}catch(e){pickupValid=false}}
 const valid=state.cart.length>0&&name.length>0&&!!phone&&pickupValid;
 if(!btn.dataset.sending){btn.disabled=!valid;btn.classList.toggle("order-ready",valid)}
}
function selectedPickupAt(){
 if($("#pickupMode")?.value!=="scheduled")return null;
 const date=$("#pickupDate").value,time=$("#pickupTime").value;
 if(!date||!time)throw new Error("اختار تاريخ ووقت الاستلام.");
 const value=new Date(date+"T"+time);
 if(!Number.isFinite(value.getTime())||value.getTime()<Date.now()+15*60000)throw new Error("موعد الاستلام يجب أن يكون بعد 15 دقيقة على الأقل.");
 if(value.getTime()>Date.now()+30*24*60*60000)throw new Error("يمكن تحديد موعد الاستلام خلال 30 يومًا فقط.");
 return value.toISOString();
}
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
 const pickupMeta=order?.pickup_at?'<span>📦 موعد الاستلام <b>'+new Date(order.pickup_at).toLocaleString("ar-EG",{dateStyle:"medium",timeStyle:"short"})+'</b></span>':"";
 const orderDate=order?.created_at?new Date(order.created_at).toLocaleDateString("ar-EG"):"—";
 const orderTime=order?.created_at?new Date(order.created_at).toLocaleTimeString("ar-EG",{hour:"2-digit",minute:"2-digit"}):"—";
 box.innerHTML='<div class="customer-invoice-title">🧾 تفاصيل الفاتورة</div><div class="customer-invoice-meta"><span>رقم الطلب <b>#'+orderNumber+'</b></span><span>📅 '+orderDate+'</span><span>🕐 '+orderTime+'</span>'+pickupMeta+'</div>'+rows+'<div class="customer-invoice-totals"><div><span>المجموع الفرعي</span><b>'+money(subtotal)+'</b></div><div><span>الضريبة ('+taxPercent+'%)</span><b>'+money(tax)+'</b></div><div><span>الخدمة ('+servicePercent+'%)</span><b>'+money(service)+'</b></div><div class="customer-invoice-total"><span>الإجمالي</span><strong>'+money(total)+'</strong></div></div>';
}
async function refreshCustomerOrder(){if(!state.trackingToken)return;const r=await db.functions.invoke("customer-gateway",{body:{action:"get_order",token:state.trackingToken}});if(r.error||!r.data?.order)return;const o=r.data.order;const statusKey=String(o.id||state.trackingToken);const previousStatus=state.knownStatuses[statusKey];if(previousStatus!==undefined&&previousStatus!=="ready"&&o.status==="ready")notifyCustomerReady(o);if(previousStatus!==undefined&&previousStatus!=="on_the_way"&&o.status==="on_the_way")notifyCustomerOnWay(o);state.knownStatuses[statusKey]=o.status;$("#successNumber").textContent="#"+(o.order_number||"----");$("#customerStatus").textContent=statusLabel(o.status);$("#customerStaff").textContent=(o.assigned_staff_name||"لم يبدأ التجهيز بعد")+(o.assigned_at?" · "+new Date(o.assigned_at).toLocaleString("ar-EG",{dateStyle:"short",timeStyle:"short"}):"");$("#customerCreated").textContent=new Date(o.created_at).toLocaleString("ar-EG",{dateStyle:"short",timeStyle:"short"});$("#customerPickup").textContent=o.pickup_at?new Date(o.pickup_at).toLocaleString("ar-EG",{dateStyle:"medium",timeStyle:"short"}):"في أقرب وقت";$("#customerTrackingTimeline").innerHTML=trackingTimeline(o.status);$("#customerEta").dataset.countdown=o.estimated_ready_at||"";$("#customerEta").dataset.countdownStatus=o.status||"";updateCountdownDisplays();if(o.status==="completed"||o.status==="cancelled"){clearInterval(state.trackingTimer);state.trackingTimer=null}}
function normalizeEgyptianPhone(value){
 const arabicDigits={"٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9","۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9"};
 let phone=String(value||"").replace(/[٠-٩۰-۹]/g,ch=>arabicDigits[ch]).replace(/\s|[().-]/g,"");
 if(phone.startsWith("+20"))phone="0"+phone.slice(3);
 else if(phone.startsWith("0020"))phone="0"+phone.slice(4);
 else if(phone.startsWith("20"))phone="0"+phone.slice(2);
 return /^01[0125][0-9]{8}$/.test(phone)?phone:null;
}
async function sendOrder(){
 if(!state.cart.length)return toast("السلة فارغة");
 if("Notification" in window&&Notification.permission==="default"){requestCustomerNotifications().then(p=>{if(p==="granted")toast("تم تفعيل إشعارات جاهزية الطلب")})}
 const customerName=$("#customerName").value.trim();
 if(!customerName)return toast("اسم الزبون مطلوب قبل تأكيد الطلب");
 const rawPhone=$("#customerPhone").value.trim();
 const customerPhone=normalizeEgyptianPhone(rawPhone);
 if(!rawPhone)return toast("رقم التليفون المصري مطلوب");
 if(!customerPhone)return toast("اكتب رقم موبايل مصري صحيح: 01xxxxxxxxx");
 const btn=$("#sendOrder");btn.dataset.sending="1";btn.disabled=true;btn.classList.remove("order-ready");btn.textContent="جاري إرسال الطلب…";

 let pickupAt;try{pickupAt=selectedPickupAt()}catch(error){btn.disabled=false;delete btn.dataset.sending;btn.textContent="إرسال الطلب →";updateSendOrderButton();return toast(error.message)}
 const payload={
  action:"create_order",
  pickup_at:pickupAt,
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
 updateCart();btn.disabled=false;delete btn.dataset.sending;btn.textContent="إرسال الطلب →";updateSendOrderButton();
 await refreshCustomerOrder();
 if(state.trackingTimer)clearInterval(state.trackingTimer);
 state.trackingTimer=setInterval(refreshCustomerOrder,4000);
}
$("#cartBtn").onclick=openCart;$("#closeCart").onclick=closeCart;$("#drawerBackdrop").onclick=closeCart;$("#sendOrder").onclick=sendOrder;function dismissOrderReceipt(){closeModal("successModal");state.trackingToken=null;if(state.trackingTimer)clearInterval(state.trackingTimer);state.trackingTimer=null;}$("#newOrder").onclick=dismissOrderReceipt;const doneOrderButton=$("#doneOrder");if(doneOrderButton)doneOrderButton.onclick=dismissOrderReceipt;$("#ordersBtn").onclick=openMyOrders;$("#closeMyOrders").onclick=function(){closeModal("myOrdersModal");if(state.trackingTimer)clearInterval(state.trackingTimer);state.trackingTimer=null;};$("#closeProduct").onclick=function(){closeModal("productModal")};init().then(startCustomerOrderMonitor).catch(function(error){console.error('TIBA initialization failed:',error);toast('تعذر تشغيل الصفحة بالكامل؛ حاول تحديث الصفحة.');});