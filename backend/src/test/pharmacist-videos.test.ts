import { describe, it, expect } from 'vitest';
import {
  PHARMACIST_VIDEOS,
  PHARMACIST_VIDEO_ROLES,
  findPharmacistVideo,
  pharmacistVideoKey,
} from '@aorta-iq/shared';

describe('pharmacist tip videos', () => {
  it('has 5 unique videos with English and Arabic titles', () => {
    expect(PHARMACIST_VIDEOS).toHaveLength(5);
    expect(new Set(PHARMACIST_VIDEOS.map((v) => v.id)).size).toBe(5);
    for (const v of PHARMACIST_VIDEOS) {
      expect(v.title.en.length).toBeGreaterThan(0);
      expect(v.title.ar.length).toBeGreaterThan(0);
    }
  });

  it('maps ids to private videos/ keys only', () => {
    for (const v of PHARMACIST_VIDEOS) {
      expect(pharmacistVideoKey(v.id)).toMatch(/^videos\/[a-z0-9-]+\.mp4$/);
    }
  });

  it('rejects unknown ids, so raw storage keys are never accepted', () => {
    expect(findPharmacistVideo('../uploads/x')).toBeUndefined();
    expect(findPharmacistVideo('videos/tip-1.mp4')).toBeUndefined();
  });

  it('is limited to pharmacists and admins', () => {
    expect([...PHARMACIST_VIDEO_ROLES].sort()).toEqual(['admin', 'pharmacist']);
  });
});
