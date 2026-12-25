package vn.moccamp;

import jakarta.persistence.*;
import java.util.*;
import java.time.LocalDateTime;
import org.salespointframework.catalog.Product;
import org.javamoney.moneta.Money;

@Entity
abstract class Gear extends Product {
    @Column(unique=true) String sku;
    String kind, activities;
    int grams, image, threshold;
    boolean active;
    @Column(length=1500) String description;

    protected Gear() {}
    Gear(String sku, String kind, String name, long price) {
        super(name, Money.of(price, "VND"));
        this.sku = sku;
        this.kind = kind;
        addCategory(kind);
    }
    abstract double spec();
    abstract void spec(double value);
    long price() { return getPrice().getNumber().longValueExact(); }
}

@Entity
class Tent extends Gear {
    int capacity;
    protected Tent(){}
    Tent(String sku,String name,long price){super(sku,"tent",name,price);}
    double spec(){return capacity;}
    void spec(double n){capacity=(int)n;}
}
@Entity
class SleepingBag extends Gear {
    double temperature;
    protected SleepingBag(){}
    SleepingBag(String sku,String name,long price){super(sku,"bag",name,price);}
    double spec(){return temperature;}
    void spec(double n){temperature=n;}
}
@Entity
class Torch extends Gear {
    int lumens;
    protected Torch(){}
    Torch(String sku,String name,long price){super(sku,"light",name,price);}
    double spec(){return lumens;}
    void spec(double n){lumens=(int)n;}
}
@Entity
class Bottle extends Gear {
    double liters;
    protected Bottle(){}
    Bottle(String sku,String name,long price){super(sku,"bottle",name,price);}
    double spec(){return liters;}
    void spec(double n){liters=n;}
}

@Entity
class GearGroup {
    @Id public String code;
    @Column(unique=true) public String name;
    public String attribute,unit;
}

@Entity
class Accessory extends Gear {
    double measure;
    protected Accessory(){}
    Accessory(String sku,String kind,String name,long price){super(sku,kind,name,price);}
    double spec(){return measure;}
    void spec(double n){measure=n;}
}

@Entity
class Person {
    @Id public String id=UUID.randomUUID().toString();
    @Column(unique=true) public String email;
    public String name,phone,address,role;
    public boolean enabled=true;
    String accountId,authStamp;
    String stamp(){return authStamp==null?id:authStamp;}
    void revoke(){authStamp=UUID.randomUUID().toString();}
    public String getDepartment(){
        return switch(role){
            case "SALES" -> "Bán hàng";
            case "WAREHOUSE" -> "Kho";
            case "MANAGER" -> "Quản lý";
            case "ADMIN" -> "Quản trị";
            default -> null;
        };
    }
}

@Embeddable
class SaleItem {
    public String sku,name;
    public int qty,image;
    public long price;
    protected SaleItem(){}
    SaleItem(Gear g,int n){
        sku=g.sku; name=g.getName(); qty=n; image=g.image; price=g.price();
    }
}

@Entity
class Sale {
    @Id public String code;
    @Column(unique=true) String orderId;
    @Column(unique=true) String requestKey;
    public String customer,employee,name,phone,address,channel,method,status,refund;
    public LocalDateTime created=ClockVN.now(),expires,paid,confirmed,completed,shipped,canceled,refunded;
    public long total;
    @Column(unique=true) public String invoice;
    @ElementCollection @OrderColumn public List<SaleItem> items=new ArrayList<>();
    @ElementCollection @OrderColumn public List<PaymentAttempt> payments=new ArrayList<>();
    void load(){items.size(); payments.size();}
}

@Embeddable
class PaymentAttempt {
    public String ref,method,state,transactionNo;
    public LocalDateTime time=ClockVN.now(),resolved;
    public Long amount;
    protected PaymentAttempt(){}
    PaymentAttempt(String ref,String method,String state,long amount){this.amount=amount;this.ref=ref;this.method=method;this.state=state;}
}

// Dòng hàng, đơn giá và người nhận đã chốt tại Sale, không đọc lại từ danh mục.
@Entity
class Invoice {
    @Id public String code;
    @Column(unique=true,nullable=false) public String saleCode;
    public LocalDateTime created;
    public long total;
    public String method;
    protected Invoice(){}
    Invoice(Sale s){
        code=s.invoice;saleCode=s.code;created=s.paid;total=s.total;method=s.method;
    }
}

@Entity
class StockNote {
    @Id @GeneratedValue public Long id;
    public String sku,name,action,actor,note;
    public int beforeQty,afterQty;
    public Integer held,physical;
    public LocalDateTime created=ClockVN.now();
}

@Entity
class Audit {
    @Id @GeneratedValue public Long id;
    public String actor,action;
    public LocalDateTime created=ClockVN.now();
    protected Audit(){}
    Audit(String who,String what){actor=who;action=what;}
}

@Entity
class Notice {
    @Id @GeneratedValue public Long id;
    public String channel,destination,subject,state;
    @Column(length=1600) public String body;
    public LocalDateTime created=ClockVN.now();
    int attempts;
}

final class ClockVN {
    static LocalDateTime now(){return LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).withNano(0);}
}
