"use strict";
let filters={},kits=[],suggestData={people:4,activity:acts[0]},paymentCode;
const specName={tent:'Sức chứa',bag:'Nhiệt độ phù hợp',light:'Độ sáng',bottle:'Dung tích'};
const units={tent:'người',bag:'°C',light:'lm',bottle:'lít'};
const spec=p=>p.spec.toLocaleString('vi-VN')+' '+units[p.kind];
const normalize=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('đ','d');
const hero=()=>`<section class="hero">
  <div class="heroinner">
  <div class="eyebrow">${icon('trees',18)} CỬA HÀNG DÃ NGOẠI</div>
  <h1>Sẵn sàng cho<br>chuyến đi mới</h1>
  <p>Chọn thiết bị cắm trại phù hợp với hành trình của bạn.</p>
  <div class="row"><a href="#suggest" class="btn sun">${icon('sparkles')}Gợi ý bộ đồ</a>
  <a href="#products" class="heroMore">Xem sản phẩm ${icon('arrow-right',18)}</a></div></div>
</section>`;
function chips(){
  return `<div class="chips">${Object.entries({all:'Tất cả',...kinds}).map(([id,t])=>button(t,'category',id,'chip '+((filters.kind||'all')===id?'chosen':''),symbols[id]||'layout-grid')).join('')}</div>`;
}
const stockText=p=>!p.active?'Ngừng bán':!p.stock?'Hết hàng':p.stock<=p.threshold?'Sắp hết':'Còn hàng';
function cards(list){
  if(!list.length)return empty('Chưa tìm thấy thiết bị phù hợp','search-x',button('Xóa bộ lọc','clear'));
  return `<div class="cards">${list.map(p=>`<article class="card">
   <div class="visual">
    <button class="imageBtn" data-act="detail" data-id="${p.sku}">${pic(p)}</button>
    ${ib('Yêu thích','fav', 'heart',p.sku,'heart '+(favorites.includes(p.sku)?'liked':''))}
    ${p.stock<=p.threshold?`<span class="flag">${stockText(p)}</span>`:''}
   </div>
   <div class="cardInfo"><div class="kindLabel">${kinds[p.kind]}</div>
   <button class="prodTitle" data-act="detail" data-id="${p.sku}">${h(p.name)}</button>
   <div class="facts">${icon(({tent:'users',bag:'thermometer',light:'sun',bottle:'droplet'})[p.kind]||'ruler',15)}${spec(p)} <i></i> ${icon('weight',15)}${kg(p.grams)}</div>
   <div class="row spread"><strong class="price">${money(p.price)}</strong>${p.stock?ib('Thêm vào giỏ','add','plus',p.sku,'plus'):''}</div></div></article>`).join('')}</div>`;
}
function matched(){
  const f=filters;
  let list=goods.filter(p=>p.active&&(!f.kind||f.kind==='all'||p.kind===f.kind)&&
    (!f.saved||favorites.includes(p.sku))&&(!f.search||normalize([p.name,kinds[p.kind],p.sku].join(' ')).includes(normalize(f.search)))&&
    (!f.weight||p.grams<=f.weight*1000)&&(!f.capacity||(p.kind==='tent'&&p.spec>=+f.capacity))&&
    (!f.liters||(p.kind==='bottle'&&p.spec>=+f.liters))&&(!f.min||p.price>=+f.min)&&(!f.max||p.price<=+f.max)&&(!f.activity||p.activities.includes(f.activity))&&(!f.stock||p.stock>0));
  if(f.sort==='asc')list.sort((a,b)=>a.price-b.price);
  if(f.sort==='desc')list.sort((a,b)=>b.price-a.price);
  if(f.sort==='weight')list.sort((a,b)=>a.grams-b.grams);
  return list;
}
function catalog(){
  return `<section id="catalog">
  <div class="catalogHead"><h2>${filters.saved?'Sản phẩm yêu thích':'Thiết bị cắm trại'}</h2>
  <div class="row tools"><div class="search">${icon('search')}<input id="search" value="${h(filters.search)}" placeholder="Tìm kiếm sản phẩm..." type="search" aria-label="Tìm kiếm sản phẩm"></div>
  ${button('Bộ lọc','filter','','btn ghost','sliders-horizontal')}</div></div>
  <div class="catalogNav"><div id="chips">${chips()}</div><div class="sorting">${icon('arrow-up-down',16)}<select aria-label="Sắp xếp" id="sort">${options({default:'Mặc định',asc:'Giá tăng dần',desc:'Giá giảm dần',weight:'Nhẹ nhất'},filters.sort)}</select></div></div>
  <div id="result"></div></section>`;
}
function results(){
  const list=matched();
  const custom=['search','weight','capacity','liters','min','max','activity','stock','saved'].some(k=>filters[k]);
  $('#chips').innerHTML=chips();
  $('#result').innerHTML=(custom&&list.length?`<div class="row summary">${list.length} sản phẩm ${button('Xóa bộ lọc','clear','','textlink','x')}</div>`:'')+cards(list);
  paint();
}
function shopPage(home){let html=(home?hero():'')+catalog();return html.replace('<div id="result"></div>',`<div id="result">${cards(matched())}</div>`)}
pages.home=async()=>{await products();filters={};return shopPage(true)};
pages.products=async()=>{await products();return shopPage(false)};
actions.category=id=>{filters.kind=id;if(id!=='tent')delete filters.capacity;if(id!=='bottle')delete filters.liters;results()};
actions.clear=()=>{filters={};$('#search').value='';$('#sort').value='default';$('.catalogHead h2').textContent='Thiết bị cắm trại';results()};
actions.favorites=()=>{filters={saved:true};go('products')};
actions.fav=(sku,b)=>{
  if(favorites.includes(sku))favorites=favorites.filter(x=>x!==sku);else favorites.push(sku);
  localStorage.setItem('saved',JSON.stringify(favorites));
  b.classList.toggle('liked',favorites.includes(sku));if(filters.saved)results();
  toast(favorites.includes(sku)?'Đã lưu vào yêu thích':'Đã bỏ khỏi yêu thích');
};
document.addEventListener('input',e=>{if(e.target.id==='search'){filters.search=e.target.value;results()}});
document.addEventListener('change',e=>{if(e.target.id==='sort'){filters.sort=e.target.value;results()}});
actions.filter=()=>popup(`<h2>Bộ lọc sản phẩm</h2><form data-form="filter">
  ${select('activity','Hoạt động',{'':'Mọi hoạt động',...activityOptions},filters.activity)}
  <div class="pair">${field('min','Giá thấp nhất (₫)',filters.min,'number','min="0"')+field('max','Giá cao nhất (₫)',filters.max,'number','min="0"')}</div>
  ${field('weight','Trọng lượng tối đa (kg)',filters.weight,'number','step="0.001" min="0.001"')}
  ${field('capacity','Sức chứa lều tối thiểu (người)',filters.capacity,'number','min="1" max="100"')}
  ${field('liters','Dung tích bình tối thiểu (lít)',filters.liters,'number','min="0.001" step="0.001" max="100"')}
  <label class="check"><input type="checkbox" name="stock" ${filters.stock?'checked':''}> Chỉ hiện sản phẩm còn hàng</label>
  ${errBox}<div class="row spread">${button('Đặt lại','resetFilter','','btn ghost')}${submit('Áp dụng')}</div></form>`);
forms.filter=d=>{
  if(d.min&&d.max&&+d.min>+d.max)throw Error('Giá thấp nhất phải nhỏ hơn hoặc bằng giá cao nhất.');
  if(d.capacity&&d.liters)throw Error('Mỗi lần lọc, hãy chọn sức chứa lều hoặc dung tích bình.');
  filters={...filters,stock:null,...d};if(d.capacity)filters.kind='tent';if(d.liters)filters.kind='bottle';modal.close();results();
};
actions.resetFilter=()=>{modal.close();actions.clear()};
actions.detail=sku=>{
  const p=bySku(sku);
  popup(`<div class="detail">${pic(p)}<div><div class="kindLabel">${kinds[p.kind]} · ${p.sku}</div>
    <h2>${h(p.name)}</h2><strong class="price">${money(p.price)}</strong>
    <p>${h(p.description)}</p><dl><dt>${specName[p.kind]}</dt><dd>${spec(p)}</dd><dt>Trọng lượng</dt><dd>${kg(p.grams)}</dd><dt>Phù hợp</dt><dd>${p.activities.join(', ')}</dd><dt>Còn hàng</dt><dd>${p.stock}</dd></dl>
    ${p.stock?`<form data-form="add" class="row"><input type="hidden" name="sku" value="${sku}"><input name="qty" type="number" min="1" max="${p.stock}" value="1" aria-label="Số lượng" required>${submit('Thêm vào giỏ','shopping-bag')}</form>`:empty('Đã hết hàng')}</div></div>`,true)
};
function add(items){
  if(isStaff()&&me.role!=='SALES')throw Error('Dùng tài khoản khách hàng để mua sắm.');
  const next={...bag};
  for(const [sku,n] of Object.entries(items)){
    const p=bySku(sku);next[sku]=(next[sku]||0)+n;
    if(!p?.active||next[sku]>p.stock)throw Error((p?.name||sku)+' không đủ số lượng. Hãy kiểm tra giỏ hàng.');
  }
  bag=next;saveCart();modal.close();toast(me?.role==='SALES'?'Đã thêm vào đơn tại quầy':'Đã thêm vào giỏ hàng');
}
actions.add=sku=>add({[sku]:1});
forms.add=d=>add({[d.sku]:Number(d.qty)});
pages.suggest=()=>`<div class="planner"><div class="minihero"><div class="eyebrow">${icon('sparkles')} CHUẨN BỊ HÀNH TRANG</div><h1>Gợi ý bộ đồ</h1><p>Đủ lều cho cả nhóm. Mỗi người một túi ngủ, một đèn pin và một bình nước.</p></div>
  <form data-form="suggest" class="panel planform">
    ${field('people','Số người',suggestData.people,'number','min="1" max="20" required')}
    ${select('activity','Hoạt động',activityOptions,suggestData.activity)}
    ${field('budget','Ngân sách cả nhóm (₫)',suggestData.budget,'number','min="1" placeholder="Không giới hạn"')}
    ${submit('Tìm bộ phù hợp','sparkles')}${errBox}
  </form><div id="kits">${empty('Nhập thông tin chuyến đi để xem các bộ đồ phù hợp.','backpack')}</div></div>`;
forms.suggest=async d=>{
  await products();
  suggestData=d; kits=await api('suggest?'+new URLSearchParams({...d,budget:d.budget||0}));
  $('#kits').innerHTML=kits.length?`<div class="kits">${kits.map((k,i)=>`<div class="panel kit">
    <h3>${icon(['piggy-bank','feather','scale'][i])}${k.label}</h3><p>${k.capacity} chỗ · ${kg(k.grams)}</p>
    ${Object.entries(k.items).sort(([a],[b])=>Object.keys(kinds).indexOf(bySku(a).kind)-Object.keys(kinds).indexOf(bySku(b).kind)).map(([sku,n])=>{
      const p=bySku(sku);return `<div class="itemline">${pic(p)}<div>${h(p.name)}<small>${spec(p)} · ${money(p.price)}</small></div><b>×${n}</b></div>`
    }).join('')}<strong class="price">${money(k.price)}</strong>${button('Thêm cả bộ','kit',i,'btn','shopping-bag')}</div>`).join('')}</div>`:empty('Không đủ thiết bị phù hợp. Hãy đổi hoạt động hoặc tăng ngân sách.','tent');
  paint();
};
actions.kit=async i=>{
  await products();
  const k=kits[i],entries=Object.entries(k.items);
  if(entries.some(([sku,n])=>!bySku(sku)?.active||!bySku(sku).activities.includes(suggestData.activity)||bySku(sku).stock<n)
      ||entries.reduce((sum,[sku,n])=>sum+bySku(sku).price*n,0)!==k.price){
    await forms.suggest(suggestData);throw Error('Sản phẩm đã thay đổi. Hãy kiểm tra các bộ vừa cập nhật.');
  }
  add(k.items);go(me?.role==='SALES'?'pos':'cart')};
function cartRows(checkout=false){
 return cartList().map(p=>`<div class="itemline">${pic(p)}<div><b>${h(p.name)}</b><small>${money(p.price)} · ${spec(p)}</small></div>
  ${checkout?`<b>×${p.n}</b>`:`<div class="stepper">${ib('Giảm','minus','minus',p.sku)}<span>${p.n}</span>${ib('Tăng','more','plus',p.sku)}</div>`}
  <strong>${money(p.n*p.price)}</strong>${checkout?'':ib('Xóa','remove','trash-2',p.sku)}</div>`).join('');
}
function summary(){
  return `<div class="row spread sum"><b>Tổng tiền</b><strong class="price">${money(total())}</strong></div>`
}
function update(sku,n){
  if(n>bySku(sku).stock&&n>bag[sku])throw Error('Số lượng vượt quá tồn kho.');
  if(n<=0)delete bag[sku];else bag[sku]=n;
  saveCart();
  if($('#posRows')){updatePOS();return}
  if(!cartList().length)render();else{$('#rows').innerHTML=cartRows();$('#sum').innerHTML=summary();$('#cartQty').textContent=cartList().reduce((s,p)=>s+p.n,0)+' sản phẩm';paint()}
}
actions.minus=sku=>update(sku,bag[sku]-1);
actions.more=sku=>update(sku,bag[sku]+1);
actions.remove=sku=>update(sku,0);
function cartWarning(){
  const changes=[];
  for(const [sku,n] of Object.entries(bag)){
    const p=bySku(sku);
    if(!p?.active||p.stock===0||!Number.isSafeInteger(n)||n<1){
      changes.push('Đã bỏ '+h(p?.name||sku)+' vì không còn khả dụng.');delete bag[sku];
    }else if(n>p.stock){
      changes.push(h(p.name)+' chỉ còn '+p.stock+'. Đã điều chỉnh số lượng.');bag[sku]=p.stock;
    }
  }
  if(!changes.length)return '';
  saveCart();
  return `<p class="hint" role="alert">${changes.join(' ')} Vui lòng kiểm tra lại đơn hàng.</p>`;
}
pages.cart=async()=>{
  await products();
  return titleBar('Giỏ hàng','','<a href="#products" class="textlink">Tiếp tục mua sắm</a>')+
    cartWarning()+(cartList().length?`<div class="columns"><section id="rows" class="panel">${cartRows()}</section><aside class="panel"><h3>Thông tin đơn</h3>
    <p id="cartQty">${cartList().reduce((s,p)=>s+p.n,0)} sản phẩm</p><div id="sum">${summary()}</div><a href="#checkout" class="btn block">Đặt hàng ${icon('arrow-right')}</a></aside></div>`:
    empty('Giỏ hàng đang trống','shopping-bag','<a class="btn" href="#products">Xem sản phẩm</a>'))
};
const payMethods=()=>Object.fromEntries(Object.entries(methods).filter(([id])=>id!=='VNPAY'||session.paymentMode!=='off'));
function paymentFields(){
  return `<fieldset><legend>Phương thức thanh toán</legend>${Object.entries(payMethods()).map(([id,t],i)=>`<label class="payment"><input type="radio" name="method" value="${id}" ${i?'':'checked'}>${icon(['banknote','landmark','credit-card'][i])}${t}${id==='VNPAY'&&session.paymentMode==='demo'?'<small>Thử nghiệm</small>':''}</label>`).join('')}</fieldset>`
}
pages.checkout=async()=>{
  if(isStaff())return empty('Dùng tài khoản khách hàng để đặt trực tuyến.');
  await products();
  const warning=cartWarning();
  if(!cartList().length)return warning+empty('Giỏ hàng đang trống');
  if(warning)return warning+await pages.cart();
  return titleBar('Xác nhận đặt hàng','','<a class="textlink" href="#cart">Sửa giỏ hàng</a>')+
  `<form data-form="checkout" class="columns"><div class="panel form"><h3>Thông tin nhận hàng</h3>
  ${field('name','Họ tên người nhận',me.name)}${field('phone','Số điện thoại',me.phone,'tel','required pattern="[0-9]{10}"')+field('address','Địa chỉ nhận hàng',me.address)}
  ${paymentFields()}</div><aside class="panel"><h3>Đơn hàng</h3>${cartRows(true)}${summary()}${errBox}${submit('Xác nhận đặt hàng','check','block')}</aside></form>`
};
forms.checkout=async(d,f)=>{
  if(!cartList().length)throw Error('Chưa có sản phẩm trong đơn.');
  const key=f.dataset.key||crypto.randomUUID();f.dataset.key=key;
  let result;
  try{result=await api('orders',{...d,items:bag,total:total(),requestKey:key})}
  catch(e){
    if(!/Không đủ hàng|Giá đã thay đổi|đã ngừng bán/.test(e.message))throw e;
    toast(e.message);go(me.role==='SALES'?'pos':'cart');return;
  }
  bag={};saveCart();await products();await reply(result);
};
async function reply({sale:s,url}){
  orders=[s,...orders.filter(o=>o.code!==s.code)];
  if(url&&url!=='demo'){location.assign(url);return}
  if(route==='checkout'||route==='pos'||route==='desk'){history.replaceState(null,'','#orders');await render()}
  else if(route==='orders'||route==='desk')await render();
  if(url==='demo'){
    popup(`<h2>VNPAY · Thử nghiệm</h2><p>Đơn ${s.code}</p><strong class="price">${money(s.total)}</strong><p>Đây là mô phỏng trên máy, không có giao dịch tiền thật.</p>
    <div class="form">${button('Thanh toán thành công','demoOK',s.code)}${button('Giao dịch thất bại','demoFail',s.code,'btn ghost')}</div>`)
  }else actions.view(s.code);
}
function orderButtons(s){
  let staff=me.role==='SALES',out='';
  const add=(label,act,cls='btn ghost small')=>out+=button(label,act,s.code,cls);
  if(s.channel==='POS'&&!staff)return s.invoice?button('In hóa đơn','print',s.code,'btn ghost small'):'';
  if(staff&&!s.confirmed&&['WAIT','PAID'].includes(s.status))add('Xác nhận đơn','confirm');
  if(s.status==='WAIT'&&me.role!=='MANAGER'){
    if(staff&&s.method!=='VNPAY')add('Ghi nhận đã thu tiền','collect','btn small');
    if(s.method==='VNPAY')add('Thanh toán lại','retry','btn small');
    add('Đổi phương thức','method');
  }
  if(staff&&s.status==='PAID')add('Bắt đầu giao','ship','btn small');
  if(staff&&s.status==='SHIPPING')add('Hoàn tất giao hàng','finish','btn small');
  if(staff&&s.refund==='DUE')add('Xác nhận đã hoàn tiền','refund');
  if(['WAIT','PAID'].includes(s.status)&&me.role!=='MANAGER')add('Hủy đơn','cancel','btn danger small');
  if(s.invoice)add('In hóa đơn','print','btn ghost small');
  return out;
}
function orderList(list){
  if(!list.length)return empty('Chưa có đơn hàng','receipt-text');
  return `<div class="orderlist">${list.map(s=>`<button class="orderRow" data-act="view" data-id="${s.code}">
    ${pic(s.items[0])}<div><b>${s.code} · ${h(s.name)}</b><small>${date(s.created)} · ${s.channel==='POS'?'Tại quầy':'Trực tuyến'} · ${methods[s.method]}</small></div>
    ${statusPill(s.status)}<strong>${money(s.total)}</strong>${icon('chevron-right')}</button>`).join('')}</div>`
}
pages.orders=async()=>{
  if(!['CUSTOMER','SALES','MANAGER'].includes(me.role))return empty('Vai trò hiện tại không quản lý đơn hàng.');
  orders=await api('orders');
  return titleBar(isStaff()?'Đơn hàng':'Đơn hàng của tôi','',button('Cập nhật','reload','','btn ghost','refresh-cw'))+ordersView()
};
function ordersView(){
  return `<div class="panel"><div class="row ordertools"><input type="search" id="orderSearch" placeholder="Tìm mã đơn, tên, số điện thoại" aria-label="Tìm đơn"><select aria-label="Trạng thái" id="stateFilter">${options({'':'Tất cả trạng thái',...states})}</select></div><div id="orderRows">${orderList(orders)}</div></div>`
}
document.addEventListener('input',e=>{
 if(['stateFilter','orderSearch'].includes(e.target.id)){
  $('#orderRows').innerHTML=orderList(orders.filter(s=>normalize([s.name,s.code,s.phone].join(' ')).includes(normalize($('#orderSearch').value))&&(!$('#stateFilter').value||s.status===$('#stateFilter').value)));paint();
 }
});
actions.view=code=>{
 const s=orders.find(o=>o.code===code);
 popup(`<div class="receipt"><div class="kindLabel">Mộc Camp · ${s.channel==='POS'?'Tại quầy':'Trực tuyến'}</div>
  <h2>${s.invoice?'Hóa đơn '+s.invoice:'Đơn '+s.code}</h2>${statusPill(s.status)}
  <p>${date(s.created)} · ${methods[s.method]} ${s.confirmed?'· Đã xác nhận':''}</p>
  <p>${h(s.name)} · ${h(s.phone)}<br>${h(s.address)}</p>
  ${s.items.map(p=>`<div class="itemline">${pic(p)}<div>${h(p.name)}<small>${money(p.price)} × ${p.qty}</small></div><b>${money(p.price*p.qty)}</b></div>`).join('')}
  <div class="row spread sum">Tổng thanh toán <strong class="price">${money(s.total)}</strong></div>
  ${s.paid?`<p>Đã thu tiền lúc ${date(s.paid)}</p>`:''}
  ${s.shipped?`<p>Bắt đầu giao lúc ${date(s.shipped)}</p>`:''}
  ${s.completed?`<p>Hoàn tất lúc ${date(s.completed)}</p>`:''}
  ${s.canceled?`<p>Hủy lúc ${date(s.canceled)}</p>`:''}
  ${s.refund?`<p>${s.refund==='DUE'?'Đang chờ hoàn tiền':'Đã hoàn tiền '+(s.refunded?date(s.refunded):'')}</p>`:''}
  ${s.expires?`<p>Giữ hàng đến ${date(s.expires)}.</p>`:''}
  ${s.status==='WAIT'&&s.method==='BANK'?`<p class="hint">${h(session.bank)} Nội dung chuyển khoản <b>${s.code}</b></p>`:''}
  ${s.status==='WAIT'&&s.method==='CASH'?'<p>Vui lòng thanh toán tại quầy trước khi hết hạn giữ hàng.</p>':''}
  ${s.payments.map(t=>`<small>${methods[t.method]} · ${({FAIL:'Thất bại',OK:'Thành công',WAIT:'Đang chờ',CLOSED:'Đã đóng',REVIEW:'Cần đối soát'})[t.state]} · ${money(t.amount)} · ${date(t.time)} · ${h(t.transactionNo||t.ref)}</small>`).join('')}
  <div class="row wrapline noPrint section">${orderButtons(s)}</div>${errBox}</div>`,true)
};
actions.print=async code=>{
 const doc=await api('orders/'+code+'/invoice'),i=doc.invoice;
 const sheet=document.createElement('section');sheet.id='invoicePrint';
 sheet.innerHTML=`<h2>Mộc Camp · Hóa đơn bán hàng</h2>
 <h3>${h(i.code)}</h3><p>Đơn ${h(i.saleCode)} · ${date(i.created)} · ${doc.channel==='WEB'?'Trực tuyến':'Tại quầy'}</p>
 <p>${h(doc.name)} ${h(doc.phone)}<br>${h(doc.address)}</p>
 <table><thead><tr><th>Mã</th><th>Thiết bị</th><th>SL</th><th>Đơn giá</th><th>Thành tiền</th></tr></thead>
 <tbody>${doc.items.map(p=>`<tr><td>${h(p.sku)}</td><td>${h(p.name)}</td><td>${p.qty}</td><td>${money(p.price)}</td><td>${money(p.price*p.qty)}</td></tr>`).join('')}</tbody></table>
 <h3>Tổng cộng ${money(i.total)}</h3><p>Đã thu qua ${methods[i.method]}</p>
 ${doc.status==='CANCELED'?`<b>ĐƠN ĐÃ HỦY · ${doc.refund==='REFUNDED'?'Đã hoàn tiền':'Chờ hoàn tiền'}</b>`:''}`;
 document.body.append(sheet);
 try{await document.fonts.ready;window.print()}finally{sheet.remove()}
};
async function change(code,action,method){
 const result=await api('orders/'+code,{action,method});await products();await reply(result)
}
for(const a of ['demoOK','demoFail','confirm','ship','finish'])actions[a]=code=>change(code,a);
for(const [a,t] of Object.entries({cancel:'Hủy đơn và trả hàng về kho',collect:'Đã nhận đủ tiền',refund:'Đã hoàn tiền cho khách'})){
 actions[a]=code=>popup(`<h2>${t}?</h2><p>Đơn ${code} · ${money(orders.find(s=>s.code===code).total)}</p>${errBox}<div class="row spread">${button('Quay lại','view',code,'btn ghost')}${button('Xác nhận','ok'+a,code)}</div>`);
 actions['ok'+a]=code=>change(code,a);
}
actions.retry=code=>change(code,'method','VNPAY');
actions.method=code=>popup(`<h2>Đổi phương thức</h2><form data-form="method"><input type="hidden" name="code" value="${code}">${paymentFields()}${errBox}${submit('Xác nhận')}</form>`);
forms.method=d=>change(d.code,'method',d.method);
