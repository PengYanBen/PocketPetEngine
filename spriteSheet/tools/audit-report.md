# Sprite Sheet Asset Audit Report

**Generated**: 2026-12-25T18:14:15.587Z

## Summary

| Metric | Value |
|--------|-------|
| Total PNG files | 100 |
| Valid dimensions (512×256) | 100 |
| Invalid dimensions | 0 |
| Frame issues | 2 |
| Manifest actions | 100 |
| Manifest mismatches | 0 |
| Status anomalies | 0 |
| Path mismatches | 0 |

## Dimension Validation

✅ All 100 files are 512×256 RGBA PNG.

## Frame Integrity

⚠️ 2 actions have frame issues:

### A07_tail_sway
- Potential duplicate frames (same file size): [{"size":4423,"frames":["frame-2.png","frame-6.png"]}]

### A40_yawn
- Potential duplicate frames (same file size): [{"size":3413,"frames":["frame-2.png","frame-3.png"]}]

## Manifest Consistency

- Manifest actions: 100
- Files on disk: 100

✅ No missing files — all manifest entries have corresponding PNG files.

✅ No orphan files — all PNG files are in the manifest.

✅ All manifest entries have status="generated".

✅ All manifest sheet paths match expected format.

## Code Audit — Existing Implementation Analysis

### packages/core/src/animation/AnimationController.ts

**Current**: loadAnimations() loads each frame as independent HTMLImageElement via new Image() + img.src

**Target**: SpriteSheetLoader loads single Sprite Sheet PNG, calculates frame coordinates for 9-param drawImage slicing

**Change type**: major refactor

**Key points**:
- frames: HTMLImageElement[] → delegate to AnimationPlayer with SpriteSheetLoader
- getCurrentFrameImage(): HTMLImageElement → getFrameSlice(): {image, sx, sy, sw, sh}
- loadAnimations(AnimationDefinition[]) → accept AnimationAsset[] via ManifestParser
- Simple numeric priority → ActionPriority enum (6 levels)
- Keep play/pause/resume/stop/update/setFPS/setLoop interface signatures

### packages/renderer/src/CanvasRenderer.ts

**Current**: drawPet() uses ctx.drawImage(frameImg, dx, dy, sz, sz) — 4-param form with independent frame Image

**Target**: ctx.drawImage(sheet, sx, sy, sw, sh, dx, dy, dw, dh) — 9-param form with Sprite Sheet slicing

**Change type**: moderate change

**Key points**:
- getCurrentFrameImage() → getFrameSlice() for {image, sx, sy, sw, sh}
- Anchor offset: 64px baseline → 128px frame size ratio
- Rotation: ctx.save/translate/rotate + 9-param drawImage
- Keep setAnimationController/render/drawPet external interface

### packages/core/src/runtime/PetRuntime.ts

**Current**: syncAnimationToBehavior() uses Record<PetBehavior, string> 1:1 mapping + forcePlay()

**Target**: ActionStateMachine.requestAction(ActionState) with priority-based transitions and followUp chains

**Change type**: moderate change

**Key points**:
- 1:1 PetBehavior→animId mapping → 1:N ActionState→AnimationAsset[] via ActionStateMapper
- forcePlay() → ActionStateMachine.requestAction() with priority checks
- loadPetAnimations() → delegate to ManifestParser for actions.json
- Add physics state change event emission for PhysicsAnimationSync
- Keep loadPetAnimations/update method signatures

### packages/core/src/physics/PhysicsWorld.ts

**Current**: Provides isGrounded(), getContactSurface(), getObject() — no event emission on state change

**Target**: PetRuntime detects physics state changes and emits PhysicsSyncEvent via EventBus

**Change type**: no change to PhysicsWorld itself

**Key points**:
- PhysicsWorld stays unchanged — animation system reads but never writes physics
- PetRuntime adds detection: prevIsGrounded vs currIsGrounded → emit event
- PhysicsAnimationSync subscribes to events and drives ActionState switching

## Category Breakdown

| Category | Files | Total | Coverage |
|----------|-------|-------|----------|
| idle | 11 | 11 | 100% |
| movement | 9 | 9 | 100% |
| jump | 10 | 10 | 100% |
| emotion | 10 | 10 | 100% |
| eating | 8 | 8 | 100% |
| rest | 2 | 2 | 100% |
| interaction | 10 | 10 | 100% |
| play | 10 | 10 | 100% |
| grooming | 4 | 4 | 100% |
| sleep | 6 | 6 | 100% |
| reaction | 10 | 10 | 100% |
| electric | 8 | 8 | 100% |
| special | 2 | 2 | 100% |
