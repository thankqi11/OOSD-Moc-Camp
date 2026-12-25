package vn.moccamp;

import org.junit.jupiter.api.Test;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import vn.moccamp.Products.Item;

class SuggestionsTest {
    static Item item(String sku,String kind,int stock,int cap,long price,int grams){
        return new Item(sku,sku,kind,price,grams,cap,List.of("Dã ngoại"),stock,2,0,true,"");
    }
    static List<Item> sample(){
        return new ArrayList<>(List.of(item("2","tent",1,2,50,1500),item("3","tent",1,3,60,2100),
            item("6","tent",1,6,80,4800),item("B","bag",5,0,10,800),
            item("L","light",5,100,10,200),item("W","bottle",5,1,10,150)));
    }
    @Test void coversEveryPerson(){
        var kit=Suggestions.build(sample(),5,"Dã ngoại",0).getFirst();
        assertEquals(5,kit.capacity());assertEquals(260,kit.price());assertEquals(9350,kit.grams());
        assertEquals(Map.of("2",1,"3",1,"B",5,"L",5,"W",5),kit.items());
    }
    @Test void budgetCanRequireASparePlace(){
        var kit=Suggestions.build(sample(),5,"Dã ngoại",230).getFirst();
        assertEquals(6,kit.capacity());
        assertTrue(Suggestions.build(sample(),5,"Dã ngoại",229).isEmpty());
    }
    @Test void stockAndActivityAreMandatory(){
        var sample=sample();
        assertTrue(Suggestions.build(sample,5,"Biển",0).isEmpty());
        assertFalse(Suggestions.build(sample,5,"Dã ngoại",0).isEmpty());
        sample.set(3,item("B","bag",4,0,10,800));
        assertTrue(Suggestions.build(sample,5,"Dã ngoại",0).isEmpty());
        for(int n:List.of(0,21))assertThrows(IllegalArgumentException.class,()->Suggestions.build(sample,n,"Biển",0));
    }
    @Test void extremesAndBalanceAreDistinct(){
        var set=sample();set.add(item("UL","bag",5,0,20,400));
        var kits=Suggestions.build(set,5,"Dã ngoại",0);
        assertEquals(3,kits.size());assertEquals(260,kits.getFirst().price());
        assertEquals(7350,kits.get(1).grams());
        assertTrue(kits.getLast().price()>260 && kits.getLast().price()<310);
    }
    @Test void gatewayDetectsChangedAmount(){
        var gate=new VnPay();gate.tmn="TEST";gate.secret="local-test-only";
        var p=new HashMap<>(Map.of("vnp_TmnCode","TEST","vnp_Amount","30000","vnp_OrderInfo","Don hang MC01"));
        p.put("vnp_SecureHash",gate.sign(VnPay.query(p)));
        assertTrue(gate.valid(p));p.put("vnp_Amount","40000");assertFalse(gate.valid(p));
    }
}
