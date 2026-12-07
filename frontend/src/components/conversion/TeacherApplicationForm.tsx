'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { CheckCircle2, Loader2, Send } from 'lucide-react'
import { TurnstileWidget } from './TurnstileWidget'
import { useT } from '@/i18n/MarketingI18nProvider'
import { localizedHref } from '@/i18n/href'
import { sendWeb3FormsNotification } from '@/lib/web3forms'

// Cloudflare Turnstile is optional: the captcha only appears (and is required)
// when a site key is configured, exactly as on the contact form.
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
const CAPTCHA_ENABLED = Boolean(SITE_KEY)
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000'

/** How long the academy's email notification may take before we stop waiting. */
const NOTIFY_TIMEOUT_MS = 8000

// Slugs match TeacherApplication::SUBJECTS / ::LANGUAGES on the API.
const SUBJECTS = [
  { value: 'quran', key: 'subjectQuran', fr: 'Récitation du Coran' },
  { value: 'tajweed', key: 'subjectTajweed', fr: 'Tajwid' },
  { value: 'hifz', key: 'subjectHifz', fr: 'Hifz' },
  { value: 'arabic', key: 'subjectArabic', fr: 'Arabe' },
  { value: 'islamic_studies', key: 'subjectIslamicStudies', fr: 'Sciences islamiques' },
] as const

const LANGUAGES = [
  { value: 'arabic', key: 'languageArabic', fr: 'Arabe' },
  { value: 'french', key: 'languageFrench', fr: 'Français' },
  { value: 'english', key: 'languageEnglish', fr: 'Anglais' },
  { value: 'other', key: 'languageOther', fr: 'Autre' },
] as const

type Subject = (typeof SUBJECTS)[number]['value']
type Language = (typeof LANGUAGES)[number]['value']
type Gender = 'female' | 'male'

type Field =
  | 'name' | 'email' | 'phone' | 'gender' | 'subjects' | 'languages'
  | 'experience' | 'ijazah' | 'message' | 'cvUrl' | 'captcha'
type Errors = Partial<Record<Field, string>>

/** Resolves true when `task` settles successfully within `ms`, false otherwise. */
function within(task: Promise<unknown>, ms: number): Promise<boolean> {
  return Promise.race([
    task.then(() => true, () => false),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), ms)),
  ])
}

/** An international number: + or 00, then 8 to 15 digits in all. */
function isInternationalPhone(value: string): boolean {
  const v = value.trim()
  const digits = v.replace(/\D/g, '')
  return /^(\+|00)\s*\d/.test(v) && digits.length >= 8 && digits.length <= 15
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

const yesNoFr = (v: boolean | null) => (v === null ? '—' : v ? 'Oui' : 'Non')

/**
 * "Join us as a teacher". Saves the application in the admin console
 * (Site → Teacher applications) and emails the academy through Web3Forms, so
 * an application still reaches someone when the API is unreachable.
 */
export function TeacherApplicationForm() {
  const { t, locale } = useT()
  const tf = (key: string, vars?: Record<string, string | number>) => t(`teacherApplicationForm.${key}`, vars)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [country, setCountry] = useState('')
  const [gender, setGender] = useState<Gender | null>(null)
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [languages, setLanguages] = useState<Language[]>([])
  const [experience, setExperience] = useState('')
  const [ijazah, setIjazah] = useState<boolean | null>(null)
  const [children, setChildren] = useState<boolean | null>(null)
  const [qualifications, setQualifications] = useState('')
  const [message, setMessage] = useState('')
  const [cvUrl, setCvUrl] = useState('')
  const [token, setToken] = useState('')

  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [done, setDone] = useState<{ name: string; reference: string | null } | null>(null)
  const successRef = useRef<HTMLDivElement>(null)

  const handleTurnstileSuccess = useCallback((value: string) => setToken(value), [])

  useEffect(() => {
    if (done) successRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [done])

  const clear = (field: Field) => setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e))

  function toggle<T extends string>(list: T[], value: T): T[] {
    return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
  }

  function validate(): Errors {
    const next: Errors = {}
    if (name.trim().length < 2) next.name = tf('nameRequired')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = tf('emailInvalid')
    if (!isInternationalPhone(phone)) next.phone = tf('phoneInvalid')
    if (!gender) next.gender = tf('genderRequired')
    if (subjects.length === 0) next.subjects = tf('subjectsRequired')
    if (languages.length === 0) next.languages = tf('languagesRequired')
    if (experience !== '') {
      const years = Number(experience)
      if (!Number.isInteger(years) || years < 0 || years > 60) next.experience = tf('experienceInvalid')
    }
    if (ijazah === null) next.ijazah = tf('ijazahRequired')
    if (message.trim().length < 20) next.message = tf('messageMin')
    if (cvUrl.trim() && !isHttpUrl(cvUrl.trim())) next.cvUrl = tf('urlInvalid')
    if (CAPTCHA_ENABLED && !token) next.captcha = tf('captchaRequired')
    return next
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return

    const next = validate()
    setErrors(next)
    if (Object.keys(next).length > 0) {
      // Bring the first problem into view — on a long form it may be off screen.
      requestAnimationFrame(() => {
        document
          .querySelector<HTMLElement>('[data-application-form] :is([aria-invalid="true"], [data-invalid="true"])')
          ?.focus()
      })
      return
    }

    setBusy(true)
    setFormError(null)

    const payload = {
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim().replace(/^00/, '+'),
      country: country.trim() || null,
      gender,
      subjects,
      languages,
      years_experience: experience === '' ? null : Number(experience),
      has_ijazah: ijazah,
      teaches_children: children,
      qualifications: qualifications.trim() || null,
      message: message.trim(),
      cv_url: cvUrl.trim() || null,
      locale,
      ...(token ? { turnstileToken: token } : {}),
    }

    // 1. Save it in the admin console.
    let reference: string | null = null
    let refusal: string | null = null
    try {
      const res = await fetch(`${API_URL}/api/v1/teacher-applications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        reference = ((await res.json()) as { reference: string }).reference
      } else if (res.status === 422 || res.status === 429) {
        // A refusal on the content (or too many tries) — say so instead of
        // emailing an application the console would not take either.
        const body = (await res.json().catch(() => ({}))) as { message?: string }
        refusal = body.message ?? tf('errorGeneric')
      }
    } catch {
      // Offline or the API is down: the email below still tells the academy.
    }

    if (refusal) {
      setBusy(false)
      setFormError(refusal)
      return
    }

    // 2. Email the academy — also when the console did not answer, so no
    //    applicant is lost. Always in French, whatever the page language.
    const emailed = await within(
      sendWeb3FormsNotification({
        subject: `[Candidature enseignant] ${payload.name}`,
        form_name: 'Candidature enseignant',
        reference: reference ?? 'NON ENREGISTRÉE DANS LE SYSTÈME — à saisir à la main',
        name: payload.name,
        email: payload.email,
        phone: payload.phone,
        whatsapp: `https://wa.me/${payload.phone.replace(/\D/g, '')}`,
        country: payload.country ?? '—',
        gender: gender === 'female' ? 'Femme' : 'Homme',
        subjects: SUBJECTS.filter((s) => subjects.includes(s.value)).map((s) => s.fr).join(', '),
        languages: LANGUAGES.filter((l) => languages.includes(l.value)).map((l) => l.fr).join(', '),
        experience: experience === '' ? '—' : `${experience} an(s)`,
        ijazah: yesNoFr(ijazah),
        children: yesNoFr(children),
        qualifications: payload.qualifications ?? '—',
        message: payload.message,
        cv: payload.cv_url ?? '—',
        language: locale.toUpperCase(),
        page_url: window.location.href,
      }),
      NOTIFY_TIMEOUT_MS,
    )

    setBusy(false)
    if (!reference && !emailed) {
      setFormError(tf('errorGeneric'))
      return
    }
    setDone({ name: payload.name, reference })
  }

  // ── Styles, shared with the trial-booking form ──
  const field =
    'w-full rounded-xl border border-white/15 bg-white/[0.06] px-4 py-3 text-base text-white placeholder:text-white/35 outline-none transition-colors focus:border-accent/70 focus:ring-2 focus:ring-accent/20 disabled:opacity-50 aria-[invalid=true]:border-red-300/70'
  const label = 'mb-1.5 block text-sm font-medium text-white/80'
  const required = <span className="ml-0.5 text-accent" aria-hidden="true">*</span>
  const optional = <span className="ml-1 text-xs font-normal text-white/40">{tf('optional')}</span>
  const questionRow = 'flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6'
  const questionControl = 'w-full shrink-0 sm:w-44'
  const err = (id: string, m?: string) =>
    m ? <p id={id} role="alert" className="mt-1.5 text-xs text-red-300">{m}</p> : null
  const chip = (active: boolean) =>
    `rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors disabled:opacity-50 ${
      active
        ? 'border-accent bg-accent/15 text-white'
        : 'border-white/15 bg-white/[0.04] text-white/75 hover:border-white/30 data-[invalid=true]:border-red-300/70'
    }`

  if (done) {
    return (
      <div
        ref={successRef}
        role="status"
        aria-live="polite"
        className="rounded-2xl border border-accent/40 bg-accent/10 px-6 py-10 text-center"
      >
        <CheckCircle2 className="mx-auto size-12 text-accent" aria-hidden="true" />
        <h3 className="mt-4 text-2xl font-bold text-white">{tf('successTitle')}</h3>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/80">
          {tf('successBody', { name: done.name })}
        </p>
        {done.reference && (
          <p className="mt-4 text-xs text-white/60">
            {tf('successReference')}{' '}
            <span className="font-mono font-semibold text-white">{done.reference}</span>
          </p>
        )}
        <Link
          href={localizedHref('/', locale)}
          className="mt-7 inline-block text-sm font-medium text-accent underline underline-offset-2 hover:text-white"
        >
          {tf('backHome')}
        </Link>
      </div>
    )
  }

  /** A required yes / no question as two toggle buttons. */
  const yesNo = (
    id: string,
    value: boolean | null,
    set: (v: boolean) => void,
    error?: string,
  ) => (
    <div className={`grid grid-cols-2 gap-2 ${questionControl}`} role="group" aria-labelledby={`${id}-label`} aria-describedby={error ? `${id}-error` : undefined}>
      {([true, false] as const).map((v) => (
        <button
          key={String(v)}
          type="button"
          onClick={() => set(v)}
          aria-pressed={value === v}
          data-invalid={!!error && value === null}
          disabled={busy}
          className={chip(value === v)}
        >
          {v ? tf('yes') : tf('no')}
        </button>
      ))}
    </div>
  )

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5" data-application-form>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="ta-name" className={label}>{tf('nameLabel')}{required}</label>
          <input
            id="ta-name"
            type="text"
            autoComplete="name"
            placeholder={tf('namePlaceholder')}
            value={name}
            onChange={(e) => { setName(e.target.value); clear('name') }}
            disabled={busy}
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? 'ta-name-error' : undefined}
            className={field}
          />
          {err('ta-name-error', errors.name)}
        </div>
        <div>
          <label htmlFor="ta-email" className={label}>{tf('emailLabel')}{required}</label>
          <input
            id="ta-email"
            type="email"
            autoComplete="email"
            placeholder={tf('emailPlaceholder')}
            value={email}
            onChange={(e) => { setEmail(e.target.value); clear('email') }}
            disabled={busy}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'ta-email-error' : undefined}
            className={field}
          />
          {err('ta-email-error', errors.email)}
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="ta-phone" className={label}>{tf('phoneLabel')}{required}</label>
          <input
            id="ta-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder={tf('phonePlaceholder')}
            value={phone}
            onChange={(e) => { setPhone(e.target.value.replace(/[^\d+\s().-]/g, '')); clear('phone') }}
            disabled={busy}
            maxLength={24}
            aria-invalid={!!errors.phone}
            aria-describedby={errors.phone ? 'ta-phone-error' : 'ta-phone-hint'}
            className={field}
          />
          {errors.phone
            ? err('ta-phone-error', errors.phone)
            : <p id="ta-phone-hint" className="mt-1.5 text-xs text-white/45">{tf('phoneHint')}</p>}
        </div>
        <div>
          <label htmlFor="ta-country" className={label}>{tf('countryLabel')}{optional}</label>
          <input
            id="ta-country"
            type="text"
            autoComplete="country-name"
            placeholder={tf('countryPlaceholder')}
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            disabled={busy}
            maxLength={100}
            className={field}
          />
        </div>
      </div>

      <div>
        <span id="ta-gender-label" className={label}>{tf('genderLabel')}{required}</span>
        <div className="grid grid-cols-2 gap-2" role="group" aria-labelledby="ta-gender-label" aria-describedby={errors.gender ? 'ta-gender-error' : undefined}>
          {(['female', 'male'] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => { setGender(g); clear('gender') }}
              aria-pressed={gender === g}
              data-invalid={!!errors.gender && !gender}
              disabled={busy}
              className={chip(gender === g)}
            >
              {g === 'female' ? tf('genderFemale') : tf('genderMale')}
            </button>
          ))}
        </div>
        {err('ta-gender-error', errors.gender)}
      </div>

      <div>
        <span id="ta-subjects-label" className={label}>{tf('subjectsLabel')}{required}</span>
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby="ta-subjects-label" aria-describedby={errors.subjects ? 'ta-subjects-error' : undefined}>
          {SUBJECTS.map((s) => (
            <button
              key={s.value}
              type="button"
              onClick={() => { setSubjects((l) => toggle(l, s.value)); clear('subjects') }}
              aria-pressed={subjects.includes(s.value)}
              data-invalid={!!errors.subjects && subjects.length === 0}
              disabled={busy}
              className={chip(subjects.includes(s.value))}
            >
              {tf(s.key)}
            </button>
          ))}
        </div>
        {err('ta-subjects-error', errors.subjects)}
      </div>

      <div>
        <span id="ta-languages-label" className={label}>{tf('languagesLabel')}{required}</span>
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby="ta-languages-label" aria-describedby={errors.languages ? 'ta-languages-error' : undefined}>
          {LANGUAGES.map((l) => (
            <button
              key={l.value}
              type="button"
              onClick={() => { setLanguages((list) => toggle(list, l.value)); clear('languages') }}
              aria-pressed={languages.includes(l.value)}
              data-invalid={!!errors.languages && languages.length === 0}
              disabled={busy}
              className={chip(languages.includes(l.value))}
            >
              {tf(l.key)}
            </button>
          ))}
        </div>
        {err('ta-languages-error', errors.languages)}
      </div>

      {/* Three short questions as rows — label left, answer right — so the
          controls line up whatever the length of each question. */}
      <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-white/[0.02]">
        <div className="px-4 py-3.5">
          <div className={questionRow}>
            <label htmlFor="ta-experience" className="text-sm font-medium text-white/80">
              {tf('experienceLabel')}{optional}
            </label>
            <input
              id="ta-experience"
              type="number"
              inputMode="numeric"
              min={0}
              max={60}
              placeholder="0"
              value={experience}
              onChange={(e) => { setExperience(e.target.value); clear('experience') }}
              disabled={busy}
              aria-invalid={!!errors.experience}
              aria-describedby={errors.experience ? 'ta-experience-error' : undefined}
              className={`${field} py-2.5 text-center ${questionControl}`}
            />
          </div>
          {err('ta-experience-error', errors.experience)}
        </div>
        <div className="px-4 py-3.5">
          <div className={questionRow}>
            <span id="ta-ijazah-label" className="text-sm font-medium text-white/80">{tf('ijazahLabel')}{required}</span>
            {yesNo('ta-ijazah', ijazah, (v) => { setIjazah(v); clear('ijazah') }, errors.ijazah)}
          </div>
          {err('ta-ijazah-error', errors.ijazah)}
        </div>
        <div className="px-4 py-3.5">
          <div className={questionRow}>
            <span id="ta-children-label" className="text-sm font-medium text-white/80">{tf('childrenLabel')}{optional}</span>
            {yesNo('ta-children', children, setChildren)}
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="ta-qualifications" className={label}>{tf('qualificationsLabel')}{optional}</label>
        <textarea
          id="ta-qualifications"
          rows={2}
          placeholder={tf('qualificationsPlaceholder')}
          value={qualifications}
          onChange={(e) => setQualifications(e.target.value)}
          disabled={busy}
          maxLength={2000}
          className={`${field} resize-y`}
        />
      </div>

      <div>
        <label htmlFor="ta-message" className={label}>{tf('messageLabel')}{required}</label>
        <textarea
          id="ta-message"
          rows={5}
          placeholder={tf('messagePlaceholder')}
          value={message}
          onChange={(e) => { setMessage(e.target.value); clear('message') }}
          disabled={busy}
          maxLength={3000}
          aria-invalid={!!errors.message}
          aria-describedby={errors.message ? 'ta-message-error' : undefined}
          className={`${field} resize-y`}
        />
        {err('ta-message-error', errors.message)}
      </div>

      <div>
        <label htmlFor="ta-cv" className={label}>{tf('cvLabel')}{optional}</label>
        <input
          id="ta-cv"
          type="url"
          inputMode="url"
          placeholder={tf('cvPlaceholder')}
          value={cvUrl}
          onChange={(e) => { setCvUrl(e.target.value); clear('cvUrl') }}
          disabled={busy}
          maxLength={500}
          aria-invalid={!!errors.cvUrl}
          aria-describedby={errors.cvUrl ? 'ta-cv-error' : undefined}
          className={field}
        />
        {err('ta-cv-error', errors.cvUrl)}
      </div>

      {CAPTCHA_ENABLED && (
        <div>
          <TurnstileWidget siteKey={SITE_KEY!} onSuccess={handleTurnstileSuccess} />
          {err('ta-captcha-error', errors.captcha)}
        </div>
      )}

      <button
        type="submit"
        disabled={busy}
        className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-accent px-4 py-4 text-base font-bold text-primary shadow-lg shadow-black/30 transition-all hover:brightness-110 disabled:cursor-wait disabled:opacity-80"
      >
        {busy ? (
          <><Loader2 className="size-5 animate-spin" aria-hidden="true" />{tf('submitting')}</>
        ) : (
          <><Send className="size-5" aria-hidden="true" />{tf('submit')}</>
        )}
      </button>

      {formError && (
        <p role="alert" className="text-center text-sm text-red-300">{formError}</p>
      )}
    </form>
  )
}
