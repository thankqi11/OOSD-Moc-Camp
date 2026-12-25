package vn.moccamp;

import java.util.*;
import jakarta.persistence.*;
import jakarta.servlet.http.HttpSession;
import org.springframework.web.context.request.*;
import org.salespointframework.useraccount.*;
import org.salespointframework.useraccount.Password.UnencryptedPassword;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static vn.moccamp.ApiErrors.*;

@RestController
@RequestMapping("/api")
@Transactional
class Accounts {
    static final List<String> ROLES=List.of("CUSTOMER","SALES","WAREHOUSE","MANAGER","ADMIN");
    @PersistenceContext EntityManager em;
    final UserAccountManagement users;
    @Value("${store.demo}") boolean demo;
    @Value("${store.bank}") String bank;
    final VnPay gateway;
    boolean demo(){return demo;}
    boolean gatewayConfigured(){return gateway.ready();}
    boolean initialized(){return em.createQuery("select count(p) from Person p",Long.class).getSingleResult()!=0;}

    Accounts(UserAccountManagement users,VnPay gateway){this.users=users; this.gateway=gateway;}

    record Input(String id,String email,String name,String role,String password,String phone,String address,Boolean enabled){}
    record Session(Person user,String csrf,boolean demo,String paymentMode,String bank){}

    private static final String LOGIN="vn.moccamp.login";
    void track(String email,HttpSession session){
        var p=find(email);
        if(p!=null&&p.enabled)session.setAttribute(LOGIN,p.stamp());
    }
    private HttpSession session(){
        return ((ServletRequestAttributes)RequestContextHolder.currentRequestAttributes()).getRequest().getSession(false);
    }
    Person current(){
        var auth=SecurityContextHolder.getContext().getAuthentication();
        if(auth==null || !auth.isAuthenticated() || auth.getName().equals("anonymousUser"))return null;
        var person=find(auth.getName());
        var session=session();
        if(person==null || !person.enabled || person.accountId==null || session==null ||
            !person.stamp().equals(session.getAttribute(LOGIN)) ||
            auth.getAuthorities().stream().noneMatch(a->a.getAuthority().equals("ROLE_"+person.role)))return null;
        return person;
    }
    Person require(String... roles){
        var who=current();
        if(who==null || (roles.length!=0 && !List.of(roles).contains(who.role)))throw new Forbidden();
        return who;
    }
    Person find(String email){
        return em.createQuery("from Person where email=:e",Person.class).setParameter("e",email).getSingleResultOrNull();
    }
    void audit(String who,String action){em.persist(new Audit(who,action));}

    @GetMapping("/session")
    Session session(CsrfToken token){
        return new Session(current(),token.getToken(),demo,gateway.ready()?"live":demo?"demo":"off",bank);
    }
    @PostMapping("/register")
    Person register(@RequestBody Input i){
        return create(i,"CUSTOMER",true);
    }
    Person create(Input i,String role,boolean account){
        var p=new Person();
        p.role=role;
        profile(p,i);
        if(account){
            check(ROLES.contains(role),"Vai trò chưa hợp lệ.");
            p.email=email(i.email);
            check(find(p.email)==null && users.findByUsername(p.email).isEmpty(),"Email đã được sử dụng.");
            var u=users.create(p.email,password(i.password),p.email,Role.of(role));
            u.setFirstname(p.name);
            users.save(u);
            p.accountId=u.getId().toString();
        }
        em.persist(p);
        return p;
    }
    static UnencryptedPassword password(String s){
        check(s!=null && !s.isBlank() && s.length()>=8 && s.getBytes(java.nio.charset.StandardCharsets.UTF_8).length<=72,
            "Mật khẩu cần ít nhất 8 ký tự và tối đa 72 byte.");
        return UnencryptedPassword.of(s);
    }
    void profile(Person p,Input i){
        p.name=required(i.name,"Họ tên"); p.phone=phone(i.phone);
        p.address=str(i.address);
        check(p.address.length()<=255,"Địa chỉ quá dài.");
    }
    @PostMapping("/profile")
    Person profile(@RequestBody Input i){
        var p=require();
        profile(p,i);
        var u=users.findByUsername(p.email).orElseThrow();
        users.save(u.setFirstname(p.name));
        if(!str(i.password).isEmpty()){
            p.revoke();
            session().setAttribute(LOGIN,p.stamp());
            users.changePassword(u,password(i.password));
            audit(p.email,"Đổi mật khẩu");
        }
        return p;
    }
    @GetMapping("/accounts")
    List<Person> accounts(){
        require("ADMIN");
        return em.createQuery("from Person where accountId is not null order by name",Person.class).getResultList();
    }
    @PostMapping("/accounts")
    Person manage(@RequestBody Input i){
        var admin=require("ADMIN");
        check(i.role!=null&&ROLES.contains(i.role),"Vai trò không hợp lệ.");
        if(str(i.id).isEmpty()){
            var p=create(i,i.role,true);
            audit(admin.email,"Tạo tài khoản "+p.email+" · "+p.role);
            return p;
        }
        var p=em.find(Person.class,i.id,LockModeType.PESSIMISTIC_WRITE);
        check(p!=null && p.accountId!=null,"Không tìm thấy tài khoản.");
        check(!p.id.equals(admin.id),"Không thể tự thay đổi quyền của mình.");
        profile(p,i);
        var u=users.findByUsername(p.email).orElseThrow();
        var previous=p.email;
        String login=i.email==null?previous:email(i.email);
        if(!previous.equals(login)){
            check(find(login)==null && users.findByUsername(login).isEmpty(),"Email đã được sử dụng.");
            p.email=login;
            u.setUsername(login).setEmail(login);
        }
        boolean enabled=!Boolean.FALSE.equals(i.enabled);
        if(!login.equals(previous)||!p.role.equals(i.role)||!str(i.password).isEmpty()||p.enabled!=enabled)p.revoke();
        u.remove(Role.of(p.role));u.add(Role.of(i.role));p.role=i.role;
        p.enabled=enabled;
        u.setEnabled(p.enabled);
        u.setFirstname(p.name);
        users.save(u);
        if(!str(i.password).isEmpty())users.changePassword(u,password(i.password));
        audit(admin.email,(p.enabled?"Cập nhật / mở khóa ":"Khóa ")+(previous.equals(login)?"":previous+" → ")+p.email+" · "+p.role);
        return p;
    }
    @GetMapping("/customers")
    List<Person> customers(){
        require("SALES");
        return em.createQuery("from Person where role='CUSTOMER' order by name",Person.class).getResultList();
    }
    @PostMapping("/customers")
    Person customer(@RequestBody Input i){
        var who=require("SALES");
        Person p;
        if(str(i.id).isEmpty()){
            p=create(i,"CUSTOMER",false);
        } else {
            p=em.find(Person.class,i.id);
            check(p!=null&&p.role.equals("CUSTOMER"),"Không tìm thấy khách hàng.");
            profile(p,i);
            if(p.accountId!=null)users.findByUsername(p.email).ifPresent(u->users.save(u.setFirstname(p.name)));
        }
        audit(who.email,"Cập nhật khách hàng "+p.name);
        return p;
    }
    @GetMapping("/audit")
    List<Audit> log(){
        require("ADMIN");
        return em.createQuery("from Audit order by id desc",Audit.class).setMaxResults(300).getResultList();
    }
}
