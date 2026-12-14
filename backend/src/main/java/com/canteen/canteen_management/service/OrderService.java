package com.canteen.canteen_management.service;

import com.canteen.canteen_management.dto.CartItemDto;
import com.canteen.canteen_management.dto.OrderRequestDto;
import com.canteen.canteen_management.dto.OrderResponse;
import com.canteen.canteen_management.entity.*;
import com.canteen.canteen_management.exception.BadRequestException;
import com.canteen.canteen_management.exception.ResourceNotFoundException;
import com.canteen.canteen_management.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class OrderService {

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final MenuItemRepository menuItemRepository;
    private final UserRepository userRepository;
    private final CartService cartService;

    @Transactional
    public OrderResponse placeOrder(Long userId, OrderRequestDto dto) {
        List<CartItemDto> cartItems = cartService.getCart(userId);

        if (cartItems.isEmpty()) {
            throw new BadRequestException("Cart is empty");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        // Total is computed from server-side prices only (see CartService.getCartTotal).
        BigDecimal total = cartService.getCartTotal(userId);

        // paymentStatus intentionally not set from the client: @PrePersist defaults it to UNPAID.
        // Payment confirmation must stay separate from order placement (AGENTS rule 3).
        Order order = Order.builder()
                .user(user)
                .totalPrice(total)
                .status(Order.OrderStatus.PLACED)
                .paymentStatus(Order.PaymentStatus.UNPAID)
                .paymentMethod(dto.getPaymentMethod())
                .notes(dto.getNotes())
                .build();

        Order savedOrder = orderRepository.save(order);

        List<OrderItem> orderItems = new ArrayList<>();
        for (CartItemDto cartItem : cartItems) {
            if (cartItem.getQuantity() == null || cartItem.getQuantity() <= 0) {
                throw new BadRequestException("Quantity must be positive");
            }
            MenuItem menuItem = menuItemRepository.findById(cartItem.getMenuItemId())
                    .orElseThrow(() -> new ResourceNotFoundException("Menu item not found"));

            // Re-check availability at checkout: it may have changed since cart-add.
            if (!Boolean.TRUE.equals(menuItem.getAvailable())) {
                throw new BadRequestException("Item is not available: " + menuItem.getName());
            }

            OrderItem orderItem = OrderItem.builder()
                    .order(savedOrder)
                    .menuItem(menuItem)
                    .itemName(menuItem.getName()) // name snapshot
                    .quantity(cartItem.getQuantity())
                    .unitPrice(menuItem.getPrice()) // price snapshot
                    .build();

            orderItems.add(orderItem);
        }

        List<OrderItem> savedItems = orderItemRepository.saveAll(orderItems);
        savedOrder.setOrderItems(savedItems);

        cartService.clearCart(userId);

        return OrderResponse.from(savedOrder);
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> getUserOrders(Long userId) {
        return orderRepository.findWithItemsByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(OrderResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public OrderResponse getOrderByIdForUser(Long orderId, Long userId) {
        Order order = orderRepository.findWithItemsById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found"));

        // IDOR guard: students may only read their own orders. 404 (not 403) avoids
        // confirming that another user's order id exists.
        if (order.getUser() == null || !userId.equals(order.getUser().getId())) {
            throw new ResourceNotFoundException("Order not found");
        }

        return OrderResponse.from(order);
    }
}
