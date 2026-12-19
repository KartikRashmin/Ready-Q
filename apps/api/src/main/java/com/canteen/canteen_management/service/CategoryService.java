package com.canteen.canteen_management.service;

import com.canteen.canteen_management.dto.CategoryRequest;
import com.canteen.canteen_management.dto.CategoryResponse;
import com.canteen.canteen_management.entity.Category;
import com.canteen.canteen_management.exception.ConflictException;
import com.canteen.canteen_management.exception.ResourceNotFoundException;
import com.canteen.canteen_management.repository.CategoryRepository;
import com.canteen.canteen_management.repository.MenuItemRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class CategoryService {

    private final CategoryRepository categoryRepository;
    private final MenuItemRepository menuItemRepository;

    @Transactional(readOnly = true)
    public List<CategoryResponse> getAllCategories() {
        return categoryRepository.findAllByOrderByDisplayOrderAsc().stream()
                .map(CategoryResponse::from).toList();
    }

    @Transactional
    public CategoryResponse createCategory(CategoryRequest request) {
        if (categoryRepository.existsByName(request.getName())) {
            throw new ConflictException("Category already exists: " + request.getName());
        }
        Category category = Category.builder()
                .name(request.getName())
                .displayOrder(request.getDisplayOrder())
                .build();
        return CategoryResponse.from(categoryRepository.save(category));
    }

    @Transactional
    public CategoryResponse updateCategory(Long id, CategoryRequest request) {
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found"));

        if (!category.getName().equals(request.getName())
                && categoryRepository.existsByName(request.getName())) {
            throw new ConflictException("Category already exists: " + request.getName());
        }
        category.setName(request.getName());
        category.setDisplayOrder(request.getDisplayOrder());
        return CategoryResponse.from(categoryRepository.save(category));
    }

    @Transactional
    public void deleteCategory(Long id) {
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found"));

        if (menuItemRepository.existsByCategoryId(id)) {
            throw new ConflictException("Cannot delete a category referenced by menu items");
        }
        categoryRepository.delete(category);
    }
}
