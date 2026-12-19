package com.canteen.canteen_management.config;

import com.canteen.canteen_management.entity.User;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.List;

// Authenticated principal carried in the SecurityContext.
// Replaces per-controller UserRepository lookups by email: controllers use getId() directly.
public class CustomUserPrincipal implements UserDetails {

    private final Long id;
    private final String email;
    private final String password;
    private final User.Role role;
    private final boolean active;

    public CustomUserPrincipal(Long id, String email, String password, User.Role role, boolean active) {
        this.id = id;
        this.email = email;
        this.password = password;
        this.role = role;
        this.active = active;
    }

    public static CustomUserPrincipal from(User user) {
        if (user.getRole() == null) {
            // IllegalArgumentException (not NPE) so JwtAuthFilter's catch maps it to a clean 401.
            throw new IllegalArgumentException("User role must not be null");
        }
        return new CustomUserPrincipal(
                user.getId(),
                user.getEmail(),
                user.getPassword(),
                user.getRole(),
                // Fail closed: only an explicit TRUE enables the account (null/legacy rows denied).
                Boolean.TRUE.equals(user.getActive()));
    }

    public Long getId() {
        return id;
    }

    public User.Role getRole() {
        return role;
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_" + role.name()));
    }

    @Override
    public String getPassword() {
        return password;
    }

    @Override
    public String getUsername() {
        return email;
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return true;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return active;
    }
}
