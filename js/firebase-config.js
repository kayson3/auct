// js/firebase-config.js
// Firebase configuration - Replace with your own Firebase project config
const firebaseConfig = {
    apiKey: "AIzaSyBHPCxDD5lVqg1M7RGMN5UJ1cKBzkkXI7w",
  authDomain: "cardarena-marketplace.firebaseapp.com",
  projectId: "cardarena-marketplace",
  storageBucket: "cardarena-marketplace.firebasestorage.app",
  messagingSenderId: "127746685393",
  appId: "1:127746685393:web:38cb1b37adac6cf5f348f0",
  measurementId: "G-S4PT9NZV8X"
};

// Initialize Firebase
let app, auth, db, storage, messaging;

try {
    if (typeof firebase !== 'undefined') {
        // Check if Firebase is already initialized
        if (!firebase.apps.length) {
            app = firebase.initializeApp(firebaseConfig);
        } else {
            app = firebase.app();
        }
        
        auth = firebase.auth();
        db = firebase.firestore();
        storage = firebase.storage();
        
        // Enable offline persistence
db.enablePersistence().catch(err => {
    if (err.code == 'failed-precondition') {
        console.log('Multiple tabs open, persistence enabled in first tab only');
    } else if (err.code == 'unimplemented') {
        console.log('Browser doesn\'t support persistence');
    }
});

        // Initialize Firestore settings
        const settings = { timestampsInSnapshots: true, merge: true };
        db.settings(settings);
        
        // Initialize Cloud Messaging
        if (firebase.messaging) {
            messaging = firebase.messaging();
        }
        
        console.log('Firebase initialized successfully');
    } else {
        console.error('Firebase SDK not loaded');
    }
} catch (error) {
    console.error('Firebase initialization error:', error);
}

// Make Firebase instances globally available
window.app = app;
window.auth = auth;
window.db = db;
window.storage = storage;
window.messaging = messaging;