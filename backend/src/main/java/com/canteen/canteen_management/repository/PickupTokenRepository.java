package com.canteen.canteen_management.repository;

import com.canteen.canteen_management.entity.PickupToken;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

public interface PickupTokenRepository extends JpaRepository<PickupToken, Long> {
    Optional<PickupToken> findByOrderId(Long orderId);
    Optional<PickupToken> findByCode(String code);
    boolean existsByCode(String code);
    List<PickupToken> findByOrderIdIn(Collection<Long> orderIds);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM PickupToken t WHERE t.order.id = :orderId")
    Optional<PickupToken> findByOrderIdForUpdate(@Param("orderId") Long orderId);

    default Map<Long, String> codesByOrderId(Collection<Long> orderIds) {
        return findByOrderIdIn(orderIds).stream()
                .collect(Collectors.toMap(t -> t.getOrder().getId(), PickupToken::getCode));
    }
}
