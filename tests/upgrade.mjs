import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {browser,url} from './client.mjs';

const read=await browser('banhang'),orders=await read('/api/orders');
let paid=0;
for(const sale of orders){
 if(sale.invoice){
   const copy=await read('/api/orders/'+sale.code+'/invoice');
   assert.equal(copy.invoice.code,sale.invoice);assert.equal(copy.invoice.total,sale.total);
   assert.deepEqual(copy.items,sale.items);paid++;
 }
 assert.ok(sale.payments.every(p=>p.amount===sale.total&&
   (p.state!=='WAIT'||sale.method==='VNPAY'&&sale.status==='WAIT')));
}
assert.ok(paid>0);console.log('Đối chiếu dữ liệu sau khi khởi động lại',orders.length,'đơn',paid,'hóa đơn');
