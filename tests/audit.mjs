import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {browser,url} from './client.mjs';

const publicApi=await browser(),manager=await browser('quanly'),sales=await browser('banhang');
const admin=await browser('admin'),warehouse=await browser('kho'),kh=await browser('khach');
const id=randomUUID().slice(0,8);
const userInput={email:id+'@moccamp.vn',name:'Khách thử',phone:'0922234567',address:'Quy Nhơn',password:'MocCamp@12'};
const people=await admin('/api/accounts');
assert.ok(people.every(p=>!p.authStamp&&!p.password&&!p.accountId));
for(const patch of [{email:'test@a..vn'},{email:'admin@moccamp.vn'},{phone:'1234'},{password:'123'},{name:' '}])
 await publicApi('/api/register',{...userInput,...patch},400);
const user=await publicApi('/api/register',userInput);
const old=await browser(id);
await admin('/api/accounts',{...user,enabled:false});
await publicApi('/login',{username:user.email,password:userInput.password},401);
await admin('/api/accounts',{...user,enabled:true});
assert.equal((await old('/api/session')).user,null);
await old('/api/orders',null,403);
await admin('/api/accounts',{...user,email:'ADMIN@moccamp.vn'},400);
const renamed=await admin('/api/accounts',{...user,email:id+'new@MOCCAMP.VN'});
assert.equal(renamed.id,user.id);
assert.equal(renamed.email,id+'new@moccamp.vn');
await publicApi('/login',{username:user.email,password:userInput.password},401);
const employee=await admin('/api/accounts',{...renamed,role:'WAREHOUSE'});
assert.equal(employee.department,'Kho');
const first=await browser(id+'new');
await first('/api/stock');
await admin('/api/accounts',{...renamed,role:'CUSTOMER'});
await first('/api/stock',null,403);
const second=await browser(id+'new'),customer=await browser(id+'new');
await customer('/api/profile',{...renamed,password:'TestPassword01'});
assert.equal((await second('/api/session')).user,null);
assert.equal((await customer('/api/session')).user.id,user.id);
await browser(id+'new','TestPassword01');
console.log('UC01, UC12: đăng ký, email, mật khẩu, phiên cũ, quyền OK');
const list=await publicApi('/api/products');
const product={...list[0],sku:'AU'+id.toUpperCase(),stock:5,threshold:2};
const sku=product.sku,price=product.price;
for(const patch of [{grams:0},{price:1.5},{spec:1.5},{activities:[null]},{activities:[]},{name:'a'.repeat(256)},{stock:-1},{stock:1.5},{kind:'unknown'}])
 await manager('/api/products',{...product,...patch},400);
await manager('/api/products',product);
await manager('/api/products',product,400);
await admin('/api/products/'+sku,product,403);
await sales('/api/products/'+sku,product,403);
const group={name:'Ghế '+id,attribute:'Tải trọng',unit:'kg'};
await warehouse('/api/categories',group,403);
const extra=await manager('/api/categories',group);
await manager('/api/categories',group,400);
const gear=await manager('/api/products',{...product,sku:'G'+sku,kind:extra.code,image:-1,spec:100});
assert.equal(gear.kind,extra.code);
assert.ok((await publicApi('/api/products')).some(p=>p.sku===gear.sku));
const count=async()=> (await publicApi('/api/products')).find(p=>p.sku===sku)?.stock;
const move=(quantity,action='COUNT',status=200)=>warehouse('/api/stock',{sku,action,quantity},status);
for(const bad of [-1,1.5,null,undefined])await move(bad,'COUNT',400);
await move(6,'OUT',400);
await move(2,'OUT');assert.equal(await count(),3);
await move(2,'IN');assert.equal(await count(),5);
const hold=async()=> (await warehouse('/api/stock/held'))[sku]||0;
const order=(method='VNPAY',qty=2)=>({method,items:{[sku]:qty},name:user.name,phone:user.phone,address:user.address,total:qty*price,requestKey:randomUUID()});
for(const patch of [{total:1},{address:''},{items:{[sku]:6}},{items:{[sku]:1.5}},{items:{[sku]:0}},{method:'BAD'}])
 await customer('/api/orders',{...order(),...patch},400);
assert.equal(await count(),5);
const sale=(await customer('/api/orders',order())).sale;
const path='/api/orders/'+sale.code;
assert.equal(await count(),3);assert.equal(await hold(),2);
await move(1,'PHYSICAL',400);await move(4,'PHYSICAL');
assert.equal(await count(),2);
const note=(await warehouse('/api/stock')).find(n=>n.sku===sku);
assert.deepEqual([note.physical,note.held,note.afterQty],[4,2,2]);
await customer(path+'/invoice',null,400);
let s=(await customer(path,{action:'method',method:'BANK'})).sale;
assert.equal(s.payments[0].amount,2*price);
assert.equal(s.payments[0].state,'CLOSED');
await customer(path,{action:'demoOK'},400);
await sales(path,{action:'collect'});
await sales(path,{action:'collect'},400);
const receipt=await customer(path+'/invoice');
assert.equal(receipt.invoice.total,price*2);
assert.equal(receipt.invoice.method,'BANK');
await kh(path+'/invoice',null,403);
await warehouse(path+'/invoice',null,403);
await manager('/api/products/'+sku,{...product,price:price+100,active:false});
assert.equal(await count(),undefined);
assert.deepEqual(await manager(path+'/invoice'),receipt);
await sales(path,{action:'ship'});
assert.equal(await hold(),0);
await customer(path,{action:'cancel'},400);
await sales(path,{action:'finish'});
assert.equal((await sales(path+'/invoice')).invoice.code,receipt.invoice.code);
console.log('UC02, UC04–07, UC09, UC10: kho, kiểm kê, trạng thái, giá và hóa đơn OK');
const crm=await sales('/api/customers',{name:'Khách tại quầy',phone:'0911223344'});
await sales('/api/customers',{...crm,name:'Tên mới'});
const pos=(await sales('/api/orders',{...order('CASH',1),items:{[gear.sku]:1},customer:crm.id})).sale;
assert.equal(pos.name,'Tên mới');
assert.ok((await sales('/api/orders')).some(s=>s.customer===crm.id&&s.code===pos.code));
const report='/api/reports?from=2020-01-01&to=2100-01-01';
const orders=(await manager('/api/orders')).filter(s=>s.paid&&s.status!=='CANCELED');
for(const group of [4,7,10]){
 const revenue=await manager(report+'&type=sales&group='+group);
 assert.equal(revenue.revenue,orders.reduce((sum,o)=>sum+o.total,0));
 assert.equal(revenue.count,orders.length);
}
assert.ok((await manager(report+'&type=top&group=10')).rows.some(row=>row[0]===sku&&row[2]===2));
assert.deepEqual((await manager('/api/reports?from=2000-01-01&to=2000-02-01&type=sales&group=10')).rows,[]);
await manager('/api/reports?from=2000-03-01&to=2000-02-01&type=sales&group=10',null,400);
await sales(report+'&type=sales&group=10',null,403);
assert.ok((await manager(report+'&type=stock&group=10')).rows.some(r=>r[0]===sku&&r[4]==='Ngừng bán'));
const movements=await manager(report+'&type=movements&group=10');
const change=movements.rows.find(r=>r[0]===sku);
assert.deepEqual(change.slice(2),[0,7,5,2]);
assert.deepEqual((await manager('/api/reports?from=2000-01-01&to=2000-02-01&type=movements&group=10')).rows,[]);
const notices=(await admin('/api/notices')).filter(n=>n.subject.endsWith(s.code));
for(const channel of ['EMAIL','SMS'])for(const subject of ['Đã tạo đơn','Đã thanh toán'])
 assert.ok(notices.some(n=>n.channel===channel&&n.subject.startsWith(subject)));
assert.ok((await admin('/api/audit')).some(l=>l.action.includes(renamed.email)));
console.log('UC08, UC11, FR13: khách hàng, báo cáo đối chiếu từng đơn, email, SMS OK');
for(const people of [0,21])await publicApi('/api/suggest?people='+people+'&activity='+encodeURIComponent('Biển'),null,400);
const current=await publicApi('/api/products');
let kits=0;
for(const activity of ['Dã ngoại','Leo núi','Biển','Gia đình'])for(let n=1;n<=20;n++){
 const results=await publicApi('/api/suggest?people='+n+'&activity='+encodeURIComponent(activity));
 assert.ok(results.length<=3);
 for(const kit of results){
  kits++;let capacity=0,grams=0,price=0;
  const sums={bag:0,light:0,bottle:0};
  for(const [sku,q] of Object.entries(kit.items)){
   const p=current.find(p=>p.sku===sku);
   assert.ok(p.active&&q>0&&q<=p.stock&&p.activities.includes(activity));
   if(p.kind==='tent')capacity+=q*p.spec;else sums[p.kind]+=q;
   grams+=q*p.grams;price+=q*p.price;
  }
  assert.deepEqual(sums,{bag:n,light:n,bottle:n});
  assert.ok(capacity>=n);
  assert.deepEqual([kit.price,kit.grams,kit.capacity],[price,grams,capacity]);
 }
}
assert.ok(kits>0);console.log('UC03: 80 tổ hợp, số bộ đã kiểm tra',kits);
