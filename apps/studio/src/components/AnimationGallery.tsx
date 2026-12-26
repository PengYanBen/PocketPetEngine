'use client';

import { useRef, useEffect, useState, useCallback } from 'react';
import { AnimationPlayer, ManifestParser, getSharedRegistry, getSharedLoader } from '@pocket-pet/core';
import type { AnimationAsset, AnimationCategory, FrameSlice, ActionsManifest } from '@pocket-pet/shared';
import { CANVAS_LOGICAL_SIZE } from '@pocket-pet/shared';

const CATEGORY_ORDER: AnimationCategory[] = [
  'idle', 'movement', 'jump', 'emotion', 'eating',
  'rest', 'interaction', 'play', 'grooming', 'sleep',
  'reaction', 'electric', 'special',
];

const CATEGORY_LABELS: Record<AnimationCategory, string> = {
  idle: 'Idle (11)',
  movement: 'Movement (9)',
  jump: 'Jump (10)',
  emotion: 'Emotion (10)',
  eating: 'Eating (8)',
  rest: 'Rest (2)',
  interaction: 'Interaction (10)',
  play: 'Play (10)',
  grooming: 'Grooming (4)',
  sleep: 'Sleep (6)',
  reaction: 'Reaction (10)',
  electric: 'Electric (8)',
  special: 'Special (2)',
};

export function AnimationGallery() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playerRef = useRef<AnimationPlayer | null>(null);
  const rafRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);

  // UI throttling refs — updated every frame, synced to React state at most 10x/sec
  const frameSliceRef = useRef<FrameSlice | null>(null);
  const currentFrameRef = useRef<number>(0);
  const lastUiUpdateRef = useRef<number>(0);

  const [assets, setAssets] = useState<AnimationAsset[]>([]);
  const [loadStatus, setLoadStatus] = useState<string>('idle');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isPlaying, setIsPlaying] = useState(true);
  const [fps, setFps] = useState(12);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [frameSlice, setFrameSlice] = useState<FrameSlice | null>(null);
  const [expandedCategories, setExpandedCategories] = useState<Set<AnimationCategory>>(
    new Set(['idle', 'movement', 'jump']),
  );

  // === Load manifest and sprite sheets using shared resources ===
  useEffect(() => {
    const registry = getSharedRegistry();
    const loader = getSharedLoader();
    const player = new AnimationPlayer(registry, loader);
    playerRef.current = player;

    // If shared registry already has data (loaded by PetRuntime), use it directly
    const existingAssets = registry.getAll();
    if (existingAssets.length > 0) {
      setAssets(existingAssets);
      setLoadStatus('ready');
      const firstIdle = existingAssets.find((a) => a.category === 'idle');
      if (firstIdle) setSelectedId(firstIdle.id);
      return;
    }

    // Shared registry is empty — load manifest into it
    setLoadStatus('loading');
    const parser = new ManifestParser();

    fetch('/spriteSheet/manifests/actions.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((manifest: ActionsManifest) => {
        const parsedAssets = parser.parse(manifest);
        registry.registerMany(parsedAssets);

        // Load all Sprite Sheet images via shared loader
        const loadPromises = parsedAssets.map((asset) =>
          loader.load(asset.imagePath, asset.columns, asset.rows).then((sheet) => {
            if (sheet) {
              registry.setLoadStatus(asset.id, 'ready');
            } else {
              registry.setLoadStatus(asset.id, 'failed');
            }
          })
        );
        return Promise.all(loadPromises);
      })
      .then(() => {
        const allAssets = registry.getAll();
        setAssets(allAssets);
        setLoadStatus('ready');
        const firstIdle = allAssets.find((a) => a.category === 'idle');
        if (firstIdle) setSelectedId(firstIdle.id);
      })
      .catch((err) => {
        setLoadStatus('error');
        setLoadError(err instanceof Error ? err.message : String(err));
      });

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      player.stop();
      playerRef.current = null;
    };
  }, []);

  // === Play selected animation ===
  useEffect(() => {
    const player = playerRef.current;
    if (!player || !selectedId) return;

    player.stop();
    player.play(selectedId);
    player.setFPS(fps);
    setIsPlaying(true);
  }, [selectedId]);

  // === Animation loop with UI throttling ===
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    const loop = (timestamp: number) => {
      const player = playerRef.current;
      const canvas = canvasRef.current;
      if (!player || !canvas) {
        rafRef.current = requestAnimationFrame(loop);
        return;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafRef.current = requestAnimationFrame(loop);
        return;
      }

      const rawDelta = lastTimeRef.current ? timestamp - lastTimeRef.current : 16.67;
      const deltaTime = Math.min(rawDelta, 250);
      lastTimeRef.current = timestamp;

      player.update(deltaTime);

      // Render at full 60fps — Canvas is independent of React state
      const w = CANVAS_LOGICAL_SIZE.width;
      const h = CANVAS_LOGICAL_SIZE.height;
      ctx.clearRect(0, 0, w, h);

      ctx.fillStyle = '#181825';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = '#313244';
      ctx.lineWidth = 0.5;
      for (let i = 0; i <= w; i += 16) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.stroke();
      }
      for (let i = 0; i <= h; i += 16) {
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }

      const slice = player.getFrameSlice();
      const registry = getSharedRegistry();
      const animId = player.getCurrentAnimationId();
      const asset = animId ? registry.getById(animId) : null;
      const anchor = asset ? { x: asset.anchorX ?? 32, y: asset.anchorY ?? 32 } : null;

      if (slice && slice.image.complete && slice.image.naturalWidth > 0) {
        const sz = 64;
        const ax = (anchor?.x ?? 32) * (sz / 64);
        const ay = (anchor?.y ?? 32) * (sz / 64);
        const dx = w / 2 - ax;
        const dy = h / 2 - ay;

        ctx.drawImage(
          slice.image, slice.sx, slice.sy, slice.sw, slice.sh,
          dx, dy, sz, sz,
        );

        // Update refs every frame (no React re-render)
        frameSliceRef.current = slice;
        currentFrameRef.current = player.getCurrentFrameIndex();
      }

      // Throttle React state updates to at most 10x/sec (every 100ms)
      if (timestamp - lastUiUpdateRef.current >= 100) {
        setFrameSlice(frameSliceRef.current);
        setCurrentFrame(currentFrameRef.current);
        lastUiUpdateRef.current = timestamp;
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastTimeRef.current = 0;
    };
  }, [isPlaying]);

  // === FPS change ===
  useEffect(() => {
    const player = playerRef.current;
    if (player && selectedId) {
      player.setFPS(fps);
    }
  }, [fps, selectedId]);

  // === Frame step ===
  const stepFrame = useCallback((delta: number) => {
    const player = playerRef.current;
    const registry = getSharedRegistry();
    if (!player || !selectedId) return;
    setIsPlaying(false);
    const current = player.getCurrentFrameIndex();
    const asset = registry.getById(selectedId);
    if (!asset) return;
    const newFrame = Math.max(0, Math.min(asset.frameCount - 1, current + delta));
    player.setFrameIndex(newFrame);
    setCurrentFrame(newFrame);

    const slice = player.getFrameSlice();
    if (slice) setFrameSlice(slice);
  }, [selectedId]);

  // === Toggle category expansion ===
  const toggleCategory = useCallback((cat: AnimationCategory) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  }, []);

  // === Filter assets by search ===
  const filteredAssets = searchQuery
    ? assets.filter((a) =>
        a.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.category.toLowerCase().includes(searchQuery.toLowerCase()),
      )
    : assets;

  // === Group assets by category ===
  const groupedAssets = CATEGORY_ORDER.reduce(
    (acc, cat) => {
      acc[cat] = filteredAssets.filter((a) => a.category === cat);
      return acc;
    },
    {} as Record<AnimationCategory, AnimationAsset[]>,
  );

  // === Get selected asset info ===
  const selectedAsset = selectedId
    ? getSharedRegistry().getById(selectedId)
    : null;

  return (
    <div className="gallery-layout">
      {/* === Left: Animation List === */}
      <div className="gallery-left-panel">
        <div className="gallery-search">
          <input
            type="text"
            placeholder="Search animations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="gallery-search-input"
          />
        </div>

        <div className="gallery-list">
          {CATEGORY_ORDER.map((cat) => {
            const catAssets = groupedAssets[cat];
            if (catAssets.length === 0) return null;
            const isExpanded = expandedCategories.has(cat) || !!searchQuery;

            return (
              <div key={cat} className="gallery-category">
                <div
                  className="gallery-category-header"
                  onClick={() => toggleCategory(cat)}
                >
                  <span className="gallery-category-toggle">
                    {isExpanded ? '▼' : '▶'}
                  </span>
                  <span className="gallery-category-label">
                    {CATEGORY_LABELS[cat]}
                  </span>
                </div>
                {isExpanded && (
                  <div className="gallery-category-items">
                    {catAssets.map((asset) => (
                      <div
                        key={asset.id}
                        className={`gallery-item ${selectedId === asset.id ? 'gallery-item-active' : ''}`}
                        onClick={() => setSelectedId(asset.id)}
                      >
                        <span className="gallery-item-id">{asset.id}</span>
                        <span className="gallery-item-name">{asset.name}</span>
                        <span className={`gallery-item-type ${asset.loop ? 'loop' : 'once'}`}>
                          {asset.loop ? '↻' : '→'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* === Center: Canvas Preview === */}
      <div className="gallery-center-panel">
        <div className="gallery-canvas-wrapper">
          {loadStatus === 'loading' && (
            <div className="gallery-loading">Loading Sprite Sheets...</div>
          )}
          {loadStatus === 'error' && (
            <div className="gallery-error">
              <div>Failed to load animations</div>
              {loadError && <div className="gallery-error-detail">{loadError}</div>}
            </div>
          )}
          <canvas
            ref={canvasRef}
            width={CANVAS_LOGICAL_SIZE.width}
            height={CANVAS_LOGICAL_SIZE.height}
            style={{
              display: loadStatus === 'ready' ? 'block' : 'none',
              imageRendering: 'pixelated',
              width: '480px',
              height: '480px',
            }}
          />
        </div>

        {/* Playback controls */}
        <div className="gallery-controls">
          <button
            className="gallery-btn"
            onClick={() => setIsPlaying(!isPlaying)}
            disabled={!selectedId}
          >
            {isPlaying ? '⏸ Pause' : '▶ Play'}
          </button>
          <button
            className="gallery-btn"
            onClick={() => stepFrame(-1)}
            disabled={!selectedId}
          >
            ◀ Step Back
          </button>
          <button
            className="gallery-btn"
            onClick={() => stepFrame(1)}
            disabled={!selectedId}
          >
            Step Fwd ▶
          </button>
          <div className="gallery-fps-control">
            <label>FPS:</label>
            <input
              type="range"
              min="1"
              max="30"
              value={fps}
              onChange={(e) => setFps(Number(e.target.value))}
            />
            <span>{fps}</span>
          </div>
        </div>
      </div>

      {/* === Right: Info Panel === */}
      <div className="gallery-right-panel">
        {selectedAsset ? (
          <>
            <div className="gallery-info-section">
              <div className="gallery-info-title">Animation</div>
              <div className="gallery-info-row">
                <span className="gallery-info-label">ID:</span>
                <span className="gallery-info-value">{selectedAsset.id}</span>
              </div>
              <div className="gallery-info-row">
                <span className="gallery-info-label">Name:</span>
                <span className="gallery-info-value">{selectedAsset.name}</span>
              </div>
              <div className="gallery-info-row">
                <span className="gallery-info-label">Category:</span>
                <span className="gallery-info-value">{selectedAsset.category}</span>
              </div>
              <div className="gallery-info-row">
                <span className="gallery-info-label">Type:</span>
                <span className="gallery-info-value">
                  {selectedAsset.loop ? 'loop' : 'once'}
                </span>
              </div>
            </div>

            <div className="gallery-info-section">
              <div className="gallery-info-title">Sprite Sheet</div>
              <div className="gallery-info-row">
                <span className="gallery-info-label">Grid:</span>
                <span className="gallery-info-value">
                  {selectedAsset.columns}×{selectedAsset.rows}
                </span>
              </div>
              <div className="gallery-info-row">
                <span className="gallery-info-label">Frames:</span>
                <span className="gallery-info-value">{selectedAsset.frameCount}</span>
              </div>
              <div className="gallery-info-row">
                <span className="gallery-info-label">Frame Size:</span>
                <span className="gallery-info-value">
                  {selectedAsset.frameWidth}×{selectedAsset.frameHeight}
                </span>
              </div>
              <div className="gallery-info-row">
                <span className="gallery-info-label">Image:</span>
                <span className="gallery-info-value gallery-info-path">
                  {selectedAsset.imagePath}
                </span>
              </div>
            </div>

            <div className="gallery-info-section">
              <div className="gallery-info-title">Playback</div>
              <div className="gallery-info-row">
                <span className="gallery-info-label">Current Frame:</span>
                <span className="gallery-info-value">
                  {currentFrame} / {selectedAsset.frameCount - 1}
                </span>
              </div>
              <div className="gallery-info-row">
                <span className="gallery-info-label">FPS:</span>
                <span className="gallery-info-value">{fps}</span>
              </div>
              <div className="gallery-info-row">
                <span className="gallery-info-label">Playing:</span>
                <span className="gallery-info-value">
                  {isPlaying ? 'yes' : 'no'}
                </span>
              </div>
            </div>

            {frameSlice && (
              <div className="gallery-info-section">
                <div className="gallery-info-title">Frame Slice (9-param drawImage)</div>
                <div className="gallery-info-row">
                  <span className="gallery-info-label">sx:</span>
                  <span className="gallery-info-value">{frameSlice.sx}</span>
                </div>
                <div className="gallery-info-row">
                  <span className="gallery-info-label">sy:</span>
                  <span className="gallery-info-value">{frameSlice.sy}</span>
                </div>
                <div className="gallery-info-row">
                  <span className="gallery-info-label">sw:</span>
                  <span className="gallery-info-value">{frameSlice.sw}</span>
                </div>
                <div className="gallery-info-row">
                  <span className="gallery-info-label">sh:</span>
                  <span className="gallery-info-value">{frameSlice.sh}</span>
                </div>
              </div>
            )}

            <div className="gallery-info-section">
              <div className="gallery-info-title">Anchor</div>
              <div className="gallery-info-row">
                <span className="gallery-info-label">anchorX:</span>
                <span className="gallery-info-value">
                  {selectedAsset.anchorX ?? 32}
                </span>
              </div>
              <div className="gallery-info-row">
                <span className="gallery-info-label">anchorY:</span>
                <span className="gallery-info-value">
                  {selectedAsset.anchorY ?? 32}
                </span>
              </div>
            </div>
          </>
        ) : (
          <div className="gallery-no-selection">
            Select an animation from the list
          </div>
        )}
      </div>
    </div>
  );
}
