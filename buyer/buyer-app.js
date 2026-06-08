// Buyer Application JavaScript
document.addEventListener('DOMContentLoaded', () => {
    // Wait for authManager to be ready
    if (window.authManager && window.authManager.isReady) {
        initBuyerApp();
    } else {
        window.addEventListener('authManagerReady', initBuyerApp);
    }
});

function initBuyerApp() {
    // Check authentication status
    if (authManager.currentUser && authManager.userRole === 'buyer') {
        // User is logged in as buyer
        console.log('Buyer logged in:', authManager.currentUser.email);
        
        // Check if on login page, redirect to marketplace
        if (window.location.pathname.includes('buyer-login.html') || 
            window.location.pathname.includes('buyer-register.html')) {
            window.location.href = 'marketplace.html';
        }
    }
    
    // Initialize forms if they exist
    initLoginForm();
    initRegisterForm();
    initPasswordToggle();
    initForgotPassword();
}

// Update the login function in buyer-app.js
function initLoginForm() {
    const loginForm = document.getElementById('loginForm');
    if (!loginForm) return;
    
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const email = document.getElementById('email')?.value;
        const password = document.getElementById('password')?.value;
        const rememberMe = document.getElementById('rememberMe')?.checked;
        
        if (!email || !password) {
            Utils.showToast('Please fill in all fields', 'error');
            return;
        }
        
        const submitBtn = loginForm.querySelector('button[type="submit"]');
        Utils.showLoading(submitBtn);
        
        try {
            const result = await authManager.login(email, password);
            
            console.log('Login result:', result);
            
            if (result.success) {
                if (result.role === 'buyer') {
                    Utils.showToast('Login successful! Redirecting to marketplace...');
                    
                    if (rememberMe) {
                        Utils.setCookie('remembered_email', email, 30);
                    }
                    
                    setTimeout(() => {
                        window.location.href = 'marketplace.html';
                    }, 1500);
                } else if (result.role === 'seller') {
                    Utils.showToast('Login successful! Redirecting to seller dashboard...');
                    setTimeout(() => {
                        window.location.href = '/seller/dashboard.html';
                    }, 1500);
                } else if (result.role === 'admin') {
                    Utils.showToast('Login successful! Redirecting to admin panel...');
                    setTimeout(() => {
                        window.location.href = '/admin/dashboard.html';
                    }, 1500);
                } else {
                    Utils.showToast('Unexpected role: ' + result.role, 'error');
                }
            } else {
                Utils.showToast(result.error, 'error');
            }
        } catch (error) {
            console.error('Login error:', error);
            Utils.showToast('An error occurred. Please try again.', 'error');
        } finally {
            Utils.hideLoading(submitBtn);
        }
    });
}

function initRegisterForm() {
    const registerForm = document.getElementById('registerForm');
    if (!registerForm) return;
    
    registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const fullName = document.getElementById('fullName')?.value;
        const email = document.getElementById('email')?.value;
        const phone = document.getElementById('phone')?.value;
        const password = document.getElementById('password')?.value;
        const confirmPassword = document.getElementById('confirmPassword')?.value;
        const termsCheckbox = document.getElementById('termsCheckbox')?.checked;
        
        // Validation
        if (!fullName || !email || !password || !confirmPassword) {
            Utils.showToast('Please fill in all required fields', 'error');
            return;
        }
        
        if (!termsCheckbox) {
            Utils.showToast('Please accept the Terms & Conditions', 'error');
            return;
        }
        
        if (password !== confirmPassword) {
            Utils.showToast('Passwords do not match', 'error');
            return;
        }
        
        if (password.length < 6) {
            Utils.showToast('Password must be at least 6 characters', 'error');
            return;
        }
        
        const submitBtn = registerForm.querySelector('button[type="submit"]');
        Utils.showLoading(submitBtn);
        
        try {
            const result = await authManager.registerBuyer(email, password, {
                fullName: fullName,
                phone: phone
            });
            
            if (result.success) {
                Utils.showToast(result.message || 'Registration successful! Please check your email to verify your account.');
                
                // Clear form
                registerForm.reset();
                
                // Redirect to login after 3 seconds
                setTimeout(() => {
                    window.location.href = 'buyer-login.html';
                }, 3000);
            } else {
                Utils.showToast(result.error, 'error');
            }
        } catch (error) {
            console.error('Registration error:', error);
            Utils.showToast('An error occurred. Please try again.', 'error');
        } finally {
            Utils.hideLoading(submitBtn);
        }
    });
}

function initPasswordToggle() {
    const toggleButtons = document.querySelectorAll('.toggle-password');
    
    toggleButtons.forEach(button => {
        button.addEventListener('click', () => {
            const targetId = button.dataset.target;
            const passwordInput = document.getElementById(targetId);
            
            if (passwordInput) {
                const type = passwordInput.type === 'password' ? 'text' : 'password';
                passwordInput.type = type;
                
                const icon = button.querySelector('i');
                if (icon) {
                    icon.classList.toggle('fa-eye');
                    icon.classList.toggle('fa-eye-slash');
                }
            }
        });
    });
}

function initForgotPassword() {
    const forgotLink = document.getElementById('forgotPassword');
    const modal = document.getElementById('forgotModal');
    
    if (!forgotLink || !modal) return;
    
    forgotLink.addEventListener('click', (e) => {
        e.preventDefault();
        modal.style.display = 'flex';
    });
    
    const closeModal = () => {
        modal.style.display = 'none';
    };
    
    modal.querySelector('.modal-close')?.addEventListener('click', closeModal);
    document.getElementById('cancelReset')?.addEventListener('click', closeModal);
    
    document.getElementById('sendResetLink')?.addEventListener('click', async () => {
        const email = document.getElementById('resetEmail')?.value;
        
        if (!email) {
            Utils.showToast('Please enter your email address', 'error');
            return;
        }
        
        const button = document.getElementById('sendResetLink');
        Utils.showLoading(button);
        
        const result = await authManager.resetPassword(email);
        
        if (result.success) {
            Utils.showToast(result.message);
            closeModal();
            document.getElementById('resetEmail').value = '';
        } else {
            Utils.showToast(result.error, 'error');
        }
        
        Utils.hideLoading(button);
    });
    
    // Close modal when clicking outside
    window.addEventListener('click', (e) => {
        if (e.target === modal) {
            closeModal();
        }
    });
}

// Check if user is already logged in and redirect appropriately
async function checkAuthAndRedirect() {
    if (authManager.currentUser && authManager.userRole) {
        if (authManager.userRole === 'buyer' && 
            (window.location.pathname.includes('buyer-login.html') || 
             window.location.pathname.includes('buyer-register.html'))) {
            window.location.href = 'marketplace.html';
        } else if (authManager.userRole === 'seller') {
            window.location.href = '/seller/dashboard.html';
        } else if (authManager.userRole === 'admin') {
            window.location.href = '/admin/dashboard.html';
        }
    }
}

// Run check after authManager is ready
if (window.authManager) {
    setTimeout(checkAuthAndRedirect, 1000);
}