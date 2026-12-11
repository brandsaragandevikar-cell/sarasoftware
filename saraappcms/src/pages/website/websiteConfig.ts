/**
 * CMS > Website: field definitions for each content type. The generic editor
 * (ResourceManager) builds its table and form from these.
 */

export type FieldType = 'text' | 'textarea' | 'longtext' | 'image' | 'link' | 'date' | 'number' | 'select' | 'tags' | 'status' | 'slug';

export type FieldDef = {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  help?: string;
  options?: { value: string; label: string }[];
  max?: number;
  min?: number;
};

export type ResourceDef = {
  key: string; // URL segment: /api/admin/website/<key>
  label: string; // tab label
  singular: string;
  description: string;
  titleField: string; // shown as the row title
  subtitleField?: string;
  imageField?: string;
  fields: FieldDef[];
  defaults?: Record<string, unknown>;
  scheduled?: boolean; // has start_date / end_date
  publicPath?: (row: Record<string, unknown>) => string | null;
};

export const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Active (visible)' },
  { value: 'INACTIVE', label: 'Hidden' },
  { value: 'DRAFT', label: 'Draft' },
];

const sort: FieldDef = { name: 'sort_order', label: 'Display order', type: 'number', min: 0, help: 'Lower numbers show first' };
const status: FieldDef = { name: 'status', label: 'Status', type: 'status' };
const startDate: FieldDef = { name: 'start_date', label: 'Show from', type: 'date', help: 'Optional. Leave empty to show immediately' };
const endDate: FieldDef = { name: 'end_date', label: 'Show until', type: 'date', help: 'Optional. Leave empty to keep showing' };

/** Pages with their own short address on the website; any other slug lives at /pages/<slug>. */
const BUILT_IN_PAGES = ['about', 'privacy-policy', 'terms', 'exchange-policy', 'cookies'];

export const RESOURCES: ResourceDef[] = [
  {
    key: 'announcements',
    label: 'Top Bar',
    singular: 'Top bar message',
    description: 'Short messages in the purple bar at the very top of the website. Several active messages rotate.',
    titleField: 'message',
    subtitleField: 'link',
    scheduled: true,
    defaults: { status: 'ACTIVE', sort_order: 0 },
    fields: [
      { name: 'message', label: 'Message', type: 'text', required: true, max: 200, placeholder: 'Festive offer: 0% making charges on gold coins' },
      { name: 'link', label: 'Link (optional)', type: 'link', placeholder: '/schemes/suvarna-samruddhi', help: 'A page on the website (starts with /) or a full https:// address' },
      startDate,
      endDate,
      sort,
      status,
    ],
  },
  {
    key: 'banners',
    label: 'Banners',
    singular: 'Banner',
    description: 'Large images in the home page slider. Recommended size 1920 × 760 px; text appears on the left.',
    titleField: 'title',
    subtitleField: 'subtitle',
    imageField: 'image_desktop',
    scheduled: true,
    defaults: { status: 'ACTIVE', sort_order: 0, position: 'HOME_HERO' },
    fields: [
      { name: 'image_desktop', label: 'Image (desktop)', type: 'image', required: true },
      { name: 'image_mobile', label: 'Image (mobile, optional)', type: 'image', help: 'Portrait image for phones. Optional' },
      { name: 'eyebrow', label: 'Small heading above title', type: 'text', max: 60, placeholder: 'Since 1927' },
      { name: 'title', label: 'Title', type: 'text', required: true, max: 160 },
      { name: 'subtitle', label: 'Subtitle', type: 'textarea', max: 300 },
      { name: 'button_text', label: 'Button text', type: 'text', max: 40, placeholder: 'Explore Collections' },
      { name: 'link', label: 'Button link', type: 'link', placeholder: '/collections' },
      { name: 'alt_text', label: 'Image description (for SEO / accessibility)', type: 'text', max: 200 },
      startDate,
      endDate,
      sort,
      status,
    ],
  },
  {
    key: 'offers',
    label: 'Offers & Schemes',
    singular: 'Offer',
    description: 'Offer and scheme cards on the home page and branch pages.',
    titleField: 'title',
    subtitleField: 'description',
    imageField: 'image_url',
    scheduled: true,
    defaults: { status: 'ACTIVE', sort_order: 0 },
    fields: [
      { name: 'image_url', label: 'Image', type: 'image', help: 'Recommended 1920 × 780 px' },
      { name: 'title', label: 'Title', type: 'text', required: true, max: 160 },
      { name: 'description', label: 'Description', type: 'textarea', max: 600 },
      { name: 'terms', label: 'Terms (optional)', type: 'textarea', max: 1000 },
      { name: 'link', label: 'Link', type: 'link', placeholder: '/contact?topic=scheme' },
      { name: 'alt_text', label: 'Image description', type: 'text', max: 200 },
      startDate,
      endDate,
      sort,
      status,
    ],
  },
  {
    key: 'testimonials',
    label: 'Testimonials',
    singular: 'Testimonial',
    description: 'Real customer reviews shown on the home page. Add only genuine reviews with the customer’s permission.',
    titleField: 'customer_name',
    subtitleField: 'message',
    defaults: { status: 'ACTIVE', sort_order: 0, rating: 5 },
    fields: [
      { name: 'customer_name', label: 'Customer name', type: 'text', required: true, max: 80 },
      { name: 'city', label: 'City', type: 'text', max: 60 },
      { name: 'rating', label: 'Rating (1–5)', type: 'number', min: 1, max: 5 },
      { name: 'message', label: 'Review', type: 'textarea', required: true, max: 1000 },
      sort,
      status,
    ],
  },
  {
    key: 'faqs',
    label: 'FAQs',
    singular: 'FAQ',
    description: 'Questions on the FAQ page and product pages.',
    titleField: 'question',
    subtitleField: 'category',
    defaults: { status: 'ACTIVE', sort_order: 0 },
    fields: [
      { name: 'question', label: 'Question', type: 'text', required: true, max: 300 },
      { name: 'answer', label: 'Answer', type: 'textarea', required: true, max: 3000 },
      {
        name: 'category',
        label: 'Group',
        type: 'select',
        help: '"Pricing", "Purity" and "Shopping" questions also show on product pages',
        options: ['Pricing', 'Purity', 'Shopping', 'Custom design', 'Schemes', 'General'].map((v) => ({ value: v, label: v })),
      },
      sort,
      status,
    ],
  },
  {
    key: 'pages',
    label: 'Pages',
    singular: 'Page',
    description: 'About Us and policy pages. Use the web address about, privacy-policy, terms or exchange-policy to replace the built-in pages.',
    titleField: 'title',
    subtitleField: 'slug',
    defaults: { status: 'ACTIVE' },
    publicPath: (row) => {
      const slug = String(row.slug ?? '');
      return BUILT_IN_PAGES.includes(slug) ? `/${slug}` : `/pages/${slug}`;
    },
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true, max: 160 },
      { name: 'slug', label: 'Web address', type: 'slug', required: true, placeholder: 'about', help: 'Use about, privacy-policy, terms, exchange-policy or cookies to replace those pages. Any other address opens at /pages/<address>' },
      { name: 'description', label: 'Short description', type: 'textarea', max: 300 },
      { name: 'content', label: 'Content', type: 'longtext', required: true, help: 'Leave a blank line between paragraphs. Start a line with "## " for a heading.' },
      { name: 'seo_title', label: 'SEO title (optional)', type: 'text', max: 160 },
      { name: 'seo_description', label: 'SEO description (optional)', type: 'textarea', max: 300 },
      status,
    ],
  },
  {
    key: 'blog',
    label: 'Blog',
    singular: 'Article',
    description: 'Jewellery guides and news. Drafts are not shown on the website until set to Active.',
    titleField: 'title',
    subtitleField: 'excerpt',
    imageField: 'cover_image',
    defaults: { status: 'DRAFT', tags: [] },
    publicPath: (row) => (row.status === 'ACTIVE' ? `/blog/${String(row.slug ?? '')}` : null),
    fields: [
      { name: 'cover_image', label: 'Cover image', type: 'image', help: 'Recommended 1200 × 630 px' },
      { name: 'title', label: 'Title', type: 'text', required: true, max: 200 },
      { name: 'slug', label: 'Web address (optional)', type: 'slug', help: 'Created from the title if left empty' },
      { name: 'excerpt', label: 'Summary', type: 'textarea', max: 500 },
      { name: 'content', label: 'Article', type: 'longtext', required: true, help: 'Blank line between paragraphs. "## " for headings.' },
      { name: 'author', label: 'Author', type: 'text', max: 80 },
      { name: 'tags', label: 'Tags', type: 'tags', help: 'Comma separated, e.g. care, gold, bridal' },
      { name: 'published_at', label: 'Publish date', type: 'date', help: 'Set automatically when first made Active' },
      { name: 'seo_title', label: 'SEO title (optional)', type: 'text', max: 160 },
      { name: 'seo_description', label: 'SEO description (optional)', type: 'textarea', max: 300 },
      status,
    ],
  },
  {
    key: 'gallery',
    label: 'Gallery',
    singular: 'Photo',
    description: 'Showroom and jewellery photos on the Gallery page.',
    titleField: 'title',
    subtitleField: 'category',
    imageField: 'image_url',
    defaults: { status: 'ACTIVE', sort_order: 0 },
    fields: [
      { name: 'image_url', label: 'Photo', type: 'image', required: true },
      { name: 'title', label: 'Caption', type: 'text', max: 160 },
      {
        name: 'category',
        label: 'Group',
        type: 'select',
        options: ['Showroom', 'Jewellery', 'Events', 'Customers'].map((v) => ({ value: v, label: v })),
      },
      { name: 'video_url', label: 'Video link (optional)', type: 'link', help: 'A YouTube or other https:// video link' },
      sort,
      status,
    ],
  },
];

export const INQUIRY_STATUS = [
  { value: 'NEW', label: 'New', className: 'bg-warning-500/10 text-warning-300 border-warning-500/20' },
  { value: 'CONTACTED', label: 'Contacted', className: 'bg-info-500/10 text-info-300 border-info-500/20' },
  { value: 'CLOSED', label: 'Closed', className: 'bg-success-500/10 text-success-300 border-success-500/20' },
  { value: 'SPAM', label: 'Spam', className: 'bg-danger-500/10 text-danger-300 border-danger-500/20' },
];

export const INQUIRY_TYPES: Record<string, string> = {
  contact: 'Contact',
  'product-inquiry': 'Product inquiry',
  appointment: 'Appointment',
  'custom-design': 'Custom design',
  callback: 'Callback',
};

export const WEBSITE_CONTENT_ROLES = ['SUPER_ADMIN', 'ADMIN', 'PRODUCT_MANAGER'];
export const WEBSITE_INQUIRY_ROLES = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'PRODUCT_MANAGER'];
