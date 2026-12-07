import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { absoluteMediaUrl, asList, unwrapData } from '../src/lib/api/client.ts';
import { formatRupees, formatWeight, isActiveWindow, slugify, titleCase, whatsappLink } from '../src/lib/utils/format.ts';
import { appointmentSchema, contactSchema, indianMobile, newsletterSchema } from '../src/lib/validations/forms.ts';

describe('API response envelope helpers', () => {
  it('asList handles arrays, { data: [...] }, and nested paginated { success, data: { data: [...] } }', () => {
    assert.deepEqual(asList([{ id: '1' }]), [{ id: '1' }]);
    assert.deepEqual(asList({ success: true, data: [{ id: '2' }] }), [{ id: '2' }]);
    assert.deepEqual(
      asList({
        success: true,
        message: 'Request successful',
        data: { data: [{ id: '3', slug: 'ring-1' }], meta: { total: 1, page: 1, totalPages: 1 } },
      }),
      [{ id: '3', slug: 'ring-1' }],
    );
    assert.deepEqual(asList(null), []);
    assert.deepEqual(asList({ success: true, data: { meta: {} } }), []);
  });

  it('unwrapData extracts single objects and paginated boxes while keeping direct payloads intact', () => {
    assert.deepEqual(
      unwrapData({ success: true, message: 'Request successful', data: { id: 'c1', slug: 'rings', name: 'Rings' } }),
      { id: 'c1', slug: 'rings', name: 'Rings' },
    );
    assert.deepEqual(
      unwrapData({ success: true, data: { data: [{ id: 'p1' }], meta: { total: 67, page: 1, totalPages: 3 } } }),
      { data: [{ id: 'p1' }], meta: { total: 67, page: 1, totalPages: 3 } },
    );
    assert.deepEqual(unwrapData({ data: [{ id: 'p1' }], meta: { total: 67 } }), { data: [{ id: 'p1' }], meta: { total: 67 } });
    assert.deepEqual(unwrapData({ id: 'c1', slug: 'rings' }), { id: 'c1', slug: 'rings' });
    assert.equal(unwrapData(null), null);
    assert.equal(unwrapData([]), null);
  });

  it('absoluteMediaUrl prefixes relative paths with backend origin and preserves http/https URLs', () => {
    process.env.API_BASE_URL = 'https://sara-backend-ajvk.onrender.com/api';
    assert.equal(
      absoluteMediaUrl('/uploads/products/GBG-8829GBG-8830_1.JPG'),
      'https://sara-backend-ajvk.onrender.com/uploads/products/GBG-8829GBG-8830_1.JPG',
    );
    assert.equal(
      absoluteMediaUrl('https://images.unsplash.com/photo-1605100804763-247f67b3557e?w=800'),
      'https://images.unsplash.com/photo-1605100804763-247f67b3557e?w=800',
    );
    assert.equal(absoluteMediaUrl(null), undefined);
  });
});

describe('format utilities', () => {
  it('formats weights, rupees, slugs, titles, date windows, and WhatsApp links', () => {
    assert.equal(slugify('Gold & Diamond Rings'), 'gold-and-diamond-rings');
    assert.equal(titleCase('GOLD'), 'Gold');
    assert.equal(formatWeight(6.5), '6.5 g');
    assert.equal(formatWeight(0), undefined);
    assert.equal(formatRupees(12345), '₹12,345');
    assert.equal(isActiveWindow('2026-01-01', '2026-12-31', new Date('2026-06-15T00:00:00Z')), true);
    assert.equal(isActiveWindow('2026-07-01', undefined, new Date('2026-06-15T00:00:00Z')), false);
    assert.equal(whatsappLink('+91 99133-87779', 'Hello SARA'), 'https://wa.me/919913387779?text=Hello%20SARA');
  });
});

describe('form validation schemas', () => {
  it('normalizes and validates Indian mobile numbers', () => {
    assert.equal(indianMobile.parse('+91 99133-87779'), '9913387779');
    assert.equal(indianMobile.parse('09913387779'), '9913387779');
    assert.throws(() => indianMobile.parse('1234567890'));
  });

  it('validates contact, appointment, and newsletter payloads', () => {
    const contact = contactSchema.parse({
      name: 'Aarav Patel',
      phone: '9913387779',
      email: '',
      message: 'Please share 22K bangle designs.',
    });
    assert.equal(contact.phone, '9913387779');

    assert.equal(
      appointmentSchema.safeParse({
        name: 'Meera Shah',
        phone: '9898045120',
        branch: 'Alkapuri',
        preferredDate: '2020-01-01',
        preferredTime: '11:00 AM',
        purpose: 'Bridal jewellery',
      }).success,
      false,
    );

    assert.equal(newsletterSchema.safeParse({ email: 'customer@example.com' }).success, true);
    assert.equal(newsletterSchema.safeParse({ email: 'not-an-email' }).success, false);
  });
});
