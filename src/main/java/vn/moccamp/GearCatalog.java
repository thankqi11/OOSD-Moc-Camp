package vn.moccamp;

import org.salespointframework.catalog.Catalog;
import java.util.Optional;

public interface GearCatalog extends Catalog<Gear> {
    Optional<Gear> findBySku(String sku);
}
