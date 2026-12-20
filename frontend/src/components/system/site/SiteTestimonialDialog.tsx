'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  useCreateSiteTestimonial,
  useUpdateSiteTestimonial,
  useYouTubeVideo,
} from '@/hooks/system/useSiteTestimonials'
import type { SiteTestimonial } from '@/types/system/siteTestimonial'

/**
 * Add a video (no `item`), or edit the text of any item. Screenshots are added
 * straight from the file picker, so this only ever edits them.
 *
 * Mounted while open, so each opening starts from fresh fields.
 */
export function SiteTestimonialDialog({ item, onClose }: { item: SiteTestimonial | null; onClose: () => void }) {
  const create = useCreateSiteTestimonial()
  const update = useUpdateSiteTestimonial()
  const saving = create.isPending || update.isPending

  const [url, setUrl] = useState('')
  const [checkedUrl, setCheckedUrl] = useState('')
  const [name, setName] = useState(item?.name ?? '')
  const [caption, setCaption] = useState(item?.caption ?? '')
  const [captionFr, setCaptionFr] = useState(item?.caption_fr ?? '')
  // Null follows what YouTube reported, until staff say otherwise.
  const [portraitChoice, setPortraitChoice] = useState<boolean | null>(item?.portrait ?? null)

  // Look the link up once typing pauses, not on every key.
  useEffect(() => {
    const timer = setTimeout(() => setCheckedUrl(url.trim()), 400)
    return () => clearTimeout(timer)
  }, [url])

  const video = useYouTubeVideo(checkedUrl)
  const upToDate = checkedUrl === url.trim()
  const found = upToDate ? video.data : undefined

  const isVideo = !item || item.type === 'video'
  const youtubeId = item?.youtube_id ?? found?.youtube_id
  const portrait = portraitChoice ?? found?.portrait ?? false
  const canSave = !saving && (!!item || !!found)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const text = { name: name.trim() || null, caption: caption.trim() || null, caption_fr: captionFr.trim() || null }
    try {
      if (item) {
        await update.mutateAsync({ id: item.id, ...text, ...(isVideo && { portrait }) })
        toast.success('Saved')
      } else {
        await create.mutateAsync({ type: 'video', youtube_url: checkedUrl, portrait, ...text })
        toast.success('Video added to the site')
      }
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save')
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <form onSubmit={save} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{item ? `Edit ${isVideo ? 'video' : 'screenshot'}` : 'Add a student video'}</DialogTitle>
            {!item && (
              <DialogDescription>
                Upload the recording to YouTube as Public or Unlisted, then paste its link here.
              </DialogDescription>
            )}
          </DialogHeader>

          {!item && (
            <div className="space-y-1.5">
              <Label htmlFor="testimonial-url">YouTube link</Label>
              <Input
                id="testimonial-url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://youtu.be/…"
                autoFocus
                aria-describedby="testimonial-url-status"
              />
              <div id="testimonial-url-status" aria-live="polite" className="text-sm">
                {url.trim() !== '' && (!upToDate || video.isFetching) && (
                  <span className="flex items-center gap-2 opacity-60">
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> Checking the link…
                  </span>
                )}
                {upToDate && !video.isFetching && video.error && (
                  <span className="text-red-600">{video.error.message}</span>
                )}
              </div>
            </div>
          )}

          {youtubeId && (
            <div className="flex items-center gap-3">
              <span className="relative aspect-video w-32 shrink-0 overflow-hidden rounded-lg bg-black">
                <Image
                  src={`https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`}
                  alt=""
                  fill
                  sizes="128px"
                  className="object-cover"
                />
              </span>
              <div className="min-w-0 space-y-2">
                {found?.title && <p className="line-clamp-2 text-sm font-medium">{found.title}</p>}
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={portrait}
                    onChange={(e) => setPortraitChoice(e.target.checked)}
                    className="size-4 accent-secondary"
                  />
                  Upright video (filmed holding the phone vertically)
                </label>
              </div>
            </div>
          )}

          {item?.image_url && (
            <span className="relative block h-44 w-28 overflow-hidden rounded-lg" style={{ background: 'rgb(var(--surface-card-2))' }}>
              <Image src={item.image_url} alt="" fill sizes="112px" className="object-cover object-top" />
            </span>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="testimonial-name">Name shown on the site (optional)</Label>
            <Input id="testimonial-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="Sarah, mother of two students" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="testimonial-caption-fr">Caption in French (optional)</Label>
            <Textarea id="testimonial-caption-fr" rows={2} value={captionFr} maxLength={300} onChange={(e) => setCaptionFr(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="testimonial-caption">Caption in English (optional)</Label>
            <Textarea id="testimonial-caption" rows={2} value={caption} maxLength={300} onChange={(e) => setCaption(e.target.value)} />
            <p className="text-xs opacity-60">If you write only one, it shows in both languages.</p>
          </div>

          <DialogFooter>
            <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" size="sm" disabled={!canSave}>
              {saving && <Loader2 className="size-4 animate-spin" />}
              {item ? 'Save' : 'Add video'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
