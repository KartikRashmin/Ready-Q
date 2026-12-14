package com.canteen.canteen_management.service;

import com.canteen.canteen_management.dto.CartItemDto;
import com.canteen.canteen_management.entity.MenuItem;
import com.canteen.canteen_management.exception.BadRequestException;
import com.canteen.canteen_management.exception.ResourceNotFoundException;
import com.canteen.canteen_management.repository.MenuItemRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.*;

@Service
@RequiredArgsConstructor
public class CartService {

    private final MenuItemRepository menuItemRepository;

    // Cart stored in memory per user: userId -> list of cart items.
    // NOTE (Day 1 scope): still in-memory HashMap as before; DB-backed cart is Day 2.
    private final Map<Long, List<CartItemDto>> cartStore = new HashMap<>();

    public List<CartItemDto> getCart(Long userId) {
        return cartStore.getOrDefault(userId, new ArrayList<>());
    }

    public List<CartItemDto> addToCart(Long userId, CartItemDto dto) {
        if (dto == null || dto.getMenuItemId() == null) {
            throw new BadRequestException("Menu item is required");
        }
        if (dto.getQuantity() == null || dto.getQuantity() <= 0) {
            throw new BadRequestException("Quantity must be positive");
        }

        MenuItem item = menuItemRepository.findById(dto.getMenuItemId())
                .orElseThrow(() -> new ResourceNotFoundException("Menu item not found"));

        if (!Boolean.TRUE.equals(item.getAvailable())) {
            throw new BadRequestException("Item is not available");
        }

        List<CartItemDto> cart = cartStore.getOrDefault(userId, new ArrayList<>());

        Optional<CartItemDto> existing = cart.stream()
                .filter(i -> i.getMenuItemId().equals(dto.getMenuItemId()))
                .findFirst();

        if (existing.isPresent()) {
            existing.get().setQuantity(existing.get().getQuantity() + dto.getQuantity());
        } else {
            // Store a copy so later caller mutations of the request DTO cannot corrupt the cart.
            cart.add(new CartItemDto(dto.getMenuItemId(), dto.getQuantity()));
        }

        cartStore.put(userId, cart);
        return cart;
    }

    public List<CartItemDto> updateCartItem(Long userId, Long menuItemId, Integer quantity) {
        if (quantity == null) {
            throw new BadRequestException("Quantity is required");
        }

        List<CartItemDto> cart = cartStore.getOrDefault(userId, new ArrayList<>());

        if (quantity <= 0) {
            cart.removeIf(i -> i.getMenuItemId().equals(menuItemId));
        } else {
            cart.stream()
                    .filter(i -> i.getMenuItemId().equals(menuItemId))
                    .findFirst()
                    .ifPresent(i -> i.setQuantity(quantity));
        }

        cartStore.put(userId, cart);
        return cart;
    }

    public void clearCart(Long userId) {
        cartStore.remove(userId);
    }

    public BigDecimal getCartTotal(Long userId) {
        List<CartItemDto> cart = getCart(userId);
        BigDecimal total = BigDecimal.ZERO;

        for (CartItemDto item : cart) {
            if (item.getQuantity() == null || item.getQuantity() <= 0) {
                throw new BadRequestException("Quantity must be positive");
            }
            MenuItem menuItem = menuItemRepository.findById(item.getMenuItemId())
                    .orElseThrow(() -> new ResourceNotFoundException("Menu item not found"));
            // Server-side price only; client-supplied prices are never trusted.
            total = total.add(menuItem.getPrice()
                    .multiply(BigDecimal.valueOf(item.getQuantity())));
        }

        return total;
    }
}
