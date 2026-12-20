<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\SiteTestimonialResource;
use App\Models\SiteTestimonial;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class TestimonialController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        return SiteTestimonialResource::collection(
            SiteTestimonial::where('published', true)->orderBy('sort_order')->orderByDesc('id')->get()
        );
    }
}
