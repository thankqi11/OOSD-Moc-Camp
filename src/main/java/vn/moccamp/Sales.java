package vn.moccamp;

import jakarta.persistence.*;
import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import java.time.*;
import org.javamoney.moneta.Money;
import org.salespointframework.order.*;
import org.salespointframework.payment.*;
import org.salespointframework.useraccount.UserAccount.UserAccountIdentifier;
import org.springframework.http.ResponseEntity;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static vn.moccamp.ApiErrors.*;

@RestController
@Transactional
class Sales {
    @PersistenceContext EntityManager em;
    private final Accounts auth;
    private final Products goods;
    private final OrderManagement<Order> orders;
    private final VnPay vnp;
    private final Operations ops;
    Sales(Accounts a,Products p,OrderManagement<Order> orders,VnPay v,Operations ops){
        auth=a;goods=p;this.orders=orders;vnp=v;this.ops=ops;
    }
    static class LocalPayment extends PaymentMethod {
        private static final long serialVersionUID=1L;
        LocalPayment(String name){super(name);}
    }
    record Checkout(Map<String,Integer> items,String method,String name,String phone,String address,
                    String customer,String requestKey,long total){}
    record Action(String action,String method){}
    record Reply(Sale sale,String url){}
    static String code(){return "MC"+UUID.randomUUID().toString().replace("-","").substring(0,10).toUpperCase(Locale.ROOT);}
    static boolean waiting(Sale s){return "WAIT".equals(s.status);}
    static PaymentMethod method(String type){
        return switch(str(type)){
            case "CASH"->Cash.CASH;
            case "BANK","VNPAY"->new LocalPayment(type);
            default->throw new IllegalArgumentException("Vui lòng chọn phương thức thanh toán.");
        };
    }
    Order order(Sale s){return orders.get(Order.OrderIdentifier.of(s.orderId)).orElseThrow();}
    Sale locked(String code){
        var s=em.find(Sale.class,code,LockModeType.PESSIMISTIC_WRITE);
        check(s!=null,"Không tìm thấy đơn hàng.");
        s.load();return s;
    }
    @GetMapping("/api/orders")
    List<Sale> list(){
        var who=auth.require("CUSTOMER","SALES","MANAGER");
        boolean own=who.role.equals("CUSTOMER");
        var q=em.createQuery("from Sale "+(own?"where customer=:customer ":"")+"order by created desc,code desc",Sale.class);
        if(own)q.setParameter("customer",who.id);
        var sales=q.getResultList();
        sales.forEach(Sale::load);
        return sales;
    }
    void upgradeReceipts(){
        for(var s:em.createQuery("from Sale s where s.invoice is not null and not exists "+
                "(select i.code from Invoice i where i.saleCode=s.code)",Sale.class).getResultList()){
            em.persist(new Invoice(s));
        }
        for(var s:em.createQuery("select distinct s from Sale s join s.payments p where p.amount is null",Sale.class).getResultList()){
            for(var attempt:s.payments){
                attempt.amount=s.total;
                if("OK".equals(attempt.state))attempt.resolved=s.paid;
                if("WAIT".equals(attempt.state)&&(!waiting(s)||!"VNPAY".equals(s.method)||attempt!=s.payments.getLast()))
                    attempt.state="CLOSED";
            }
        }
    }

    record Receipt(Invoice invoice,String channel,String name,String phone,String address,List<SaleItem> items,String status,String refund){}
    @GetMapping("/api/orders/{code}/invoice")
    @Transactional(readOnly=true)
    Receipt receipt(@PathVariable String code){
        var who=auth.require("CUSTOMER","SALES","MANAGER");
        var s=em.find(Sale.class,code);
        if(s==null||("CUSTOMER".equals(who.role)&&!who.id.equals(s.customer)))throw new Forbidden();
        check(s.invoice!=null,"Đơn chưa có hóa đơn.");
        return new Receipt(em.find(Invoice.class,s.invoice),s.channel,s.name,s.phone,s.address,List.copyOf(s.items),s.status,s.refund);
    }
    @PostMapping("/api/orders")
    Reply checkout(@RequestBody Checkout c,HttpServletRequest req){
        var user=auth.require("CUSTOMER","SALES");
        boolean pos=user.role.equals("SALES");
        var customer=pos?(str(c.customer).isEmpty()?null:em.find(Person.class,c.customer)):user;
        check(customer==null?pos&&str(c.customer).isEmpty():"CUSTOMER".equals(customer.role),"Khách hàng không hợp lệ.");
        var s=new Sale();
        s.code=code();s.customer=customer==null?null:customer.id;
        s.employee=pos?user.id:null; s.channel=pos?"POS":"WEB";
        s.name=pos?(customer==null?"Khách lẻ":customer.name):required(c.name,"Tên người nhận");
        s.phone=pos?(customer==null?"":customer.phone):phone(c.phone);
        s.address=pos?"Tại cửa hàng":required(c.address,"Địa chỉ");
        s.status="WAIT";s.method=c.method;
        check(str(c.requestKey).matches("[a-zA-Z0-9-]{8,64}"),"Mã yêu cầu không hợp lệ.");
        s.requestKey=user.id+":"+c.requestKey;
        var duplicate=em.createQuery("from Sale where requestKey=:k",Sale.class).setParameter("k",s.requestKey).getSingleResultOrNull();
        if(duplicate!=null){duplicate.load();return new Reply(duplicate,null);}
        check(c.items!=null&&!c.items.isEmpty()&&c.items.size()<=100,"Giỏ hàng trống hoặc quá nhiều mặt hàng.");
        var cart=new Cart();
        for(var entry:new TreeMap<>(c.items).entrySet()){
            var g=goods.lock(entry.getKey());
            Integer qty=entry.getValue();
            check(g.active&&qty!=null&&qty>=1&&qty<=1000000,g.getName()+" đã ngừng bán hoặc sai số lượng.");
            cart.addOrUpdateItem(g,qty);
            goods.adjust(g,-qty,pos?"POS":"HOLD",user.email,s.code);
            s.items.add(new SaleItem(g,qty));
        }
        var account=customer!=null&&customer.accountId!=null?customer:user;
        var order=cart.createOrderFor(UserAccountIdentifier.of(account.accountId));
        // An empty Salespoint charge list uses EUR. Express free delivery in VND.
        order.addChargeLine(Money.of(0,"VND"),"Phí giao hàng");
        order.setPaymentMethod(method(c.method));
        s.total=order.getTotal().getNumber().longValueExact();
        check(s.total<=9_007_199_254_740_991L,"Giá trị đơn quá lớn. Hãy chia thành nhiều đơn.");
        check(s.total==c.total,"Giá đã thay đổi. Vui lòng tải lại giỏ hàng.");
        s.orderId=orders.save(order).getId().toString();
        s.expires=s.created.plusMinutes(c.method.equals("BANK")?1440:30);
        em.persist(s);
        ops.notify(s,"Đã tạo đơn");
        String url=null;
        if(pos&&!s.method.equals("VNPAY"))pay(s,order,null,null);
        else if(s.method.equals("VNPAY"))url=begin(s,req.getRemoteAddr());
        auth.audit(user.email,"Tạo đơn "+s.code);
        return new Reply(s,url);
    }
    private void closePending(Sale s){
        for(var attempt:s.payments)if("WAIT".equals(attempt.state)){
            attempt.state="CLOSED";attempt.resolved=ClockVN.now();
        }
    }
    String begin(Sale s,String ip){
        check(vnp.ready()||auth.demo(),"Cửa hàng chưa cấu hình VNPAY.");
        check(s.payments.size()<20,"Quá số lần thanh toán. Vui lòng liên hệ cửa hàng.");
        var attempt=new PaymentAttempt(s.code+"X"+(s.payments.size()+1),"VNPAY","WAIT",s.total);
        s.payments.add(attempt);
        return vnp.ready()?vnp.payment(s,attempt.ref,ip):"demo";
    }
    void pay(Sale s,Order order,PaymentAttempt attempt,String ref){
        check(waiting(s),"Đơn không còn chờ thanh toán.");
        if(attempt==null){
            attempt=new PaymentAttempt(s.code+"M"+(s.payments.size()+1),s.method,"OK",s.total);
            s.payments.add(attempt);
        }
        s.method=attempt.method;
        order.setPaymentMethod(method(s.method));
        check(orders.payOrder(order),"Không thể ghi nhận thanh toán.");
        attempt.state="OK"; attempt.transactionNo=ref;
        s.paid=ClockVN.now();s.invoice="HD-"+s.code;s.status="PAID";s.expires=null;
        attempt.resolved=s.paid;
        closePending(s);
        em.persist(new Invoice(s));
        if("POS".equals(s.channel)){
            s.confirmed=s.paid;finish(s,order);
        }
        ops.notify(s,"Đã thanh toán");
    }
    void finish(Sale s,Order order){
        orders.completeOrder(order);s.completed=ClockVN.now();s.status="DONE";
    }
    void cancel(Sale s,String actor,String reason){
        check(waiting(s)||"PAID".equals(s.status),"Đơn đã giao cho vận chuyển hoặc đã kết thúc.");
        check(orders.cancelOrder(order(s),reason),"Đơn đã được hủy.");
        for(var item:s.items)goods.adjust(goods.lock(item.sku),item.qty,"RETURN",actor,s.code);
        if(s.paid!=null)s.refund="DUE";
        closePending(s);
        s.status="CANCELED";s.canceled=ClockVN.now();s.expires=null;
        ops.notify(s,reason);
    }
    @PostMapping("/api/orders/{code}")
    Reply change(@PathVariable String code,@RequestBody Action a,HttpServletRequest req){
        var user=auth.require("CUSTOMER","SALES");
        var s=locked(code);
        boolean staff="SALES".equals(user.role);
        if(!staff&&(!user.id.equals(s.customer)||!"WEB".equals(s.channel)||
                !Set.of("cancel","method","demoOK","demoFail").contains(str(a.action))))throw new Forbidden();
        if(waiting(s)&&!s.expires.isAfter(ClockVN.now())){
            cancel(s,"Hệ thống","Đã hết thời gian giữ hàng");
            return new Reply(s,null);
        }
        String url=null;
        switch(str(a.action)){
            case "cancel" -> cancel(s,user.email,"Đã hủy đơn");
            case "method" -> {
                check(waiting(s),"Đơn không còn chờ thanh toán.");
                method(a.method);
                if("VNPAY".equals(a.method)&&!vnp.ready()&&!auth.demo())
                    throw new IllegalArgumentException("VNPAY chưa được cấu hình.");
                closePending(s);
                s.method=a.method;
                if("BANK".equals(s.method))s.expires=s.created.plusDays(1);
                if(s.method.equals("VNPAY"))url=begin(s,req.getRemoteAddr());
            }
            case "demoOK","demoFail" -> {
                if(!auth.demo()||vnp.ready())throw new Forbidden();
                check(waiting(s)&&"VNPAY".equals(s.method)&&!s.payments.isEmpty(),"Giao dịch không hợp lệ.");
                var attempt=s.payments.getLast();
                check(attempt.state.equals("WAIT"),"Giao dịch đã xử lý.");
                if(a.action.equals("demoOK"))pay(s,order(s),attempt,"DEMO-"+attempt.ref);
                else {attempt.state="FAIL";attempt.resolved=ClockVN.now();}
            }
            default -> {
                if(!staff)throw new Forbidden();
                switch(str(a.action)){
                    case "confirm" -> {
                        check((waiting(s)||s.status.equals("PAID"))&&s.confirmed==null,"Đơn đã xử lý.");
                        s.confirmed=ClockVN.now();
                        if(waiting(s)&&s.method.equals("CASH"))s.expires=s.created.plusDays(1);
                    }
                    case "collect" -> {
                        check(!"VNPAY".equals(s.method),"Giao dịch VNPAY phải được xác nhận từ cổng thanh toán.");
                        pay(s,order(s),null,null);
                    }
                    case "ship" -> {
                        check("PAID".equals(s.status),"Đơn chưa thanh toán hoặc đã giao.");
                        for(var line:s.items)goods.lock(line.sku);
                        if(s.confirmed==null)s.confirmed=ClockVN.now();
                        s.shipped=ClockVN.now();s.status="SHIPPING";ops.notify(s,"Đang giao hàng");
                    }
                    case "finish" -> {check("SHIPPING".equals(s.status),"Đơn chưa được giao.");finish(s,order(s));}
                    case "refund" -> {
                        check("DUE".equals(s.refund),"Không có khoản phải hoàn.");
                        s.refunded=ClockVN.now();s.refund="REFUNDED";ops.notify(s,"Đã xác nhận hoàn tiền");
                    }
                    default -> throw new IllegalArgumentException("Thao tác chưa hợp lệ.");
                }
            }
        }
        if(staff&&s.employee==null)s.employee=user.id;
        auth.audit(user.email,s.code+" · "+a.action);
        return new Reply(s,url);
    }

    @Scheduled(fixedDelay=60000)
    public void expire(){
        var past=em.createQuery("select code from Sale where status='WAIT' and expires<=:now order by code",String.class)
            .setParameter("now",ClockVN.now()).getResultList();
        for(String code:past){
            var s=locked(code);
            if(waiting(s)&&!s.expires.isAfter(ClockVN.now()))cancel(s,"Hệ thống","Đã hết thời gian giữ hàng");
        }
    }

    @GetMapping("/payment/return")
    ResponseEntity<Void> redirect(){
        return ResponseEntity.status(303).location(java.net.URI.create("/#orders")).build();
    }

    static Map<String,String> result(String code,String text){return Map.of("RspCode",code,"Message",text);}
    @GetMapping("/payment/ipn")
    Map<String,String> callback(@RequestParam Map<String,String> params){
        if(!vnp.valid(params))return result("97","Invalid signature");
        String ref=params.getOrDefault("vnp_TxnRef","");
        if(!ref.matches("MC[A-F0-9]{10}X[0-9]{1,2}"))return result("01","Order not found");
        var s=em.find(Sale.class,ref.substring(0,12),LockModeType.PESSIMISTIC_WRITE);
        if(s==null)return result("01","Order not found");
        var attempt=s.payments.stream().filter(t->t.ref.equals(ref)).findFirst().orElse(null);
        if(attempt==null)return result("01","Order not found");
        if(!Long.toString(s.total*100).equals(params.get("vnp_Amount")))return result("04","Invalid amount");
        boolean success="00".equals(params.get("vnp_ResponseCode"))&&"00".equals(params.get("vnp_TransactionStatus"));
        if(!"WAIT".equals(attempt.state)&&!(success&&Set.of("CLOSED","FAIL").contains(attempt.state)))
            return result("02","Already processed");
        attempt.resolved=ClockVN.now();
        if(!success){
            attempt.state="FAIL";
        }else if(!"WAIT".equals(attempt.state)||!waiting(s)||!"VNPAY".equals(s.method)||!s.expires.isAfter(attempt.resolved)){
            attempt.state="REVIEW";attempt.transactionNo=params.get("vnp_TransactionNo");
            auth.audit("VNPAY","Cần đối soát giao dịch trùng hoặc muộn "+ref);
        }else{
            pay(s,order(s),attempt,params.get("vnp_TransactionNo"));
        }
        return result("00","Confirm Success");
    }
}
