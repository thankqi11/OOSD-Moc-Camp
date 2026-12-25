package vn.moccamp;

import org.salespointframework.accountancy.*;
import org.salespointframework.order.OrderEvents.*;
import org.springframework.beans.factory.support.BeanDefinitionRegistry;
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.context.annotation.*;
import org.springframework.context.event.EventListener;

@Configuration
class VndLedger {
    // Salespoint 11.0.0 subtracts canceled orders from ZERO_EURO. Keep the original currency.
    @Bean
    static BeanFactoryPostProcessor localCurrency(){
        return factory->{
            var registry=(BeanDefinitionRegistry)factory;
            for(var name:factory.getBeanNamesForType(AccountancyOrderEventListener.class,false,false))
                registry.removeBeanDefinition(name);
        };
    }
    private final Accountancy ledger;
    VndLedger(Accountancy ledger){this.ledger=ledger;}
    @EventListener
    public void on(OrderPaid event){
        var order=event.getOrder();
        ledger.add(OrderPaymentEntry.of(order,"Thu tiền "+order.getId()));
    }
    @EventListener
    public void on(OrderCanceled event){
        var order=event.getOrder();
        if(ledger.findAll(OrderPaymentEntry.class).stream().anyMatch(x->x.belongsTo(order)&&x.isRevenue())){
            ledger.add(new OrderPaymentEntry(order.getId(),order.getUserAccountIdentifier(),order.getTotal().negate(),
                "Hủy đơn "+order.getId(),order.getPaymentMethod()));
        }
    }
}
