// js/cloudinary-config.js
// Cloudinary Configuration
const CLOUDINARY_CLOUD_NAME = 'dwfyyh212'; // Your cloud name
const CLOUDINARY_UPLOAD_PRESET = 'profile'; // Your upload preset

// Initialize Cloudinary widget
let cloudinaryWidget = null;

function initCloudinaryWidget(onSuccess, onError) {
    if (cloudinaryWidget) {
        cloudinaryWidget.destroy();
    }
    
    cloudinaryWidget = cloudinary.createUploadWidget(
        {
            cloudName: CLOUDINARY_CLOUD_NAME,
            uploadPreset: CLOUDINARY_UPLOAD_PRESET,
            sources: ['local', 'camera', 'google_drive'],
            cropping: true,
            croppingAspectRatio: 1,
            croppingDefaultSelectionRatio: 1,
            maxFileSize: 5000000, // 5MB
            showUploadMoreButton: false,
            showPoweredBy: false,
            multiple: false,
            folder: `buyer_avatars`,
            clientAllowedFormats: ['images'],
            maxImageFileSize: 5000000,
            maxImageWidth: 500,
            maxImageHeight: 500,
            croppingShowDimensions: true,
            croppingShowBackButton: true,
            croppingValidateDimensions: true,
            text: {
                en: {
                    queue: {
                        title: 'Upload Profile Picture',
                        title_upload: 'Upload New Photo',
                        title_upload_cancelled: 'Upload Cancelled'
                    }
                }
            },
            styles: {
                palette: {
                    window: '#FFFFFF',
                    windowBorder: '#E2E8F0',
                    tabIcon: '#2563EB',
                    menuIcons: '#2563EB',
                    textDark: '#0F172A',
                    textLight: '#FFFFFF',
                    link: '#2563EB',
                    action: '#2563EB',
                    inactiveTabIcon: '#64748B',
                    error: '#EF4444',
                    success: '#10B981'
                },
                fonts: {
                    default: {
                        active: true
                    }
                }
            }
        },
        (error, result) => {
            if (error) {
                console.error('Cloudinary widget error:', error);
                if (onError) onError(error);
                return;
            }
            
            if (result && result.event === 'success') {
                console.log('Upload successful:', result.info);
                if (onSuccess) {
                    onSuccess({
                        url: result.info.secure_url,
                        publicId: result.info.public_id
                    });
                }
            }
        }
    );
    
    return cloudinaryWidget;
}

function openCloudinaryWidget() {
    if (cloudinaryWidget) {
        cloudinaryWidget.open();
    } else {
        console.error('Cloudinary widget not initialized');
    }
}