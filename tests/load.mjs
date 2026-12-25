import assert from 'node:assert/strict';
const port=process.argv[2]||'18087';
assert.match(port,/^18\d{3}$/);
for(const path of ['products','suggest?people=20&activity='+encodeURIComponent('Dã ngoại')]){
 const url='http://127.0.0.1:'+port+'/api/'+path;
 const one=async()=>{
   const start=performance.now();
   const r=await fetch(url,{signal:AbortSignal.timeout(25000)});
   assert.equal(r.status,200);
   assert.ok((await r.json()).length);
   return Math.round(performance.now()-start);
 };
 await one();
 const times=(await Promise.all(Array.from({length:100},one))).sort((a,b)=>a-b);
 console.log(path, '100 requests (ms)', {median:times[49],p95:times[94],max:times[99]});
}
