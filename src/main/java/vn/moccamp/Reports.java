package vn.moccamp;

import jakarta.persistence.*;
import java.io.*;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.text.Normalizer;
import java.util.*;
import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.*;
import org.springframework.http.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static vn.moccamp.ApiErrors.check;

@RestController
@RequestMapping("/api/reports")
@Transactional(readOnly=true)
class Reports {
    @PersistenceContext EntityManager em;
    private final Accounts auth;
    private final Products products;
    Reports(Accounts a,Products p){this.auth=a;this.products=p;}

    record Report(String heading,String period,List<String> heads,List<List<Object>> rows,long revenue,int count){}
    private static final DateTimeFormatter DATE=DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final Map<Integer,DateTimeFormatter> GROUP=Map.of(10,DATE,7,DateTimeFormatter.ofPattern("MM/yyyy"),4,DateTimeFormatter.ofPattern("yyyy"));

    @GetMapping
    Report report(@RequestParam LocalDate from,@RequestParam LocalDate to,@RequestParam int group,@RequestParam String type){
        auth.require("MANAGER");
        check(!to.isBefore(from)&&GROUP.containsKey(group),"Khoảng thời gian chưa hợp lệ.");
        List<List<Object>> rows=new ArrayList<>();
        if(type.equals("stock")){
            for(var p:products.all(true)){
                String status=!p.active()?"Ngừng bán":p.stock()==0?"Hết hàng":p.stock()<=p.threshold()?"Sắp hết":"Còn hàng";
                rows.add(List.of(p.sku(),p.name(),p.stock(),p.threshold(),status));
            }
            return new Report("Tồn kho hiện tại","Tồn khả dụng · "+ClockVN.now().format(DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy")),
                List.of("Mã","Sản phẩm","Khả dụng","Ngưỡng","Trạng thái"),rows,0,0);
        }
        if(type.equals("movements")){
            var totals=new TreeMap<String,long[]>();
            var names=new HashMap<String,String>();
            // Lấy lần chốt cuối trước kỳ, sau đó cộng biến động theo thời điểm ghi phiếu.
            var before=em.createQuery("from StockNote n where n.id in "+
                "(select max(x.id) from StockNote x where x.created < :start group by x.sku)",StockNote.class)
                .setParameter("start",from.atStartOfDay()).getResultList();
            for(var note:before){
                totals.put(note.sku,new long[]{note.afterQty,0,0});
                names.put(note.sku,note.name);
            }
            var changes=em.createQuery("from StockNote where created>=:start and created<:end order by id",StockNote.class)
                .setParameter("start",from.atStartOfDay()).setParameter("end",to.plusDays(1).atStartOfDay()).getResultList();
            for(var note:changes){
                var row=totals.computeIfAbsent(note.sku,k->new long[]{note.beforeQty,0,0});
                names.put(note.sku,note.name);
                int delta=note.afterQty-note.beforeQty;
                row[delta>=0?1:2]+=Math.abs(delta);
            }
            totals.forEach((sku,row)->rows.add(List.of(sku,names.get(sku),row[0],row[1],row[2],row[0]+row[1]-row[2])));
            return new Report("Biến động tồn khả dụng",from.format(DATE)+" – "+to.format(DATE),
                List.of("Mã","Sản phẩm","Đầu kỳ","Tăng","Giảm","Cuối kỳ"),rows,0,0);
        }
        check(type.equals("sales")||type.equals("top"),"Báo cáo không hợp lệ.");
        var paid=em.createQuery("from Sale where status <> 'CANCELED' and paid >= :start and paid < :end order by paid",Sale.class)
            .setParameter("start",from.atStartOfDay()).setParameter("end",to.plusDays(1).atStartOfDay()).getResultList();
        long revenue=paid.stream().mapToLong(s->s.total).sum();
        String period=from.format(DATE)+" – "+to.format(DATE);
        if(type.equals("sales")){
            var groups=new LinkedHashMap<String,long[]>();
            for(var s:paid){
                var row=groups.computeIfAbsent(s.paid.format(GROUP.get(group)),k->new long[3]);
                row[0]++;row["POS".equals(s.channel)?2:1]+=s.total;
            }
            groups.forEach((key,row)->rows.add(List.of(key,row[0],row[1],row[2],row[1]+row[2])));
            return new Report("Doanh thu",period,List.of("Kỳ","Số đơn","Trực tuyến (₫)","Tại quầy (₫)","Tổng thu (₫)"),rows,revenue,paid.size());
        }
        var names=new HashMap<String,String>();
        var groups=new TreeMap<String,long[]>();
        for(var s:paid)for(var item:s.items){
            var row=groups.computeIfAbsent(item.sku,k->new long[2]);
            names.put(item.sku,item.name);
            row[0]+=item.qty;row[1]+=item.price*item.qty;
        }
        groups.forEach((key,row)->rows.add(List.of(key,names.get(key),row[0],row[1])));
        rows.sort(Comparator.comparingLong((List<Object> row)->(Long)row.get(2)).reversed());
        return new Report("Sản phẩm bán chạy",period,List.of("Mã","Sản phẩm","Số đã bán","Doanh thu (₫)"),rows,revenue,paid.size());
    }
    @GetMapping(value="/pdf",produces="application/pdf")
    ResponseEntity<byte[]> pdf(@RequestParam LocalDate from,@RequestParam LocalDate to,@RequestParam int group,@RequestParam String type) throws IOException {
        var r=report(from,to,group,type);
        try(var doc=new PDDocument();var buffer=new ByteArrayOutputStream()){
            var normal=font(doc,400);var bold=font(doc,700);
            int[] widths=switch(type){
                case "sales"->new int[]{86,62,122,112,132};
                case "top"->new int[]{110,188,84,132};
                case "movements"->new int[]{92,158,66,66,66,66};
                default->new int[]{104,166,78,68,98};
            };
            var vn=Locale.forLanguageTag("vi-VN");
            int index=0;
            do {
                var page=new PDPage(PDRectangle.A4);doc.addPage(page);
                try(var out=new PDPageContentStream(doc,page)){
                    out.setNonStrokingColor(0.07f,0.30f,0.23f);
                    text(out,bold,12,41,788,"MỘC CAMP",300,false);
                    text(out,bold,21,41,750,r.heading,510,false);
                    text(out,normal,10,41,724,r.period,252,false);
                    if(type.equals("sales")||type.equals("top"))text(out,bold,10,295,724,
                        String.format(vn,"%d đơn   ·   %,d ₫",r.count,r.revenue),259,true);
                    out.addRect(40,672,515,30);out.fill();
                    out.setNonStrokingColor(1f,1f,1f);
                    int x=40;
                    for(int j=0;j<widths.length;j++){
                        text(out,bold,9,x+7,684,r.heads.get(j),widths[j]-14,j>0&&(type.equals("sales")||j>=2&&!r.heads.get(j).equals("Trạng thái")));x+=widths[j];
                    }
                    int y=651;
                    if(r.rows.isEmpty()){
                        out.setNonStrokingColor(0.14f,0.24f,0.20f);text(out,normal,10,47,y,"Chưa có dữ liệu",500,false);
                    }
                    while(index<r.rows.size()&&y>=74){
                        if(index%2!=0){out.setNonStrokingColor(0.94f,0.96f,0.94f);out.addRect(40,y-9,515,28);out.fill();}
                        var row=r.rows.get(index++);
                        out.setNonStrokingColor(0.14f,0.24f,0.20f);x=40;
                        for(int j=0;j<widths.length;j++){
                            Object value=row.get(j);
                            String label=value instanceof Number?String.format(vn,"%,d",value):value.toString();
                            text(out,normal,9,x+7,y,label,widths[j]-14,value instanceof Number);x+=widths[j];
                        }
                        y-=28;
                    }
                    out.setNonStrokingColor(0.27f,0.38f,0.32f);
                    text(out,normal,9,40,38,"Trang "+doc.getNumberOfPages(),514,true);
                }
            }while(index<r.rows.size());
            doc.save(buffer);
            return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=MocCamp-"+type+".pdf")
                .contentType(MediaType.APPLICATION_PDF).body(buffer.toByteArray());
        }
    }
    private static PDType0Font font(PDDocument doc,int weight) throws IOException{
        try(var stream=Reports.class.getResourceAsStream("/static/assets/be-"+weight+".ttf")){
            return PDType0Font.load(doc,stream);
        }
    }
    private static void text(PDPageContentStream out,PDType0Font font,int size,float x,int y,String raw,int max,boolean right) throws IOException{
        var s=new StringBuilder();
        for(int cp:Normalizer.normalize(raw,Normalizer.Form.NFC).codePoints().toArray()){
            String c=Character.toString(cp);
            try{font.getStringWidth(c);s.append(c);}catch(IllegalArgumentException e){s.append('?');}
        }
        String label=s.toString();
        if(font.getStringWidth(label)*size/1000>max){
            while(s.length()>0&&font.getStringWidth(s+"...")*size/1000>max)s.setLength(s.length()-1);
            label=s+"...";
        }
        if(right)x+=max-font.getStringWidth(label)*size/1000;
        out.beginText();out.setFont(font,size);out.newLineAtOffset(x,y);out.showText(label);out.endText();
    }
}
