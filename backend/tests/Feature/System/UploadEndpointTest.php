<?php

namespace Tests\Feature\System;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\SystemTestCase;

class UploadEndpointTest extends SystemTestCase
{
    public function test_admin_can_upload_a_photo_and_gets_a_url(): void
    {
        Storage::fake('public');

        $this->asAdmin()
            ->postJson('/api/system/uploads', [
                'file'   => UploadedFile::fake()->image('avatar.png'),
                'folder' => 'photos',
            ])
            ->assertOk()
            ->assertJsonStructure(['data' => ['path', 'url']]);

        $this->assertCount(1, Storage::disk('public')->files('system/photos'));
    }

    public function test_an_upload_through_the_local_https_proxy_gets_an_https_url(): void
    {
        // Azhary's API runs behind nginx (artisan serve on 127.0.0.1:8000), so
        // the request itself is plain http; only X-Forwarded-Proto says https.
        // An http:// URL is refused by the site's image optimiser.
        Storage::fake('public');

        $url = $this->asAdmin()
            ->withServerVariables(['REMOTE_ADDR' => '127.0.0.1'])
            ->withHeaders(['Host' => 'system.example.test', 'X-Forwarded-Proto' => 'https'])
            ->postJson('http://system.example.test/api/system/uploads', [
                'file'   => UploadedFile::fake()->image('teacher.jpg'),
                'folder' => 'photos',
            ])
            ->assertOk()
            ->json('data.url');

        $this->assertStringStartsWith('https://system.example.test/storage/system/photos/', $url);
    }

    public function test_upload_rejects_disallowed_file_types(): void
    {
        Storage::fake('public');

        $this->asAdmin()
            ->postJson('/api/system/uploads', [
                'file' => UploadedFile::fake()->create('malware.exe', 10, 'application/octet-stream'),
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['file']);
    }

    public function test_guest_cannot_upload(): void
    {
        $this->postJson('/api/system/uploads', [
            'file' => UploadedFile::fake()->image('x.png'),
        ])->assertUnauthorized();
    }
}
