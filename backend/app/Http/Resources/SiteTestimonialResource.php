<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SiteTestimonialResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        // Staff often write the caption in one language only, so each language
        // falls back to the other.
        $caption = $request->query('locale') === 'fr'
            ? ($this->caption_fr ?: $this->caption)
            : ($this->caption ?: $this->caption_fr);

        return [
            'id'           => $this->id,
            'type'         => $this->type,
            'youtube_id'   => $this->youtube_id,
            'portrait'     => $this->portrait,
            'image_url'    => $this->image_url,
            'image_width'  => $this->image_width,
            'image_height' => $this->image_height,
            'name'         => $this->name,
            'caption'      => $caption,
        ];
    }
}
