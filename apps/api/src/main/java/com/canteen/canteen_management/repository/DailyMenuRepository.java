package com.canteen.canteen_management.repository;

import com.canteen.canteen_management.entity.DailyMenu;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Optional;

public interface DailyMenuRepository extends JpaRepository<DailyMenu, Long> {
    Optional<DailyMenu> findByMenuDate(LocalDate menuDate);

    // Checkout lock (M2): FOR SHARE on today's menu row. Concurrent checkouts (different
    // students) hold compatible share locks and still run in parallel, while an admin
    // unpublish/edit (UPDATE of daily_menus) waits until active checkouts finish.
    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("SELECT d FROM DailyMenu d WHERE d.menuDate = :menuDate")
    Optional<DailyMenu> findByMenuDateForShare(@Param("menuDate") LocalDate menuDate);
}
