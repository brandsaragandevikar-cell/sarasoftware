import type { PageBlock } from '@/lib/content/parse';

/**
 * Built-in policy pages. A page published in CMS > Website > Pages with the same web address
 * (terms, privacy-policy, exchange-policy, cookies) is shown instead.
 * When the wording changes, update UPDATED as well.
 */
type PolicyPage = { title: string; description: string; body: PageBlock[] };

const UPDATED = 'Last updated on 16 December 2026';
const COMPANY = 'SARA Gandevikar Jewellers Private Limited';
const EMAIL = 'info@saragandevikaronline.com';
const HELPDESK_PHONE = '+91 99133 87779';

export const termsPage: PolicyPage = {
  title: 'Terms & Conditions',
  description: 'Terms and conditions for using the SARA Gandevikar Jewellers website.',
  body: [
    {
      paragraphs: [
        UPDATED,
        'The Website Owner, including subsidiaries and affiliates ("Website" or "Website Owner" or "we" or "us" or "our") provides the information contained on the website or any of the pages comprising the website ("website") to visitors ("visitors") (cumulatively referred to as "you" or "your" hereinafter) subject to the terms and conditions set out in these website terms and conditions, the privacy policy and any other relevant terms and conditions, policies and notices which may be applicable to a specific section or module of the website.',
        `Welcome to our website. If you continue to browse and use this website you are agreeing to comply with and be bound by the following terms and conditions of use, which together with our privacy policy govern ${COMPANY}'s relationship with you in relation to this website.`,
        `The term '${COMPANY}' or 'us' or 'we' refers to the owner of the website whose registered/operational office is Pratap Road, 2nd Floor, S L Gandevikar, Dandia Bazar, Vadodara, Gujarat 390001. The term 'you' refers to the user or viewer of our website.`,
      ],
    },
    {
      heading: 'Terms of use',
      paragraphs: ['The use of this website is subject to the following terms of use:'],
      bullets: [
        'The content of the pages of this website is for your general information and use only. It is subject to change without notice.',
        'Neither we nor any third parties provide any warranty or guarantee as to the accuracy, timeliness, performance, completeness or suitability of the information and materials found or offered on this website for any particular purpose. You acknowledge that such information and materials may contain inaccuracies or errors and we expressly exclude liability for any such inaccuracies or errors to the fullest extent permitted by law.',
        'Your use of any information or materials on this website is entirely at your own risk, for which we shall not be liable. It shall be your own responsibility to ensure that any products, services or information available through this website meet your specific requirements.',
        'This website contains material which is owned by or licensed to us. This material includes, but is not limited to, the design, layout, look, appearance and graphics. Reproduction is prohibited other than in accordance with the copyright notice, which forms part of these terms and conditions.',
        'All trademarks reproduced in this website which are not the property of, or licensed to, the operator are acknowledged on the website.',
        'Unauthorized use of this website may give rise to a claim for damages and/or be a criminal offense.',
        'From time to time this website may also include links to other websites. These links are provided for your convenience to provide further information.',
        `You may not create a link to this website from another website or document without ${COMPANY}'s prior written consent.`,
        'Your use of this website and any dispute arising out of such use of the website is subject to the laws of India or other regulatory authority.',
      ],
    },
    {
      heading: 'Declined transactions',
      paragraphs: [
        'We as a merchant shall be under no liability whatsoever in respect of any loss or damage arising directly or indirectly out of the decline of authorization for any transaction, on account of the cardholder having exceeded the preset limit mutually agreed by us with our acquiring bank from time to time.',
      ],
    },
  ],
};

export const privacyPage: PolicyPage = {
  title: 'Privacy Policy',
  description: 'How SARA Gandevikar Jewellers uses and protects the information you share with us.',
  body: [
    {
      paragraphs: [
        UPDATED,
        `This privacy policy sets out how ${COMPANY} uses and protects any information that you give ${COMPANY} when you use this website.`,
        `${COMPANY} is committed to ensuring that your privacy is protected. Should we ask you to provide certain information by which you can be identified when using this website, then you can be assured that it will only be used in accordance with this privacy statement.`,
        `${COMPANY} may change this policy from time to time by updating this page. You should check this page from time to time to ensure that you are happy with any changes.`,
      ],
    },
    {
      heading: 'Information we may collect',
      paragraphs: ['We may collect the following information:'],
      bullets: [
        'Name and job title',
        'Contact information including email address',
        'Demographic information such as postcode, preferences and interests',
        'Other information relevant to customer surveys and/or offers',
      ],
    },
    {
      heading: 'What we do with the information we gather',
      paragraphs: [
        'We require this information to understand your needs and provide you with a better service, and in particular for the following reasons:',
      ],
      bullets: [
        'Internal record keeping.',
        'We may use the information to improve our products and services.',
        'We may periodically send promotional emails about new products, special offers or other information which we think you may find interesting using the email address which you have provided.',
        'From time to time, we may also use your information to contact you for market research purposes. We may contact you by email, phone, fax or mail. We may use the information to customise the website according to your interests.',
      ],
    },
    {
      heading: 'Security',
      paragraphs: [
        'We are committed to ensuring that your information is secure. In order to prevent unauthorised access or disclosure we have put in place suitable measures.',
      ],
    },
    {
      heading: 'How we use cookies',
      paragraphs: [
        "A cookie is a small file which asks permission to be placed on your computer's hard drive. Once you agree, the file is added and the cookie helps analyse web traffic or lets you know when you visit a particular site. Cookies allow web applications to respond to you as an individual. The web application can tailor its operations to your needs, likes and dislikes by gathering and remembering information about your preferences.",
        'We use traffic log cookies to identify which pages are being used. This helps us analyse data about webpage traffic and improve our website in order to tailor it to customer needs. We only use this information for statistical analysis purposes and then the data is removed from the system.',
        'Overall, cookies help us provide you with a better website, by enabling us to monitor which pages you find useful and which you do not. A cookie in no way gives us access to your computer or any information about you, other than the data you choose to share with us.',
        'You can choose to accept or decline cookies. Most web browsers automatically accept cookies, but you can usually modify your browser setting to decline cookies if you prefer. This may prevent you from taking full advantage of the website.',
        'Our Cookie Policy lists the cookies and browser storage this website uses.',
      ],
    },
    {
      heading: 'Controlling your personal information',
      paragraphs: [
        `You may choose to restrict the collection or use of your personal information. If you have previously agreed to us using your personal information for direct marketing purposes, you may change your mind at any time by writing to or emailing us at ${EMAIL}.`,
        'We will not sell, distribute or lease your personal information to third parties unless we have your permission or are required by law to do so. We may use your personal information to send you promotional information about third parties which we think you may find interesting if you tell us that you wish this to happen.',
        'If you believe that any information we are holding on you is incorrect or incomplete, please write to or email us as soon as possible, at the above address. We will promptly correct any information found to be incorrect.',
      ],
    },
  ],
};

export const exchangePage: PolicyPage = {
  title: 'Exchange, Refund & Shipping Policy',
  description: 'Exchange, buy-back, cancellation, refund and delivery terms at SARA Gandevikar Jewellers.',
  body: [
    { paragraphs: [UPDATED] },
    {
      heading: 'Exchange & Buy-back',
      paragraphs: [
        'Exchange and buy-back of jewellery purchased from SARA is done as per the terms printed on your invoice and the rules applicable on the day of exchange.',
        'Please bring the original invoice. Our showroom team will explain the current terms before any exchange.',
      ],
    },
    {
      heading: 'Cancellation & Refund Policy',
      paragraphs: [
        `${COMPANY} believes in helping its customers as far as possible, and has therefore a liberal cancellation policy. Under this policy:`,
      ],
      bullets: [
        'Cancellations will be considered only if the request is made immediately after placing the order. However, the cancellation request may not be entertained if the orders have been communicated to the vendors/merchants and they have initiated the process of shipping them.',
        'In case of receipt of damaged or defective items please report the same to our Customer Service team. The request will, however, be entertained once the merchant has checked and determined the same at his own end. This should be reported within 15 days of receipt of the products.',
        'In case you feel that the product received is not as shown on the site or as per your expectations, you must bring it to the notice of our customer service within 15 days of receiving the product. The Customer Service Team after looking into your complaint will take an appropriate decision.',
        'In case of complaints regarding products that come with a warranty from manufacturers, please refer the issue to them.',
        `In case of any refunds approved by ${COMPANY}, it will take 1-2 days for the refund to be processed to the end customer.`,
      ],
    },
    {
      heading: 'Shipping & Delivery Policy',
      paragraphs: [
        'For international buyers, orders are shipped and delivered through registered international courier companies and/or international speed post only, but for the time being this service is not live.',
        'For domestic buyers, orders are shipped through registered domestic courier companies and/or speed post only. Orders are shipped within 7 working days or as per the delivery date agreed at the time of order confirmation, and delivery of the shipment is subject to courier company / post office norms.',
        `${COMPANY} is not liable for any delay/damage in delivery by the courier company / postal authorities and only guarantees to hand over the consignment to the courier company or postal authorities within 7 working days from the date of the order and payment or as per the delivery date agreed at the time of order confirmation.`,
        'Delivery of all orders will be to the address provided by the buyer. Delivery of our services will be confirmed on your mail ID as specified during registration.',
        `For any issues in utilizing our services you may contact our helpdesk on ${HELPDESK_PHONE} or ${EMAIL}.`,
      ],
    },
    {
      heading: 'Please note',
      paragraphs: [],
      bullets: [
        'An order is confirmed only after its payment is confirmed. Payment has to be made at the time of placing the order. If payment is made later, the current rate will be considered; the rate on the day of the order will not be considered.',
        'SARA Gandevikar Jewellers reserves the right to cancel the order.',
      ],
    },
  ],
};

export const cookiesPage: PolicyPage = {
  title: 'Cookie Policy',
  description: 'How the SARA Gandevikar Jewellers website uses cookies and browser storage.',
  body: [
    {
      paragraphs: [
        'Last updated on 18 December 2026',
        'This page explains the cookies and browser storage used on this website. A cookie is a small text file that a website saves in your browser. Browser storage works in a similar way, but what it holds stays on your device.',
        'We do not use advertising cookies and we do not sell your browsing data.',
      ],
    },
    {
      heading: 'Your cookie choice',
      paragraphs: [
        'On your first visit we ask which cookies you allow. We remember your answer in a cookie (sara_consent) for 180 days. It holds only your choice, its date and the version of this policy. If we change how we use cookies, we ask again.',
        'You can change your choice at any time with "Cookie Settings" at the bottom of every page:',
      ],
      bullets: [
        'Necessary: always on. The website does not work properly without them.',
        'Performance: Google Analytics. Off until you allow it.',
        'Targeting: advertising. We do not use any at present. Off until you allow it.',
        'Functional: extras from other companies, such as Google Maps on our showroom pages. Off until you allow it. You can also open a single map yourself.',
      ],
    },
    {
      heading: 'Cookie needed for Gold SIP login',
      paragraphs: [
        'When you log in to your Gold SIP account, we set one cookie (sara_customer_token) to keep you logged in. It lasts for up to 30 days and is removed when you log out. It is not set if you only browse the website.',
      ],
    },
    {
      heading: 'What we store in your browser',
      paragraphs: ['These stay on your device:'],
      bullets: [
        'Wishlist: the jewellery you save, kept until you remove it or clear your browser data.',
        'Form pause: after you send a form, the time until you can send it again (a few minutes), so the same message is not sent twice.',
      ],
    },
    {
      heading: 'Services from other companies',
      paragraphs: ['These companies may set their own cookies, under their own privacy policies:'],
      bullets: [
        'Razorpay: used only when you make an online Gold SIP payment, to process the payment securely.',
        'Google Analytics: only if you allow performance cookies. Counts visits and shows us which pages are popular.',
        'Google Maps: only if you allow functional cookies or open a map. Shows where our showrooms are.',
        'Cloudflare Turnstile: if switched on, checks that a real person is sending a form.',
      ],
    },
    {
      heading: 'Your choices',
      paragraphs: [
        'Use "Cookie Settings" at the bottom of every page. You can also block or delete cookies and browser storage in your browser settings. You can still browse the website, but your wishlist will be cleared and you will need to log in to Gold SIP again. If you block cookies, Gold SIP login will not work.',
      ],
    },
    {
      heading: 'Contact us',
      paragraphs: [`For questions about this policy, email ${EMAIL}. Our Privacy Policy explains how we use the information you share with us.`],
    },
  ],
};
