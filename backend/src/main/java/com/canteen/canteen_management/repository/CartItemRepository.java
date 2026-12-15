package com.canteen.canteen_management.repository;

import com.canteen.canteen_management.entity.CartItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;

import java.util.List;
import java.util.Optional;

public interface CartItemRepository extends JpaRepository<CartItem, Long> {
    List<CartItem> findByCartIdOrderByMenuItemIdAsc(Long cartId);
    Optional<CartItem> findByCartIdAndMenuItemId(Long cartId, Long menuItemId);
    boolean existsByMenuItemId(Long menuItemId);

    @Modifying
    void deleteByCartId(Long cartId);
}
