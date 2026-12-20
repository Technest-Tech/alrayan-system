import Link from 'next/link'
import Image from 'next/image'
import { Star, MapPin, ArrowRight, Award, Baby } from 'lucide-react'
import type { Teacher } from '@/content/teachers'
import type { Locale } from '@/i18n/config'
import { localizedHref } from '@/i18n/href'
import { dictionaries, translate } from '@/i18n/translate'

export function TeacherCard({ t, locale }: { t: Teacher; locale: Locale }) {
  const tr = (key: string, vars?: Record<string, string | number>) =>
    translate(dictionaries[locale], key, vars)
  return (
    <Link
      href={localizedHref(`/our-teachers/${t.id}`, locale)}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] transition-all duration-200 hover:-translate-y-1 hover:border-accent/40 hover:bg-white/[0.05] hover:shadow-[0_18px_40px_rgba(0,0,0,0.45)]"
    >
      {/* Badges */}
      {t.elite && (
        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full border border-accent/40 bg-primary/70 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-accent">
          <Award className="size-3" aria-hidden="true" /> {tr('teacherCard.elite')}
        </span>
      )}
      {t.forChildren && (
        <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full border border-secondary/40 bg-primary/70 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-emerald-300">
          <Baby className="size-3" aria-hidden="true" /> {tr('teacherCard.children')}
        </span>
      )}

      {/* Photo — round avatar, below the badges so they never overlap it.
          Cropped from the top: teachers upload phone portraits, and a centred
          crop cuts the forehead off. */}
      <div className="flex flex-col items-center px-5 pt-12">
        <div className="size-32 overflow-hidden rounded-full bg-primary/50 ring-2 ring-accent/40 ring-offset-4 ring-offset-navy-deep">
          <Image
            src={t.photo}
            alt={t.name}
            width={256}
            height={256}
            className="size-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]"
          />
        </div>

        {/* Stars only once real reviews exist */}
        {t.reviewsCount > 0 && (
          <div className="mt-4 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/10 bg-primary/75 px-3 py-1">
            <span className="flex" aria-hidden="true">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star
                  key={i}
                  className={`size-3.5 ${i < Math.round(t.rating) ? 'fill-accent text-accent' : 'text-white/25'}`}
                />
              ))}
            </span>
            <span className="text-sm font-bold text-white">{t.rating.toFixed(1)}</span>
            <span className="text-xs text-white/75">({t.reviewsCount})</span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5 pt-4">
        {/* Name + subject */}
        <h3 className="text-center font-heading text-xl font-bold text-white">{t.name}</h3>
        {/* Two lines reserved so the rows below line up across cards */}
        <p className="mt-1.5 line-clamp-2 min-h-[2.75em] text-center text-[15px] font-medium leading-snug text-emerald-300">{t.title}</p>

        {/* Country */}
        <div className="mx-auto mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.04] px-3 py-1 text-sm text-white/85">
          <MapPin className="size-3.5 text-accent" aria-hidden="true" /> {t.country}
        </div>

        {/* Bio */}
        <p className="mb-5 mt-3.5 line-clamp-3 text-center text-[15px] leading-relaxed text-white/80">
          {t.bio}
        </p>

        {/* Footer */}
        <div className="mt-auto flex items-center justify-between border-t border-white/10 pt-4">
          <p className="text-white">
            <span className="text-2xl font-bold">{t.hourlyRate}</span>
            <span className="text-[15px] text-white/80"> € {tr('teacherPage.perHour')}</span>
          </p>
          <span className="flex size-10 items-center justify-center rounded-full bg-secondary text-white transition-colors group-hover:bg-accent group-hover:text-primary">
            <ArrowRight className="size-4" aria-hidden="true" />
          </span>
        </div>
      </div>
    </Link>
  )
}
