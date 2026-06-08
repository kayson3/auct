// Admin Application JavaScript
let currentPage = 'dashboard';
let currentAdmin = null;

// Initialize page
document.addEventListener('DOMContentLoaded', async () => {
    await checkAdminAuth();
    initEventListeners();
    loadPage('dashboard');
});

async function checkAdminAuth() {
    // Check session storage first
    const isAdminLoggedIn = sessionStorage.getItem('admin_logged_in');
    const adminEmail = sessionStorage.getItem('admin_email');
    
    if (!isAdminLoggedIn || !adminEmail) {
        window.location.href = 'admin-login.html';
        return;
    }
    
    // Verify with Firebase
    return new Promise((resolve) => {
        const unsubscribe = auth.onAuthStateChanged(async (user) => {
            unsubscribe();
            if (!user) {
                sessionStorage.removeItem('admin_logged_in');
                sessionStorage.removeItem('admin_email');
                window.location.href = 'admin-login.html';
                return;
            }
            
            // Check if user is admin
            const adminDoc = await db.collection('admins').doc(user.uid).get();
            if (!adminDoc.exists) {
                await auth.signOut();
                sessionStorage.removeItem('admin_logged_in');
                sessionStorage.removeItem('admin_email');
                window.location.href = 'admin-login.html';
                return;
            }
            
            currentAdmin = { uid: user.uid, email: user.email, ...adminDoc.data() };
            document.getElementById('adminName').textContent = currentAdmin.email?.split('@')[0] || 'Admin';
            resolve();
        });
    });
}

function initEventListeners() {
    // Sidebar navigation
    document.querySelectorAll('.nav-item[data-page]').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const page = item.dataset.page;
            loadPage(page);
        });
    });
    
    // Sidebar toggle
    const sidebarToggle = document.getElementById('sidebarToggle');
    const sidebar = document.getElementById('sidebar');
    
    if (sidebarToggle && sidebar) {
        sidebarToggle.addEventListener('click', () => {
            sidebar.classList.toggle('collapsed');
            document.querySelector('.admin-main').classList.toggle('expanded');
        });
    }
    
    // Logout
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            await auth.signOut();
            sessionStorage.removeItem('admin_logged_in');
            sessionStorage.removeItem('admin_email');
            window.location.href = 'admin-login.html';
        });
    }
}

function loadPage(page) {
    currentPage = page;
    
    // Update active nav item
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
        if (item.dataset.page === page) {
            item.classList.add('active');
        }
    });
    
    const titles = {
        dashboard: 'Dashboard',
        sellers: 'Seller Approvals',
        auctions: 'Auction Management',
        users: 'User Management',
        payouts: 'Payout Management',
        settings: 'Settings'
    };
    document.getElementById('pageTitle').textContent = titles[page] || 'Dashboard';
    
    // Load page content
    switch(page) {
        case 'dashboard':
            renderDashboard();
            break;
        case 'sellers':
            renderSellerApprovals();
            break;
        case 'auctions':
            renderAuctionManagement();
            break;
        case 'users':
            renderUserManagement();
            break;
        case 'payouts':
            renderPayoutManagement();
            break;
        case 'settings':
            renderSettings();
            break;
    }
}

async function renderDashboard() {
    const content = document.getElementById('contentArea');
    if (!content) return;
    
    content.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>Loading statistics...</p></div>';
    
    try {
        // Get counts from Firestore
        const [buyersSnapshot, sellersSnapshot, pendingSellersSnapshot, activeAuctionsSnapshot, completedAuctionsSnapshot] = await Promise.all([
            db.collection('buyers').get(),
            db.collection('sellers').get(),
            db.collection('sellers').where('isApproved', '==', false).get(),
            db.collection('auctions').where('status', '==', 'active').get(),
            db.collection('auctions').where('status', '==', 'ended').get()
        ]);
        
        // Calculate total revenue (sum of all completed auction final prices)
        const completedAuctions = [];
        completedAuctionsSnapshot.forEach(doc => completedAuctions.push(doc.data()));
        const totalRevenue = completedAuctions.reduce((sum, auction) => sum + (auction.currentBid || 0), 0);
        const platformFees = totalRevenue * 0.05; // 5% platform fee
        
        content.innerHTML = `
            <div class="stats-grid">
                <div class="stat-card">
                    <div class="stat-icon"><i class="fas fa-users"></i></div>
                    <div class="stat-value">${buyersSnapshot.size}</div>
                    <div class="stat-label">Total Buyers</div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon"><i class="fas fa-store"></i></div>
                    <div class="stat-value">${sellersSnapshot.size}</div>
                    <div class="stat-label">Total Sellers</div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon"><i class="fas fa-clock"></i></div>
                    <div class="stat-value">${pendingSellersSnapshot.size}</div>
                    <div class="stat-label">Pending Sellers</div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon"><i class="fas fa-gavel"></i></div>
                    <div class="stat-value">${activeAuctionsSnapshot.size}</div>
                    <div class="stat-label">Active Auctions</div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon"><i class="fas fa-check-circle"></i></div>
                    <div class="stat-value">${completedAuctionsSnapshot.size}</div>
                    <div class="stat-label">Completed Auctions</div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon"><i class="fas fa-dollar-sign"></i></div>
                    <div class="stat-value">$${totalRevenue.toLocaleString()}</div>
                    <div class="stat-label">Total Revenue</div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon"><i class="fas fa-percent"></i></div>
                    <div class="stat-value">$${platformFees.toLocaleString()}</div>
                    <div class="stat-label">Platform Fees (5%)</div>
                </div>
            </div>
            
            <div class="stats-grid" style="margin-top: 0;">
                <div class="stat-card">
                    <div class="stat-icon"><i class="fas fa-chart-line"></i></div>
                    <div class="stat-value">${((totalRevenue / (sellersSnapshot.size || 1))).toFixed(2)}</div>
                    <div class="stat-label">Avg Revenue per Seller</div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon"><i class="fas fa-trophy"></i></div>
                    <div class="stat-value">${((totalRevenue / (completedAuctionsSnapshot.size || 1))).toFixed(2)}</div>
                    <div class="stat-label">Avg Sale Price</div>
                </div>
            </div>
        `;
        
    } catch (error) {
        console.error('Error loading dashboard:', error);
        content.innerHTML = `<div class="empty-state"><div class="empty-state-icon"><i class="fas fa-exclamation-triangle"></i></div><h3>Error Loading Dashboard</h3><p>${error.message}</p></div>`;
    }
}

async function renderSellerApprovals() {
    const content = document.getElementById('contentArea');
    if (!content) return;
    
    content.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>Loading sellers...</p></div>';
    
    try {
        const pendingSellersSnapshot = await db.collection('sellers')
            .where('isApproved', '==', false)
            .get();
        
        const approvedSellersSnapshot = await db.collection('sellers')
            .where('isApproved', '==', true)
            .get();
        
        let pendingHtml = '';
        let approvedHtml = '';
        
        pendingSellersSnapshot.forEach(doc => {
            const seller = { id: doc.id, ...doc.data() };
            pendingHtml += `
                <tr>
                    <td><strong>${seller.businessName || 'N/A'}</strong><br><small style="color: #64748B;">${seller.fullName || 'N/A'}</small></td>
                    <td>${seller.email}</td>
                    <td>${seller.phone || 'N/A'}</td>
                    <td>${new Date(seller.createdAt).toLocaleDateString()}</td>
                    <td>
                        <button class="btn btn-success btn-sm" onclick="approveSeller('${seller.id}')">
                            <i class="fas fa-check"></i> Approve
                        </button>
                        <button class="btn btn-danger btn-sm" onclick="rejectSeller('${seller.id}')">
                            <i class="fas fa-times"></i> Reject
                        </button>
                    </td>
                </tr>
            `;
        });
        
        approvedSellersSnapshot.forEach(doc => {
            const seller = { id: doc.id, ...doc.data() };
            const isSuspended = seller.isSuspended === true;
            
            approvedHtml += `
                <tr>
                    <td><strong>${seller.businessName || 'N/A'}</strong><br><small style="color: #64748B;">${seller.fullName || 'N/A'}</small></td>
                    <td>${seller.email}</td>
                    <td>${seller.totalSales || 0}</td>
                    <td>$${(seller.totalEarnings || 0).toLocaleString()}</td>
                    <td>
                        <span class="status-badge ${isSuspended ? 'status-suspended' : 'status-approved'}">
                            ${isSuspended ? 'Suspended' : 'Active'}
                        </span>
                    </td>
                    <td>
                        ${!isSuspended ? 
                            `<button class="btn btn-warning btn-sm" onclick="suspendSeller('${seller.id}')">
                                <i class="fas fa-ban"></i> Suspend
                            </button>` :
                            `<button class="btn btn-success btn-sm" onclick="reactivateSeller('${seller.id}')">
                                <i class="fas fa-undo"></i> Reactivate
                            </button>`
                        }
                    </td>
                </tr>
            `;
        });
        
        content.innerHTML = `
            <div class="settings-group">
                <h3><i class="fas fa-clock"></i> Pending Approvals (${pendingSellersSnapshot.size})</h3>
                <div style="overflow-x: auto;">
                    <table class="data-table">
                        <thead>
                            <tr><th>Business / Contact</th><th>Email</th><th>Phone</th><th>Applied On</th><th>Actions</th></tr>
                        </thead>
                        <tbody>
                            ${pendingHtml || '<tr><td colspan="5" style="text-align: center;">No pending approvals</td><tr>'}
                        </tbody>
                    </table>
                </div>
            </div>
            
            <div class="settings-group">
                <h3><i class="fas fa-check-circle"></i> Approved Sellers (${approvedSellersSnapshot.size})</h3>
                <div style="overflow-x: auto;">
                    <table class="data-table">
                        <thead>
                            <tr><th>Business / Contact</th><th>Email</th><th>Total Sales</th><th>Total Earnings</th><th>Status</th><th>Actions</th></tr>
                        </thead>
                        <tbody>
                            ${approvedHtml || '<td><td colspan="6" style="text-align: center;">No approved sellers</td><tr>'}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
        
    } catch (error) {
        console.error('Error loading sellers:', error);
        content.innerHTML = `<div class="empty-state"><div class="empty-state-icon"><i class="fas fa-exclamation-triangle"></i></div><h3>Error Loading Sellers</h3><p>${error.message}</p></div>`;
    }
}

async function renderAuctionManagement() {
    const content = document.getElementById('contentArea');
    if (!content) return;
    
    content.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>Loading auctions...</p></div>';
    
    try {
        const auctionsSnapshot = await db.collection('auctions')
            .orderBy('createdAt', 'desc')
            .limit(100)
            .get();
        
        let auctionsHtml = '';
        auctionsSnapshot.forEach(doc => {
            const auction = { id: doc.id, ...doc.data() };
            auctionsHtml += `
                <tr>
                    <td>${auction.name || 'N/A'}</td>
                    <td>${auction.sellerName || 'N/A'}</td>
                    <td>${auction.category || 'N/A'}</td>
                    <td>$${(auction.currentBid || 0).toLocaleString()}</td>
                    <td><span class="status-badge ${auction.status === 'active' ? 'status-active' : 'status-ended'}">${auction.status || 'N/A'}</span></td>
                    <td>${new Date(auction.endTime).toLocaleDateString()}</td>
                    <td>
                        <button class="btn btn-danger btn-sm" onclick="removeAuction('${auction.id}')">
                            <i class="fas fa-trash"></i> Remove
                        </button>
                        ${auction.status === 'active' ? `<button class="btn btn-warning btn-sm" onclick="endAuctionEarly('${auction.id}')">
                            <i class="fas fa-stop"></i> End Early
                        </button>` : ''}
                    </td>
                </tr>
            `;
        });
        
        content.innerHTML = `
            <div class="settings-group">
                <h3><i class="fas fa-gavel"></i> All Auctions</h3>
                <div style="overflow-x: auto;">
                    <table class="data-table">
                        <thead>
                            <tr><th>Card Name</th><th>Seller</th><th>Category</th><th>Current Bid</th><th>Status</th><th>End Date</th><th>Actions</th></tr>
                        </thead>
                        <tbody>
                            ${auctionsHtml || '<tr><td colspan="7" style="text-align: center;">No auctions found</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
        
    } catch (error) {
        console.error('Error loading auctions:', error);
        content.innerHTML = `<div class="empty-state"><div class="empty-state-icon"><i class="fas fa-exclamation-triangle"></i></div><h3>Error Loading Auctions</h3><p>${error.message}</p></div>`;
    }
}

async function renderUserManagement() {
    const content = document.getElementById('contentArea');
    if (!content) return;
    
    content.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>Loading users...</p></div>';
    
    try {
        const buyersSnapshot = await db.collection('buyers').get();
        
        let buyersHtml = '';
        buyersSnapshot.forEach(doc => {
            const buyer = { id: doc.id, ...doc.data() };
            buyersHtml += `
                <tr>
                    <td>${buyer.fullName || 'N/A'}</td>
                    <td>${buyer.email}</td>
                    <td>${buyer.phone || 'N/A'}</td>
                    <td>$${(buyer.totalSpent || 0).toLocaleString()}</td>
                    <td>${new Date(buyer.createdAt).toLocaleDateString()}</td>
                    <td>
                        <button class="btn btn-warning btn-sm" onclick="suspendUser('${buyer.id}')">
                            <i class="fas fa-ban"></i> Suspend
                        </button>
                    </td>
                </tr>
            `;
        });
        
        content.innerHTML = `
            <div class="settings-group">
                <h3><i class="fas fa-users"></i> All Buyers (${buyersSnapshot.size})</h3>
                <div style="overflow-x: auto;">
                    <table class="data-table">
                        <thead>
                            <tr><th>Name</th><th>Email</th><th>Phone</th><th>Total Spent</th><th>Joined</th><th>Actions</th></tr>
                        </thead>
                        <tbody>
                            ${buyersHtml || '<tr><td colspan="6" style="text-align: center;">No buyers found</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
        
    } catch (error) {
        console.error('Error loading users:', error);
        content.innerHTML = `<div class="empty-state"><div class="empty-state-icon"><i class="fas fa-exclamation-triangle"></i></div><h3>Error Loading Users</h3><p>${error.message}</p></div>`;
    }
}

async function renderPayoutManagement() {
    const content = document.getElementById('contentArea');
    if (!content) return;
    
    content.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>Loading payout requests...</p></div>';
    
    try {
        const withdrawalsSnapshot = await db.collection('withdrawals')
            .orderBy('createdAt', 'desc')
            .get();
        
        let withdrawalsHtml = '';
        withdrawalsSnapshot.forEach(doc => {
            const withdrawal = { id: doc.id, ...doc.data() };
            withdrawalsHtml += `
                <tr>
                    <td>${withdrawal.sellerName || 'N/A'}</td>
                    <td>${withdrawal.sellerEmail || 'N/A'}</td>
                    <td>$${(withdrawal.amount || 0).toLocaleString()}</td>
                    <td>${withdrawal.bankName || 'N/A'}</td>
                    <td>${withdrawal.accountNumber || 'N/A'}</td>
                    <td><span class="status-badge ${withdrawal.status === 'pending' ? 'status-pending' : 'status-approved'}">${withdrawal.status || 'pending'}</span></td>
                    <td>${new Date(withdrawal.createdAt).toLocaleDateString()}</td>
                    <td>
                        ${withdrawal.status === 'pending' ? `
                            <button class="btn btn-success btn-sm" onclick="approveWithdrawal('${withdrawal.id}')">
                                <i class="fas fa-check"></i> Approve
                            </button>
                            <button class="btn btn-danger btn-sm" onclick="rejectWithdrawal('${withdrawal.id}')">
                                <i class="fas fa-times"></i> Reject
                            </button>
                        ` : withdrawal.status === 'approved' ? '<span class="status-badge status-approved">Approved</span>' : '<span class="status-badge status-suspended">Rejected</span>'}
                    </td>
                </tr>
            `;
        });
        
        content.innerHTML = `
            <div class="settings-group">
                <h3><i class="fas fa-money-bill-wave"></i> Withdrawal Requests</h3>
                <div style="overflow-x: auto;">
                    <table class="data-table">
                        <thead>
                            <tr><th>Seller</th><th>Email</th><th>Amount</th><th>Bank</th><th>Account</th><th>Status</th><th>Requested</th><th>Actions</th></tr>
                        </thead>
                        <tbody>
                            ${withdrawalsHtml || '<tr><td colspan="8" style="text-align: center;">No withdrawal requests</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
        
    } catch (error) {
        console.error('Error loading payouts:', error);
        content.innerHTML = `<div class="empty-state"><div class="empty-state-icon"><i class="fas fa-exclamation-triangle"></i></div><h3>Error Loading Payouts</h3><p>${error.message}</p></div>`;
    }
}

async function renderSettings() {
    const content = document.getElementById('contentArea');
    if (!content) return;
    
    // Get current settings or use defaults
    let settings = {
        commissionPercentage: 5,
        bidIncrement: 10,
        auctionExtensionTime: 2,
        supportedCategories: ['Pokemon', 'Sports Cards', 'Yu-Gi-Oh', 'Magic: The Gathering', 'One Piece', 'Basketball', 'Football', 'Baseball', 'Soccer']
    };
    
    try {
        const settingsDoc = await db.collection('settings').doc('platform').get();
        if (settingsDoc.exists) {
            settings = { ...settings, ...settingsDoc.data() };
        }
    } catch (error) {
        console.error('Error loading settings:', error);
    }
    
    content.innerHTML = `
        <div class="settings-group">
            <h3><i class="fas fa-percent"></i> Platform Settings</h3>
            <div class="settings-row">
                <div class="settings-label">Platform Commission Percentage</div>
                <div class="settings-value">
                    <input type="number" id="commissionPercentage" value="${settings.commissionPercentage}" min="0" max="50" step="0.5" style="width: 100px;">
                    <span>%</span>
                    <button class="btn btn-primary btn-sm" onclick="updateSetting('commissionPercentage')">Save</button>
                </div>
            </div>
            <div class="settings-row">
                <div class="settings-label">Minimum Bid Increment</div>
                <div class="settings-value">
                    <input type="number" id="bidIncrement" value="${settings.bidIncrement}" min="1" step="1" style="width: 100px;">
                    <span>USD</span>
                    <button class="btn btn-primary btn-sm" onclick="updateSetting('bidIncrement')">Save</button>
                </div>
            </div>
            <div class="settings-row">
                <div class="settings-label">Auction Extension Time (Anti-Sniping)</div>
                <div class="settings-value">
                    <input type="number" id="auctionExtensionTime" value="${settings.auctionExtensionTime}" min="1" max="10" step="1" style="width: 100px;">
                    <span>minutes</span>
                    <button class="btn btn-primary btn-sm" onclick="updateSetting('auctionExtensionTime')">Save</button>
                </div>
            </div>
        </div>
        
        <div class="settings-group">
            <h3><i class="fas fa-tags"></i> Supported Categories</h3>
            <div id="categoriesList" style="margin-bottom: 16px;">
                ${settings.supportedCategories.map(cat => `
                    <span class="category-tag">
                        ${cat}
                        <button class="remove-category" onclick="removeCategory('${cat}')" style="background: none; border: none; cursor: pointer; color: #EF4444;">
                            <i class="fas fa-times-circle"></i>
                        </button>
                    </span>
                `).join('')}
            </div>
            <div style="display: flex; gap: 8px;">
                <input type="text" id="newCategory" placeholder="New category name" style="flex: 1; padding: 8px 12px; border: 1px solid #E2E8F0; border-radius: 8px;">
                <button class="btn btn-primary" onclick="addCategory()">Add Category</button>
            </div>
        </div>
    `;
}

// Admin Action Functions
window.approveSeller = async (sellerId) => {
    if (!confirm('Approve this seller?')) return;
    
    const approveBtn = event.target;
    approveBtn.disabled = true;
    approveBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';
    
    try {
        // First, get the seller data to get the user UID
        const sellerDoc = await db.collection('sellers').doc(sellerId).get();
        
        if (!sellerDoc.exists) {
            showNotification('Seller not found', 'error');
            return;
        }
        
        const sellerData = sellerDoc.data();
        
        // Update seller approval status
        await db.collection('sellers').doc(sellerId).update({
            isApproved: true,
            approvedAt: firebase.firestore.FieldValue.serverTimestamp(),
            approvedBy: currentAdmin?.uid
        });
        
        // Create notification for seller
        await db.collection('notifications').add({
            userId: sellerId,
            type: 'seller_approved',
            title: 'Seller Account Approved',
            message: 'Your seller account has been approved! You can now start listing auctions.',
            read: false,
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        
        showNotification('Seller approved successfully!', 'success');
        
        // Refresh the seller approvals page
        renderSellerApprovals();
        
    } catch (error) {
        console.error('Error approving seller:', error);
        showNotification('Error: ' + error.message, 'error');
    } finally {
        approveBtn.disabled = false;
        approveBtn.innerHTML = '<i class="fas fa-check"></i> Approve';
    }
};

window.rejectSeller = async (sellerId) => {
    if (!confirm('Reject this seller application?')) return;
    
    const rejectBtn = event.target;
    rejectBtn.disabled = true;
    rejectBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';
    
    try {
        await db.collection('sellers').doc(sellerId).update({
            isApproved: false,
            rejectedAt: firebase.firestore.FieldValue.serverTimestamp(),
            rejectedBy: currentAdmin?.uid,
            rejectionReason: prompt('Please enter a reason for rejection (optional):') || 'Not specified'
        });
        
        showNotification('Seller application rejected', 'warning');
        renderSellerApprovals();
        
    } catch (error) {
        console.error('Error rejecting seller:', error);
        showNotification('Error: ' + error.message, 'error');
    } finally {
        rejectBtn.disabled = false;
        rejectBtn.innerHTML = '<i class="fas fa-times"></i> Reject';
    }
};

window.suspendSeller = async (sellerId) => {
    if (!confirm('Suspend this seller? They will not be able to list new auctions.')) return;
    
    try {
        await db.collection('sellers').doc(sellerId).update({
            isSuspended: true,
            suspendedAt: firebase.firestore.FieldValue.serverTimestamp(),
            suspendedBy: currentAdmin?.uid
        });
        
        showNotification('Seller suspended', 'warning');
        renderSellerApprovals();
        
    } catch (error) {
        console.error('Error suspending seller:', error);
        showNotification('Error: ' + error.message, 'error');
    }
};

window.reactivateSeller = async (sellerId) => {
    if (!confirm('Reactivate this seller?')) return;
    
    try {
        await db.collection('sellers').doc(sellerId).update({
            isSuspended: false,
            reactivatedAt: firebase.firestore.FieldValue.serverTimestamp(),
            reactivatedBy: currentAdmin?.uid
        });
        
        showNotification('Seller reactivated', 'success');
        renderSellerApprovals();
        
    } catch (error) {
        console.error('Error reactivating seller:', error);
        showNotification('Error: ' + error.message, 'error');
    }
};

window.rejectSeller = async (sellerId) => {
    if (!confirm('Reject this seller?')) return;
    
    try {
        await db.collection('sellers').doc(sellerId).update({
            isApproved: false,
            rejectedAt: new Date().toISOString()
        });
        
        showNotification('Seller rejected', 'warning');
        renderSellerApprovals();
        
    } catch (error) {
        console.error('Error rejecting seller:', error);
        showNotification('Error: ' + error.message, 'error');
    }
};

window.suspendSeller = async (sellerId) => {
    if (!confirm('Suspend this seller? They will not be able to list new auctions.')) return;
    
    try {
        await db.collection('sellers').doc(sellerId).update({
            isSuspended: true,
            suspendedAt: new Date().toISOString()
        });
        
        showNotification('Seller suspended', 'warning');
        renderSellerApprovals();
        
    } catch (error) {
        console.error('Error suspending seller:', error);
        showNotification('Error: ' + error.message, 'error');
    }
};

window.removeAuction = async (auctionId) => {
    if (!confirm('Remove this auction? This action cannot be undone.')) return;
    
    try {
        await db.collection('auctions').doc(auctionId).delete();
        showNotification('Auction removed successfully', 'success');
        renderAuctionManagement();
        
    } catch (error) {
        console.error('Error removing auction:', error);
        showNotification('Error: ' + error.message, 'error');
    }
};

window.endAuctionEarly = async (auctionId) => {
    if (!confirm('End this auction early?')) return;
    
    try {
        await db.collection('auctions').doc(auctionId).update({
            status: 'ended',
            endedEarly: true,
            endedAt: new Date().toISOString()
        });
        
        showNotification('Auction ended successfully', 'success');
        renderAuctionManagement();
        
    } catch (error) {
        console.error('Error ending auction:', error);
        showNotification('Error: ' + error.message, 'error');
    }
};

window.suspendUser = async (userId) => {
    if (!confirm('Suspend this user?')) return;
    
    try {
        await db.collection('buyers').doc(userId).update({
            isSuspended: true,
            suspendedAt: new Date().toISOString()
        });
        
        showNotification('User suspended', 'warning');
        renderUserManagement();
        
    } catch (error) {
        console.error('Error suspending user:', error);
        showNotification('Error: ' + error.message, 'error');
    }
};

window.approveWithdrawal = async (withdrawalId) => {
    if (!confirm('Approve this withdrawal request?')) return;
    
    try {
        await db.collection('withdrawals').doc(withdrawalId).update({
            status: 'approved',
            approvedAt: new Date().toISOString(),
            approvedBy: currentAdmin?.uid
        });
        
        showNotification('Withdrawal approved', 'success');
        renderPayoutManagement();
        
    } catch (error) {
        console.error('Error approving withdrawal:', error);
        showNotification('Error: ' + error.message, 'error');
    }
};

window.rejectWithdrawal = async (withdrawalId) => {
    if (!confirm('Reject this withdrawal request?')) return;
    
    try {
        await db.collection('withdrawals').doc(withdrawalId).update({
            status: 'rejected',
            rejectedAt: new Date().toISOString(),
            rejectedBy: currentAdmin?.uid
        });
        
        showNotification('Withdrawal rejected', 'warning');
        renderPayoutManagement();
        
    } catch (error) {
        console.error('Error rejecting withdrawal:', error);
        showNotification('Error: ' + error.message, 'error');
    }
};

window.updateSetting = async (settingKey) => {
    const value = document.getElementById(settingKey).value;
    
    try {
        const updateData = {};
        updateData[settingKey] = settingKey === 'commissionPercentage' ? parseFloat(value) : parseInt(value);
        
        await db.collection('settings').doc('platform').set(updateData, { merge: true });
        showNotification('Setting updated successfully', 'success');
        
    } catch (error) {
        console.error('Error updating setting:', error);
        showNotification('Error: ' + error.message, 'error');
    }
};

window.addCategory = async () => {
    const newCategory = document.getElementById('newCategory').value.trim();
    if (!newCategory) {
        showNotification('Please enter a category name', 'error');
        return;
    }
    
    try {
        const settingsDoc = await db.collection('settings').doc('platform').get();
        let categories = ['Pokemon', 'Sports Cards', 'Yu-Gi-Oh', 'Magic: The Gathering', 'One Piece', 'Basketball', 'Football', 'Baseball', 'Soccer'];
        
        if (settingsDoc.exists && settingsDoc.data().supportedCategories) {
            categories = settingsDoc.data().supportedCategories;
        }
        
        if (!categories.includes(newCategory)) {
            categories.push(newCategory);
            await db.collection('settings').doc('platform').set({ supportedCategories: categories }, { merge: true });
            showNotification('Category added', 'success');
            renderSettings();
        } else {
            showNotification('Category already exists', 'warning');
        }
        
    } catch (error) {
        console.error('Error adding category:', error);
        showNotification('Error: ' + error.message, 'error');
    }
};

window.removeCategory = async (category) => {
    if (!confirm(`Remove "${category}" category?`)) return;
    
    try {
        const settingsDoc = await db.collection('settings').doc('platform').get();
        let categories = settingsDoc.data().supportedCategories || [];
        categories = categories.filter(c => c !== category);
        
        await db.collection('settings').doc('platform').set({ supportedCategories: categories }, { merge: true });
        showNotification('Category removed', 'success');
        renderSettings();
        
    } catch (error) {
        console.error('Error removing category:', error);
        showNotification('Error: ' + error.message, 'error');
    }
};

function showNotification(message, type) {
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `<i class="fas ${type === 'success' ? 'fa-check-circle' : type === 'warning' ? 'fa-exclamation-triangle' : 'fa-exclamation-circle'}"></i> ${message}`;
    document.body.appendChild(notification);
    setTimeout(() => notification.classList.add('show'), 10);
    setTimeout(() => {
        notification.classList.remove('show');
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}