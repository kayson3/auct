// Seller Application JavaScript with Firebase Only (No LocalStorage)
let currentPage = 'dashboard';
let currentUser = null;
let currentUserEmail = null;
let currentStream = null;
let scannedImageData = null;
let detectedCardInfo = null;
let cardMatchOptions = null;
let currentCloudinaryImageUrl = null;
let auctionsUnsubscribe = null;

// Cloudinary Configuration
const CLOUDINARY_CLOUD_NAME = 'dwfyyh212';
const CLOUDINARY_UPLOAD_PRESET = 'Cardarena';

// CardSight API Key
const CARDSIGHT_API_KEY = '7d840642e3cb45ec943fc30f06cca941';

// Empty data for new seller
let sellerAuctions = [];
let sellerBids = [];
let sellerWallet = {
    availableBalance: 0.00,
    pendingBalance: 0.00,
    totalEarnings: 0.00,
    transactions: []
};

// Initialize page
document.addEventListener('DOMContentLoaded', async () => {
    console.log('Seller dashboard initializing...');
    
    await waitForAuth();
    
    currentUser = auth.currentUser;
    
    if (!currentUser) {
        console.log('No user found, redirecting to login');
        window.location.href = 'seller-login.html';
        return;
    }
    
    currentUserEmail = currentUser.email;
    console.log('Current user UID:', currentUser.uid);
    
    try {
        const sellerDoc = await db.collection('sellers').doc(currentUser.uid).get();
        if (!sellerDoc.exists || !sellerDoc.data().isApproved) {
            console.log('Not an approved seller');
            await auth.signOut();
            window.location.href = 'seller-login.html';
            return;
        }
        
        const sellerNameElem = document.getElementById('sellerName');
        if (sellerNameElem) {
            sellerNameElem.textContent = sellerDoc.data().businessName || currentUserEmail.split('@')[0];
        }
    } catch (error) {
        console.error('Error checking seller status:', error);
    }
    
    // Load auctions and setup listener
    await loadAuctionsFromFirebase();
    setupRealtimeAuctionsListener();
    
    initEventListeners();
    loadPage('dashboard');
});

function waitForAuth() {
    return new Promise((resolve) => {
        const unsubscribe = auth.onAuthStateChanged((user) => {
            unsubscribe();
            resolve();
        });
    });
}

// Set up real-time listener for auctions
function setupRealtimeAuctionsListener() {
    if (!db) {
        console.error('Firestore not available');
        return;
    }
    
    if (auctionsUnsubscribe) {
        auctionsUnsubscribe();
    }
    
    console.log('Setting up real-time listener for user:', currentUser.uid);
    
    // Simple query without orderBy first to avoid index requirement
    // Once index is created, you can add orderBy back
    const auctionsQuery = db.collection('auctions')
        .where('sellerId', '==', currentUser.uid);
    
    auctionsUnsubscribe = auctionsQuery.onSnapshot((snapshot) => {
        console.log('Real-time update received. Document count:', snapshot.size);
        
        sellerAuctions = [];
        snapshot.forEach(doc => {
            const auctionData = { id: doc.id, ...doc.data() };
            sellerAuctions.push(auctionData);
            console.log('Loaded auction:', auctionData.name);
        });
        
        // Sort manually since we removed orderBy
        sellerAuctions.sort((a, b) => {
            const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
            const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
            return dateB - dateA;
        });
        
        console.log(`Real-time update: ${sellerAuctions.length} auctions loaded`);
        
        if (currentPage === 'auctions') {
            renderAuctions();
        } else if (currentPage === 'dashboard') {
            renderDashboard();
        }
    }, (error) => {
        console.error('Error in auctions listener:', error);
        if (error.message.includes('index')) {
            showNotification('Please create Firestore index for auctions. Check console for link.', 'error');
            console.log('Create index at: https://console.firebase.google.com/project/cardarena-marketplace/firestore/indexes');
        } else {
            showNotification('Error loading auctions: ' + error.message, 'error');
        }
    });
}

// Upload image to Cloudinary
async function uploadToCloudinary(imageDataUrl) {
    return new Promise(async (resolve, reject) => {
        showNotification('Uploading image to Cloudinary...', 'info');
        
        let blob;
        if (imageDataUrl.startsWith('data:')) {
            blob = dataURLtoBlob(imageDataUrl);
        } else if (imageDataUrl.startsWith('http')) {
            try {
                const response = await fetch(imageDataUrl);
                blob = await response.blob();
            } catch (error) {
                reject(new Error('Failed to fetch existing image'));
                return;
            }
        } else {
            reject(new Error('Invalid image format'));
            return;
        }
        
        const formData = new FormData();
        formData.append('file', blob, 'card.jpg');
        formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
        formData.append('folder', `card_auctions/${currentUser.uid}`);
        
        fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, {
            method: 'POST',
            body: formData
        })
        .then(response => response.json())
        .then(data => {
            if (data.secure_url) {
                console.log('Uploaded to Cloudinary:', data.secure_url);
                showNotification('Image uploaded successfully!', 'success');
                resolve(data.secure_url);
            } else {
                reject(new Error('Upload failed: ' + JSON.stringify(data)));
            }
        })
        .catch(error => {
            console.error('Cloudinary upload error:', error);
            reject(error);
        });
    });
}

// Load auctions from Firebase
async function loadAuctionsFromFirebase() {
    try {
        if (!db) {
            console.error('Firestore not available');
            return;
        }
        
        console.log('Loading auctions for seller ID:', currentUser.uid);
        
        const auctionsSnapshot = await db.collection('auctions')
            .where('sellerId', '==', currentUser.uid)
            .get();
        
        sellerAuctions = [];
        auctionsSnapshot.forEach(doc => {
            sellerAuctions.push({ id: doc.id, ...doc.data() });
            console.log('Loaded auction:', doc.data().name);
        });
        
        // Sort manually
        sellerAuctions.sort((a, b) => {
            const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
            const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
            return dateB - dateA;
        });
        
        console.log(`Loaded ${sellerAuctions.length} auctions from Firebase`);
        
    } catch (error) {
        console.error('Error loading auctions from Firebase:', error);
        if (error.message.includes('index')) {
            showNotification('Please create Firestore index for auctions', 'error');
            console.log('Create index at: https://console.firebase.google.com/project/cardarena-marketplace/firestore/indexes');
        } else {
            showNotification('Failed to load auctions: ' + error.message, 'error');
        }
    }
}

// Save auction to Firebase
async function saveAuctionToFirebase(auctionData) {
    try {
        if (!db) throw new Error('Firestore not available');
        
        const auctionRef = db.collection('auctions').doc();
        const auctionId = auctionRef.id;
        
        auctionData.id = auctionId;
        auctionData.sellerId = currentUser.uid;
        auctionData.createdAt = firebase.firestore.FieldValue.serverTimestamp();
        
        console.log('Saving auction with sellerId:', currentUser.uid);
        
        await auctionRef.set(auctionData);
        console.log('Auction saved to Firebase successfully! ID:', auctionId);
        
        return { id: auctionId };
    } catch (error) {
        console.error('Error saving to Firebase:', error);
        throw error;
    }
}

// Update auction in Firebase
async function updateAuctionInFirebase(auctionId, auctionData) {
    try {
        if (!db) throw new Error('Firestore not available');
        
        auctionData.updatedAt = firebase.firestore.FieldValue.serverTimestamp();
        
        await db.collection('auctions').doc(auctionId).update(auctionData);
        console.log('Auction updated in Firebase:', auctionId);
        
    } catch (error) {
        console.error('Error updating in Firebase:', error);
        throw error;
    }
}

// Delete auction from Firebase
async function deleteAuctionFromFirebase(auctionId) {
    try {
        if (!db) throw new Error('Firestore not available');
        
        await db.collection('auctions').doc(auctionId).delete();
        console.log('Auction deleted from Firebase:', auctionId);
        
    } catch (error) {
        console.error('Error deleting from Firebase:', error);
        throw error;
    }
}

function initEventListeners() {
    document.querySelectorAll('.nav-item[data-page]').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const page = item.dataset.page;
            loadPage(page);
        });
    });
    
    const sidebarToggle = document.getElementById('sidebarToggle');
    const sidebar = document.getElementById('sidebar');
    
    if (sidebarToggle && sidebar) {
        sidebarToggle.addEventListener('click', () => {
            sidebar.classList.toggle('collapsed');
            const sellerMain = document.querySelector('.seller-main');
            if (sellerMain) {
                sellerMain.classList.toggle('expanded');
            }
        });
    }
    
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            if (auctionsUnsubscribe) {
                auctionsUnsubscribe();
            }
            await auth.signOut();
            window.location.href = '/index.html';
        });
    }
}

function loadPage(page) {
    currentPage = page;
    
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
        if (item.dataset.page === page) {
            item.classList.add('active');
        }
    });
    
    const titles = {
        dashboard: 'Dashboard',
        auctions: 'My Auctions',
        'create-auction': 'Create Auction',
        'bid-history': 'Bid History',
        'sold-items': 'Sold Items',
        wallet: 'Wallet',
        payout: 'Payout Request'
    };
    const pageTitleElem = document.getElementById('pageTitle');
    if (pageTitleElem) {
        pageTitleElem.textContent = titles[page] || 'Dashboard';
    }
    
    switch(page) {
        case 'dashboard':
            renderDashboard();
            break;
        case 'auctions':
            renderAuctions();
            break;
        case 'create-auction':
            renderCreateAuction();
            break;
        case 'bid-history':
            renderBidHistory();
            break;
        case 'sold-items':
            renderSoldItems();
            break;
        case 'wallet':
            renderWallet();
            break;
        case 'payout':
            renderPayout();
            break;
        case 'inbox':
        window.location.href = 'inbox.html';
        break;
    }
}

function formatPrice(price) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2
    }).format(price);
}

function renderDashboard() {
    const content = document.getElementById('contentArea');
    if (!content) return;
    
    const activeAuctions = sellerAuctions.filter(a => a.status === 'active').length;
    const soldItems = sellerAuctions.filter(a => a.status === 'sold').length;
    const totalRevenue = sellerAuctions
        .filter(a => a.status === 'sold')
        .reduce((sum, a) => sum + (a.finalPrice || 0), 0);
    const totalBidsReceived = sellerAuctions.reduce((sum, a) => sum + (a.bidCount || 0), 0);
    
    content.innerHTML = `
        <div class="dashboard-stats">
            <div class="stat-card">
                <div class="stat-icon"><i class="fas fa-chart-line"></i></div>
                <div class="stat-value">$${totalRevenue.toLocaleString()}</div>
                <div class="stat-label">Total Sales</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon"><i class="fas fa-dollar-sign"></i></div>
                <div class="stat-value">$${totalRevenue.toLocaleString()}</div>
                <div class="stat-label">Total Revenue</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon"><i class="fas fa-gavel"></i></div>
                <div class="stat-value">${activeAuctions}</div>
                <div class="stat-label">Active Auctions</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon"><i class="fas fa-truck"></i></div>
                <div class="stat-value">${soldItems}</div>
                <div class="stat-label">Items Sold</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon"><i class="fas fa-users"></i></div>
                <div class="stat-value">${totalBidsReceived}</div>
                <div class="stat-label">Total Bids Received</div>
            </div>
        </div>
        
        <div class="dashboard-section">
            <div class="section-header">
                <h3>Your Auctions (${sellerAuctions.length} total)</h3>
                <button class="btn btn-secondary" onclick="loadPage('auctions')">View All</button>
            </div>
            <div class="auctions-grid">
                ${sellerAuctions.slice(0, 4).map(auction => `
                    <div class="auction-card">
                        <div class="auction-card-image">
                            <img src="${auction.imageUrl}" alt="${auction.name}" onerror="this.src='https://placehold.co/300x300?text=No+Image'">
                        </div>
                        <div class="auction-card-content">
                            <div class="auction-card-title">${auction.name}</div>
                            <div class="auction-card-price">${formatPrice(auction.currentBid)}</div>
                            <span class="auction-card-status status-${auction.status}">${auction.status.toUpperCase()}</span>
                        </div>
                    </div>
                `).join('')}
                ${sellerAuctions.length === 0 ? `
                    <div class="empty-state" style="grid-column: span 4;">
                        <p>No auctions yet. <button class="btn btn-primary" onclick="loadPage('create-auction')">Create your first auction</button></p>
                    </div>
                ` : ''}
            </div>
        </div>
    `;
}

// ============= AUCTION CREATION FUNCTIONS =============

function renderCreateAuction() {
    const content = document.getElementById('contentArea');
    if (!content) return;
    
    scannedImageData = null;
    detectedCardInfo = null;
    currentCloudinaryImageUrl = null;
    
    content.innerHTML = `
        <div class="create-auction-container">
            <div class="page-header">
                <h1><i class="fas fa-plus-circle"></i> Create New Auction</h1>
                <p>Scan your card with CardSight AI or upload images manually</p>
            </div>
            
            <div class="scan-options-card">
                <div class="scan-methods">
                    <button class="btn-scan" id="scanCameraBtn">
                        <i class="fas fa-camera"></i> Scan with Camera
                    </button>
                    <button class="btn-upload" id="uploadImageBtn">
                        <i class="fas fa-upload"></i> Upload Image
                    </button>
                </div>
                
                <div id="cameraContainer" style="display: none;">
                    <div class="camera-wrapper">
                        <video id="cameraVideo" autoplay playsinline></video>
                        <canvas id="overlayCanvas"></canvas>
                        <div class="camera-controls">
                            <button class="btn-capture" id="captureBtn">
                                <i class="fas fa-camera"></i> Capture Card
                            </button>
                            <button class="btn-cancel" id="stopCameraBtn">
                                <i class="fas fa-times"></i> Cancel
                            </button>
                        </div>
                    </div>
                    <div class="camera-instructions">
                        <i class="fas fa-info-circle"></i> Place your card flat on a well-lit surface within the frame
                    </div>
                </div>
                
                <input type="file" id="cardImageUpload" accept="image/*" style="display: none;">
            </div>
            
            <div id="scanProgress" style="display: none;">
                <div class="progress-card">
                    <div class="spinner"><i class="fas fa-spinner fa-spin"></i></div>
                    <p id="scanProgressMessage">Analyzing card with CardSight AI...</p>
                    <div class="progress-bar">
                        <div id="scanProgressBar" style="width: 0%"></div>
                    </div>
                    <p id="scanStatus" class="scan-status">Detecting card...</p>
                </div>
            </div>
            
            <div id="auctionForm" style="display: none;">
                <div class="form-card">
                    <h3><i class="fas fa-edit"></i> Auction Details</h3>
                    
                    <div class="preview-row">
                        <div class="preview-image">
                            <img id="previewImage" src="" alt="Card preview">
                        </div>
                        <div class="preview-info">
                            <div class="info-badge" id="confidenceBadge"></div>
                        </div>
                    </div>
                    
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-tag"></i> Card Name *</label>
                            <input type="text" id="cardName" placeholder="Card name">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-hashtag"></i> Card Number</label>
                            <input type="text" id="cardNumber" placeholder="e.g., 4/102">
                        </div>
                    </div>
                    
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-layer-group"></i> Set Name</label>
                            <input type="text" id="cardSet" placeholder="Set name">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-calendar"></i> Year</label>
                            <input type="text" id="cardYear" placeholder="Year">
                        </div>
                    </div>
                    
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-building"></i> Manufacturer</label>
                            <input type="text" id="manufacturer" placeholder="e.g., Nintendo, Wizards of the Coast">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-folder"></i> Category</label>
                            <select id="category">
                                <option value="">Select Category</option>
                                <option value="Pokemon">Pokemon</option>
                                <option value="Sports">Sports Cards</option>
                                <option value="Yu-Gi-Oh">Yu-Gi-Oh</option>
                                <option value="Magic">Magic: The Gathering</option>
                                <option value="One Piece">One Piece</option>
                            </select>
                        </div>
                    </div>
                    
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-star"></i> Rarity</label>
                            <input type="text" id="rarity" placeholder="e.g., Common, Rare, Holo">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-clipboard-list"></i> Condition</label>
                            <select id="condition">
                                <option value="Mint">Mint</option>
                                <option value="Near Mint">Near Mint</option>
                                <option value="Excellent">Excellent</option>
                                <option value="Good">Good</option>
                                <option value="Fair">Fair</option>
                            </select>
                        </div>
                    </div>
                    
                    <div class="form-row">
                        <div class="form-group">
                            <label><i class="fas fa-user-check"></i> Graded By</label>
                            <input type="text" id="gradedBy" placeholder="e.g., PSA, BGS, CGC">
                        </div>
                        <div class="form-group">
                            <label><i class="fas fa-id-card"></i> Grading Number</label>
                            <input type="text" id="gradingNumber" placeholder="Grading certification number">
                        </div>
                    </div>
                    
                    <div class="form-group">
                        <label><i class="fas fa-align-left"></i> Description</label>
                        <textarea id="description" rows="3" placeholder="Describe the card condition, features, etc."></textarea>
                    </div>
                    
                    <hr>
                    
                    <h4><i class="fas fa-gavel"></i> Auction Settings</h4>
                    
                    <div class="form-row">
                        <div class="form-group">
                            <label>Starting Price ($) *</label>
                            <input type="number" id="startingPrice" step="0.01" placeholder="0.00">
                        </div>
                        <div class="form-group">
                            <label>Reserve Price ($)</label>
                            <input type="number" id="reservePrice" step="0.01" placeholder="Optional">
                        </div>
                    </div>
                    
                    <div class="form-row">
                        <div class="form-group">
                            <label>Auction Duration</label>
                            <select id="duration">
                                <option value="1">1 Day</option>
                                <option value="3">3 Days</option>
                                <option value="5">5 Days</option>
                                <option value="7" selected>7 Days</option>
                                <option value="14">14 Days</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Shipping Cost ($)</label>
                            <input type="number" id="shippingCost" step="0.01" placeholder="0.00">
                        </div>
                    </div>
                    
                    <div class="form-actions">
                        <button class="btn btn-primary" id="createAuctionBtn">
                            <i class="fas fa-check-circle"></i> Create Auction
                        </button>
                        <button class="btn btn-secondary" onclick="loadPage('auctions')">
                            Cancel
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    setupScanningEvents();
}

function setupScanningEvents() {
    const scanCameraBtn = document.getElementById('scanCameraBtn');
    const uploadImageBtn = document.getElementById('uploadImageBtn');
    const stopCameraBtn = document.getElementById('stopCameraBtn');
    const captureBtn = document.getElementById('captureBtn');
    const imageUpload = document.getElementById('cardImageUpload');
    const createBtn = document.getElementById('createAuctionBtn');
    
    if (scanCameraBtn) scanCameraBtn.addEventListener('click', () => startCamera());
    if (uploadImageBtn) uploadImageBtn.addEventListener('click', () => imageUpload.click());
    if (stopCameraBtn) stopCameraBtn.addEventListener('click', () => stopCamera());
    if (captureBtn) captureBtn.addEventListener('click', () => captureAndProcess());
    if (imageUpload) imageUpload.addEventListener('change', (e) => {
        if (e.target.files[0]) processUploadedImage(e.target.files[0]);
    });
    if (createBtn) createBtn.addEventListener('click', () => createAuction());
}

async function startCamera() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        const video = document.getElementById('cameraVideo');
        const cameraContainer = document.getElementById('cameraContainer');
        
        if (video) {
            video.srcObject = stream;
            video.setAttribute('playsinline', true);
            await video.play();
            drawOverlayFrame(video);
        }
        
        cameraContainer.style.display = 'block';
        currentStream = stream;
        
        const scanOptions = document.querySelector('.scan-methods');
        if (scanOptions) scanOptions.style.display = 'none';
        
        showNotification('Camera ready! Position card within the frame.', 'success');
    } catch (error) {
        showNotification('Unable to access camera.', 'error');
    }
}

function drawOverlayFrame(video) {
    const overlayCanvas = document.getElementById('overlayCanvas');
    if (!overlayCanvas) return;
    
    const ctx = overlayCanvas.getContext('2d');
    
    const drawFrame = () => {
        if (!video.videoWidth) {
            requestAnimationFrame(drawFrame);
            return;
        }
        
        overlayCanvas.width = video.videoWidth;
        overlayCanvas.height = video.videoHeight;
        ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
        
        const frameWidth = overlayCanvas.width * 0.85;
        const frameHeight = overlayCanvas.height * 0.7;
        const frameX = (overlayCanvas.width - frameWidth) / 2;
        const frameY = (overlayCanvas.height - frameHeight) / 2;
        
        ctx.strokeStyle = '#2563EB';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 10]);
        ctx.strokeRect(frameX, frameY, frameWidth, frameHeight);
        
        if (currentStream) requestAnimationFrame(drawFrame);
    };
    drawFrame();
}

function stopCamera() {
    if (currentStream) {
        currentStream.getTracks().forEach(track => track.stop());
        currentStream = null;
    }
    const cameraContainer = document.getElementById('cameraContainer');
    if (cameraContainer) cameraContainer.style.display = 'none';
    const scanOptions = document.querySelector('.scan-methods');
    if (scanOptions) scanOptions.style.display = 'flex';
}

function captureAndProcess() {
    const video = document.getElementById('cameraVideo');
    if (!video || !video.videoWidth) {
        showNotification('Camera not ready.', 'error');
        return;
    }
    
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    
    const frameWidth = canvas.width * 0.85;
    const frameHeight = canvas.height * 0.7;
    const frameX = (canvas.width - frameWidth) / 2;
    const frameY = (canvas.height - frameHeight) / 2;
    
    ctx.drawImage(video, frameX, frameY, frameWidth, frameHeight, 0, 0, canvas.width, canvas.height);
    
    canvas.toBlob((blob) => {
        const file = new File([blob], 'card-scan.jpg', { type: 'image/jpeg' });
        processCardImage(file);
        stopCamera();
    }, 'image/jpeg', 0.95);
}

function processUploadedImage(file) {
    processCardImage(file);
}

async function processCardImage(file) {
    const scanProgress = document.getElementById('scanProgress');
    const scanOptions = document.querySelector('.scan-methods');
    const progressBar = document.getElementById('scanProgressBar');
    const scanStatus = document.getElementById('scanStatus');
    
    if (scanOptions) scanOptions.style.display = 'none';
    scanProgress.style.display = 'block';
    
    scanStatus.textContent = 'Step 1: Loading image...';
    progressBar.style.width = '20%';
    
    const reader = new FileReader();
    reader.onload = async (e) => {
        const imageDataUrl = e.target.result;
        scanStatus.textContent = 'Step 2: Analyzing with CardSight AI...';
        progressBar.style.width = '50%';
        
        scannedImageData = imageDataUrl;
        document.getElementById('previewImage').src = imageDataUrl;
        
        const cardSightResult = await analyzeWithCardSight(imageDataUrl);
        
        if (!cardSightResult || cardSightResult.error) {
            showNotification('Failed to analyze card.', 'error');
            scanProgress.style.display = 'none';
            if (scanOptions) scanOptions.style.display = 'flex';
            return;
        }
        
        progressBar.style.width = '80%';
        scanStatus.textContent = 'Step 3: Processing results...';
        detectedCardInfo = cardSightResult;
        progressBar.style.width = '100%';
        scanStatus.textContent = 'Complete!';
        scanProgress.style.display = 'none';
        
        fillFormWithDetectedData(cardSightResult);
        
        const auctionForm = document.getElementById('auctionForm');
        if (auctionForm) {
            auctionForm.style.display = 'block';
            auctionForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        
        showNotification('Card identified successfully!', 'success');
    };
    reader.readAsDataURL(file);
}

async function analyzeWithCardSight(imageDataUrl) {
    try {
        const blob = dataURLtoBlob(imageDataUrl);
        const formData = new FormData();
        formData.append('image', blob, 'card.jpg');
        
        const response = await fetch('https://api.cardsight.ai/v1/identify/card/pokemon', {
            method: 'POST',
            headers: { 'X-API-Key': CARDSIGHT_API_KEY },
            body: formData
        });
        
        const data = await response.json();
        console.log('API Response:', data);
        
        let extractedInfo = {
            name: 'Unknown', cardNumber: 'Unknown', setName: 'Unknown',
            year: 'Unknown', rarity: 'Unknown', language: 'Unknown',
            grade: 'Raw', manufacturer: 'Unknown', confidence: 'N/A',
            artist: 'Unknown', hp: 'Unknown', evolvesFrom: 'Unknown',
            weakness: 'Unknown', retreatCost: 'Unknown', type: 'Unknown'
        };
        
        if (data.detections && data.detections.length > 0) {
            const detection = data.detections[0];
            const card = detection.card;
            extractedInfo.confidence = detection.confidence || 'N/A';
            
            if (card) {
                extractedInfo.name = card.name || 'Unknown';
                extractedInfo.cardNumber = card.number || 'Unknown';
                extractedInfo.setName = card.setName || 'Unknown';
                extractedInfo.year = card.year || 'Unknown';
                extractedInfo.manufacturer = card.manufacturer || 'Unknown';
                
                if (card.fields && Array.isArray(card.fields)) {
                    card.fields.forEach(field => {
                        switch(field.key) {
                            case 'RARITY': extractedInfo.rarity = field.value; break;
                            case 'ARTIST': extractedInfo.artist = field.value; break;
                            case 'HP': extractedInfo.hp = field.value; break;
                            case 'EVOLVES_FROM': extractedInfo.evolvesFrom = field.value; break;
                            case 'WEAKNESS': extractedInfo.weakness = field.value; break;
                            case 'RETREAT_COST': extractedInfo.retreatCost = field.value; break;
                            case 'TYPE': extractedInfo.type = field.value; break;
                        }
                    });
                }
            }
            
            if (detection.grading) {
                extractedInfo.grade = detection.grading.grade?.value || 'Raw';
            }
        }
        
        let category = 'Trading Card';
        const searchText = (extractedInfo.name + ' ' + extractedInfo.setName).toLowerCase();
        if (searchText.includes('pokemon')) category = 'Pokemon';
        else if (searchText.includes('magic')) category = 'Magic';
        else if (searchText.includes('yugioh')) category = 'Yu-Gi-Oh';
        
        const extractedMessage = `✅ CARD EXTRACTED!\n\n📛 Name: ${extractedInfo.name}\n🔢 Number: ${extractedInfo.cardNumber}\n📦 Set: ${extractedInfo.setName}\n📅 Year: ${extractedInfo.year}\n⭐ Rarity: ${extractedInfo.rarity}\n🏭 Manufacturer: ${extractedInfo.manufacturer}\n🏷️ Grade: ${extractedInfo.grade}\n📂 Category: ${category}\n\nClick OK to fill the form.`;
        
        if (!confirm(extractedMessage)) {
            return { error: true, message: 'User cancelled' };
        }
        
        return {
            name: extractedInfo.name, cardNumber: extractedInfo.cardNumber,
            set: extractedInfo.setName, year: extractedInfo.year,
            rarity: extractedInfo.rarity, manufacturer: extractedInfo.manufacturer,
            grade: extractedInfo.grade, category: category,
            confidence: extractedInfo.confidence === 'N/A' ? 85 : parseInt(extractedInfo.confidence) || 85,
            artist: extractedInfo.artist, hp: extractedInfo.hp,
            evolvesFrom: extractedInfo.evolvesFrom, weakness: extractedInfo.weakness,
            retreatCost: extractedInfo.retreatCost, type: extractedInfo.type
        };
    } catch (error) {
        alert(`API Error: ${error.message}`);
        return { error: true, message: error.message };
    }
}

function dataURLtoBlob(dataUrl) {
    const arr = dataUrl.split(',');
    const mime = arr[0].match(/:(.*?);/)[1];
    const bstr = atob(arr[1]);
    const u8arr = new Uint8Array(bstr.length);
    for (let i = 0; i < bstr.length; i++) u8arr[i] = bstr.charCodeAt(i);
    return new Blob([u8arr], { type: mime });
}

function fillFormWithDetectedData(cardInfo) {
    const fields = ['cardName', 'cardNumber', 'cardSet', 'cardYear', 'manufacturer', 'rarity'];
    const values = [cardInfo.name, cardInfo.cardNumber, cardInfo.set, cardInfo.year, cardInfo.manufacturer, cardInfo.rarity];
    fields.forEach((field, i) => {
        const el = document.getElementById(field);
        if (el) el.value = values[i] || '';
    });
    
    const categorySelect = document.getElementById('category');
    if (categorySelect && cardInfo.category) {
        for (let i = 0; i < categorySelect.options.length; i++) {
            if (categorySelect.options[i].value === cardInfo.category) {
                categorySelect.selectedIndex = i;
                break;
            }
        }
    }
    
    const startingPrice = document.getElementById('startingPrice');
    if (startingPrice) startingPrice.value = 50;
    
    const confidenceBadge = document.getElementById('confidenceBadge');
    if (confidenceBadge) {
        confidenceBadge.innerHTML = `<span style="background: #10B98120; color: #10B981; padding: 4px 12px; border-radius: 20px;">Confidence: ${cardInfo.confidence}%</span>`;
    }
    
    const description = document.getElementById('description');
    if (description && cardInfo.name) {
        description.value = `${cardInfo.name} ${cardInfo.cardNumber ? `(#${cardInfo.cardNumber})` : ''} - ${cardInfo.rarity || ''} card from ${cardInfo.set || 'unknown set'}. ${cardInfo.manufacturer ? `Published by ${cardInfo.manufacturer}.` : ''} Card condition as shown.`;
    }
    
    showNotification(`Card information filled!`, 'success');
}

async function createAuction() {
    const cardName = document.getElementById('cardName')?.value;
    const startingPrice = parseFloat(document.getElementById('startingPrice')?.value);
    
    if (!cardName) { showNotification('Please enter card name', 'error'); return; }
    if (!startingPrice || startingPrice < 1) { showNotification('Please enter valid starting price', 'error'); return; }
    if (!scannedImageData) { showNotification('Please scan or upload a card image first', 'error'); return; }
    
    const createBtn = document.getElementById('createAuctionBtn');
    if (createBtn) {
        createBtn.disabled = true;
        createBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating...';
    }
    
    try {
        showNotification('Uploading image to Cloudinary...', 'info');
        const cloudinaryUrl = await uploadToCloudinary(scannedImageData);
        
        if (!cloudinaryUrl) {
            throw new Error('Failed to upload image to Cloudinary');
        }
        
        const endTime = new Date();
        endTime.setDate(endTime.getDate() + (parseInt(document.getElementById('duration')?.value) || 7));
        
        const auctionData = {
            name: cardName,
            cardNumber: document.getElementById('cardNumber')?.value || '',
            set: document.getElementById('cardSet')?.value || '',
            year: document.getElementById('cardYear')?.value || '',
            manufacturer: document.getElementById('manufacturer')?.value || '',
            category: document.getElementById('category')?.value || '',
            rarity: document.getElementById('rarity')?.value || '',
            condition: document.getElementById('condition')?.value || '',
            gradedBy: document.getElementById('gradedBy')?.value || '',
            gradingNumber: document.getElementById('gradingNumber')?.value || '',
            description: document.getElementById('description')?.value || '',
            startingPrice: startingPrice,
            currentBid: startingPrice,
            reservePrice: parseFloat(document.getElementById('reservePrice')?.value) || 0,
            shippingCost: parseFloat(document.getElementById('shippingCost')?.value) || 0,
            duration: parseInt(document.getElementById('duration')?.value) || 7,
            status: 'active',
            bidCount: 0,
            imageUrl: cloudinaryUrl,
            sellerEmail: currentUserEmail,
            sellerId: currentUser.uid,
            sellerName: currentUserEmail?.split('@')[0] || 'Seller',
            scannedByAI: true,
            cardsightData: detectedCardInfo,
            endTime: endTime.toISOString()
        };
        
        console.log('Creating auction with sellerId:', currentUser.uid);
        
        await saveAuctionToFirebase(auctionData);
        
        showNotification('Auction created successfully!', 'success');
        
        resetAuctionForm();
        
        setTimeout(() => loadPage('auctions'), 2000);
    } catch (error) {
        console.error('Error:', error);
        showNotification('Failed to create auction: ' + error.message, 'error');
    } finally {
        if (createBtn) {
            createBtn.disabled = false;
            createBtn.innerHTML = '<i class="fas fa-check-circle"></i> Create Auction';
        }
    }
}

function resetAuctionForm() {
    const formFields = ['cardName', 'cardNumber', 'cardSet', 'cardYear', 'manufacturer', 'rarity', 'gradedBy', 'gradingNumber', 'description', 'startingPrice', 'reservePrice', 'shippingCost'];
    formFields.forEach(field => {
        const element = document.getElementById(field);
        if (element) element.value = '';
    });
    
    const categorySelect = document.getElementById('category');
    if (categorySelect) categorySelect.selectedIndex = 0;
    
    const conditionSelect = document.getElementById('condition');
    if (conditionSelect) conditionSelect.selectedIndex = 0;
    
    const durationSelect = document.getElementById('duration');
    if (durationSelect) durationSelect.value = '7';
    
    const previewImage = document.getElementById('previewImage');
    if (previewImage) previewImage.src = '';
    
    scannedImageData = null;
    detectedCardInfo = null;
    
    const auctionForm = document.getElementById('auctionForm');
    if (auctionForm) auctionForm.style.display = 'none';
    
    const scanOptions = document.querySelector('.scan-methods');
    if (scanOptions) scanOptions.style.display = 'flex';
}

function renderAuctions() {
    const content = document.getElementById('contentArea');
    if (!content) return;
    
    console.log('Rendering auctions page. Total auctions:', sellerAuctions.length);
    
    const activeAuctions = sellerAuctions.filter(a => a.status === 'active');
    const endedAuctions = sellerAuctions.filter(a => a.status === 'ended');
    const soldAuctions = sellerAuctions.filter(a => a.status === 'sold');
    
    content.innerHTML = `
        <div class="auctions-header">
            <h1><i class="fas fa-gavel"></i> My Auctions (${sellerAuctions.length})</h1>
            <button class="btn btn-primary" onclick="loadPage('create-auction')">
                <i class="fas fa-plus"></i> New Auction
            </button>
        </div>
        
        <div class="tabs">
            <button class="tab-btn active" data-tab="active">Active (${activeAuctions.length})</button>
            <button class="tab-btn" data-tab="ended">Ended (${endedAuctions.length})</button>
            <button class="tab-btn" data-tab="sold">Sold (${soldAuctions.length})</button>
        </div>
        
        <div id="active-tab" class="tab-content active">${renderAuctionGrid(activeAuctions)}</div>
        <div id="ended-tab" class="tab-content">${renderAuctionGrid(endedAuctions)}</div>
        <div id="sold-tab" class="tab-content">${renderAuctionGrid(soldAuctions)}</div>
    `;
    
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const tab = btn.dataset.tab;
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
            btn.classList.add('active');
            const activeContent = document.getElementById(`${tab}-tab`);
            if (activeContent) activeContent.classList.add('active');
        });
    });
}

function renderAuctionGrid(auctions) {
    if (auctions.length === 0) {
        return `
            <div class="empty-state">
                <div class="empty-state-icon"><i class="fas fa-gavel"></i></div>
                <h3>No auctions found</h3>
                <button class="btn btn-primary" onclick="loadPage('create-auction')">Create Auction</button>
            </div>
        `;
    }
    
    return `
        <div class="auctions-grid">
            ${auctions.map(auction => `
                <div class="auction-card">
                    <div class="auction-card-image">
                        <img src="${auction.imageUrl}" alt="${auction.name}" onerror="this.src='https://placehold.co/300x300?text=No+Image'">
                    </div>
                    <div class="auction-card-content">
                        <div class="auction-card-title">${auction.name}</div>
                        <div class="auction-card-price">${formatPrice(auction.currentBid)}</div>
                        <div class="auction-card-meta">
                            <span><i class="fas fa-tag"></i> ${auction.category || 'Uncategorized'}</span>
                            <span><i class="fas fa-gavel"></i> ${auction.bidCount || 0} bids</span>
                        </div>
                        ${auction.gradedBy ? `<div class="auction-card-graded"><i class="fas fa-certificate"></i> ${auction.gradedBy}</div>` : ''}
                        <span class="auction-card-status status-${auction.status}">${auction.status.toUpperCase()}</span>
                        <div class="auction-card-actions">
                            <button class="btn btn-secondary btn-sm" onclick="viewAuctionDetails('${auction.id}')"><i class="fas fa-eye"></i> View</button>
                            ${auction.status === 'active' ? `
                                <button class="btn btn-primary btn-sm" onclick="editAuction('${auction.id}')"><i class="fas fa-edit"></i> Edit</button>
                                <button class="btn btn-danger btn-sm" onclick="deleteAuction('${auction.id}')"><i class="fas fa-trash"></i> Delete</button>
                            ` : ''}
                        </div>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
}

window.viewAuctionDetails = (auctionId) => {
    const auction = sellerAuctions.find(a => a.id === auctionId);
    if (!auction) return;
    
    const endTime = new Date(auction.endTime);
    const now = new Date();
    const timeRemaining = endTime - now;
    const days = Math.floor(timeRemaining / (1000 * 60 * 60 * 24));
    const hours = Math.floor((timeRemaining % (86400000)) / 3600000);
    
    const modal = document.createElement('div');
    modal.style.cssText = `position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.8);display:flex;align-items:center;justify-content:center;z-index:10000;`;
    modal.innerHTML = `
        <div style="background:white;border-radius:24px;max-width:500px;width:90%;max-height:80vh;overflow-y:auto;">
            <div style="padding:20px;border-bottom:1px solid #E2E8F0;display:flex;justify-content:space-between;">
                <h3>Auction Details</h3>
                <button onclick="this.closest('div').parentElement.remove()" style="background:none;border:none;font-size:24px;">&times;</button>
            </div>
            <div style="padding:24px;">
                <img src="${auction.imageUrl}" style="width:100%;border-radius:12px;margin-bottom:20px;" onerror="this.src='https://placehold.co/300x300?text=No+Image'">
                <h2>${auction.name}</h2>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:20px 0;">
                    <div><strong>Number:</strong><br>${auction.cardNumber || 'N/A'}</div>
                    <div><strong>Set:</strong><br>${auction.set || 'N/A'}</div>
                    <div><strong>Year:</strong><br>${auction.year || 'N/A'}</div>
                    <div><strong>Rarity:</strong><br>${auction.rarity || 'N/A'}</div>
                    <div><strong>Condition:</strong><br>${auction.condition || 'N/A'}</div>
                    <div><strong>Graded By:</strong><br>${auction.gradedBy || 'Raw'}</div>
                </div>
                <div style="background:#F1F5F9;padding:16px;border-radius:12px;">
                    <div><strong>Current Bid:</strong> ${formatPrice(auction.currentBid)}</div>
                    <div><strong>Starting Price:</strong> ${formatPrice(auction.startingPrice)}</div>
                    <div><strong>Shipping:</strong> ${formatPrice(auction.shippingCost)}</div>
                    <div><strong>Time Left:</strong> ${timeRemaining > 0 ? `${days}d ${hours}h` : 'Ended'}</div>
                </div>
                <div style="display:flex;gap:12px;margin-top:20px;">
                    <button onclick="closeModalAndEdit('${auctionId}')" style="flex:1;background:#2563EB;color:white;padding:12px;border:none;border-radius:40px;">Edit</button>
                    <button onclick="closeModalAndDelete('${auctionId}')" style="flex:1;background:#EF4444;color:white;padding:12px;border:none;border-radius:40px;">Delete</button>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
};

window.closeModalAndEdit = (id) => { 
    document.querySelector('div[style*="position:fixed"]')?.remove(); 
    editAuction(id); 
};

window.closeModalAndDelete = (id) => { 
    document.querySelector('div[style*="position:fixed"]')?.remove(); 
    deleteAuction(id); 
};

window.editAuction = async (auctionId) => {
    const auction = sellerAuctions.find(a => a.id === auctionId);
    if (!auction) return;
    
    sessionStorage.setItem('editing_auction_id', auctionId);
    loadPage('create-auction');
    
    setTimeout(() => {
        document.getElementById('cardName').value = auction.name || '';
        document.getElementById('cardNumber').value = auction.cardNumber || '';
        document.getElementById('cardSet').value = auction.set || '';
        document.getElementById('cardYear').value = auction.year || '';
        document.getElementById('manufacturer').value = auction.manufacturer || '';
        document.getElementById('rarity').value = auction.rarity || '';
        document.getElementById('gradedBy').value = auction.gradedBy || '';
        document.getElementById('gradingNumber').value = auction.gradingNumber || '';
        document.getElementById('description').value = auction.description || '';
        document.getElementById('startingPrice').value = auction.startingPrice || '';
        document.getElementById('reservePrice').value = auction.reservePrice || '';
        document.getElementById('shippingCost').value = auction.shippingCost || '';
        document.getElementById('duration').value = auction.duration || '7';
        document.getElementById('condition').value = auction.condition || 'Mint';
        
        const categorySelect = document.getElementById('category');
        if (categorySelect && auction.category) {
            for (let i = 0; i < categorySelect.options.length; i++) {
                if (categorySelect.options[i].value === auction.category) {
                    categorySelect.selectedIndex = i;
                    break;
                }
            }
        }
        
        const previewImage = document.getElementById('previewImage');
        if (previewImage) previewImage.src = auction.imageUrl;
        
        scannedImageData = auction.imageUrl;
        
        const auctionForm = document.getElementById('auctionForm');
        if (auctionForm) auctionForm.style.display = 'block';
        
        const createBtn = document.getElementById('createAuctionBtn');
        if (createBtn) {
            createBtn.innerHTML = '<i class="fas fa-save"></i> Update Auction';
            createBtn.onclick = () => updateAuction(auction.id);
        }
        
        showNotification('Edit mode: Update the information and click Update Auction', 'info');
    }, 100);
};

window.deleteAuction = async (auctionId) => {
    if (!confirm('Delete this auction? This cannot be undone.')) return;
    
    try {
        showNotification('Deleting auction...', 'info');
        await deleteAuctionFromFirebase(auctionId);
        showNotification('Auction deleted successfully!', 'success');
    } catch (error) {
        console.error('Error deleting auction:', error);
        showNotification('Failed to delete auction: ' + error.message, 'error');
    }
};

async function updateAuction(auctionId) {
    const cardName = document.getElementById('cardName')?.value;
    const startingPrice = parseFloat(document.getElementById('startingPrice')?.value);
    
    if (!cardName || !startingPrice) {
        showNotification('Please fill required fields', 'error');
        return;
    }
    
    const updateBtn = document.getElementById('createAuctionBtn');
    if (updateBtn) {
        updateBtn.disabled = true;
        updateBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Updating...';
    }
    
    try {
        const existingAuction = sellerAuctions.find(a => a.id === auctionId);
        let imageUrl = existingAuction.imageUrl;
        
        if (scannedImageData && scannedImageData.startsWith('data:') && scannedImageData !== imageUrl) {
            showNotification('Uploading new image to Cloudinary...', 'info');
            imageUrl = await uploadToCloudinary(scannedImageData);
        }
        
        const endTime = new Date();
        endTime.setDate(endTime.getDate() + (parseInt(document.getElementById('duration')?.value) || 7));
        
        const updatedAuction = {
            name: cardName,
            cardNumber: document.getElementById('cardNumber')?.value || '',
            set: document.getElementById('cardSet')?.value || '',
            year: document.getElementById('cardYear')?.value || '',
            manufacturer: document.getElementById('manufacturer')?.value || '',
            category: document.getElementById('category')?.value || '',
            rarity: document.getElementById('rarity')?.value || '',
            condition: document.getElementById('condition')?.value || '',
            gradedBy: document.getElementById('gradedBy')?.value || '',
            gradingNumber: document.getElementById('gradingNumber')?.value || '',
            description: document.getElementById('description')?.value || '',
            startingPrice: startingPrice,
            currentBid: startingPrice,
            reservePrice: parseFloat(document.getElementById('reservePrice')?.value) || 0,
            shippingCost: parseFloat(document.getElementById('shippingCost')?.value) || 0,
            duration: parseInt(document.getElementById('duration')?.value) || 7,
            imageUrl: imageUrl,
            endTime: endTime.toISOString(),
            updatedAt: new Date().toISOString()
        };
        
        await updateAuctionInFirebase(auctionId, updatedAuction);
        showNotification('Auction updated successfully!', 'success');
        
        if (updateBtn) {
            updateBtn.innerHTML = '<i class="fas fa-check-circle"></i> Create Auction';
            updateBtn.onclick = () => createAuction();
        }
        
        setTimeout(() => loadPage('auctions'), 1500);
    } catch (error) {
        console.error('Error updating auction:', error);
        showNotification('Failed to update auction: ' + error.message, 'error');
        if (updateBtn) {
            updateBtn.disabled = false;
            updateBtn.innerHTML = '<i class="fas fa-save"></i> Update Auction';
        }
    }
}

function renderBidHistory() {
    const content = document.getElementById('contentArea');
    if (!content) return;
    
    // Show loading state
    content.innerHTML = `
        <div class="dashboard-section">
            <div class="loading-state" style="text-align: center; padding: 40px;">
                <div class="spinner" style="width: 40px; height: 40px; border: 3px solid #E2E8F0; border-top-color: #2563EB; border-radius: 50%; animation: spin 0.8s linear infinite; margin: 0 auto 16px;"></div>
                <p>Loading bid history...</p>
            </div>
        </div>
    `;
    
    loadBidHistoryData();
}

async function loadBidHistoryData() {
    try {
        // First, get all auctions by this seller
        const auctionsSnapshot = await db.collection('auctions')
            .where('sellerId', '==', currentUser.uid)
            .get();
        
        const sellerAuctionsIds = [];
        const auctionNames = {};
        
        auctionsSnapshot.forEach(doc => {
            const auction = doc.data();
            sellerAuctionsIds.push(doc.id);
            auctionNames[doc.id] = auction.name;
        });
        
        if (sellerAuctionsIds.length === 0) {
            document.getElementById('contentArea').innerHTML = `
                <div class="empty-state">
                    <div class="empty-state-icon"><i class="fas fa-history"></i></div>
                    <h3>No Bid History</h3>
                    <p>When buyers place bids on your auctions, they will appear here.</p>
                    <button class="btn btn-primary" onclick="loadPage('create-auction')">Create an Auction</button>
                </div>
            `;
            return;
        }
        
        // Get all bids for these auctions
        const allBids = [];
        
        for (const auctionId of sellerAuctionsIds) {
            const bidsSnapshot = await db.collection('bids')
                .where('auctionId', '==', auctionId)
                .orderBy('timestamp', 'desc')
                .get();
            
            bidsSnapshot.forEach(doc => {
                const bid = doc.data();
                allBids.push({
                    id: doc.id,
                    auctionId: auctionId,
                    auctionName: auctionNames[auctionId],
                    bidderName: bid.bidderName || bid.bidderId?.substring(0, 8) || 'Anonymous',
                    bidderId: bid.bidderId,
                    amount: bid.amount,
                    timestamp: bid.timestamp,
                    isWinning: false // Will determine later
                });
            });
        }
        
        // Sort all bids by timestamp (newest first)
        allBids.sort((a, b) => {
            const timeA = a.timestamp?.toDate ? a.timestamp.toDate() : new Date(a.timestamp || 0);
            const timeB = b.timestamp?.toDate ? b.timestamp.toDate() : new Date(b.timestamp || 0);
            return timeB - timeA;
        });
        
        // Get current highest bids for each auction to determine winning bids
        for (const auctionId of sellerAuctionsIds) {
            const auctionDoc = await db.collection('auctions').doc(auctionId).get();
            if (auctionDoc.exists) {
                const currentHighBid = auctionDoc.data().currentBid;
                const lastBidderId = auctionDoc.data().lastBidderId;
                
                // Mark the winning bid for this auction
                const winningBid = allBids.find(bid => 
                    bid.auctionId === auctionId && 
                    bid.amount === currentHighBid &&
                    bid.bidderId === lastBidderId
                );
                if (winningBid) {
                    winningBid.isWinning = true;
                }
            }
        }
        
        displayBidHistoryTable(allBids);
        
    } catch (error) {
        console.error('Error loading bid history:', error);
        document.getElementById('contentArea').innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon"><i class="fas fa-exclamation-triangle"></i></div>
                <h3>Error Loading Bid History</h3>
                <p>${error.message}</p>
                <button class="btn btn-primary" onclick="loadBidHistoryData()">Try Again</button>
            </div>
        `;
    }
}

function displayBidHistoryTable(bids) {
    const content = document.getElementById('contentArea');
    
    if (bids.length === 0) {
        content.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon"><i class="fas fa-history"></i></div>
                <h3>No Bid History</h3>
                <p>When buyers place bids on your auctions, they will appear here.</p>
                <button class="btn btn-primary" onclick="loadPage('create-auction')">Create an Auction</button>
            </div>
        `;
        return;
    }
    
    content.innerHTML = `
        <div class="dashboard-section">
            <div class="section-header">
                <h3><i class="fas fa-history"></i> Bid History (${bids.length} total bids)</h3>
                <button class="btn btn-secondary btn-sm" onclick="loadBidHistoryData()">
                    <i class="fas fa-sync-alt"></i> Refresh
                </button>
            </div>
            <div style="overflow-x: auto;">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Auction</th>
                            <th>Bidder</th>
                            <th>Amount</th>
                            <th>Time</th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${bids.map(bid => `
                            <tr>
                                <td><strong>${bid.auctionName}</strong></td>
                                <td>
                                    <div style="display: flex; align-items: center; gap: 8px;">
                                        <i class="fas fa-user-circle" style="color: #64748B;"></i>
                                        ${bid.bidderName}
                                    </div>
                                </td>
                                <td style="color: ${bid.isWinning ? '#10B981' : '#2563EB'}; font-weight: 600;">
                                    ${formatPrice(bid.amount)}
                                    ${bid.isWinning ? ' 🏆' : ''}
                                </td>
                                <td>${formatTimestamp(bid.timestamp)}</td>
                                <td>
                                    ${bid.isWinning ? 
                                        '<span style="background: #D1FAE5; color: #065F46; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 600;">🏆 Current Leader</span>' : 
                                        '<span style="background: #F1F5F9; color: #64748B; padding: 4px 12px; border-radius: 20px; font-size: 12px;">Outbid</span>'
                                    }
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

function formatTimestamp(timestamp) {
    if (!timestamp) return 'Just now';
    
    let date;
    if (timestamp.toDate) {
        date = timestamp.toDate();
    } else if (timestamp.seconds) {
        date = new Date(timestamp.seconds * 1000);
    } else {
        date = new Date(timestamp);
    }
    
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
    
    return date.toLocaleDateString();
}


function renderSoldItems() {
    document.getElementById('contentArea').innerHTML = `
        <div class="empty-state"><div class="empty-state-icon"><i class="fas fa-truck"></i></div>
        <h3>No Sold Items</h3><button class="btn btn-primary" onclick="loadPage('create-auction')">Create Auction</button></div>
    `;
}

function renderWallet() {
    document.getElementById('contentArea').innerHTML = `
        <div class="wallet-balance"><h3>Available Balance</h3><div class="wallet-amount">${formatPrice(sellerWallet.availableBalance)}</div>
        <button class="btn btn-light" onclick="loadPage('payout')">Request Withdrawal</button></div>
        <div class="wallet-stats"><div class="wallet-stat"><div class="wallet-stat-value">${formatPrice(sellerWallet.pendingBalance)}</div><div class="wallet-stat-label">Pending</div></div>
        <div class="wallet-stat"><div class="wallet-stat-value">${formatPrice(sellerWallet.totalEarnings)}</div><div class="wallet-stat-label">Total Earnings</div></div></div>
    `;
}

function renderPayout() {
    document.getElementById('contentArea').innerHTML = `
        <div class="form-container"><h2>Request Withdrawal</h2>
        <div class="wallet-balance"><h3>Available</h3><div class="wallet-amount">${formatPrice(sellerWallet.availableBalance)}</div></div>
        <div class="form-group"><label>Amount</label><input type="number" id="withdrawAmount" min="50"></div>
        <div class="form-group"><label>Bank Name</label><input type="text" id="bankName"></div>
        <div class="form-group"><label>Account Number</label><input type="text" id="accountNumber"></div>
        <div class="form-group"><label>Account Name</label><input type="text" id="accountName"></div>
        <button class="btn btn-primary" onclick="requestWithdrawal()">Submit</button></div>
    `;
}

window.requestWithdrawal = () => {
    const amount = document.getElementById('withdrawAmount')?.value;
    if (!amount || amount < 50) { alert('Minimum $50'); return; }
    alert('Withdrawal request submitted');
    loadPage('wallet');
};

function showNotification(message, type) {
    const existingNotif = document.querySelector('.notification');
    if (existingNotif) existingNotif.remove();
    
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `<i class="fas ${type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : 'fa-info-circle'}"></i> ${message}`;
    document.body.appendChild(notification);
    setTimeout(() => notification.classList.add('show'), 10);
    setTimeout(() => { 
        notification.classList.remove('show'); 
        setTimeout(() => notification.remove(), 300); 
    }, 3000);
}

// Debug function - call this from browser console to check Firestore data
window.debugCheckFirestore = async () => {
    if (!currentUser) {
        console.log('No user logged in');
        return;
    }
    
    console.log('Checking Firestore for auctions with sellerId:', currentUser.uid);
    
    try {
        const snapshot = await db.collection('auctions')
            .where('sellerId', '==', currentUser.uid)
            .get();
        
        console.log(`Found ${snapshot.size} auctions in Firestore:`);
        snapshot.forEach(doc => {
            console.log('-', doc.id, doc.data().name);
        });
        
        if (snapshot.size === 0) {
            console.log('No auctions found. Check if auctions are being saved correctly.');
        }
    } catch (error) {
        console.error('Debug error:', error);
    }
};