/**
 * "Pharmacist's tips" video catalogue. Shared by the backend (access + storage key) and the
 * frontend (titles). The videos live in the private R2 bucket, never in the public frontend folder.
 */
export interface PharmacistVideo {
  /** URL-safe id the client sends; also part of the R2 object name `videos/<id>.mp4`. */
  id: string;
  title: { en: string; ar: string };
}

/** Roles allowed to see the tips. */
export const PHARMACIST_VIDEO_ROLES = ['pharmacist', 'admin'] as const;

export const pharmacistVideoKey = (id: string) => `videos/${id}.mp4`;

export const PHARMACIST_VIDEOS: readonly PharmacistVideo[] = [
  {
    id: 'tip-1',
    title: {
      en: 'Is it true that patients with high blood pressure should avoid taking cold medications and decongestants?',
      ar: 'هل صحيح أن مرضى ضغط الدم المرتفع يجب أن يتجنبوا تناول أدوية البرد ومزيلات الاحتقان؟',
    },
  },
  {
    id: 'tip-2',
    title: {
      en: 'Taking certain antibiotics together with magnesium or calcium can significantly reduce their absorption and effectiveness, making them almost as ineffective as drinking water.',
      ar: 'تناول بعض المضادات الحيوية مع المغنيسيوم أو الكالسيوم يمكن أن يقلل امتصاصها وفعاليتها بشكل كبير، حتى تصبح شبه عديمة التأثير كشرب الماء.',
    },
  },
  {
    id: 'tip-3',
    title: {
      en: 'What is berberine, and what are its health benefits?',
      ar: 'ما هو البربرين، وما فوائده الصحية؟',
    },
  },
  {
    id: 'tip-4',
    title: {
      en: 'Vitamin D: The Risks of Uncontrolled Use',
      ar: 'فيتامين د: مخاطر الاستخدام غير المنضبط',
    },
  },
  {
    id: 'tip-5',
    title: {
      en: 'Vitamin C: Boosting Immunity Before Winter',
      ar: 'فيتامين C: تعزيز المناعة قبل فصل الشتاء',
    },
  },
];

export const findPharmacistVideo = (id: string): PharmacistVideo | undefined =>
  PHARMACIST_VIDEOS.find((v) => v.id === id);
