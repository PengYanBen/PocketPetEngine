'use client';

import { AnimationGallery } from '../../components/AnimationGallery';

export default function GalleryPage() {
  return (
    <div className="gallery-page">
      <div className="gallery-toolbar">
        <a href="/" className="gallery-back-link">← Back to Simulator</a>
        <span className="gallery-toolbar-title">Animation Gallery</span>
        <span className="gallery-toolbar-subtitle">100 Sprite Sheet Animations</span>
      </div>
      <AnimationGallery />
    </div>
  );
}
