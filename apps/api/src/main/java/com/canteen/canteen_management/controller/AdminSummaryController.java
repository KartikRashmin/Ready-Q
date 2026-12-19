package com.canteen.canteen_management.controller;

import com.canteen.canteen_management.dto.AdminDailySummaryResponse;
import com.canteen.canteen_management.service.AdminSummaryService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/summary")
@RequiredArgsConstructor
public class AdminSummaryController {

    private final AdminSummaryService adminSummaryService;

    @GetMapping("/today")
    public ResponseEntity<AdminDailySummaryResponse> getTodaySummary() {
        return ResponseEntity.ok(adminSummaryService.getTodaySummary());
    }
}
