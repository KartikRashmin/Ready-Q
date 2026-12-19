package com.canteen.canteen_management.service;

import com.canteen.canteen_management.dto.OrderRequestDto;
import com.canteen.canteen_management.dto.OrderResponse;
import com.canteen.canteen_management.entity.*;
import com.canteen.canteen_management.exception.BadRequestException;
import com.canteen.canteen_management.exception.ConflictException;
import com.canteen.canteen_management.exception.ResourceNotFoundException;
import com.canteen.canteen_management.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

@Service
@RequiredArgsConstructor
public class OrderService {

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final UserRepository userRepository;
    private final CartService cartService;
    private final CartRepository cartRepository;
    private final DailyMenuRepository dailyMenuRepository;
    private final DailyMenuItemRepository dailyMenuItemRepository;
    private final PaymentService paymentService;
    private final PickupService pickupService;

    // Single transaction: lock cart row (H1) -> re-read items under lock -> FOR SHARE today's
    // menu (M2) -> sorted atomic stock decrements -> server-priced total + snapshots ->
    // order/items -> cart clear. Any ConflictException rolls everything back (stock restored).
    // READ_COMMITTED pinned explicitly (L-B): the H1 loser-re-read-after-cart-lock argument
    // relies on per-statement snapshots seeing the winner's committed cart clear.
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public OrderResponse placeOrder(Long userId, OrderRequestDto dto) {
        // H1: FOR UPDATE on the cart row serializes same-user double-clicks; the loser blocks
        // here until the winner commits, then re-reads the (now empty) cart and gets 400.
        if (cartRepository.findByUserIdForUpdate(userId).isEmpty()) {
            throw new BadRequestException("Cart is empty");
        }
        List<CartItem> cartItems = new ArrayList<>(cartService.getCartItemsSorted(userId));

        if (cartItems.isEmpty()) {
            throw new BadRequestException("Cart is empty");
        }

        // M2: FOR SHARE on today's menu row — parallel across students, but an admin
        // unpublish/edit (UPDATE daily_menus) waits for active checkouts to finish.
        DailyMenu todayMenu = dailyMenuRepository.findByMenuDateForShare(LocalDate.now())
                .filter(menu -> menu.getStatus() == DailyMenu.Status.PUBLISHED)
                .orElseThrow(() -> new ConflictException("Today's menu is not published yet"));

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));

        // Deadlock avoidance: acquire row locks (via conditional UPDATE) in ascending
        // menuItemId order, regardless of cart insertion order.
        cartItems.sort(Comparator.comparing(item -> item.getMenuItem().getId()));

        BigDecimal total = BigDecimal.ZERO;
        List<OrderItem> orderItems = new ArrayList<>();

        // Order entity is built after the loop so failed decrements never persist anything;
        // the transaction rollback would discard it anyway, but this keeps intent clear.
        for (CartItem cartItem : cartItems) {
            MenuItem menuItem = cartItem.getMenuItem();
            if (menuItem == null) {
                throw new ResourceNotFoundException("Menu item not found");
            }
            if (cartItem.getQuantity() == null || cartItem.getQuantity() <= 0) {
                throw new BadRequestException("Quantity must be positive");
            }
            if (!Boolean.TRUE.equals(menuItem.getAvailable())) {
                throw new ConflictException("Item is not available: " + menuItem.getName());
            }

            int rowsUpdated = dailyMenuItemRepository.decrementStock(
                    todayMenu.getId(), menuItem.getId(), cartItem.getQuantity());
            if (rowsUpdated != 1) {
                throw new ConflictException(
                        "Insufficient stock or item unavailable today: " + menuItem.getName());
            }

            total = total.add(menuItem.getPrice().multiply(BigDecimal.valueOf(cartItem.getQuantity())));
            orderItems.add(OrderItem.builder()
                    .menuItem(menuItem)
                    .itemName(menuItem.getName()) // name snapshot
                    .quantity(cartItem.getQuantity())
                    .unitPrice(menuItem.getPrice()) // price snapshot
                    .build());
        }

        Order order = Order.builder()
                .user(user)
                .dailyMenu(todayMenu)
                .totalPrice(total)
                .status(Order.OrderStatus.PLACED)
                .paymentStatus(Order.PaymentStatus.UNPAID)
                .paymentMethod(dto.getPaymentMethod())
                .notes(dto.getNotes())
                .build();

        Order savedOrder = orderRepository.saveAndFlush(order);
        orderItems.forEach(item -> item.setOrder(savedOrder));
        List<OrderItem> savedItems = orderItemRepository.saveAll(orderItems);
        savedOrder.setOrderItems(savedItems);

        // Day 3: unpaid payment row + opaque pickup token, created in the same transaction.
        paymentService.createUnpaidPayment(savedOrder, dto.getPaymentMethod());
        var pickupToken = pickupService.createTokenForOrder(savedOrder);

        cartService.clearCart(userId);

        return OrderResponse.from(savedOrder, pickupToken.getCode());
    }

    @Transactional
    public OrderResponse paySimulated(Long orderId, Long userId) {
        Order order = paymentService.paySimulated(orderId, userId);
        return OrderResponse.from(order, pickupService.tokenCodeFor(order));
    }

    @Transactional
    public OrderResponse cancelOrder(Long orderId, Long userId) {
        Order order = orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found"));
        if (order.getUser() == null || !userId.equals(order.getUser().getId())) {
            throw new ResourceNotFoundException("Order not found");
        }
        Order cancelled = paymentService.cancelLockedOrder(order);
        return OrderResponse.from(cancelled, pickupService.tokenCodeFor(cancelled));
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> getUserOrders(Long userId) {
        List<Order> orders = orderRepository.findWithItemsByUserIdOrderByCreatedAtDesc(userId);
        var tokenCodes = pickupService.tokenCodesFor(orders);
        return orders.stream()
                .map(order -> OrderResponse.from(order, tokenCodes.get(order.getId())))
                .toList();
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

        return OrderResponse.from(order, pickupService.tokenCodeFor(order));
    }
}
