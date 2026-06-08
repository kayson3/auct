// js/auth.js - SIMPLIFIED VERSION (No role verification)
class AuthManager {
    constructor() {
        this.currentUser = null;
        this.userType = null;
        this.isReady = false;
        this.init();
    }

    init() {
        if (!auth) {
            console.error('Firebase auth not available');
            this.isReady = false;
            return;
        }
        
        auth.onAuthStateChanged((user) => {
            this.currentUser = user;
            this.isReady = true;
            console.log('Auth ready, user:', user ? user.email : 'logged out');
            
            window.dispatchEvent(new CustomEvent('authStateChanged', { 
                detail: { user: user } 
            }));
        });
    }

    // BUYER REGISTRATION
    async registerBuyer(email, password, userData) {
        try {
            if (!auth) throw new Error('Firebase auth not initialized');
            if (!db) throw new Error('Firestore not initialized');

            console.log('Registering buyer:', email);
            
            const userCredential = await auth.createUserWithEmailAndPassword(email, password);
            const user = userCredential.user;

            const buyerData = {
                uid: user.uid,
                email: email,
                fullName: userData.fullName,
                firstName: userData.fullName.split(' ')[0],
                lastName: userData.fullName.split(' ').slice(1).join(' ') || '',
                phone: userData.phone || '',
                createdAt: new Date().toISOString(),
                walletBalance: 0,
                totalSpent: 0,
                watchlist: [],
                paymentMethods: [],
                isEmailVerified: false,
                termsAccepted: true,
                termsAcceptedAt: new Date().toISOString(),
                userType: 'buyer',
                avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(userData.fullName)}&background=2563EB&color=fff`
            };

            await db.collection('buyers').doc(user.uid).set(buyerData);
            console.log('Buyer document created');
            
            await user.sendEmailVerification();
            
            return { 
                success: true, 
                message: 'Registration successful! Please verify your email before logging in.' 
            };
        } catch (error) {
            console.error('Registration error:', error);
            return { success: false, error: this.getErrorMessage(error) };
        }
    }

    // SELLER REGISTRATION
    async registerSeller(email, password, sellerData) {
        try {
            if (!auth) throw new Error('Firebase auth not initialized');
            if (!db) throw new Error('Firestore not initialized');
    
            console.log('Registering seller:', email);
            
            const userCredential = await auth.createUserWithEmailAndPassword(email, password);
            const user = userCredential.user;
    
            const sellerDoc = {
                uid: user.uid,
                email: email,
                fullName: sellerData.fullName,
                firstName: sellerData.fullName.split(' ')[0],
                lastName: sellerData.fullName.split(' ').slice(1).join(' ') || '',
                businessName: sellerData.businessName,
                phone: sellerData.phone,
                taxId: sellerData.taxId || '',
                isApproved: false,
                createdAt: new Date().toISOString(),
                totalSales: 0,
                totalEarnings: 0,
                pendingBalance: 0,
                availableBalance: 0,
                auctionCount: 0,
                soldItems: 0,
                rating: 0,
                reviews: [],
                termsAccepted: true,
                termsAcceptedAt: new Date().toISOString(),
                userType: 'seller',
                isEmailVerified: false
            };
    
            await db.collection('sellers').doc(user.uid).set(sellerDoc);
            console.log('Seller document created');
            
            await user.sendEmailVerification();
            
            return { 
                success: true, 
                message: 'Registration successful! Please verify your email. Your seller account will be activated after admin approval.' 
            };
        } catch (error) {
            console.error('Seller registration error:', error);
            return { success: false, error: this.getErrorMessage(error) };
        }
    }

    // BUYER LOGIN
    async loginBuyer(email, password) {
        try {
            console.log('Buyer login attempt:', email);
            const userCredential = await auth.signInWithEmailAndPassword(email, password);
            const user = userCredential.user;
            
            // Check if buyer document exists
            const buyerDoc = await db.collection('buyers').doc(user.uid).get();
            if (!buyerDoc.exists) {
                await auth.signOut();
                return { success: false, error: 'This account is not registered as a buyer.' };
            }
            
            if (!user.emailVerified) {
                await auth.signOut();
                return { success: false, error: 'Please verify your email before logging in.' };
            }
            
            return { success: true, user: user };
        } catch (error) {
            console.error('Buyer login error:', error);
            return { success: false, error: this.getErrorMessage(error) };
        }
    }

    // SELLER LOGIN
    async loginSeller(email, password) {
        try {
            console.log('Seller login attempt:', email);
            const userCredential = await auth.signInWithEmailAndPassword(email, password);
            const user = userCredential.user;
            
            // Check if seller document exists
            const sellerDoc = await db.collection('sellers').doc(user.uid).get();
            if (!sellerDoc.exists) {
                await auth.signOut();
                return { success: false, error: 'This account is not registered as a seller.' };
            }
            
            const sellerData = sellerDoc.data();
            if (!sellerData.isApproved) {
                await auth.signOut();
                return { success: false, error: 'Your seller account is pending admin approval.' };
            }
            
            if (!user.emailVerified) {
                await auth.signOut();
                return { success: false, error: 'Please verify your email before logging in.' };
            }
            
            return { success: true, user: user, sellerData: sellerData };
        } catch (error) {
            console.error('Seller login error:', error);
            return { success: false, error: this.getErrorMessage(error) };
        }
    }

    // ADMIN LOGIN
    async loginAdmin(email, password) {
        try {
            console.log('Admin login attempt:', email);
            const userCredential = await auth.signInWithEmailAndPassword(email, password);
            const user = userCredential.user;
            
            // Check if admin document exists
            const adminDoc = await db.collection('admins').doc(user.uid).get();
            if (!adminDoc.exists) {
                await auth.signOut();
                return { success: false, error: 'Unauthorized access. Admin privileges required.' };
            }
            
            return { success: true, user: user };
        } catch (error) {
            console.error('Admin login error:', error);
            return { success: false, error: this.getErrorMessage(error) };
        }
    }

    // LOGOUT
    async logout() {
        try {
            await auth.signOut();
            this.currentUser = null;
            return { success: true };
        } catch (error) {
            console.error('Logout error:', error);
            return { success: false, error: error.message };
        }
    }

    // Check if buyer is logged in
    async checkBuyerAuth() {
        return new Promise((resolve) => {
            const unsubscribe = auth.onAuthStateChanged(async (user) => {
                unsubscribe();
                if (user) {
                    const buyerDoc = await db.collection('buyers').doc(user.uid).get();
                    if (buyerDoc.exists && user.emailVerified) {
                        resolve(true);
                    } else {
                        resolve(false);
                    }
                } else {
                    resolve(false);
                }
            });
        });
    }

    // Check if seller is logged in
    async checkSellerAuth() {
        return new Promise((resolve) => {
            const unsubscribe = auth.onAuthStateChanged(async (user) => {
                unsubscribe();
                if (user) {
                    const sellerDoc = await db.collection('sellers').doc(user.uid).get();
                    if (sellerDoc.exists && sellerDoc.data().isApproved && user.emailVerified) {
                        resolve(true);
                    } else {
                        resolve(false);
                    }
                } else {
                    resolve(false);
                }
            });
        });
    }

    // Check if admin is logged in
    async checkAdminAuth() {
        return new Promise((resolve) => {
            const unsubscribe = auth.onAuthStateChanged(async (user) => {
                unsubscribe();
                if (user) {
                    const adminDoc = await db.collection('admins').doc(user.uid).get();
                    if (adminDoc.exists) {
                        resolve(true);
                    } else {
                        resolve(false);
                    }
                } else {
                    resolve(false);
                }
            });
        });
    }

    // Get current user
    getCurrentUser() {
        return auth.currentUser;
    }

    // Reset password
    async resetPassword(email) {
        try {
            await auth.sendPasswordResetEmail(email);
            return { success: true, message: 'Password reset email sent!' };
        } catch (error) {
            return { success: false, error: this.getErrorMessage(error) };
        }
    }

    getErrorMessage(error) {
        switch (error.code) {
            case 'auth/email-already-in-use':
                return 'This email is already registered.';
            case 'auth/invalid-email':
                return 'Please enter a valid email address.';
            case 'auth/weak-password':
                return 'Password should be at least 6 characters.';
            case 'auth/user-not-found':
                return 'No account found with this email.';
            case 'auth/wrong-password':
                return 'Incorrect password.';
            case 'auth/too-many-requests':
                return 'Too many failed attempts. Please try again later.';
            default:
                return error.message || 'An error occurred. Please try again.';
        }
    }
}

// Initialize authManager
let authManager = null;

document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        if (typeof auth !== 'undefined' && auth) {
            authManager = new AuthManager();
            window.authManager = authManager;
            console.log('AuthManager created');
            window.dispatchEvent(new CustomEvent('authManagerReady'));
        } else {
            console.error('Firebase auth not available');
        }
    }, 500);
});