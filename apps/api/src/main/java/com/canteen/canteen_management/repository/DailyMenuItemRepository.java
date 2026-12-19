package com.canteen.canteen_management.repository;

import com.canteen.canteen_management.entity.DailyMenuItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface DailyMenuItemRepository extends JpaRepository<DailyMenuItem, Long> {
    List<DailyMenuItem> findByDailyMenuIdOrderByMenuItemIdAsc(Long dailyMenuId);
    Optional<DailyMenuItem> findByDailyMenuIdAndMenuItemId(Long dailyMenuId, Long menuItemId);
    boolean existsByMenuItemId(Long menuItemId);
    long countByDailyMenuId(Long dailyMenuId);

    // Atomic conditional decrement: the UPDATE takes a row lock until tx end, so concurrent
    // checkouts serialize on the row and the loser re-evaluates stock_quantity >= :qty (0 rows).
    @Modifying
    @Query("UPDATE DailyMenuItem d SET d.stockQuantity = d.stockQuantity - :qty "
            + "WHERE d.dailyMenu.id = :dailyMenuId AND d.menuItem.id = :menuItemId "
            + "AND d.available = true AND d.stockQuantity >= :qty")
    int decrementStock(@Param("dailyMenuId") Long dailyMenuId,
                         @Param("menuItemId") Long menuItemId,
                         @Param("qty") int qty);

    // Cancel-restock: unconditional add-back for an order's snapshot quantities.
    @Modifying
    @Query("UPDATE DailyMenuItem d SET d.stockQuantity = d.stockQuantity + :qty "
            + "WHERE d.dailyMenu.id = :dailyMenuId AND d.menuItem.id = :menuItemId")
    int restoreStock(@Param("dailyMenuId") Long dailyMenuId,
                       @Param("menuItemId") Long menuItemId,
                       @Param("qty") int qty);
}
