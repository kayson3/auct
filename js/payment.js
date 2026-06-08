// js/payment.js - Payment Gateway Abstraction Layer
class PaymentManager {
    constructor() {
        this.gateways = {
            stripe: null,
            paystack: null,
            flutterwave: null
        };
        this.currentGateway = 'stripe'; // Default gateway
        this.initialize();
    }

    initialize() {
        // Load Stripe
        if (typeof Stripe !== 'undefined') {
            this.gateways.stripe = Stripe(window.STRIPE_PUBLIC_KEY);
        }
        
        // Load Paystack
        if (typeof PaystackPop !== 'undefined') {
            this.gateways.paystack = new PaystackPop();
        }
        
        // Load Flutterwave
        if (typeof FlutterwaveCheckout !== 'undefined') {
            this.gateways.flutterwave = FlutterwaveCheckout;
        }
    }

    setGateway(gateway) {
        if (this.gateways[gateway]) {
            this.currentGateway = gateway;
            return true;
        }
        return false;
    }

    async initializePayment(amount, email, metadata, onSuccess, onError) {
        switch(this.currentGateway) {
            case 'stripe':
                return this.initiateStripePayment(amount, email, metadata, onSuccess, onError);
            case 'paystack':
                return this.initiatePaystackPayment(amount, email, metadata, onSuccess, onError);
            case 'flutterwave':
                return this.initiateFlutterwavePayment(amount, email, metadata, onSuccess, onError);
            default:
                console.error('No payment gateway selected');
                return false;
        }
    }

    async initiateStripePayment(amount, email, metadata, onSuccess, onError) {
        try {
            // Create payment intent via Firebase Function
            const functionRef = firebase.functions().httpsCallable('createPaymentIntent');
            const result = await functionRef({ amount, email, metadata });
            
            const { clientSecret } = result.data;
            
            // Confirm payment with Stripe Elements
            const elements = this.gateways.stripe.elements();
            const cardElement = elements.create('card');
            
            // This would be mounted in a modal or form
            const { paymentIntent, error } = await this.gateways.stripe.confirmCardPayment(clientSecret, {
                payment_method: {
                    card: cardElement,
                    billing_details: { email }
                }
            });
            
            if (error) {
                onError(error);
                return false;
            }
            
            if (paymentIntent.status === 'succeeded') {
                onSuccess(paymentIntent);
                return true;
            }
        } catch (error) {
            console.error('Stripe payment error:', error);
            onError(error);
            return false;
        }
    }

    initiatePaystackPayment(amount, email, metadata, onSuccess, onError) {
        const handler = this.gateways.paystack.newTransaction({
            key: window.PAYSTACK_PUBLIC_KEY,
            amount: amount * 100, // Paystack uses kobo
            email: email,
            currency: 'USD',
            metadata: metadata,
            onSuccess: (transaction) => {
                onSuccess(transaction);
            },
            onCancel: () => {
                onError({ message: 'Payment cancelled' });
            },
            onError: (error) => {
                onError(error);
            }
        });
        
        handler.openIframe();
        return true;
    }

    initiateFlutterwavePayment(amount, email, metadata, onSuccess, onError) {
        this.gateways.flutterwave({
            public_key: window.FLUTTERWAVE_PUBLIC_KEY,
            tx_ref: Date.now().toString(),
            amount: amount,
            currency: 'USD',
            payment_options: 'card,ussd',
            customer: {
                email: email,
                name: metadata.name || 'Customer'
            },
            customizations: {
                title: 'CardArena Payment',
                description: 'Auction Payment',
                logo: '/logo.png'
            },
            callback: (response) => {
                if (response.status === 'successful') {
                    onSuccess(response);
                } else {
                    onError(response);
                }
            },
            onclose: () => {
                onError({ message: 'Payment window closed' });
            }
        });
        return true;
    }

    async depositToWallet(userId, amount, paymentMethod) {
        try {
            const transaction = {
                userId: userId,
                amount: amount,
                type: 'deposit',
                status: 'pending',
                paymentMethod: paymentMethod,
                createdAt: new Date().toISOString()
            };
            
            const docRef = await db.collection('transactions').add(transaction);
            return { success: true, transactionId: docRef.id };
        } catch (error) {
            console.error('Deposit error:', error);
            return { success: false, error: error.message };
        }
    }

    async withdrawFromWallet(userId, amount, bankDetails) {
        try {
            const transaction = {
                userId: userId,
                amount: amount,
                type: 'withdrawal',
                status: 'pending',
                bankDetails: bankDetails,
                createdAt: new Date().toISOString()
            };
            
            const docRef = await db.collection('transactions').add(transaction);
            return { success: true, transactionId: docRef.id };
        } catch (error) {
            console.error('Withdrawal error:', error);
            return { success: false, error: error.message };
        }
    }
}

// Initialize payment manager
const paymentManager = new PaymentManager();
window.paymentManager = paymentManager;