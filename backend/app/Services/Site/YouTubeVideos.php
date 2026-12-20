<?php

namespace App\Services\Site;

use Illuminate\Support\Facades\Http;
use Throwable;

/** Reads the YouTube links staff paste for student videos. */
class YouTubeVideos
{
    /**
     * The video id in any link YouTube's own share buttons produce (watch,
     * youtu.be, Shorts, live, embed), or null when there is none.
     */
    public function idFrom(string $url): ?string
    {
        $url = trim($url);
        if (! preg_match('~^https?://~i', $url)) {
            $url = 'https://' . $url;
        }

        $parts = parse_url($url);
        $host  = preg_replace('~^(www|m|music)\.~', '', strtolower($parts['host'] ?? ''));
        $path  = trim($parts['path'] ?? '', '/');
        parse_str($parts['query'] ?? '', $query);

        $id = match ($host) {
            'youtu.be' => explode('/', $path)[0],
            'youtube.com', 'youtube-nocookie.com' => preg_match('~^(?:shorts|live|embed|v)/([^/]+)~', $path, $m)
                ? $m[1]
                : ($query['v'] ?? null),
            default => null,
        };

        return is_string($id) && preg_match('~^[A-Za-z0-9_-]{11}$~', $id) ? $id : null;
    }

    /**
     * What YouTube says about a video, or null when visitors could not play it:
     * private, deleted, or embedding switched off.
     *
     * If YouTube cannot be reached the video gets the benefit of the doubt, so an
     * outage there never stops staff from adding one.
     *
     * @return array{title: ?string, portrait: bool}|null
     */
    public function describe(string $id): ?array
    {
        $unknown = ['title' => null, 'portrait' => false];

        try {
            // Asked about the Shorts address, YouTube answers with the real shape
            // of the video; asked about /watch it always answers landscape.
            $response = Http::timeout(6)->acceptJson()->get('https://www.youtube.com/oembed', [
                'url'    => "https://www.youtube.com/shorts/{$id}",
                'format' => 'json',
            ]);
        } catch (Throwable) {
            return $unknown;
        }

        if (in_array($response->status(), [400, 401, 403, 404], true)) {
            return null;
        }
        if (! $response->successful()) {
            return $unknown;
        }

        return [
            'title'    => $response->json('title'),
            'portrait' => (int) $response->json('height') > (int) $response->json('width'),
        ];
    }
}
