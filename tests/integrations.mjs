import assert from 'node:assert/strict';
import {randomUUID,createHmac} from 'node:crypto';
import {createServer as tcp} from 'node:net';
import {createServer as http} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';

// All network peers in this test are loopback services. No merchant or real customer data.
const base='https://127.0.0.1:18104', id=randomUUID().slice(0,8);
const email=[],sms=[];
const mail=tcp(socket=>{
 socket.setEncoding('utf8');
 const line=s=>socket.write(s+'\r\n');
 line('220 localhost ready');
 let text='',data=false,pending='';
 socket.on('data',chunk=>{
  pending+=chunk;
  while(pending.includes('\r\n')){
   const pos=pending.indexOf('\r\n'),cmd=pending.slice(0,pos);pending=pending.slice(pos+2);
   if(data){
    if(cmd!=='.'){text+=cmd+'\n';continue}
    data=false;email.push(text);text='';line('250 queued');continue;
   }
   if(cmd.startsWith('EHLO'))line('250 localhost');
   else if(cmd==='DATA'){data=true;line('354 proceed')}
   else if(cmd==='QUIT'){socket.end('221 bye\r\n');break}
   else line('250 OK');
  }
 });
});
const phone=http(async(req,res)=>{
 let data='';for await(const chunk of req)data+=chunk;
 if(req.url!=='/sms'||req.headers.authorization!=='Bearer local'){res.writeHead(403);res.end();return}
 sms.push(JSON.parse(data));res.writeHead(200);res.end('OK');
});
async function client(login){
 let cookie='',info;
 async function api(path,body,status=200){
  const form=path==='/login',headers={cookie};
  if(body){
   headers['X-CSRF-TOKEN']=info.csrf;
   headers['Content-Type']=form?'application/x-www-form-urlencoded':'application/json';
  }
  const r=await fetch(base+path,{headers,method:body?'POST':'GET',body:body?(form?new URLSearchParams(body):JSON.stringify(body)):undefined});
  if(r.headers.has('set-cookie')){
   assert.match(r.headers.get('set-cookie'),/Secure/i);
   cookie=r.headers.get('set-cookie').split(';')[0];
  }
  const txt=await r.text();
  assert.equal(r.status,status,path+' '+txt.slice(0,200));
  return txt?JSON.parse(txt):null;
 }
 info=await api('/api/session');
 assert.equal(info.demo,false);assert.equal(info.paymentMode,'live');
 if(login){await api('/login',{username:login+'@moccamp.vn',password:'QA-Local1234'},204);info=await api('/api/session')}
 return api;
}
const sign=data=>createHmac('sha512','local-fake-secret').update(data).digest('hex');
try{
 await Promise.all([[mail,18105],[phone,18106]].map(([server,port])=>new Promise((resolve,reject)=>server.once('error',reject).listen(port,'127.0.0.1',resolve))));
 const admin=await client('admin');
 const profile={name:'Thử cục bộ',phone:'0901111222',address:'Quy Nhơn',password:'QA-Local1234'};
 await admin('/api/accounts',{...profile,email:'ql'+id+'@moccamp.vn',role:'MANAGER'});
 const manager=await client('ql'+id);
 const sku='LEU'+id.toUpperCase();
 await manager('/api/products',{sku,name:'Lều 4 người',kind:'tent',grams:3100,spec:4,activities:['Biển'],stock:5,threshold:2,image:0,price:1550000,active:true});
 const guest=await client();
 await guest('/api/register',{...profile,email:id+'@moccamp.vn'});
 const user=await client(id);
 async function checkout(){
  const r=await user('/api/orders',{name:profile.name,address:profile.address,phone:profile.phone,items:{[sku]:1},method:'VNPAY',total:1550000,requestKey:randomUUID()});
  const link=new URL(r.url);
  assert.equal(link.origin,base);assert.equal(link.searchParams.get('vnp_Amount'),'155000000');
  assert.equal(sign(link.search.slice(1).split('&vnp_SecureHash=')[0]),link.searchParams.get('vnp_SecureHash'));
  return r.sale;
 }
 async function callback(attempt,code,expect,amount='155000000'){
  const query=new URLSearchParams({vnp_Amount:amount,vnp_ResponseCode:code,vnp_TmnCode:'LOCALQA',vnp_TransactionNo:'1234'+attempt.ref.slice(-2),vnp_TransactionStatus:code,vnp_TxnRef:attempt.ref});
  query.sort();
  const reply=await guest('/payment/ipn?'+query+'&vnp_SecureHash='+sign(query.toString()));
  assert.equal(reply.RspCode,expect);
 }
 const first=await checkout(),path='/api/orders/'+first.code;
 await user(path,{action:'demoOK'},403);
 await callback(first.payments[0],'00','04','100');
 await callback(first.payments[0],'24','00');
 const retry=(await user(path,{action:'method',method:'VNPAY'})).sale;
 assert.equal(retry.payments[0].state,'FAIL');
 await callback(retry.payments[1],'00','00');await callback(retry.payments[1],'00','02');
 assert.equal((await user(path+'/invoice')).invoice.total,1550000);
 const other=await checkout(),otherPath='/api/orders/'+other.code;
 await user(otherPath,{action:'method',method:'BANK'});
 await callback(other.payments[0],'00','00');
 const late=(await user('/api/orders')).find(s=>s.code===other.code);
 assert.equal(late.status,'WAIT');assert.equal(late.payments[0].state,'REVIEW');assert.equal(late.invoice,null);
 await user(otherPath,{action:'cancel'});
 console.log('HTTPS, Secure cookie, VNPAY IPN: số tiền sai, lỗi, thử lại, trùng, đến muộn OK');
 for(let i=0;i<62;i++){
  const notices=(await admin('/api/notices')).filter(n=>n.subject.includes(first.code));
  if(notices.length===4&&notices.every(n=>n.state==='SENT'))break;
  if(i===61)throw Error(JSON.stringify(notices.map(n=>[n.channel,n.state])));
  await delay(1000);
 }
 assert.ok(email.filter(t=>t.includes(id+'@moccamp.vn')).length>=2);
 assert.equal(sms.filter(x=>x.to===profile.phone&&x.message.includes(first.code)).length,2);
 console.log('SMTP và webhook SMS đã nhận xác nhận đặt hàng và thanh toán qua localhost.');
}finally{mail.close();phone.close()}
