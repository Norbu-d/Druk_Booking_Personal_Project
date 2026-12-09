import { pageQuerySchema } from './pagination';
import {
  adminListVenuesQuerySchema,
  documentUploadUrlSchema,
  MAX_UPLOAD_BYTES,
  registerVenueSchema,
  updateMyVenueSchema,
  updateVenueSchema,
} from './venues';

const valid = {
  venueType: 'FUTSAL',
  name: '  Changlimithang Futsal ',
  location: 'Near Changlimithang stadium',
  city: 'Thimphu',
  phone: '+97517123456',
  email: 'Owner@Example.BT',
};

describe('registerVenueSchema', () => {
  it('trims text and lowercases the email', () => {
    expect(registerVenueSchema.parse(valid)).toMatchObject({ name: 'Changlimithang Futsal', email: 'owner@example.bt' });
  });

  it('rejects an unknown venue type and a local phone number', () => {
    expect(registerVenueSchema.safeParse({ ...valid, venueType: 'BOWLING' }).success).toBe(false);
    expect(registerVenueSchema.safeParse({ ...valid, phone: '17123456' }).success).toBe(false);
  });

  it('strips fields the owner may not set (status, commission, owner)', () => {
    const parsed = registerVenueSchema.parse({ ...valid, status: 'APPROVED', commissionRateBps: 0, adminUserId: 'x' });
    expect(parsed).not.toHaveProperty('status');
    expect(parsed).not.toHaveProperty('commissionRateBps');
    expect(parsed).not.toHaveProperty('adminUserId');
  });
});

describe('update schemas', () => {
  it('require at least one field', () => {
    expect(updateMyVenueSchema.safeParse({}).success).toBe(false);
    expect(updateVenueSchema.safeParse({}).success).toBe(false);
  });

  it('approved venues cannot change name or type through updateVenueSchema', () => {
    const parsed = updateVenueSchema.parse({ name: 'New name', venueType: 'CINEMA', phone: '+97517000000' });
    expect(parsed).toEqual({ phone: '+97517000000' });
  });
});

describe('documentUploadUrlSchema', () => {
  it('accepts images up to the cap only', () => {
    expect(documentUploadUrlSchema.safeParse({ kind: 'OWNER_ID', contentType: 'image/png', sizeBytes: MAX_UPLOAD_BYTES }).success).toBe(true);
    expect(documentUploadUrlSchema.safeParse({ kind: 'OWNER_ID', contentType: 'image/png', sizeBytes: MAX_UPLOAD_BYTES + 1 }).success).toBe(false);
    expect(documentUploadUrlSchema.safeParse({ kind: 'OWNER_ID', contentType: 'application/pdf', sizeBytes: 100 }).success).toBe(false);
  });
});

describe('pagination', () => {
  it('coerces limit from the query string and defaults it', () => {
    expect(pageQuerySchema.parse({ limit: '5' }).limit).toBe(5);
    expect(pageQuerySchema.parse({}).limit).toBe(20);
    expect(pageQuerySchema.safeParse({ limit: '500' }).success).toBe(false);
  });

  it('admin list defaults to the review queue', () => {
    expect(adminListVenuesQuerySchema.parse({}).status).toBe('PENDING');
  });
});
