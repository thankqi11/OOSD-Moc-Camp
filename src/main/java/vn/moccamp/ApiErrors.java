package vn.moccamp;

import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.dao.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice
class ApiErrors {
    static void check(boolean ok,String message){if(!ok)throw new IllegalArgumentException(message);}
    static String str(String s){return s==null?"":s.strip();}
    static String required(String s,String field){
        check(!str(s).isBlank()&&str(s).length()<=255,field+" cần từ 1 đến 255 ký tự.");
        return str(s);
    }
    static String phone(String s){check(str(s).matches("[0-9]{10}"),"Số điện thoại cần 10 chữ số.");return str(s);}
    static String email(String s){
        String e=required(s,"Email").toLowerCase(java.util.Locale.ROOT);
        check(e.length()<=120 && e.indexOf('@')<=64 && !e.contains("..") &&
            e.matches("[a-z0-9_%+'-]+(?:[.][a-z0-9_%+'-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?[.])+[a-z]{2,63}"),"Email chưa hợp lệ.");
        return e;
    }
    @ExceptionHandler(IllegalArgumentException.class)
    ResponseEntity<?> invalid(IllegalArgumentException e){return ResponseEntity.badRequest().body(Map.of("message",e.getMessage()));}
    @ExceptionHandler({HttpMessageNotReadableException.class,MethodArgumentTypeMismatchException.class})
    ResponseEntity<?> malformed(){return ResponseEntity.badRequest().body(Map.of("message","Vui lòng kiểm tra kiểu dữ liệu và các trường bắt buộc."));}
    @ExceptionHandler({DataIntegrityViolationException.class,ConcurrencyFailureException.class})
    ResponseEntity<?> conflict(){return ResponseEntity.status(409).body(Map.of("message","Dữ liệu trùng hoặc đã thay đổi. Vui lòng tải lại."));}
    @ExceptionHandler(Forbidden.class)
    ResponseEntity<?> denied(){return ResponseEntity.status(403).body(Map.of("message","Bạn không có quyền thực hiện thao tác này."));}
}
class Forbidden extends RuntimeException {}
