<?php

namespace App\Http\Controllers\System;

use App\Http\Controllers\Controller;
use App\Models\SiteTestimonial;
use App\Services\Site\YouTubeVideos;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Student videos and message screenshots for the public /testimonials page. */
class SiteTestimonialController extends Controller
{
    public function __construct(private readonly YouTubeVideos $youtube) {}

    public function index(): JsonResponse
    {
        return response()->json([
            'data' => SiteTestimonial::orderBy('sort_order')->orderByDesc('id')->get(),
        ]);
    }

    /** Check a pasted YouTube link before it is saved, so staff see what they picked. */
    public function video(Request $request): JsonResponse
    {
        $data = $request->validate(['url' => ['required', 'string', 'max:500']]);
        $id   = $this->youtubeId($data['url']);
        $info = $this->youtube->describe($id);

        if ($info === null) {
            throw ValidationException::withMessages([
                'url' => 'YouTube won’t play this video on our site. Set it to “Unlisted” or “Public” and allow embedding, then try again.',
            ]);
        }

        return response()->json(['data' => ['youtube_id' => $id, ...$info]]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'type'         => ['required', Rule::in([SiteTestimonial::VIDEO, SiteTestimonial::SCREENSHOT])],
            'youtube_url'  => ['required_if:type,video', 'prohibited_unless:type,video', 'string', 'max:500'],
            // Only files uploaded for this page: deleting the testimonial deletes its file.
            'image_url'    => [
                'required_if:type,screenshot', 'prohibited_unless:type,screenshot', 'string', 'max:500',
                'regex:~^https?://[^/]+/storage/' . SiteTestimonial::IMAGE_FOLDER . '/[A-Za-z0-9_-]+\.(png|jpe?g|webp|gif)$~i',
            ],
            'image_width'  => ['nullable', 'integer', 'min:1', 'max:20000'],
            'image_height' => ['nullable', 'integer', 'min:1', 'max:60000'],
            ...$this->commonRules(),
        ]);

        if ($data['type'] === SiteTestimonial::VIDEO) {
            $data['youtube_id'] = $this->youtubeId($data['youtube_url'], 'youtube_url');
        }
        unset($data['youtube_url']);

        // New ones go first: the latest recording is what staff want seen.
        $data['sort_order'] = (int) SiteTestimonial::where('type', $data['type'])->min('sort_order') - 1;

        return response()->json(['data' => SiteTestimonial::create($data)->fresh()], 201);
    }

    /** The video or image itself is not editable: a different one is a new testimonial. */
    public function update(Request $request, SiteTestimonial $testimonial): JsonResponse
    {
        $testimonial->update($request->validate($this->commonRules()));

        return response()->json(['data' => $testimonial->fresh()]);
    }

    public function destroy(SiteTestimonial $testimonial): JsonResponse
    {
        $testimonial->delete();

        return response()->json(null, 204);
    }

    /** Save the display order of the videos or of the screenshots, sent as a whole list. */
    public function reorder(Request $request): JsonResponse
    {
        $data = $request->validate([
            'ids'   => ['required', 'array', 'min:1'],
            'ids.*' => ['integer', 'exists:site_testimonials,id'],
        ]);

        DB::transaction(function () use ($data) {
            foreach ($data['ids'] as $position => $id) {
                SiteTestimonial::where('id', $id)->update(['sort_order' => $position]);
            }
        });

        return $this->index();
    }

    private function commonRules(): array
    {
        return [
            'name'       => ['sometimes', 'nullable', 'string', 'max:120'],
            'caption'    => ['sometimes', 'nullable', 'string', 'max:300'],
            'caption_fr' => ['sometimes', 'nullable', 'string', 'max:300'],
            'portrait'   => ['sometimes', 'boolean'],
            'published'  => ['sometimes', 'boolean'],
        ];
    }

    private function youtubeId(string $url, string $field = 'url'): string
    {
        return $this->youtube->idFrom($url) ?? throw ValidationException::withMessages([
            $field => 'This is not a YouTube video link. Copy it from the Share button on YouTube.',
        ]);
    }
}
