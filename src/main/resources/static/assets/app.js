"use strict";
const $=s=>document.querySelector(s), root=$('#main'),modal=$('#modal');
const h=s=>String(s??'').replace(/[&<>"']/g,t=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[t]));
const money=v=>Number(v).toLocaleString('vi-VN')+' ₫', kg=v=>(v/1000).toLocaleString('vi-VN')+' kg';
const date=t=>t?new Date(t).toLocaleString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
const icon=(name,size=19)=>`<i data-lucide="${name}" width="${size}" height="${size}" stroke-width="1.8" aria-hidden="true"></i>`;
const paint=()=>window.lucide?.createIcons();
const brand=`<a href="#home" class="brand"><img src="/assets/mark.svg" alt="">Mộc Camp</a>`;
const kinds={tent:'Lều trại',bag:'Túi ngủ',light:'Đèn pin',bottle:'Bình nước'};
const symbols={tent:'tent',bag:'bed-single',light:'flashlight',bottle:'milk'};
const acts=['Dã ngoại','Leo núi','Biển','Gia đình'];
const roles={CUSTOMER:'Khách hàng',SALES:'Nhân viên bán hàng',WAREHOUSE:'Nhân viên kho',MANAGER:'Quản lý',ADMIN:'Quản trị viên'};
const methods={CASH:'Tiền mặt',BANK:'Chuyển khoản',VNPAY:'VNPAY'};
const states={WAIT:'Chờ thanh toán',PAID:'Đã thanh toán',SHIPPING:'Đang giao',DONE:'Hoàn tất',CANCELED:'Đã hủy'};
let session={},me=null,goods=[],orders=[],customers=[],bag={},favorites=JSON.parse(localStorage.getItem('saved')||'[]');
let route='',afterLogin='',timer,seq=0;
const actions={},forms={},pages={};
const isStaff=()=>me&&me.role!=='CUSTOMER';
const cartKey=()=>me?.role==='SALES'?'pos-'+me.id:'cart-'+(me?.id||'guest');
const bySku=sku=>goods.find(p=>p.sku===sku);
const cartList=()=>Object.entries(bag).map(([sku,n])=>({...bySku(sku),sku,n})).filter(p=>p.name);
const total=()=>cartList().reduce((s,p)=>s+p.price*p.n,0);
const button=(label,act,id='',cls='btn',ic='')=>`<button type="button" class="${cls}" data-act="${act}" data-id="${h(id)}">${ic?icon(ic):''}${label}</button>`;
const ib=(label,act,ic,id='',cls='')=>`<button type="button" class="iconbtn ${cls}" data-act="${act}" data-id="${h(id)}" aria-label="${h(label)}" title="${h(label)}">${icon(ic,21)}</button>`;
const submit=(label,ic='',cls='')=>`<button class="btn ${cls}" type="submit">${ic?icon(ic):''}${label}</button>`;
const field=(name,label,value='',type='text',extra='required')=>`<label>${label}<input name="${name}" type="${type}" value="${h(value)}" ${extra}></label>`;
const options=(dict,v)=>Object.entries(dict).map(([k,t])=>`<option value="${h(k)}" ${String(v)===k?'selected':''}>${h(t)}</option>`).join('');
const select=(key,label,dict,v='',extra='')=>`<label>${label}<select name="${key}" ${extra}>${options(dict,v)}</select></label>`;
const activityOptions=Object.fromEntries(acts.map(a=>[a,a]));
const statusPill=s=>`<span class="status ${s}">${states[s]||h(s)}</span>`;
const empty=(msg,ic='package-open',link='')=>`<div class="empty">${icon(ic,36)}<h3>${msg}</h3>${link}</div>`;
const pic=(p,cls='')=>p.image===-1?`<div class="photo generic ${cls}" role="img" aria-label="${h(p.name)}">${icon('backpack',36)}</div>`:`<div class="photo ${cls}" role="img" aria-label="${h(p.name)}"><div style="--x:${[0,33.8,68,100][p.image%4]}%;--y:${[0,34,67.5,100][Math.floor(p.image/4)]}%"></div></div>`;
const titleBar=(title,hint='',extra='')=>`<div class="titlebar"><div><h1>${title}</h1>${hint?'<p>'+hint+'</p>':''}</div>${extra}</div>`;
const errBox='<p class="error" role="alert"></p>';
function toast(t){clearTimeout(timer);$('#toast').textContent=t;$('#toast').classList.add('show');timer=setTimeout(()=>$('#toast').classList.remove('show'),3500)}
function popup(body,wide=false){
  modal.className=wide?'wide':'';modal.innerHTML=ib('Đóng','close','x','','close')+body;
  if(!modal.open)modal.showModal();modal.scrollTop=0;paint();
}
modal.addEventListener('click',e=>{if(e.target===modal&&e.clientX<modal.getBoundingClientRect().left||e.target===modal&&e.clientX>modal.getBoundingClientRect().right)modal.close()});
actions.close=()=>modal.close();
function fail(e,f){
  const out=f?.querySelector('.error')||modal.querySelector('.error');
  if(out&&out.isConnected&&(f||modal.open)){out.textContent=e.message;out.scrollIntoView({block:'nearest'})}
  else toast(e.message);
}
async function api(url,data,form=false){
  const cfg={cache:'no-store',headers:{}};
  if(data!==undefined){
    cfg.method='POST';cfg.headers['X-CSRF-TOKEN']=session.csrf;
    cfg.body=form?new URLSearchParams(data):JSON.stringify(data);
    if(!form)cfg.headers['Content-Type']='application/json';
  }
  const res=await fetch(url.startsWith('/')?url:'/api/'+url,cfg);
  const text=await res.text();let r;
  try{r=text?JSON.parse(text):null}catch{r=null}
  if(!res.ok)throw new Error(r?.message||(res.status===401?'Email hoặc mật khẩu chưa đúng, tài khoản bị khóa hoặc phiên đã hết hạn.':res.status===403?'Phiên đã hết hạn hoặc bạn không có quyền. Hãy tải lại trang.':'Không thể xử lý yêu cầu. Vui lòng thử lại.'));
  return r;
}
async function sessionInfo(){
  session=await api('session');me=session.user;bag=JSON.parse(localStorage.getItem(cartKey())||'{}');
}
async function products(){
  const [items,groups]=await Promise.all([api('products'+(isStaff()&&me.role!=='ADMIN'?'?internal=true':'')),api('categories')]);
  goods=items;
  for(const group of groups){
    kinds[group.code]=group.name;symbols[group.code]='backpack';
    specName[group.code]=group.attribute;units[group.code]=group.unit;
  }
}
function saveCart(){
  localStorage.setItem(cartKey(),JSON.stringify(bag));header();
}
function header(){
  const home=route==='home',count=Object.values(bag).reduce((a,b)=>a+b,0);
  const link=(hash,label,ic='')=>`<a class="${route===hash?'active':''}" href="#${hash}">${ic?icon(ic,17):''}${label}</a>`;
  $('#header').innerHTML=`<div class="wrap nav">${brand}<nav id="nav">
    ${link('home','Trang chủ')}${link('products','Sản phẩm')}${link('suggest','Gợi ý bộ đồ','sparkles')}${link('orders','Đơn hàng')}
    ${isStaff()?link('desk','Quản lý','layout-dashboard'):''}${button('Yêu thích','favorites','','mobileSaved')}</nav>
    <div class="navright">
    ${ib('Sản phẩm yêu thích','favorites','heart','','favlink')}
    <a class="iconbtn cartlink" href="#${me?.role==='SALES'?'pos':'cart'}" aria-label="Giỏ hàng">${icon('shopping-bag',22)}<span>${count}</span></a><i class="vline"></i>
    ${me?button(h(me.name.split(' ').at(-1)),'profile','','btn small','circle-user-round'):button('Đăng nhập','login','','btn small','user-round')}
    ${ib('Trình đơn','menu','menu','','hamburger')}</div></div>`;
  $('#footer').innerHTML=`<div class="wrap foot">${brand}<span>Thiết bị cắm trại và dã ngoại</span><a href="#products">Sản phẩm</a><a href="#suggest">Gợi ý bộ đồ</a><a href="#orders">Đơn hàng</a></div>`;
  paint();
}
actions.menu=()=>$('#nav').classList.toggle('open');
function go(dest){if(location.hash==='#'+dest)render();else location.hash=dest}
async function render(){
  const run=++seq;modal.close();
  route=location.hash.slice(1)||'home';
  if(!Object.hasOwn(pages,route))route='home';
  header();window.scrollTo(0,0);
  root.className='wrap';
  try{
    if(!me&&['orders','checkout','desk','pos'].includes(route)){
      afterLogin=route;
      root.innerHTML=empty('Đăng nhập để tiếp tục','lock-keyhole',button('Đăng nhập','login'));
      actions.login();return;
    }
    const html=await pages[route]();
    if(run!==seq)return;
    root.innerHTML=html;if(route==='reports')reportControls();paint();
    document.title=(root.querySelector('h1')?.innerText.replace(/\s+/g,' ')||'Thiết bị cắm trại')+' · Mộc Camp';
  }catch(e){root.innerHTML=empty(h(e.message),'alert-circle',button('Thử lại','reload'));paint();console.error(e)}
}
actions.reload=render;
function profileFields(u={}){
  return field('name','Họ và tên',u.name,'text','required maxlength="255" autocomplete="name"')+field('phone','Số điện thoại',u.phone,'tel','required pattern="[0-9]{10}" maxlength="10" placeholder="10 chữ số"')+field('address','Địa chỉ',u.address,'text','maxlength="255"');
}
function credentials(create=false){
  return field('email','Email','','email','required autocomplete="email" placeholder="ban@example.com"')+field('password','Mật khẩu','','password',`required minlength="8" autocomplete="${create?'new':'current'}-password" placeholder="Tối thiểu 8 ký tự"`);
}
actions.login=()=>popup(`<div class="authlogo">${brand}</div><h2>Đăng nhập</h2>
  <form data-form="login">${credentials()}${errBox}${submit('Đăng nhập','log-in')}</form>
  <p class="center">Chưa có tài khoản? ${button('Đăng ký','register','','textlink')}</p>
  ${session.demo?`<details><summary>Tài khoản dùng thử</summary><div class="demo">${['khach','banhang','kho','quanly','admin'].map((id,i)=>button(Object.values(roles)[i],'demo',id,'btn ghost tiny')).join('')}</div><small>Chọn vai trò để điền thông tin đăng nhập.</small></details>`:''}`);
actions.demo=id=>{modal.querySelector('[name=email]').value=id+'@moccamp.vn';modal.querySelector('[name=password]').value='MocCamp@12'};
actions.register=()=>popup(`<h2>Tạo tài khoản</h2><form data-form="register">${profileFields()}${credentials(true)}${errBox}${submit('Đăng ký')}</form><p class="center">Đã có tài khoản? ${button('Đăng nhập','login','','textlink')}</p>`);
forms.login=async data=>{
  const guest=me?{}:bag;
  await api('/login',{username:data.email.trim().toLowerCase(),password:data.password},true);
  await sessionInfo();
  if(!me)throw new Error('Không thể mở phiên đăng nhập.');
  if(!isStaff()){
    for(let [sku,n] of Object.entries(guest))bag[sku]=(bag[sku]||0)+n;
    localStorage.removeItem('cart-guest');saveCart();
  }
  await products();modal.close();
  const next=isStaff()?'desk':afterLogin||'home';afterLogin='';go(next);
};
forms.register=async data=>{await api('register',data);await forms.login(data)};
actions.logout=async()=>{await api('/logout',{},true);await sessionInfo();await products();orders=[];customers=[];afterLogin='';go('home')};
actions.profile=()=>popup(`<h2>Tài khoản</h2><p>${h(me.email)} · ${roles[me.role]}</p><form data-form="profile">${profileFields(me)}${field('password','Mật khẩu mới','','password','minlength="8" autocomplete="new-password" placeholder="Để trống nếu không đổi"')}${errBox}${submit('Lưu thay đổi')}</form><div class="row spread section">${isStaff()?'<a class="textlink" href="#desk">Quản lý cửa hàng</a>':''}${button('Đăng xuất','logout','','btn ghost','log-out')}</div>`);
forms.profile=async data=>{me=await api('profile',data);modal.close();header();toast('Đã lưu thông tin')};
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-act]');
  if(!b){
    if(e.target.closest('a')){modal.close();$('#nav')?.classList.remove('open')}
    return;
  }
  const fn=actions[b.dataset.act];if(!fn||b.disabled)return;
  b.disabled=true;
  try{await fn(b.dataset.id,b)}catch(err){fail(err)}finally{b.disabled=false}
});
document.addEventListener('submit',async e=>{
  const f=e.target;if(!f.dataset.form)return;e.preventDefault();
  if(f.dataset.pending)return;
  f.dataset.pending='1';const b=e.submitter;if(b)b.disabled=true;
  try{await forms[f.dataset.form](Object.fromEntries(new FormData(f)),f)}
  catch(err){fail(err,f)}finally{delete f.dataset.pending;if(b)b.disabled=false}
});
window.addEventListener('hashchange',render);
window.addEventListener('DOMContentLoaded',async()=>{
  try{await sessionInfo();if(!['','#home','#products'].includes(location.hash))await products();await render()}
  catch(e){root.innerHTML=empty('Chưa kết nối được cửa hàng.','wifi-off',button('Tải lại','restart'));paint();console.error(e)}
});
actions.restart=()=>location.reload();
