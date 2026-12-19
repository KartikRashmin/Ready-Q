package com.canteen.canteen_management.dto;

import com.canteen.canteen_management.entity.Category;

public record CategoryResponse(Long id, String name, Integer displayOrder) {

    public static CategoryResponse from(Category category) {
        return new CategoryResponse(category.getId(), category.getName(), category.getDisplayOrder());
    }
}
