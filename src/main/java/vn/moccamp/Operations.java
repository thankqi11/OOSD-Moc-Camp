package vn.moccamp;

import java.util.*;
import java.nio.file.*;
import java.time.format.DateTimeFormatter;
import java.net.URI;
import java.net.http.*;
import jakarta.persistence.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.ObjectMapper;

@RestController
@RequestMapping("/api")
class Operations {
    @PersistenceContext EntityManager em;
    private final Accounts accounts;
    private final JdbcTemplate jdbc;
    private final ObjectProvider<JavaMailSender> sender;
    private final ObjectMapper json;
    @Value("${spring.mail.host}") String host;
    @Value("${spring.mail.username}") String from;
    @Value("${store.sms-url}") String smsUrl;
    @Value("${store.sms-token}") String smsToken;
    @Value("${store.demo}") boolean demo;
    @Value("${store.home}") String home;

    Operations(Accounts accounts,JdbcTemplate jdbc,ObjectProvider<JavaMailSender> sender,ObjectMapper json){
        this.accounts=accounts;this.jdbc=jdbc;this.sender=sender;this.json=json;
    }
    void notify(Sale s,String subject){
        if(s.customer==null)return;
        var customer=em.find(Person.class,s.customer);
        for(var channel:List.of("EMAIL","SMS")){
            String target=channel.equals("SMS")?s.phone:customer.email;
            if(target==null||target.isBlank())continue;
            var n=new Notice(); n.subject=subject+" "+s.code;n.destination=target;n.channel=channel;
            n.body="Mộc Camp · "+n.subject+". Tổng tiền "+String.format(Locale.forLanguageTag("vi-VN"),"%,d",s.total)
                +" đ."+(s.invoice==null?"":" Hóa đơn "+s.invoice+".");
            n.state=demo?"DEMO":(channel.equals("SMS")?smsUrl:host).isBlank()?"OFF":"WAIT";
            em.persist(n);
        }
    }
    @Scheduled(fixedDelay=20000)
    @Transactional
    public void deliver(){
        if(demo)return;
        for(var n:em.createQuery("from Notice where state='WAIT' order by id",Notice.class).setMaxResults(10).getResultList()){
            try{
                if(n.channel.equals("EMAIL")){
                    var m=new SimpleMailMessage();m.setFrom(from);m.setTo(n.destination);
                    m.setSubject("Mộc Camp · "+n.subject);m.setText(n.body);sender.getObject().send(m);
                }else{
                    var req=HttpRequest.newBuilder(URI.create(smsUrl)).timeout(java.time.Duration.ofSeconds(8))
                        .header("Content-Type","application/json").header("Authorization","Bearer "+smsToken)
                        .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(Map.of("to",n.destination,"message",n.body)))).build();
                    var reply=HttpClient.newHttpClient().send(req,HttpResponse.BodyHandlers.discarding());
                    if(reply.statusCode()/100!=2)throw new java.io.IOException("SMS");
                }
                n.state="SENT";
            }catch(Exception e){
                if(e instanceof InterruptedException)Thread.currentThread().interrupt();
                if(++n.attempts>=3)n.state="ERROR";
            }
        }
    }
    @GetMapping("/notices")
    @Transactional(readOnly=true)
    List<Notice> list(){
        accounts.require("ADMIN");
        return em.createQuery("from Notice order by id desc",Notice.class).setMaxResults(200).getResultList();
    }
    @Scheduled(cron="0 0 2 * * *",zone="Asia/Ho_Chi_Minh")
    public void daily() throws java.io.IOException {backup("Hệ thống");}
    // Chạy bù khi ứng dụng không mở lúc 02:00. Chỉ đánh dấu sau khi H2 ghi xong.
    @Scheduled(initialDelay=30000,fixedDelay=600000)
    public synchronized void catchUp() throws java.io.IOException {
        var marker=Path.of(home,"backups",".last-success");
        if(!Files.isRegularFile(marker)||Files.getLastModifiedTime(marker).toInstant()
                .isBefore(java.time.Instant.now().minus(java.time.Duration.ofHours(23).plusMinutes(50))))
            backup("Hệ thống");
    }
    @PostMapping("/backup")
    Map<String,String> manual() throws java.io.IOException {
        return Map.of("file",backup(accounts.require("ADMIN").email));
    }
    private synchronized String backup(String who) throws java.io.IOException {
        Path directory=Files.createDirectories(Path.of(home,"backups"));
        String file="backups/moccamp-"+ClockVN.now().format(DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss"))+"-"+UUID.randomUUID().toString().substring(0,8)+".zip";
        jdbc.update("BACKUP TO ?",Path.of(home,file).toString());
        Files.writeString(directory.resolve(".last-success"),file);
        accounts.audit(who,"Sao lưu "+file);
        return file;
    }
}
