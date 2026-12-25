package vn.moccamp;

import java.util.*;
import jakarta.persistence.*;
import org.salespointframework.inventory.*;
import org.salespointframework.quantity.Quantity;
import org.javamoney.moneta.Money;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static vn.moccamp.ApiErrors.*;

@RestController
@RequestMapping("/api")
@Transactional
class Products {
    static final List<String> KINDS=List.of("tent","bag","light","bottle");
    static final List<String> ACTIVITIES=List.of("Dã ngoại","Leo núi","Biển","Gia đình");
    @PersistenceContext EntityManager em;
    final Accounts auth;
    final GearCatalog catalog;
    final UniqueInventory<UniqueInventoryItem> inventory;

    Products(Accounts auth,GearCatalog catalog,UniqueInventory<UniqueInventoryItem> inventory){
        this.auth=auth;this.catalog=catalog;this.inventory=inventory;
    }
    record Item(String sku,String name,String kind,long price,int grams,double spec,List<String> activities,
                int stock,int threshold,int image,boolean active,String description){}
    record Change(String sku,String action,int quantity,String note){}
    static int count(UniqueInventoryItem i){return i.getQuantity().getAmount().intValueExact();}
    static Item dto(Gear g,int count){
        return new Item(g.sku,g.getName(),g.kind,g.price(),g.grams,g.spec(),List.of(g.activities.split(",")),
            count,g.threshold,g.image,g.active,g.description);
    }
    @GetMapping("/categories")
    List<GearGroup> categories(){
        return em.createQuery("from GearGroup order by name",GearGroup.class).getResultList();
    }
    @PostMapping("/categories")
    GearGroup category(@RequestBody GearGroup group){
        var who=auth.require("MANAGER");
        group.code="extra-"+UUID.randomUUID();
        group.name=required(group.name,"Danh mục");
        group.attribute=required(group.attribute,"Tên thông số");
        group.unit=required(group.unit,"Đơn vị");
        for(String label:List.of(group.name,group.attribute,group.unit))
            check(label.matches("[\\p{L}\\p{M}0-9 °%/²³.-]{1,36}"),"Tên và đơn vị chỉ dùng chữ, số, dấu cách hoặc ký hiệu đo lường, tối đa 36 ký tự.");
        var name=group.name.toLowerCase(Locale.ROOT);
        check(!Set.of("lều trại","lều","túi ngủ","đèn pin","bình nước","tất cả").contains(name)
            &&categories().stream().noneMatch(c->c.name.equalsIgnoreCase(group.name)),"Danh mục đã tồn tại.");
        em.persist(group);
        auth.audit(who.email,"Thêm danh mục "+group.name);
        return group;
    }
    @GetMapping("/products")
    @Transactional(readOnly=true)
    List<Item> all(@RequestParam(defaultValue="false") boolean internal){
        if(internal)auth.require("WAREHOUSE","MANAGER","SALES");
        return em.createQuery("select i from UniqueInventoryItem i join fetch i.product",UniqueInventoryItem.class)
            .getResultList().stream().filter(i->i.getProduct() instanceof Gear)
            .map(i->dto((Gear)i.getProduct(),count(i))).filter(i->internal||i.active())
            .sorted(Comparator.comparingInt(Item::image).thenComparing(Item::sku)).toList();
    }
    @GetMapping("/suggest")
    @Transactional(readOnly=true)
    List<Suggestions.Kit> suggest(@RequestParam int people,@RequestParam String activity,@RequestParam(defaultValue="0") long budget){
        return Suggestions.build(all(false),people,activity,budget);
    }
    @PostMapping("/products")
    Item create(@RequestBody Item input){
        return save(input,true,auth.require("MANAGER").email);
    }
    @PostMapping("/products/{code}")
    Item edit(@PathVariable String code,@RequestBody Item input){
        var who=auth.require("MANAGER");
        check(code.equals(input.sku),"Không được thay đổi mã sản phẩm.");
        return save(input,false,who.email);
    }
    Item save(Item i,boolean create,String actor){
        var sku=required(i.sku,"Mã sản phẩm").toUpperCase(Locale.ROOT);
        check(sku.matches("[A-Z0-9_-]{2,28}"),"Mã sản phẩm gồm 2–28 chữ, số, gạch ngang hoặc gạch dưới.");
        var name=required(i.name,"Tên sản phẩm");
        check(i.price>0&&i.price<=999999999,"Giá bán cần từ 1 đến 999.999.999 đồng.");
        check(i.grams>0&&i.grams<=100000,"Trọng lượng phải lớn hơn 0 và tối đa 100 kg.");
        check(i.kind!=null&&(KINDS.contains(i.kind)||em.find(GearGroup.class,i.kind)!=null),"Danh mục không hợp lệ.");
        check(KINDS.contains(i.kind)?i.image>=0&&i.image<16&&KINDS.get(i.image%4).equals(i.kind):i.image==-1,"Chọn ảnh đúng danh mục.");
        check(i.activities!=null&&!i.activities.isEmpty()&&i.activities.stream().allMatch(a->a!=null&&ACTIVITIES.contains(a))&&i.activities.size()<=4&&new HashSet<>(i.activities).size()==i.activities.size(),"Chọn ít nhất một loại hoạt động.");
        check(i.stock>=0&&i.stock<=(create?100000:1000000)&&i.threshold>=0&&i.threshold<=100000,"Số lượng hoặc ngưỡng không hợp lệ.");
        check(str(i.description).length()<=1500,"Mô tả vượt quá 1.500 ký tự.");
        check(Double.isFinite(i.spec)&&switch(i.kind){
            case "tent" -> i.spec%1==0&&i.spec>=1&&i.spec<=100;
            case "bag" -> i.spec>=-60&&i.spec<=60;
            case "light" -> i.spec%1==0&&i.spec>0&&i.spec<=1000000;
            case "bottle" -> i.spec>0&&i.spec<=100;
            default -> i.spec>0&&i.spec<=1000000;
        },"Thông số riêng của sản phẩm chưa hợp lệ.");
        Gear g;
        if(create){
            check(catalog.findBySku(sku).isEmpty(),"Mã sản phẩm đã tồn tại.");
            g=switch(i.kind){
                case "tent" -> new Tent(sku,name,i.price);
                case "bag" -> new SleepingBag(sku,name,i.price);
                case "light" -> new Torch(sku,name,i.price);
                case "bottle" -> new Bottle(sku,name,i.price);
                default -> new Accessory(sku,i.kind,name,i.price);
            };
        }else{
            g=lock(sku);
            check(g.kind.equals(i.kind),"Không đổi danh mục của sản phẩm đã tạo.");
            g.setName(name);g.setPrice(Money.of(i.price,"VND"));
        }
        g.grams=i.grams; g.spec(i.spec); g.activities=String.join(",",i.activities);
        g.image=i.image;g.threshold=i.threshold;g.active=i.active;g.description=str(i.description);
        g=catalog.save(g);
        if(create){
            inventory.save(new UniqueInventoryItem(g,Quantity.of(i.stock)));
            note(g,0,i.stock,"INIT",actor,"Tồn ban đầu");
        }
        auth.audit(actor,(create?"Thêm ":i.active?"Cập nhật ":"Ngừng bán ")+sku+" · "+i.price+" đ");
        return dto(g,create?i.stock:count(stock(g)));
    }

    // Khóa theo thứ tự SKU trong giao dịch nhiều mặt hàng.
    Gear lock(String sku){
        var g=em.createQuery("select g from Gear g where g.sku=:sku",Gear.class)
            .setParameter("sku",sku).setLockMode(LockModeType.PESSIMISTIC_WRITE).getSingleResultOrNull();
        check(g!=null,"Không tìm thấy sản phẩm "+sku);
        return g;
    }
    UniqueInventoryItem stock(Gear g){return inventory.findByProduct(g).orElseThrow();}
    StockNote note(Gear g,int before,int after,String action,String actor,String memo){
        var n=new StockNote();
        n.sku=g.sku; n.name=g.getName();n.beforeQty=before;n.afterQty=after;n.action=action;
        n.actor=actor;n.note=memo; em.persist(n);return n;
    }
    StockNote adjust(Gear g,int delta,String action,String actor,String memo){
        var i=stock(g);
        int old=count(i);
        check(old+delta>=0,"Không đủ hàng cho "+g.getName()+". Hiện còn "+old+".");
        check(action.equals("RETURN")||old+delta<=1000000,"Số lượng tồn quá lớn.");
        if(delta!=0)inventory.save(delta>0?i.increaseQuantity(Quantity.of(delta)):i.decreaseQuantity(Quantity.of(-delta)));
        return note(g,old,old+delta,action,actor,memo);
    }
    @GetMapping("/stock/held")
    Map<String,Long> held(){
        auth.require("WAREHOUSE","MANAGER");
        var rows=em.createQuery("select line.sku, sum(line.qty) from Sale s join s.items line "+
            "where s.status in ('WAIT','PAID') group by line.sku",Object[].class).getResultList();
        var totals=new HashMap<String,Long>();
        for(var row:rows)totals.put((String)row[0],(Long)row[1]);
        return totals;
    }
    @PostMapping("/stock")
    void move(@RequestBody Change c){
        var who=auth.require("WAREHOUSE");
        var g=lock(c.sku);
        boolean physical="PHYSICAL".equals(c.action);
        boolean count=physical||"COUNT".equals(c.action);
        check(c.quantity>=0&&c.quantity<=(count?1000000:100000)&&(c.quantity>0||count),"Số lượng không hợp lệ.");
        check(str(c.note).length()<=255,"Ghi chú quá dài.");
        int reserved=physical?Math.toIntExact(held().getOrDefault(g.sku,0L)):0;
        check(!physical||c.quantity>=reserved,"Số thực đếm thấp hơn số đang giữ cho đơn ("+reserved+"). Hãy đối chiếu đơn trước khi lập phiếu.");
        int delta=switch(str(c.action)){
            case "IN"->c.quantity;
            case "OUT"->-c.quantity;
            case "COUNT","PHYSICAL"->c.quantity-reserved-count(stock(g));
            default->throw new IllegalArgumentException("Loại phiếu không hợp lệ.");
        };
        var receipt=adjust(g,delta,c.action,who.email,str(c.note));
        if(physical){receipt.held=reserved;receipt.physical=c.quantity;}
    }
    @GetMapping("/stock")
    List<StockNote> notes(){
        auth.require("WAREHOUSE","MANAGER");
        return em.createQuery("from StockNote order by id desc",StockNote.class).setMaxResults(500).getResultList();
    }
}
