package com.canteen.canteen_management.repository;

import com.canteen.canteen_management.entity.Order;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.canteen.canteen_management.entity.Order;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface OrderRepository extends JpaRepository<Order, Long> {
    List<Order> findByUserId(Long userId);
    List<Order> findByStatus(Order.OrderStatus status);
    List<Order> findByUserIdOrderByCreatedAtDesc(Long userId);


    @EntityGraph(attributePaths = {"orderItems", "orderItems.menuItem", "user"})
    List<Order> findAllByOrderByCreatedAtAsc();

    @EntityGraph(attributePaths = {"orderItems", "orderItems.menuItem", "user"})
    List<Order> findAll();

    @EntityGraph(attributePaths = "orderItems")
    Optional<Order> findWithItemsById(Long id);

    @EntityGraph(attributePaths = "orderItems")
    List<Order> findWithItemsByUserIdOrderByCreatedAtDesc(Long userId);

    // Order-row lock used by pay/cancel/verify/status-transition paths to serialize
    // lifecycle changes on a single order (global lock order: order -> token/payment -> stock).
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM Order o WHERE o.id = :id")
    Optional<Order> findByIdForUpdate(@Param("id") Long id);

    long countByCreatedAtGreaterThanEqualAndCreatedAtLessThan(LocalDateTime start, LocalDateTime end);
    long countByStatusAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(
            Order.OrderStatus status, LocalDateTime start, LocalDateTime end);
}