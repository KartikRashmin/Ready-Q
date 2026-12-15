package com.canteen.canteen_management.repository;

import com.canteen.canteen_management.entity.Order;
import com.canteen.canteen_management.entity.Payment;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Optional;

public interface PaymentRepository extends JpaRepository<Payment, Long> {
    Optional<Payment> findByOrderId(Long orderId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Payment p WHERE p.order.id = :orderId")
    Optional<Payment> findByOrderIdForUpdate(@Param("orderId") Long orderId);

    @Query("SELECT COALESCE(SUM(p.amount), 0) FROM Payment p "
            + "WHERE p.status = :status AND p.paidAt >= :start AND p.paidAt < :end")
    BigDecimal sumPaidBetween(@Param("status") Order.PaymentStatus status,
                               @Param("start") LocalDateTime start,
                               @Param("end") LocalDateTime end);
}
