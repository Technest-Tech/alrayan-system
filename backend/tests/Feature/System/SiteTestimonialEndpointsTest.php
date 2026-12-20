<?php

namespace Tests\Feature\System;

use App\Models\SiteTestimonial;
use App\Services\Site\YouTubeVideos;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\SystemTestCase;

class SiteTestimonialEndpointsTest extends SystemTestCase
{
    private const IMAGE = 'https://system.example.test/storage/system/testimonials/abc123.jpg';

    private function video(array $attributes = []): SiteTestimonial
    {
        return SiteTestimonial::create(array_merge([
            'type' => 'video', 'youtube_id' => 'dQw4w9WgXcQ', 'name' => 'Sarah',
        ], $attributes));
    }

    public function test_requires_the_site_permission(): void
    {
        $this->actingAs($this->staffUser('accountant'), 'sanctum')
            ->getJson('/api/system/site/testimonials')
            ->assertForbidden();
    }

    public static function links(): array
    {
        return [
            'watch'          => ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=12s', 'dQw4w9WgXcQ'],
            'share button'   => ['https://youtu.be/dQw4w9WgXcQ?si=AbC', 'dQw4w9WgXcQ'],
            'shorts'         => ['https://youtube.com/shorts/dQw4w9WgXcQ?feature=share', 'dQw4w9WgXcQ'],
            'mobile'         => ['https://m.youtube.com/watch?app=desktop&v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
            'live'           => ['https://www.youtube.com/live/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
            'no scheme'      => [' youtu.be/dQw4w9WgXcQ ', 'dQw4w9WgXcQ'],
            'channel'        => ['https://www.youtube.com/@azhary', null],
            'other site'     => ['https://vimeo.com/watch?v=dQw4w9WgXcQ', null],
            'lookalike host' => ['https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ', null],
            'array id'       => ['https://www.youtube.com/watch?v[]=dQw4w9WgXcQ', null],
            'not a link'     => ['hello', null],
        ];
    }

    #[DataProvider('links')]
    public function test_reads_the_video_id_from_a_youtube_link(string $url, ?string $id): void
    {
        $this->assertSame($id, app(YouTubeVideos::class)->idFrom($url));
    }

    public function test_checking_a_link_reports_its_title_and_shape(): void
    {
        Http::fake(['www.youtube.com/*' => Http::response(['title' => 'My progress', 'width' => 113, 'height' => 200])]);

        $this->asAdmin()
            ->postJson('/api/system/site/testimonials/video', ['url' => 'https://youtu.be/dQw4w9WgXcQ'])
            ->assertOk()
            ->assertExactJson(['data' => ['youtube_id' => 'dQw4w9WgXcQ', 'title' => 'My progress', 'portrait' => true]]);
    }

    public function test_checking_a_private_video_is_refused(): void
    {
        Http::fake(['www.youtube.com/*' => Http::response('Forbidden', 403)]);

        $this->asAdmin()
            ->postJson('/api/system/site/testimonials/video', ['url' => 'https://youtu.be/dQw4w9WgXcQ'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('url');
    }

    public function test_a_youtube_outage_does_not_block_adding_a_video(): void
    {
        Http::fake(fn () => throw new ConnectionException('timeout'));

        $this->asAdmin()
            ->postJson('/api/system/site/testimonials/video', ['url' => 'https://youtu.be/dQw4w9WgXcQ'])
            ->assertOk()
            ->assertJsonPath('data.youtube_id', 'dQw4w9WgXcQ');
    }

    public function test_adds_a_video_at_the_top_of_the_videos(): void
    {
        $older = $this->video();

        $this->asAdmin()
            ->postJson('/api/system/site/testimonials', [
                'type' => 'video', 'youtube_url' => 'https://youtu.be/aaaaaaaaaaa', 'name' => 'Omar', 'portrait' => true,
            ])
            ->assertCreated()
            ->assertJsonPath('data.youtube_id', 'aaaaaaaaaaa')
            ->assertJsonPath('data.published', true);

        $this->assertSame(['Omar', 'Sarah'], $this->getJson('/api/v1/testimonials')->json('data.*.name'));
        $this->assertSame(0, $older->fresh()->sort_order);
    }

    public function test_adds_a_screenshot(): void
    {
        $this->asAdmin()
            ->postJson('/api/system/site/testimonials', [
                'type' => 'screenshot', 'image_url' => self::IMAGE, 'image_width' => 900, 'image_height' => 1600,
            ])
            ->assertCreated()
            ->assertJsonPath('data.image_width', 900);
    }

    public function test_refuses_an_item_without_its_media_or_with_a_foreign_image(): void
    {
        $this->asAdmin();

        $this->postJson('/api/system/site/testimonials', ['type' => 'video'])
            ->assertJsonValidationErrors('youtube_url');
        $this->postJson('/api/system/site/testimonials', ['type' => 'video', 'youtube_url' => 'https://vimeo.com/1'])
            ->assertJsonValidationErrors('youtube_url');
        $this->postJson('/api/system/site/testimonials', ['type' => 'screenshot'])
            ->assertJsonValidationErrors('image_url');

        foreach ([
            'https://system.example.test/storage/system/photos/teacher.jpg',
            'https://system.example.test/storage/system/testimonials/../photos/teacher.jpg',
            'https://system.example.test/storage/system/testimonials/file.pdf',
        ] as $url) {
            $this->postJson('/api/system/site/testimonials', ['type' => 'screenshot', 'image_url' => $url])
                ->assertJsonValidationErrors('image_url');
        }
    }

    public function test_public_list_has_only_published_items_in_the_saved_order(): void
    {
        $a = $this->video(['name' => 'A']);
        $b = $this->video(['name' => 'B']);
        $this->video(['name' => 'Hidden', 'published' => false]);

        $this->asAdmin()
            ->postJson('/api/system/site/testimonials/reorder', ['ids' => [$a->id, $b->id]])
            ->assertOk();

        $this->assertSame(['A', 'B'], $this->getJson('/api/v1/testimonials')->json('data.*.name'));
    }

    public function test_caption_falls_back_to_the_other_language(): void
    {
        $this->video(['name' => '1', 'sort_order' => 1, 'caption' => 'English only']);
        $this->video(['name' => '2', 'sort_order' => 2, 'caption_fr' => 'Français seul']);
        $this->video(['name' => '3', 'sort_order' => 3, 'caption' => 'Both', 'caption_fr' => 'Les deux']);

        $this->assertSame(
            ['English only', 'Français seul', 'Both'],
            $this->getJson('/api/v1/testimonials')->json('data.*.caption'),
        );
        $this->assertSame(
            ['English only', 'Français seul', 'Les deux'],
            $this->getJson('/api/v1/testimonials?locale=fr')->json('data.*.caption'),
        );
    }

    public function test_updates_the_text_and_hides_an_item(): void
    {
        $video = $this->video();

        $this->asAdmin()
            ->patchJson("/api/system/site/testimonials/{$video->id}", ['name' => 'Sara', 'published' => false])
            ->assertOk()
            ->assertJsonPath('data.name', 'Sara');

        $this->assertSame([], $this->getJson('/api/v1/testimonials')->json('data'));
    }

    public function test_deleting_a_screenshot_deletes_its_file(): void
    {
        Storage::fake('public');

        $url = $this->asAdmin()
            ->postJson('/api/system/uploads', [
                'file' => UploadedFile::fake()->image('chat.jpg', 300, 600), 'folder' => 'testimonials',
            ])
            ->assertOk()
            ->json('data.url');
        $id = $this->postJson('/api/system/site/testimonials', ['type' => 'screenshot', 'image_url' => $url])
            ->assertCreated()
            ->json('data.id');
        $this->assertCount(1, Storage::disk('public')->files('system/testimonials'));

        $this->deleteJson("/api/system/site/testimonials/{$id}")->assertNoContent();

        $this->assertCount(0, Storage::disk('public')->files('system/testimonials'));
    }
}
