package com.canteen.canteen_management.service;

import com.canteen.canteen_management.dto.PickupVerifyResponse;
import com.canteen.canteen_management.entity.Order;
import com.canteen.canteen_management.entity.PickupToken;
import com.canteen.canteen_management.exception.ConflictException;
import com.canteen.canteen_management.exception.ResourceNotFoundException;
import com.canteen.canteen_management.repository.OrderRepository;
import com.canteen.canteen_management.repository.PickupTokenRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class PickupService {

    // 32 unambiguous symbols (no 0/O/1/I) -> 6 chars ≈ 30 bits. Codes are short-lived,
    // single-use, and only usable while the order is READY+PAID at the counter.
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final int CODE_LENGTH = 6;
    private static final int MAX_GENERATION_ATTEMPTS = 10;

    private final PickupTokenRepository pickupTokenRepository;
    private final OrderRepository orderRepository;
    private final SecureRandom secureRandom = new SecureRandom();

    @Transactional
    public PickupToken createTokenForOrder(Order order) {
        for (int attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt++) {
            String code = generateCode();
            if (!pickupTokenRepository.existsByCode(code)) {
                return pickupTokenRepository.save(PickupToken.builder()
                        .order(order)
                        .code(code)
                        .status(PickupToken.Status.ACTIVE)
                        .build());
            }
        }
        // The pre-check loop only handles collisions with already-committed codes: two
        // concurrent checkouts can both pass it for the same fresh code, in which case the
        // loser's INSERT blocks on the unique index and fails its whole checkout with a
        // constraint violation (safe rollback, client retries). Exhausting the loop likewise
        // fails the checkout rather than reusing a code.
        throw new ConflictException("Could not generate a unique pickup token; please retry");
    }

    private String generateCode() {
        StringBuilder code = new StringBuilder("RQ-");
        for (int i = 0; i < CODE_LENGTH; i++) {
            code.append(ALPHABET.charAt(secureRandom.nextInt(ALPHABET.length())));
        }
        return code.toString();
    }

    @Transactional(readOnly = true)
    public String tokenCodeFor(Order order) {
        return pickupTokenRepository.findByOrderId(order.getId())
                .map(PickupToken::getCode)
                .orElse(null);
    }

    @Transactional(readOnly = true)
    public Map<Long, String> tokenCodesFor(Collection<Order> orders) {
        List<Long> ids = orders.stream().map(Order::getId).toList();
        return ids.isEmpty() ? Map.of() : pickupTokenRepository.codesByOrderId(ids);
    }

    // Generic status path (PATCH .../complete): collecting consumes the token too.
    @Transactional
    public void markUsedOnCollect(Order order) {
        pickupTokenRepository.findByOrderIdForUpdate(order.getId())
                .filter(token -> token.getStatus() == PickupToken.Status.ACTIVE)
                .ifPresent(token -> {
                    token.setStatus(PickupToken.Status.USED);
                    token.setUsedAt(LocalDateTime.now());
                    pickupTokenRepository.save(token);
                });
    }

    // Verify-and-collect. Lock order: order row FOR UPDATE first, then token row FOR UPDATE
    // (same global order as pay/cancel), so a duplicate scan blocks, then sees USED -> 409.
    @Transactional
    public PickupVerifyResponse verify(String rawToken) {
        String code = rawToken == null ? "" : rawToken.trim().toUpperCase(Locale.ROOT);

        PickupToken located = pickupTokenRepository.findByCode(code)
                .orElseThrow(() -> new ResourceNotFoundException("Invalid pickup token"));

        Order order = orderRepository.findByIdForUpdate(located.getOrder().getId())
                .orElseThrow(() -> new ResourceNotFoundException("Invalid pickup token"));
        PickupToken token = pickupTokenRepository.findByOrderIdForUpdate(order.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Invalid pickup token"));

        if (token.getStatus() != PickupToken.Status.ACTIVE) {
            throw new ConflictException("Pickup token is no longer active (status: " + token.getStatus() + ")");
        }
        if (order.getStatus() != Order.OrderStatus.READY) {
            throw new ConflictException("Order is not ready for pickup (status: " + order.getStatus() + ")");
        }
        if (order.getPaymentStatus() != Order.PaymentStatus.PAID) {
            throw new ConflictException("Order has not been paid yet");
        }

        token.setStatus(PickupToken.Status.USED);
        token.setUsedAt(LocalDateTime.now());
        pickupTokenRepository.save(token);

        order.setStatus(Order.OrderStatus.COLLECTED);
        orderRepository.save(order);

        return new PickupVerifyResponse(token.getCode(), order.getId(), order.getStatus(), order.getPaymentStatus());
    }
}
