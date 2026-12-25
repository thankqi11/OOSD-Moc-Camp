package vn.moccamp;

import java.util.*;
import static vn.moccamp.ApiErrors.check;
import vn.moccamp.Products.Item;

final class Suggestions {
    record Kit(String label,Map<String,Integer> items,int capacity,long price,long grams){}
    private record Choice(long cost,long weight,Map<String,Integer> lines){
        Choice plus(Item item,int qty){
            var next=new LinkedHashMap<>(lines);
            next.put(item.sku(),qty);
            return new Choice(cost+qty*item.price(),weight+(long)qty*item.grams(),next);
        }
    }
    private static final Comparator<Choice> CHEAP=Comparator.comparingLong(Choice::cost).thenComparingLong(Choice::weight);
    private static final Comparator<Choice> LIGHT=Comparator.comparingLong(Choice::weight).thenComparingLong(Choice::cost);

    // As price rises, weight must fall. Only adjacent costs can change the frontier.
    private static final class Frontier extends TreeMap<Long,Choice>{
        void combine(Choice a,Choice b){
            long cost=a.cost+b.cost,weight=a.weight+b.weight;
            var lower=floorEntry(cost);
            if(lower!=null && lower.getValue().weight<=weight)return;
            var it=tailMap(cost,true).values().iterator();
            while(it.hasNext()){
                if(it.next().weight<weight)break;
                it.remove();
            }
            var lines=new LinkedHashMap<>(a.lines);
            lines.putAll(b.lines);
            put(cost,new Choice(cost,weight,lines));
        }
    }
    private static final Choice EMPTY=new Choice(0,0,Map.of());
    private record Key(List<Item> snapshot,int people,String activity){}
    // Pricing, activation and availability are all part of the key.
    private static final java.util.concurrent.ConcurrentMap<Key,NavigableMap<Integer,Frontier>> cache=
        new java.util.concurrent.ConcurrentHashMap<>();

    private static NavigableMap<Integer,Frontier> plan(Key key){
        int n=key.people;
        var options=new TreeMap<Integer,Frontier>();
        var previous=new Frontier();
        previous.put(0L,EMPTY);
        for(String kind:List.of("bag","light","bottle","tent")){
            boolean tent=kind.equals("tent");
            var dp=new TreeMap<Integer,Frontier>();
            dp.computeIfAbsent(0,k->new Frontier()).put(0L,EMPTY);
            for(var item:key.snapshot){
                if(!kind.equals(item.kind()))continue;
                int size=tent?(int)item.spec():1;
                for(int used=n-1;used>=0;used--){
                    if(!dp.containsKey(used))continue;
                    int max=Math.min(item.stock(),(n-used+size-1)/size);
                    for(int q=1;q<=max;q++){
                        var part=EMPTY.plus(item,q);
                        var dest=dp.computeIfAbsent(used+q*size,k->new Frontier());
                        for(var base:dp.get(used).values())dest.combine(base,part);
                    }
                }
            }
            if(dp.ceilingKey(n)==null)return options;
            // Compose only complete groups. Extra tent space is useful only if cheaper.
            long cheapest=Long.MAX_VALUE;
            for(var entry:dp.tailMap(n).entrySet()){
                if(entry.getValue().firstKey()>=cheapest)continue;
                cheapest=entry.getValue().firstKey();
                var next=new Frontier();
                for(var a:previous.values())for(var b:entry.getValue().values())next.combine(a,b);
                if(tent)options.put(entry.getKey(),next);
                else previous=next;
            }
        }
        return options;
    }
    static List<Kit> build(List<Item> all,int n,String activity,long budget){
        check(n>=1&&n<=20&&Products.ACTIVITIES.contains(activity)&&budget>=0,"Chọn từ 1 đến 20 người, hoạt động và ngân sách hợp lệ.");
        var available=all.stream().filter(i->i.active()&&i.stock()>0&&i.activities().contains(activity)).toList();
        if(cache.size()>=96)cache.clear();
        var plans=cache.computeIfAbsent(new Key(available,n,activity),Suggestions::plan);
        long limit=budget>0?budget:Long.MAX_VALUE;
        var feasible=plans.entrySet().stream().filter(e->e.getValue().firstKey()<=limit).findFirst();
        if(feasible.isEmpty())return List.of();
        int capacity=feasible.get().getKey();
        var previous=feasible.get().getValue().headMap(limit,true).values();
        var cheap=Collections.min(previous,CHEAP);
        var light=Collections.min(previous,LIGHT);
        double rangeCost=Math.max(1,light.cost-cheap.cost), rangeWeight=Math.max(1,cheap.weight-light.weight);
        var middle=Collections.min(previous,Comparator.comparingDouble((Choice c)->
            Math.hypot((c.cost-cheap.cost)/rangeCost,(c.weight-light.weight)/rangeWeight)).thenComparing(CHEAP));
        var labels=new LinkedHashMap<Choice,String>();
        labels.put(cheap,"Tiết kiệm nhất");labels.putIfAbsent(light,"Nhẹ nhất");labels.putIfAbsent(middle,"Cân bằng");
        var kits=new ArrayList<Kit>();
        for(var entry:labels.entrySet()){
            var c=entry.getKey();
            kits.add(new Kit(entry.getValue(),c.lines,capacity,c.cost,c.weight));
        }
        return kits;
    }
}
