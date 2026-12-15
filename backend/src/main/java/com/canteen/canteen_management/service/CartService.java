package com.canteen.canteen_management.service;

import com.canteen.canteen_management.dto.CartItemDto;
import com.canteen.canteen_management.dto.CartItemResponse;
import com.canteen.canteen_management.dto.CartResponse;
import com.canteen.canteen_management.entity.Cart;
import com.canteen.canteen_management.entity.CartItem;
import com.canteen.canteen_management.entity.DailyMenu;
import com.canteen.canteen_management.entity.DailyMenuItem;
import com.canteen.canteen_management.entity.MenuItem;
import com.canteen.canteen_management.exception.BadRequestException;
import com.canteen.canteen_management.exception.ResourceNotFoundException;
import com.canteen.canteen_management.repository.CartItemRepository;
import com.canteen.canteen_management.repository.CartRepository;
import com.canteen.canteen_management.repository.DailyMenuItemRepository;
import com.canteen.canteen_management.repository.DailyMenuRepository;
import com.canteen.canteen_management.repository.MenuItemRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class CartService {

    private final CartRepository cartRepository;
    private final CartItemRepository cartItemRepository;
    private final MenuItemRepository menuItemRepository;
    private final DailyMenuRepository dailyMenuRepository;
    private final DailyMenuItemRepository dailyMenuItemRepository;
    private final com.canteen.canteen_management.repository.UserRepository userRepository;

    @Transactional(readOnly = true)
    public CartResponse getCart(Long userId) {
        return cartRepository.findByUserId(userId)
                .map(cart -> toResponse(cartItemRepository.findByCartIdOrderByMenuItemIdAsc(cart.getId())))
                .orElseGet(CartResponse::empty);
    }

    @Transactional
    public CartResponse addToCart(Long userId, CartItemDto dto) {
        if (dto == null || dto.getMenuItemId() == null) {
            throw new BadRequestException("Menu item is required");
        }
        if (dto.getQuantity() == null || dto.getQuantity() <= 0) {
            throw new BadRequestException("Quantity must be positive");
        }

        MenuItem menuItem = menuItemRepository.findById(dto.getMenuItemId())
                .orElseThrow(() -> new ResourceNotFoundException("Menu item not found"));

        if (!Boolean.TRUE.equals(menuItem.getAvailable())) {
            throw new BadRequestException("Item is not available");
        }

        Cart cart = getOrCreateCart(userId);
        CartItem item = cartItemRepository.findByCartIdAndMenuItemId(cart.getId(), menuItem.getId())
                .orElseGet(() -> CartItem.builder()
                        .cart(cart)
                        .menuItem(menuItem)
                        .quantity(0)
                        .build());
        item.setQuantity(item.getQuantity() + dto.getQuantity());
        cartItemRepository.save(item);

        return toResponse(cartItemRepository.findByCartIdOrderByMenuItemIdAsc(cart.getId()));
    }

    @Transactional
    public CartResponse updateCartItem(Long userId, Long menuItemId, Integer quantity) {
        if (quantity == null || quantity <= 0) {
            throw new BadRequestException("Quantity must be positive; use DELETE to remove an item");
        }

        Cart cart = cartRepository.findByUserIdForUpdate(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Cart item not found"));
        CartItem item = cartItemRepository.findByCartIdAndMenuItemId(cart.getId(), menuItemId)
                .orElseThrow(() -> new ResourceNotFoundException("Cart item not found"));

        item.setQuantity(quantity);
        cartItemRepository.save(item);
        return toResponse(cartItemRepository.findByCartIdOrderByMenuItemIdAsc(cart.getId()));
    }

    @Transactional
    public CartResponse removeCartItem(Long userId, Long menuItemId) {
        Cart cart = cartRepository.findByUserIdForUpdate(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Cart item not found"));
        CartItem item = cartItemRepository.findByCartIdAndMenuItemId(cart.getId(), menuItemId)
                .orElseThrow(() -> new ResourceNotFoundException("Cart item not found"));

        cartItemRepository.delete(item);
        return toResponse(cartItemRepository.findByCartIdOrderByMenuItemIdAsc(cart.getId()));
    }

    @Transactional
    public void clearCart(Long userId) {
        // Locked variant so a standalone clear also serializes against checkout/mutations.
        cartRepository.findByUserIdForUpdate(userId)
                .ifPresent(cart -> cartItemRepository.deleteByCartId(cart.getId()));
    }

    @Transactional(readOnly = true)
    public BigDecimal getCartTotal(Long userId) {
        return getCart(userId).totalAmount();
    }

    // Used by checkout: items sorted by menuItemId ascending (deadlock-order contract).
    @Transactional(readOnly = true)
    public List<CartItem> getCartItemsSorted(Long userId) {
        return cartRepository.findByUserId(userId)
                .map(cart -> cartItemRepository.findByCartIdOrderByMenuItemIdAsc(cart.getId()))
                .orElseGet(List::of);
    }

    private Cart getOrCreateCart(Long userId) {
        // Lock the cart row when it exists so mutations serialize against checkout (H1).
        // First creation still races on carts.user_id unique (deferred M1) — accept 409 there.
        // Cart.user is a required FK; a reference by id avoids a redundant user lookup.
        return cartRepository.findByUserIdForUpdate(userId)
                .orElseGet(() -> cartRepository.save(Cart.builder()
                        .user(userRepository.getReferenceById(userId))
                        .build()));
    }

    private CartResponse toResponse(List<CartItem> items) {
        Map<Long, DailyMenuItem> todayItems = todayMenuItemMap();
        BigDecimal total = BigDecimal.ZERO;
        int itemCount = 0;
        List<CartItemResponse> responses = new java.util.ArrayList<>();

        for (CartItem item : items) {
            MenuItem menuItem = item.getMenuItem();
            BigDecimal lineTotal = menuItem.getPrice().multiply(BigDecimal.valueOf(item.getQuantity()));
            total = total.add(lineTotal);
            itemCount += item.getQuantity();

            DailyMenuItem todayItem = todayItems.get(menuItem.getId());
            boolean availableToday = todayItem != null
                    && Boolean.TRUE.equals(todayItem.getAvailable())
                    && Boolean.TRUE.equals(menuItem.getAvailable());
            int stock = todayItem != null && todayItem.getStockQuantity() != null
                    ? todayItem.getStockQuantity() : 0;

            responses.add(new CartItemResponse(
                    menuItem.getId(),
                    menuItem.getName(),
                    menuItem.getPrice(),
                    item.getQuantity(),
                    lineTotal,
                    availableToday,
                    stock));
        }
        return new CartResponse(responses, total, itemCount);
    }

    private Map<Long, DailyMenuItem> todayMenuItemMap() {
        return dailyMenuRepository.findByMenuDate(LocalDate.now())
                .filter(menu -> menu.getStatus() == DailyMenu.Status.PUBLISHED)
                .map(menu -> dailyMenuItemRepository.findByDailyMenuIdOrderByMenuItemIdAsc(menu.getId())
                        .stream().collect(Collectors.toMap(i -> i.getMenuItem().getId(), i -> i)))
                .orElseGet(Map::of);
    }
}
