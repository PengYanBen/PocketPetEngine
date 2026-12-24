import type {
  ImageProvider,
  GenerateCharacterRequest,
  GenerateAnimationRequest,
  EditImageRequest,
  GenerateResult,
  TaskStatus,
} from './ImageProvider';

export class MockProvider implements ImageProvider {
  async generateCharacter(request: GenerateCharacterRequest): Promise<GenerateResult> {
    const taskId = `mock-char-${Date.now()}`;
    // Generate a simple SVG placeholder as data URL
    const w = request.width ?? 64;
    const h = request.height ?? 64;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <rect width="${w}" height="${h}" fill="#ffd700" rx="8"/>
      <circle cx="${w/2}" cy="${h/2}" r="${w/4}" fill="#000"/>
      <text x="${w/2}" y="${h-4}" text-anchor="middle" font-size="6" fill="#666">MOCK</text>
      <text x="2" y="8" font-size="4" fill="#999">MOCK</text>
    </svg>`;
    const dataUrl = `data:image/svg+xml;base64,${btoa(svg)}`;

    return {
      taskId,
      status: 'completed',
      imageUrl: dataUrl,
    };
  }

  async generateAnimation(request: GenerateAnimationRequest): Promise<GenerateResult> {
    const taskId = `mock-anim-${Date.now()}`;
    // Generate 4 placeholder frames
    const frames: string[] = [];
    for (let i = 0; i < 4; i++) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
        <rect width="64" height="64" fill="#ffd700" rx="8"/>
        <circle cx="32" cy="${28 + i * 2}" r="16" fill="#000"/>
        <text x="32" y="60" text-anchor="middle" font-size="6" fill="#666">FRAME ${i}</text>
      </svg>`;
      frames.push(`data:image/svg+xml;base64,${btoa(svg)}`);
    }

    return {
      taskId,
      status: 'completed',
      frames,
    };
  }

  async editImage(request: EditImageRequest): Promise<GenerateResult> {
    const taskId = `mock-edit-${Date.now()}`;
    // Return the original image as "edited"
    return {
      taskId,
      status: 'completed',
      imageUrl: request.imageUrl,
    };
  }

  async getTaskStatus(taskId: string): Promise<TaskStatus> {
    return {
      taskId,
      status: 'completed',
      progress: 1,
      result: {
        taskId,
        status: 'completed',
      },
    };
  }
}
