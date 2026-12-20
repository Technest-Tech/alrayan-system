// Navigation structure. Labels are dictionary KEYS (resolved via the i18n
// translator), not literal strings, so the same structure serves EN and FR.
// hrefs are the un-prefixed (English) paths; components add the `/fr` prefix
// for French via localizedHref().

export type NavItem = {
  labelKey: string
  href: string
  children?: NavItem[]
}

// Every course page, in display order — drives the sitemap. Labels come from
// `courseLinks.<slug>`.
export const courseSlugs = [
  'quran',
  'arabic',
  'arabic-and-quran',
  'islamic-studies',
  'quran-classes-for-kids',
  'arabic-for-kids',
  'arabic-conversation-for-kids',
  'prophets-stories-for-kids',
  'noorani-qaida',
  'tajweed-course',
  'hifz-memorization',
  'quran-classes-for-adults',
  'arabic-for-non-arabs',
  'tafseer-course',
  'female-quran-teachers',
] as const

// The four courses the academy actually offers. Only these appear in the header
// dropdown, the footer and the trial-booking form; the specialised pages
// (Tajweed, Hifz, Ijazah and the rest) stay reachable from the /courses
// catalogue, where they earn their search traffic.
export const navCourseSlugs = ['quran', 'arabic', 'arabic-and-quran', 'islamic-studies'] as const

const courseChildren: NavItem[] = navCourseSlugs.map((slug) => ({
  labelKey: `courseLinks.${slug}`,
  href: `/courses/${slug}`,
}))

/** Left out of the header until the first video or message is published. */
export const TESTIMONIALS_HREF = '/testimonials'

export const mainNav: NavItem[] = [
  { labelKey: 'nav.home', href: '/' },
  { labelKey: 'nav.teachers', href: '/our-teachers' },
  { labelKey: 'nav.testimonials', href: TESTIMONIALS_HREF },
  { labelKey: 'nav.courses', href: '/courses', children: courseChildren },
  { labelKey: 'nav.pricing', href: '/pricing' },
  { labelKey: 'nav.blog', href: '/blog' },
  { labelKey: 'nav.faq', href: '/faq' },
]

export type FooterGroup = {
  headingKey: string
  items: NavItem[]
}

export const footerNav: Record<'courses' | 'company' | 'legal', FooterGroup> = {
  courses: {
    headingKey: 'footer.coursesHeading',
    items: courseChildren,
  },
  company: {
    headingKey: 'footer.companyHeading',
    items: [
      { labelKey: 'footer.pricing', href: '/pricing' },
      { labelKey: 'footer.faq', href: '/faq' },
      { labelKey: 'footer.blog', href: '/blog' },
      { labelKey: 'footer.contact', href: '/contact' },
      { labelKey: 'footer.joinUs', href: '/join-us' },
    ],
  },
  legal: {
    headingKey: 'footer.legalHeading',
    items: [
      { labelKey: 'footer.legalNotice', href: '/legal-notice' },
      { labelKey: 'footer.privacy', href: '/privacy' },
      { labelKey: 'footer.terms', href: '/terms' },
    ],
  },
}
