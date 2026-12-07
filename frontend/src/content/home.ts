import type { Locale } from '@/i18n/config'

export const homeContent = {
  hero: {
    arabicVerse: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
    arabicVerseLabel: 'In the name of Allah, the Most Gracious, the Most Merciful',
    headingStart: 'Learn',
    headingEmphasis: 'Arabic & Quran',
    headingEnd: 'with Dedicated Teachers',
    subheading:
      'Private online classes in Quran, Tajweed, Hifz, Arabic and Islamic Studies, for children and adults. Free first class, money-back guarantee on your first package.',
    ctaPrimary: 'Book Free Trial Class',
    ctaSecondary: 'Chat on WhatsApp',
    microcopy: '✓ Free first class · ✓ No credit card required · ✓ Money-back guarantee',
  },

  trustBadges: [
    { icon: 'Users',         label: '1-on-1 Classes' },
    { icon: 'ShieldCheck',   label: 'Free First Class' },
    { icon: 'Heart',         label: 'Female Teachers Available' },
    { icon: 'Globe',         label: 'Native Arab Tutors' },
    { icon: 'GraduationCap', label: 'Money-back guarantee' },
  ],

  whyUs: {
    eyebrow: 'Why Azhary',
    heading: 'One Dedicated Teacher for Every Student',
    body: 'Every student learns 1-on-1 with their teacher, at their own pace and towards their own goals. Try it for free — and if your first package is not right for you, we refund it.',
    items: [
      {
        icon: 'BookOpen',
        title: 'Dedicated Teachers',
        desc: 'Arabic-speaking male and female teachers, in private classes for men, women and children.',
      },
      {
        icon: 'Clock',
        title: 'Flexible Scheduling',
        desc: 'Classes 7 days a week across all timezones — mornings, afternoons, or evenings.',
      },
      {
        icon: 'ShieldCheck',
        title: 'Risk-Free Trial',
        desc: 'Book your first class completely free. No credit card, no commitment.',
      },
    ],
    decorativeVerse: 'اقْرَأْ بِاسْمِ رَبِّكَ الَّذِي خَلَقَ',
    decorativeVerseTranslation: '"Read in the name of your Lord who created." — Al-Alaq 96:1',
  },

  cta: {
    arabicHadith: 'خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ',
    hadithTranslation:
      '"The best of you are those who learn the Quran and teach it." — Prophet Muhammad ﷺ',
    heading: 'Begin Your Quran Journey Today',
    subheading: 'Join 10,000+ students from 50+ countries. Your first class is completely free.',
    ctaPrimary: 'Book Free Trial Class',
    ctaSecondary: 'Chat on WhatsApp',
  },
}

export const homeContentFr: typeof homeContent = {
  hero: {
    arabicVerse: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
    arabicVerseLabel: 'Au nom d’Allah, le Tout Miséricordieux, le Très Miséricordieux',
    headingStart: 'Apprenez',
    headingEmphasis: 'l’arabe et le Coran',
    headingEnd: 'avec des enseignants dédiés',
    subheading:
      'Cours particuliers en ligne de Coran, Tajwid, Hifz, arabe et sciences islamiques, pour enfants et adultes. Premier cours offert, premier forfait satisfait ou remboursé.',
    ctaPrimary: 'Réserver un cours d’essai gratuit',
    ctaSecondary: 'Discuter sur WhatsApp',
    microcopy: '✓ Premier cours gratuit · ✓ Sans carte bancaire · ✓ Satisfait ou remboursé',
  },

  trustBadges: [
    { icon: 'Users',         label: 'Cours particuliers' },
    { icon: 'ShieldCheck',   label: 'Premier cours gratuit' },
    { icon: 'Heart',         label: 'Enseignantes disponibles' },
    { icon: 'Globe',         label: 'Tuteurs arabophones natifs' },
    { icon: 'GraduationCap', label: 'Satisfait ou remboursé' },
  ],

  whyUs: {
    eyebrow: 'Pourquoi Azhary',
    heading: 'Un enseignant dédié pour chaque élève',
    body: 'Chaque élève suit ses cours en tête-à-tête avec son enseignant, à son rythme et selon ses objectifs. Essayez gratuitement — et si votre premier forfait ne vous convient pas, nous vous le remboursons.',
    items: [
      {
        icon: 'BookOpen',
        title: 'Enseignants dédiés',
        desc: 'Des enseignants et enseignantes arabophones, en cours particuliers pour hommes, femmes et enfants.',
      },
      {
        icon: 'Clock',
        title: 'Horaires flexibles',
        desc: 'Des cours 7 jours sur 7 dans tous les fuseaux horaires — le matin, l’après-midi ou le soir.',
      },
      {
        icon: 'ShieldCheck',
        title: 'Essai sans risque',
        desc: 'Réservez votre premier cours entièrement gratuit. Sans carte bancaire, sans engagement.',
      },
    ],
    decorativeVerse: 'اقْرَأْ بِاسْمِ رَبِّكَ الَّذِي خَلَقَ',
    decorativeVerseTranslation: '« Lis, au nom de ton Seigneur qui a créé. » — Al-Alaq 96:1',
  },

  cta: {
    arabicHadith: 'خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ',
    hadithTranslation:
      '« Les meilleurs d’entre vous sont ceux qui apprennent le Coran et l’enseignent. » — le Prophète Muhammad ﷺ',
    heading: 'Commencez votre parcours coranique dès aujourd’hui',
    subheading:
      'Rejoignez plus de 10 000 élèves issus de plus de 50 pays. Votre premier cours est entièrement gratuit.',
    ctaPrimary: 'Réserver un cours d’essai gratuit',
    ctaSecondary: 'Discuter sur WhatsApp',
  },
}

export function getHomeContent(locale: Locale) {
  return locale === 'fr' ? homeContentFr : homeContent
}
