"use strict";
let exported;
const reportTypes={sales:'Doanh thu',top:'Sản phẩm bán chạy',stock:'Tồn kho hiện tại',movements:'Biến động kho theo kỳ'};
const yyyyMmDd=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(d);
const today=yyyyMmDd(new Date());
let reportFilter={from:today.slice(0,7)+'-01',to:today,type:'sales',group:'10'};
team.reports=async()=>`<form class="panel reportsForm" data-form="report">
 ${select('type','Báo cáo',reportTypes,reportFilter.type)}
 ${field('from','Từ ngày',reportFilter.from,'date')}${field('to','Đến ngày',reportFilter.to,'date')}
 <div class="row wrapline">${select('group','Gộp doanh thu theo',{10:'Ngày',7:'Tháng',4:'Năm'},reportFilter.group)}
 ${submit('Xem báo cáo','chart-column')}${button('Excel','excel','','btn ghost','download')}${button('Tải PDF','pdf','','btn ghost','file-text')}</div>${errBox}</form>
 <div class="panel section report" id="report">${await report()}</div>`;
function reportControls(){
 const f=$('.reportsForm');
 if(!f)return;
 const type=f.elements.type.value;
 f.elements.group.closest('label').hidden=type!=='sales';
 for(const field of ['from','to'])f.elements[field].closest('label').hidden=type==='stock';
}
document.addEventListener('change',e=>{if(e.target.matches('.reportsForm [name=type]'))reportControls()});
forms.report=async d=>{
  if(d.type==='stock'){d.from=today;d.to=today}
  if(d.to<d.from)throw Error('Ngày kết thúc không được trước ngày bắt đầu.');
  const html=await report(d);reportFilter=d;$('#report').innerHTML=html;$('.reportsForm .error').textContent='';paint()};
actions.pdf=()=>{location.assign('/api/reports/pdf?'+new URLSearchParams(reportFilter))};
async function report(criteria=reportFilter){
 const {type}=criteria;
 exported=await api('reports?'+new URLSearchParams(criteria));
 const {heads,rows,heading,period,revenue,count}=exported;
 const display=rows.map(row=>row.map((x,i)=>heads[i].includes('₫')?money(x):h(x)));
 return `<h3>Mộc Camp · ${heading}</h3><small>${h(period)}</small>${type==='stock'?'<p>Tồn khả dụng đã trừ lượng hàng đang giữ cho các đơn.</p>':type==='movements'?'<p>Số tăng gồm nhập hàng và hoàn kho. Số giảm gồm xuất hàng và giữ đơn. Chênh lệch kiểm kê được tính theo chiều điều chỉnh.</p>':
 `<div class="metrics">${summaryCard('Tổng đã thu',money(revenue),'wallet')}${summaryCard('Đơn đã thanh toán',count,'circle-check')}${summaryCard('Giá trị trung bình',money(Math.round(revenue/(count||1))),'receipt')}</div>`}
 ${table(heads,display)}`;
}
actions.excel=()=>{
 const {heading,period,heads,rows}=exported;
 const all=[['Mộc Camp',heading],[period],heads,...rows];
 const link=document.createElement('a');
 link.href=URL.createObjectURL(workbook(all));link.download='MocCamp-'+reportFilter.type+'-'+today+'.xlsx';link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),5000)
};
// Minimal OOXML workbook with numeric cells and inline text, stored in a ZIP archive.
function workbook(data){
 const ns='http://schemas.openxmlformats.org/',office=ns+'officeDocument/2006/relationships',rels=ns+'package/2006/relationships',sheet=ns+'spreadsheetml/2006/main';
 const rowXml=data.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{
  const ref=String.fromCharCode(65+j)+(i+1);
  return typeof v==='number'?`<c r="${ref}"><v>${v}</v></c>`:`<c r="${ref}" t="inlineStr"><is><t>${h(v).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'')}</t></is></c>`
 }).join('')+'</row>').join('');
 const relation=(type,target)=>`<Relationships xmlns="${rels}"><Relationship Id="rId1" Type="${office}/${type}" Target="${target}"/></Relationships>`;
 const files={
 '[Content_Types].xml':`<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
 '_rels/.rels':relation('officeDocument','xl/workbook.xml'),
 'xl/workbook.xml':`<workbook xmlns="${sheet}" xmlns:r="${office}"><sheets><sheet name="Báo cáo" sheetId="1" r:id="rId1"/></sheets></workbook>`,
 'xl/_rels/workbook.xml.rels':relation('worksheet','worksheets/sheet1.xml'),
 'xl/worksheets/sheet1.xml':`<worksheet xmlns="${sheet}"><cols><col min="1" max="5" width="26" customWidth="1"/></cols><sheetData>${rowXml}</sheetData></worksheet>`
 };
 const enc=new TextEncoder(),chunks=[],directory=[];
 const u16=n=>[n&255,(n>>>8)&255],u32=n=>[...u16(n),...u16(n>>>16)];
 let offset=0;
 for(const [path,xml] of Object.entries(files)){
  const name=enc.encode(path),data=enc.encode(xml);
  let crc=-1;for(const b of data){crc^=b;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
  const meta=[...u16(20),...u16(0),...u16(0),...u16(0),...u16(33),...u32(~crc),...u32(data.length),...u32(data.length),...u16(name.length),0,0];
  const local=new Uint8Array([...u32(0x04034b50),...meta,...name]);
  chunks.push(local,data);
  directory.push(...u32(0x02014b50),...u16(20),...meta,...new Array(10).fill(0),...u32(offset),...name);
  offset+=local.length+data.length;
 }
 const count=Object.keys(files).length;
 return new Blob([...chunks,new Uint8Array(directory),new Uint8Array([...u32(0x06054b50),...u32(0),...u16(count),...u16(count),...u32(directory.length),...u32(offset),0,0])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
