import assert from 'node:assert/strict';

const port=process.argv[2]||18087;
if(!/^18\d{3}$/.test(port))throw Error('Chỉ chạy trên cổng kiểm thử 18xxx.');
export const url='http://127.0.0.1:'+port;
export async function browser(login,password='MocCamp@12'){
  let cookie='',session;
  async function call(path,body,expected=200){
    const form=path==='/login';
    const headers={cookie};
    if(body){
      headers['X-CSRF-TOKEN']=session.csrf;
      headers['Content-Type']=form?'application/x-www-form-urlencoded':'application/json';
    }
    const r=await fetch(url+path,{method:body?'POST':'GET',body:body?(form?new URLSearchParams(body):JSON.stringify(body)):undefined,headers,signal:AbortSignal.timeout(15000)});
    if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];
    const txt=await r.text();
    assert.equal(r.status,expected,path+' '+r.status+' '+txt.slice(0,500));
    return txt?JSON.parse(txt):null;
  }
  session=await call('/api/session');
  assert.equal(session.demo,true);assert.equal(session.paymentMode,'demo');
  if(login){
    await call('/login',{username:login+'@moccamp.vn',password},204);
    session=await call('/api/session');assert.equal(session.user.email,login+'@moccamp.vn');
  }
  return call;
}
