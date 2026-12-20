'use client'

import { useState } from 'react'
import Image from 'next/image'
import { toast } from 'sonner'
import {
  ChevronDown, ChevronUp, ExternalLink, Eye, EyeOff, ImagePlus, Loader2, Pencil, Plus, Trash2,
} from 'lucide-react'
import { PageHeader } from '@/components/system/primitives/PageHeader'
import { SiteTestimonialDialog } from '@/components/system/site/SiteTestimonialDialog'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  useCreateSiteTestimonial,
  useDeleteSiteTestimonial,
  useReorderSiteTestimonials,
  useSiteTestimonials,
  useUpdateSiteTestimonial,
} from '@/hooks/system/useSiteTestimonials'
import { prepareScreenshot } from '@/lib/system/screenshot'
import { uploadFile } from '@/lib/system/upload'
import { cn } from '@/lib/utils'
import type { SiteTestimonial, SiteTestimonialType } from '@/types/system/siteTestimonial'

const CARD_STYLE = {
  background: 'rgb(var(--surface-card))',
  border: '1px solid rgb(var(--border-default))',
}

export default function SiteTestimonialsPage() {
  const { data: testimonials, isLoading, error } = useSiteTestimonials()
  const create = useCreateSiteTestimonial()
  const update = useUpdateSiteTestimonial()
  const remove = useDeleteSiteTestimonial()
  const reorder = useReorderSiteTestimonials()

  const [tab, setTab] = useState<SiteTestimonialType>('video')
  const [uploading, setUploading] = useState(false)
  /** The item being edited, 'new' for a new video, or null when closed. */
  const [dialog, setDialog] = useState<SiteTestimonial | 'new' | null>(null)

  const ofType = (type: SiteTestimonialType) => (testimonials ?? []).filter((t) => t.type === type)
  const items = ofType(tab)
  const label = (t: SiteTestimonial) => t.name || (t.type === 'video' ? 'this video' : 'this screenshot')

  async function addScreenshots(files: File[]) {
    if (files.length === 0) return
    setTab('screenshot')
    setUploading(true)

    // One at a time and last first: each new item goes to the top, so the
    // screenshots end up in the order they were picked.
    const failed: string[] = []
    for (const original of files.toReversed()) {
      try {
        const { file, width, height } = await prepareScreenshot(original)
        const image_url = await uploadFile(file, 'testimonials')
        await create.mutateAsync({ type: 'screenshot', image_url, image_width: width, image_height: height })
      } catch {
        failed.push(original.name)
      }
    }

    setUploading(false)
    const added = files.length - failed.length
    if (added > 0) toast.success(`${added} screenshot${added === 1 ? '' : 's'} added to the site`)
    if (failed.length > 0) toast.error(`Could not add: ${failed.join(', ')}`)
  }

  /** Move an item one place and save the order of its whole tab. */
  async function move(index: number, direction: -1 | 1) {
    const next = [...items]
    ;[next[index], next[index + direction]] = [next[index + direction], next[index]]
    try {
      await reorder.mutateAsync(next.map((t) => t.id))
    } catch {
      toast.error('Could not save the new order')
    }
  }

  async function togglePublished(t: SiteTestimonial) {
    try {
      await update.mutateAsync({ id: t.id, published: !t.published })
      toast.success(t.published ? 'Hidden from the site' : 'Now live on the site')
    } catch {
      toast.error('Could not change visibility')
    }
  }

  async function destroy(t: SiteTestimonial) {
    if (!confirm(`Delete ${label(t)} from the site? This cannot be undone.`)) return
    try {
      await remove.mutateAsync(t.id)
      toast.success('Deleted')
    } catch {
      toast.error('Could not delete it')
    }
  }

  return (
    <>
      <PageHeader
        title="Student Testimonials"
        description="The student videos and message screenshots on the website’s Reviews page. Changes reach the site within a couple of minutes."
      >
        <label className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), uploading && 'pointer-events-none opacity-50')}>
          {uploading ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
          {uploading ? 'Uploading…' : 'Add screenshots'}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="sr-only"
            disabled={uploading}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? [])
              e.target.value = '' // so the same file can be picked again
              void addScreenshots(files)
            }}
          />
        </label>
        <Button type="button" size="sm" onClick={() => { setTab('video'); setDialog('new') }}>
          <Plus className="size-4" /> Add video
        </Button>
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-1 rounded-xl p-1" style={{ background: 'rgb(var(--surface-card-2))' }}>
          {([['video', 'Videos'], ['screenshot', 'Screenshots']] as const).map(([key, text]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              aria-pressed={tab === key}
              className="rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
              style={
                tab === key
                  ? { background: 'rgb(var(--surface-card))', color: 'rgb(11 31 58)' }
                  : { color: 'rgb(90 100 112)' }
              }
            >
              {text} ({ofType(key).length})
            </button>
          ))}
        </div>
        <p className="text-sm opacity-60">
          {tab === 'video'
            ? 'Ask the student (or their parent) before you publish their video.'
            : 'Hide phone numbers and private details in the picture before you upload it.'}
        </p>
      </div>

      {isLoading ? (
        <p className="text-sm opacity-60">Loading…</p>
      ) : error ? (
        <p className="text-sm text-red-600">{error.message}</p>
      ) : items.length === 0 ? (
        <div className="rounded-2xl p-10 text-center" style={CARD_STYLE}>
          <p className="text-sm opacity-60">
            {tab === 'video'
              ? 'No videos yet. Use “Add video” and paste a YouTube link.'
              : 'No screenshots yet. Use “Add screenshots”. You can pick several at once.'}
          </p>
        </div>
      ) : (
        <ol className="grid gap-3">
          {items.map((t, index) => (
            <li key={t.id} className="flex items-center gap-3 rounded-2xl p-4" style={CARD_STYLE}>
              <div className="flex shrink-0 flex-col">
                <button
                  type="button"
                  onClick={() => move(index, -1)}
                  disabled={index === 0 || reorder.isPending}
                  className="rounded p-0.5 opacity-50 hover:opacity-100 disabled:opacity-20"
                  aria-label={`Move ${label(t)} up`}
                >
                  <ChevronUp className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => move(index, 1)}
                  disabled={index === items.length - 1 || reorder.isPending}
                  className="rounded p-0.5 opacity-50 hover:opacity-100 disabled:opacity-20"
                  aria-label={`Move ${label(t)} down`}
                >
                  <ChevronDown className="size-4" />
                </button>
              </div>

              <button type="button" onClick={() => setDialog(t)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-4 text-left">
                <span
                  className={cn(
                    'relative shrink-0 overflow-hidden rounded-lg',
                    t.type === 'video' ? 'h-16 w-28' : 'h-20 w-14',
                  )}
                  style={{ background: 'rgb(var(--surface-card-2))' }}
                >
                  <Image
                    src={t.image_url ?? `https://i.ytimg.com/vi/${t.youtube_id}/hqdefault.jpg`}
                    alt=""
                    fill
                    sizes="112px"
                    className="object-cover object-top"
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className={cn('truncate font-medium', !t.name && 'opacity-50')}>{t.name || 'No name'}</span>
                    {!t.published && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                        style={{
                          background: 'rgb(var(--status-neutral, 90 100 112)/0.12)',
                          color: 'rgb(var(--status-neutral, 90 100 112))',
                        }}
                      >
                        Hidden
                      </span>
                    )}
                  </span>
                  <span className="line-clamp-2 text-sm opacity-60">{t.caption_fr || t.caption || 'No caption'}</span>
                </span>
              </button>

              <div className="flex shrink-0 items-center gap-1">
                <a
                  href={t.image_url ?? `https://www.youtube.com/watch?v=${t.youtube_id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hidden rounded-lg p-1.5 opacity-60 hover:opacity-100 sm:block"
                  title={t.type === 'video' ? 'Open on YouTube' : 'Open the picture'}
                  aria-label={t.type === 'video' ? `Open ${label(t)} on YouTube` : `Open ${label(t)}`}
                >
                  <ExternalLink className="size-4" />
                </a>
                <button
                  type="button"
                  onClick={() => togglePublished(t)}
                  disabled={update.isPending}
                  className="rounded-lg p-1.5 opacity-60 hover:opacity-100"
                  title={t.published ? 'Hide from the public site' : 'Show on the public site'}
                  aria-label={`${t.published ? 'Hide' : 'Show'} ${label(t)}`}
                >
                  {t.published ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setDialog(t)}
                  className="rounded-lg p-1.5 opacity-60 hover:opacity-100"
                  title="Edit"
                  aria-label={`Edit ${label(t)}`}
                >
                  <Pencil className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => destroy(t)}
                  disabled={remove.isPending}
                  className="rounded-lg p-1.5 opacity-60 hover:opacity-100"
                  style={{ color: 'rgb(var(--status-danger, 166 39 30))' }}
                  title="Delete"
                  aria-label={`Delete ${label(t)}`}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}

      {dialog && <SiteTestimonialDialog item={dialog === 'new' ? null : dialog} onClose={() => setDialog(null)} />}
    </>
  )
}
