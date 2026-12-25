import {spawn,execFileSync} from 'node:child_process';
import {mkdtempSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createServer} from 'node:net';
import {get} from 'node:https';
import {readFileSync} from 'node:fs';

// Run from moc-camp. Use an isolated test database and a certificate scoped to this test.
const jar=resolve('target/moc-camp.jar');
if(!existsSync(jar))throw Error('Cần đóng gói ứng dụng trước khi thử.');
const cwd=mkdtempSync(resolve('target/https-'));
const javaTool=name=>process.env.JAVA_HOME?join(process.env.JAVA_HOME,'bin',name):name;
for(const port of [18104,18105,18106]){
 const socket=createServer();
 await new Promise((resolve,reject)=>socket.once('error',reject).listen(port,'127.0.0.1',()=>socket.close(resolve)));
}
const cmd=(...args)=>execFileSync(javaTool('keytool'),args,{cwd,windowsHide:true});
const keyArgs=['-keystore','local-only.p12','-storepass','LocalTest123','-alias','localhost'];
cmd('-genkeypair',...keyArgs,'-keyalg','RSA','-validity','2','-dname','CN=localhost','-ext','SAN=dns:localhost,ip:127.0.0.1');
cmd('-exportcert',...keyArgs,'-rfc','-file','localhost.pem');
const pem=join(cwd,'localhost.pem'),base='https://127.0.0.1:18104';
const env={
 PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP,TMP:process.env.TMP,
 MOC_CAMP_HOME:'.',DEMO_MODE:'false',ADMIN_EMAIL:'admin@moccamp.vn',ADMIN_PASSWORD:'QA-Local1234',
 VNP_TMN_CODE:'LOCALQA',VNP_HASH_SECRET:'local-fake-secret',VNP_URL:base+'/test-payment',VNP_RETURN_URL:base+'/payment/return',
 SMTP_HOST:'127.0.0.1',SMTP_PORT:'18105',SMTP_USER:'local@example.invalid',
 SMS_WEBHOOK_TOKEN:'local',SMS_WEBHOOK_URL:'http://127.0.0.1:18106/sms',
 SERVER_SSL_KEY_STORE:'file:./local-only.p12',SERVER_SSL_KEY_STORE_TYPE:'PKCS12',
 SERVER_SSL_KEY_STORE_PASSWORD:'LocalTest123',SERVER_SERVLET_SESSION_COOKIE_SECURE:'true'
};
const app=spawn(javaTool('java'),['-Xmx512m','-Dspring.mail.properties.mail.smtp.auth=false',
 '-Dspring.mail.properties.mail.smtp.starttls.enable=false','-jar',jar,'--server.port=18104','--server.address=127.0.0.1'],
 {cwd,env,stdio:'inherit',windowsHide:true});
const online=()=>new Promise(done=>{
 get(base+'/api/session',{ca:readFileSync(pem),timeout:3000},res=>{res.resume();done(res.statusCode===200)})
   .on('timeout',function(){this.destroy()}).on('error',()=>done(false));
});
try{
 for(let i=0;!(await online());i++){
  if(app.exitCode!==null||i>100)throw Error('Máy chủ thử nghiệm không khởi động.');
  await delay(1000);
 }
 execFileSync(process.execPath,['tests/integrations.mjs'],{env:{...process.env,NODE_EXTRA_CA_CERTS:pem},stdio:'inherit',windowsHide:true});
}finally{if(app.exitCode===null)app.kill()}
