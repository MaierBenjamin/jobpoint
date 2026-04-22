
/**
Datei ist eine vorlage für die lokale environment.ts 
 */
export const environment = {
  production: false,
  firebase: {
    apiKey: "REPLACE_ME",
    authDomain: "REPLACE_ME",
    projectId: "REPLACE_ME",
    storageBucket: "REPLACE_ME",
    messagingSenderId: "REPLACE_ME",
    appId: "REPLACE_ME",
    measurementId: "REPLACE_ME"
  },
  contact: {
    providerUrl: "https://api.emailjs.com/api/v1.0/email/send",
    serviceId: "REPLACE_EMAILJS_SERVICE_ID",
    templateId: "REPLACE_EMAILJS_TEMPLATE_ID",
    publicKey: "REPLACE_EMAILJS_PUBLIC_KEY",
    recipientEmail: "REPLACE_EMAILJS_RECIPIENT_EMAIL"
  },
  openaiApiKey: 'REPLACE_OPENAI_KEY',
  stripePublishableKey: 'pk_test_REPLACE_ME',
  stripeSecretKey: 'sk_test_REPLACE_ME',
  stripePaymentLink: 'https://buy.stripe.com/REPLACE_ME'
};