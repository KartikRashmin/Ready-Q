package com.canteen.canteen_management.dto;

import java.time.LocalDate;
import java.util.List;

// Always returned with 200: unpublished/absent today menu => published=false, items=[]
// so the frontend can render its empty state without error handling.
public record TodayMenuResponse(
        LocalDate menuDate,
        boolean published,
        List<TodayMenuItemResponse> items) {
}
