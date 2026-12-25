"use strict";
const menus={
 SALES:['pos','orders','customers'],MANAGER:['dashboard','inventory','reports'],WAREHOUSE:['stock','movements'],ADMIN:['accounts','audit','notices']
};
const navLabels={pos:'Bán tại quầy',orders:'Đơn hàng',customers:'Khách hàng',dashboard:'Tổng quan',inventory:'Sản phẩm',reports:'Báo cáo',stock:'Quản lý kho',movements:'Phiếu kho',accounts:'Tài khoản',audit:'Nhật ký',notices:'Thông báo'};
const navIcons={pos:'store',orders:'receipt-text',customers:'contact',dashboard:'layout-dashboard',inventory:'tent',reports:'chart-column',stock:'warehouse',movements:'clipboard-list',accounts:'users',audit:'history',notices:'mail'};
const moveNames={INIT:'Khởi tạo',IN:'Nhập hàng',OUT:'Xuất hàng',COUNT:'Kiểm kê khả dụng',PHYSICAL:'Kiểm kê thực tế',HOLD:'Đơn trực tuyến',POS:'Bán tại quầy',RETURN:'Hoàn kho'};
const accountStatus=p=>p.enabled?'<span class="status">Hoạt động</span>':'<span class="status out">Đã khóa</span>';
let reserved={},currentPanel='',accounts=[],movements=[],logs=[],notices=[],customerId='';
const summaryCard=(label,n,ic)=>`<div class="panel metric">${icon(ic,21)}<small>${label}</small><strong>${n}</strong></div>`;
const table=(head,rows)=>rows.length?`<div class="scroll"><table><thead><tr>${head.map(x=>'<th>'+h(x)+'</th>').join('')}</tr></thead><tbody>${rows.map(cols=>'<tr>'+cols.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`:empty('Chưa có dữ liệu');
const findBox=(k='Tìm theo tên hoặc mã')=>`<div class="search">${icon('search')}<input id="tableSearch" type="search" placeholder="${k}" aria-label="Tìm kiếm"></div>`;
const toolbar=(extra='',hint)=>`<div class="row spread wrapline bar">${findBox(hint)}${extra}</div>`;
document.addEventListener('input',e=>{
 if(e.target.id==='tableSearch'){
   const q=normalize(e.target.value);
   document.querySelectorAll('.work tbody tr').forEach(row=>row.hidden=!normalize(row.textContent).includes(q));
 }
 if(e.target.id==='posSearch')drawPOS(e.target.value);
});
const low=()=>goods.filter(p=>p.active&&p.stock<=p.threshold);
const stockTable=(list,edit)=>table(['Sản phẩm','Thông số','Giá bán','Khả dụng','Trạng thái',''],list.map(p=>[
 `<div class="row">${pic(p)}<div><b>${h(p.name)}</b><small>${p.sku} · ${kinds[p.kind]}</small></div></div>`,
 spec(p)+'<small>'+kg(p.grams)+'</small>',money(p.price),p.stock+'<small>Ngưỡng '+p.threshold+'</small>'+(edit===false?' <small>Đang giữ '+(reserved[p.sku]||0)+'</small>':''),
 `<span class="status ${p.stock===0||!p.active?'out':p.stock<=p.threshold?'low':''}">${stockText(p)}</span>`,
 edit==='view'?'':edit?ib('Sửa sản phẩm','editProduct','pencil',p.sku):button('Lập phiếu','stock',p.sku,'btn tiny ghost')
]));
function deskLayout(name,html){
  const keys=menus[me.role];
  return `<div class="desk"><aside class="side panel"><div class="who"><b>${h(me.name)}</b><small>${roles[me.role]}</small></div>
   ${keys.map(k=>`<a href="#${k}" class="${name===k?'current':''}">${icon(navIcons[k])}${navLabels[k]}</a>`).join('')}
   ${button('Đăng xuất','logout','','exit','log-out')}</aside>
   <div class="work">${titleBar(navLabels[name],'',button('Làm mới','reload','','btn ghost small','refresh-cw'))}${html}</div></div>`
}
const team={};
async function openTeam(name){
 if(!me||!menus[me.role]?.includes(name))return empty('Bạn không có quyền truy cập.','lock');
 currentPanel=name;
 await products();
 if(name==='stock')reserved=await api('stock/held');
 if(['MANAGER','SALES'].includes(me.role))orders=await api('orders');
 if(me.role==='SALES')customers=await api('customers');
 return deskLayout(name,await team[name]());
}
pages.desk=()=>openTeam(menus[me.role]?.[0]);
for(const key of Object.keys(navLabels))if(key!=='orders')pages[key]=()=>openTeam(key);
const customerOrders=pages.orders;
pages.orders=()=>me?.role==='SALES'?openTeam('orders'):customerOrders();
team.orders=ordersView;
team.dashboard=()=>{
 const paid=orders.filter(s=>s.paid&&s.status!=='CANCELED');
 return `<section class="metrics">
 ${summaryCard('Doanh thu đã thu',money(paid.reduce((a,b)=>a+b.total,0)),'wallet')}
 ${summaryCard('Đơn chờ xử lý',orders.filter(o=>['WAIT','PAID'].includes(o.status)).length,'files')}
 ${summaryCard('Sắp hết / hết hàng',low().length,'package-minus')}</section>
 <div class="panel section"><div class="row spread"><h3>Đơn gần đây</h3><a class="textlink" href="#orders">Tất cả</a></div>${orderList(orders.slice(0,5))}</div>
 <div class="panel section"><h3>Cần nhập thêm</h3>${stockTable(low(),'view')}</div>`
};
actions.newCategory=()=>popup(`<h2>Thêm danh mục</h2><form data-form="newCategory">
 ${field('name','Tên danh mục','','text','required maxlength="36" placeholder="Ghế dã ngoại"')}
 <div class="pair">${field('attribute','Thông số riêng','','text','required maxlength="36" placeholder="Tải trọng"')}
 ${field('unit','Đơn vị','','text','required maxlength="36" placeholder="kg"')}</div>
 <small>Sản phẩm bổ sung được bán trực tiếp và trực tuyến, không thay thế bốn loại bắt buộc trong bộ gợi ý.</small>
 ${errBox}${submit('Lưu danh mục')}</form>`);
forms.newCategory=d=>saved('categories',d,'Đã thêm danh mục. Hãy chọn khi tạo sản phẩm.');
team.inventory=()=>`<div class="panel">${toolbar(button('Thêm danh mục','newCategory','','btn ghost small','folder-plus')+button('Thêm sản phẩm','editProduct','','btn small','plus'))}${stockTable(goods,true)}</div>`;
team.stock=()=>`<div class="metrics">
 ${summaryCard('Mặt hàng',goods.length,'boxes')}${summaryCard('Số lượng khả dụng',goods.reduce((n,p)=>n+p.stock,0),'package')}
 ${summaryCard('Cần nhập thêm',low().length,'triangle-alert')}</div><div class="panel section">
 ${toolbar(button('Chỉ hiện sắp hết','low','','btn ghost small','filter'))}<div id="stockRows">${stockTable(goods,false)}</div></div>`;
actions.low=(_,b)=>{const on=b.dataset.low!=='on';b.dataset.low=on?'on':'';b.textContent=on?'Hiện tất cả':'Chỉ hiện sắp hết';$('#stockRows').innerHTML=stockTable(on?low():goods,false);paint()};
team.movements=async()=>{
 movements=await api('stock');
 return '<section class="panel">'+toolbar()+table(['Phiếu','Sản phẩm','Nghiệp vụ','Trước → Sau','Người lập','Ghi chú'],movements.map(x=>[
 '#'+x.id+'<small>'+date(x.created)+'</small>',h(x.name)+'<small>'+x.sku+'</small>',moveNames[x.action],x.beforeQty+' → '+x.afterQty+(x.physical!=null?'<small>Đếm '+x.physical+' · Giữ '+x.held+'</small>':''),h(x.actor),h(x.note)]))+'</section>'
};
actions.stock=sku=>{
 const p=bySku(sku);
 popup(`<h2>Lập phiếu kho</h2><p>${h(p.name)} · ${p.sku} · Khả dụng ${p.stock}<br>Đang giữ ${reserved[sku]||0} · Tồn thực tế dự kiến ${p.stock+(reserved[sku]||0)}</p>
 <form data-form="stock"><input type="hidden" name="sku" value="${sku}">${select('action','Nghiệp vụ',{IN:'Nhập hàng',OUT:'Xuất hàng',PHYSICAL:'Kiểm kê thực tế',COUNT:'Kiểm kê khả dụng'})}
 ${field('quantity','Số lượng',1,'number','required min="1" max="100000"')}<small id="countHelp">Nhập số lượng hàng nhập hoặc xuất.</small>
 ${field('note','Ghi chú','','text','maxlength="255"')}${errBox}${submit('Lưu phiếu','check')}</form>`);
};
document.addEventListener('change',e=>{
 const f=e.target.form;
 if(f?.dataset.form!=='stock'||e.target.name!=='action')return;
 const k=e.target.value,sku=f.elements.sku.value,qty=f.elements.quantity;
 const count=k==='PHYSICAL'||k==='COUNT';
 qty.min=count?0:1;qty.max=count?1000000:100000;qty.value=count?'':1;
 $('#countHelp').textContent=k==='PHYSICAL'?'Nhập toàn bộ hàng đếm được, kể cả hàng đang giữ. Hệ thống tự trừ phần giữ.':
   k==='COUNT'?'Nhập số có thể bán, đã trừ phần giữ.':'Nhập số lượng hàng nhập hoặc xuất.';
});
async function saved(path,d,t){await api(path,d);modal.close();await render();toast(t)}
forms.stock=async d=>{
 await api('stock',{...d,quantity:+d.quantity});modal.close();await render();
 const p=bySku(d.sku);
 toast(p.active&&p.stock<=p.threshold?`Đã lưu phiếu · ${p.name} còn ${p.stock}, cần nhập thêm.`:'Đã cập nhật tồn kho');
};
function productExtra(k,p){
 if(k.startsWith('extra-'))return field('spec',specName[k]+' ('+units[k]+')',p.spec??'','number','required min="0.001" step="0.001"')+'<input type="hidden" name="image" value="-1">';
 const id=Object.keys(kinds).indexOf(k);
 return `${field('spec',specName[k]+' ('+units[k]+')',p.spec??'','number','required step="'+(k==='bottle'||k==='bag'?'0.01':'1')+'"')}
 <div class="pick">${[0,4,8,12].map(n=>`<label>${pic({image:n+id,name:'Mẫu '+(n/4+1)})}<input name="image" type="radio" value="${n+id}" ${(p.image??id)===n+id?'checked':''}></label>`).join('')}</div>`;
}
actions.editProduct=sku=>{
 const p=bySku(sku)||{kind:'tent',activities:acts,threshold:5,active:true};
 popup(`<h2>${sku?'Chỉnh sửa':'Thêm'} sản phẩm</h2><form data-form="product" data-sku="${sku}">
 <div class="pair">${field('sku','Mã sản phẩm',sku,'text',sku?'readonly':'required pattern="[A-Za-z0-9_\\-]{2,28}"')+field('name','Tên sản phẩm',p.name)}</div>
 <div class="pair">${select('kind','Danh mục',kinds,p.kind,sku?'disabled':'id="kind"')+field('price','Giá bán (₫)',p.price,'number','required min="1"')}</div>
 <div class="pair">${field('kg','Trọng lượng (kg)',p.grams?p.grams/1000:'','number','required min="0.001" step="0.001"')+field('threshold','Ngưỡng sắp hết',p.threshold,'number','required min="0"')}</div>
 <div class="pair">${field('stock','Tồn khả dụng',p.stock??0,'number',sku?'readonly':'required min="0"')+select('active','Trạng thái',{true:'Đang bán',false:'Ngừng bán'},p.active)}</div>
 <div id="extra">${productExtra(p.kind,p)}</div>
 <div class="row wrapline">${acts.map(a=>`<label class="check"><input type="checkbox" name="activities" value="${a}" ${p.activities.includes(a)?'checked':''}>${a}</label>`).join('')}</div>
 <label>Mô tả<textarea name="description" rows="2" maxlength="1500">${h(p.description)}</textarea></label>${errBox}${submit('Lưu sản phẩm')}</form>`,true);
};
document.addEventListener('change',e=>{if(e.target.id==='kind')$('#extra').innerHTML=productExtra(e.target.value,{})});
forms.product=(d,f)=>{
 const sku=f.dataset.sku;
 const p={...d,kind:sku?bySku(sku).kind:d.kind,grams:Math.round(+d.kg*1000),price:+d.price,stock:+d.stock,threshold:+d.threshold,spec:+d.spec,image:+d.image,active:d.active==='true',activities:new FormData(f).getAll('activities')};
 delete p.kg;return saved('products'+(sku?'/'+sku:''),p,'Đã lưu sản phẩm')
};
team.customers=()=>`<div class="panel">${toolbar(button('Thêm khách','customer','','btn small','user-plus'),'Tìm tên, số điện thoại')}
 ${table(['Khách hàng','Số điện thoại','Địa chỉ','Số đơn',''],customers.map(p=>[h(p.name)+'<small>'+h(p.email)+'</small>',h(p.phone),h(p.address),orders.filter(s=>s.customer===p.id).length,ib('Chi tiết','customer','contact',p.id)]))}</div>`;
actions.customer=id=>{
 const p=customers.find(c=>c.id===id);
 popup(`<h2>${p?'Chi tiết khách hàng':'Thêm khách hàng'}</h2><form data-form="customer"><input type="hidden" name="id" value="${id}">${profileFields(p)}${errBox}${submit('Lưu thông tin')}</form>
 ${p?'<h3 class="section">Lịch sử mua hàng</h3>'+orderList(orders.filter(s=>s.customer===id)):''}`,true);
};
forms.customer=d=>saved('customers',d,'Đã lưu khách hàng');
team.accounts=async()=>{
 accounts=await api('accounts');
 return `<div class="panel">${toolbar(button('Tạo tài khoản','account','','btn small','user-plus'),'Tìm tên hoặc email')}
 ${table(['Người dùng','Vai trò','Số điện thoại','Trạng thái',''],accounts.map(p=>[h(p.name)+'<small>'+h(p.email)+'</small>',roles[p.role],h(p.phone),accountStatus(p),p.id===me.id?'Bạn':ib('Chỉnh sửa','account','pencil',p.id)]))}</div>`
};
actions.account=id=>{
 const p=accounts.find(x=>x.id===id);
 popup(`<h2>${p?'Sửa':'Tạo'} tài khoản</h2><form data-form="account"><input type="hidden" name="id" value="${id}">${profileFields(p)}
 ${p?field('email','Email',p.email,'email','required maxlength="120" autocomplete="off"')+field('password','Đặt lại mật khẩu','','password','minlength="8" placeholder="Bỏ trống để giữ nguyên"'):credentials(true)}
 ${select('role','Vai trò',roles,p?.role)}${p?select('enabled','Trạng thái',{true:'Hoạt động',false:'Đã khóa'},p.enabled):''}${errBox}${submit('Lưu tài khoản')}</form>`)
};
forms.account=d=>saved('accounts',{...d,enabled:d.enabled!=='false'},'Đã lưu tài khoản');
team.audit=async()=>{
 logs=await api('audit');
 return '<section class="panel">'+toolbar(button('Sao lưu ngay','backup','','btn small','database-backup'),'Tìm nhật ký')+table(['Thời gian','Người thực hiện','Hoạt động'],logs.map(l=>[date(l.created),h(l.actor),h(l.action)]))+'</section>';
};
actions.backup=async()=>{const r=await api('backup',{});await render();toast('Đã lưu '+r.file)};
team.notices=async()=>{
 notices=await api('notices');
 return '<section class="panel">'+toolbar('','Tìm thông báo')+table(['Thời gian','Kênh','Nơi nhận','Nội dung','Trạng thái'],notices.map(n=>[date(n.created),n.channel,h(n.destination),h(n.body),{DEMO:'Mô phỏng',OFF:'Chưa cấu hình',WAIT:'Đang chờ',SENT:'Đã gửi',ERROR:'Lỗi gửi'}[n.state]]))+'</section>';
};
const posCards=(q='')=>goods.filter(p=>p.active&&normalize(p.name+' '+p.sku).includes(normalize(q))).map(p=>`<button class="positem" data-act="posAdd" data-id="${p.sku}" ${p.stock?'':'disabled'}>${pic(p)}<span>${h(p.name)}<small>${money(p.price)} · Còn ${p.stock}</small></span></button>`).join('')||empty('Không thấy thiết bị');
function drawPOS(q){$('#posCards').innerHTML=posCards(q)}
function updatePOS(){$('#posRows').innerHTML=cartRows()+summary();paint()}
actions.posAdd=sku=>{add({[sku]:1});updatePOS()};
team.pos=()=>cartWarning()+`<div class="posgrid"><section class="panel"><div class="row spread wrapline bar"><input id="posSearch" aria-label="Tìm sản phẩm" type="search" placeholder="Tìm tên hoặc mã sản phẩm"><a class="textlink" href="#suggest">${icon('sparkles')} Gợi ý bộ đồ</a></div>
 <div id="posCards">${posCards()}</div></section>
 <form data-form="checkout" class="panel"><h3>Đơn tại quầy</h3>
 ${select('customer','Khách hàng',{'':'Khách lẻ',...Object.fromEntries(customers.map(c=>[c.id,c.name+' · '+c.phone]))},customerId)}
 <div id="posRows">${cartRows()}${summary()}</div>${paymentFields()}<small>Với tiền mặt hoặc chuyển khoản, chỉ xác nhận khi đã nhận đủ tiền.</small>
 ${errBox}${submit('Xác nhận thanh toán','receipt-text')}</form></div>`;
