package vn.moccamp;

import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.context.annotation.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.transaction.support.TransactionTemplate;
import java.util.*;
import static vn.moccamp.Products.*;

@Configuration
class Seed {
    @Bean
    SmartInitializingSingleton initialize(Accounts a,Products p,Sales sales,TransactionTemplate tx,
            @Value("${store.admin}") String email,@Value("${store.admin-password}") String password,
            @Value("${store.demo}") boolean demo,@Value("${server.address}") String bind){
        return ()->tx.executeWithoutResult(status->{
            if(demo&&!List.of("127.0.0.1","localhost","::1").contains(bind))
                throw new IllegalStateException("Chế độ thử chỉ được phép chạy trên máy cục bộ.");
            if(demo&&a.gatewayConfigured())
                throw new IllegalStateException("Vui lòng tắt chế độ thử trước khi cấu hình cổng VNPAY.");
            if(a.initialized()){sales.upgradeReceipts();return;}
            if(!demo&&password.isBlank())throw new IllegalStateException("Cần cấu hình ADMIN_PASSWORD khi cài đặt.");
            String sample="MocCamp@12";
            a.create(new Accounts.Input(null,email,"Quản trị viên",null,password.isBlank()?sample:password,"0900000000","",true),"ADMIN",true);
            if(!demo)return;
            var names=List.of("Minh Anh","Ngọc Lan","Hoàng Nam","Thanh Huy");
            var ids=List.of("khach","banhang","kho","quanly");
            for(int i=0;i<4;i++)a.create(new Accounts.Input(null,ids.get(i)+"@moccamp.vn",names.get(i),null,
                    sample,"090000000"+(i+1),i==0?"12 Nguyễn Huệ, Quy Nhơn":"",true),ROLES.get(i),true);
            String[] titles={"Lều đôi Sunset 2P","Túi ngủ Pine Forest","Đèn pin Trail Pro","Bình giữ nhiệt Moss",
                "Lều gia đình Dune 6P","Túi ngủ Lake Blue","Đèn pin Night Trek","Bình nước Coral",
                "Lều Alpine 3P","Túi ngủ Summit Lite","Đèn pin Ranger Mini","Bình nước Sky Lite",
                "Lều Ocean 4P","Túi ngủ Terra","Đèn pin Beam Inox","Bình giữ nhiệt Glacier"};
            int[] cost={1290,690,395,320,3490,450,220,195,1980,990,560,385,2150,560,295,250};
            int[] grams={2100,1080,172,360,6100,1450,232,265,2550,685,98,140,4600,1210,205,410};
            double[] spec={2,5,1000,0.75,6,12,650,0.6,3,-5,1200,0.75,4,8,800,1};
            String[] desc={"Hai lớp vải chống mưa, cửa lưới thoáng khí và khung nhôm gấp gọn. Dành cho những đêm nghỉ bên hồ.",
                "Lớp lót mềm, mũ ôm đầu và khóa kéo hai chiều giữ ấm trong đêm se lạnh.",
                "Thân hợp kim chống trượt, ba mức sáng và cổng sạc USB-C cho hành trình dài.",
                "Thép không gỉ hai lớp, nắp kín có quai xách. Giữ nước mát suốt buổi đi bộ.",
                "Mái hiên rộng tạo khoảng râm trước lều, vách đứng giúp cả nhà sinh hoạt thoải mái.",
                "Dáng rộng, đệm bông nhẹ cho tiết trời mát. Có túi nén tiện mang theo.",
                "Chùm sáng tập trung, nút bấm đuôi dễ dùng khi đeo găng.",
                "Bình nhẹ màu san hô, miệng rộng dễ làm sạch và thêm đá.",
                "Khung bắt chéo chịu gió, lều trong thoáng khí và khoang để giày riêng.",
                "Dáng kén ôm sát cơ thể, lớp cách nhiệt nhẹ dành cho đêm lạnh trên núi.",
                "Đèn bỏ túi với chùm sáng rộng, sạc nhanh và chế độ báo hiệu.",
                "Thân bình siêu nhẹ, móc treo balô và nắp khóa chống rò nước.",
                "Hai cửa lớn đón gió, đáy chống thấm và lớp phủ che nắng.",
                "Túi ngủ màu đất nung, mặt trong mềm và cổ điều chỉnh độ rộng.",
                "Vỏ kim loại bền, vòng chỉnh tiêu cự và dây đeo cổ tay.",
                "Bình inox dung tích lớn, thân hai lớp hạn chế đọng nước bên ngoài."};
            for(int k=0;k<16;k++){
                var acts=(k==4||k==12)?List.of("Gia đình","Dã ngoại","Biển"):ACTIVITIES;
                p.save(new Item(List.of("LEU","TUI","DEN","BIN").get(k%4)+"00"+(k/4+1),titles[k],
                    KINDS.get(k%4),cost[k]*1000L,grams[k],spec[k],acts,k==12?3:28+k,5,k,true,desc[k]),true,"Mộc Camp");
            }
        });
    }
    static final List<String> ROLES=Accounts.ROLES;
}
