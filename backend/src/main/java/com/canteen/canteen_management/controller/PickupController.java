package com.canteen.canteen_management.controller;

import com.canteen.canteen_management.dto.PickupVerifyRequest;
import com.canteen.canteen_management.dto.PickupVerifyResponse;
import com.canteen.canteen_management.service.PickupService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/pickup")
@RequiredArgsConstructor
public class PickupController {

    private final PickupService pickupService;

    @PostMapping("/verify")
    public ResponseEntity<PickupVerifyResponse> verify(@Valid @RequestBody PickupVerifyRequest request) {
        return ResponseEntity.ok(pickupService.verify(request.getToken()));
    }
}
