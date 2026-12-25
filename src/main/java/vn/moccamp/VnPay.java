package vn.moccamp;

import java.util.*;
import java.time.format.DateTimeFormatter;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import static java.nio.charset.StandardCharsets.UTF_8;

@Component
class VnPay {
    @Value("${store.vnpay.tmn}") String tmn;
    @Value("${store.vnpay.secret}") String secret;
    @Value("${store.vnpay.url}") String url;
    @Value("${store.vnpay.return-url}") String callback;

    boolean ready(){return !tmn.isBlank()&&!secret.isBlank();}
    static String query(Map<String,String> p){
        var out=new StringJoiner("&");
        new TreeMap<>(p).forEach((key,value)->{
            if(key.startsWith("vnp_")&&!key.equals("vnp_SecureHash")&&!key.equals("vnp_SecureHashType")&&!value.isEmpty())
                out.add(URLEncoder.encode(key,UTF_8)+"="+URLEncoder.encode(value,UTF_8));
        });
        return out.toString();
    }
    String sign(String data){
        try{
            Mac mac=Mac.getInstance("HmacSHA512");
            mac.init(new SecretKeySpec(secret.getBytes(UTF_8),"HmacSHA512"));
            return HexFormat.of().formatHex(mac.doFinal(data.getBytes(UTF_8)));
        }catch(java.security.GeneralSecurityException ex){throw new IllegalStateException(ex);}
    }
    boolean valid(Map<String,String> p){
        return ready()&&tmn.equals(p.get("vnp_TmnCode"))&&MessageDigest.isEqual(
            sign(query(p)).getBytes(UTF_8),p.getOrDefault("vnp_SecureHash","").toLowerCase(Locale.ROOT).getBytes(UTF_8));
    }
    String payment(Sale s,String ref,String ip){
        var f=DateTimeFormatter.ofPattern("yyyyMMddHHmmss");
        var now=ClockVN.now();
        var fields=new TreeMap<String,String>();
        fields.put("vnp_Version","2.1.0"); fields.put("vnp_Command","pay");
        fields.put("vnp_TmnCode",tmn); fields.put("vnp_Amount",Long.toString(Math.multiplyExact(s.total,100)));
        fields.put("vnp_CurrCode","VND"); fields.put("vnp_TxnRef",ref);
        fields.put("vnp_OrderInfo","Thanh toan don hang "+s.code); fields.put("vnp_OrderType","other");
        fields.put("vnp_Locale","vn"); fields.put("vnp_ReturnUrl",callback);
        fields.put("vnp_IpAddr",ip);fields.put("vnp_CreateDate",now.format(f));
        fields.put("vnp_ExpireDate",(s.expires.isBefore(now.plusMinutes(30))?s.expires:now.plusMinutes(30)).format(f));
        var params=query(fields);
        return url+"?"+params+"&vnp_SecureHash="+sign(params);
    }
}
