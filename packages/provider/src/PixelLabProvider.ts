import type {
  ImageProvider,
  GenerateCharacterRequest,
  GenerateAnimationRequest,
  EditImageRequest,
  GenerateResult,
  TaskStatus,
} from './ImageProvider';

const API_BASE = 'https://api.pixellab.ai/v2';
const MAX_POLL_TIME_MS = 10 * 60 * 1000; // 10 minutes
const POLL_INTERVAL_MS = 5000;

interface PixelLabConfig {
  apiKey: string;
  apiBase?: string;
}

export class PixelLabProvider implements ImageProvider {
  private apiKey: string;
  private apiBase: string;

  constructor(config: PixelLabConfig) {
    this.apiKey = config.apiKey;
    this.apiBase = config.apiBase ?? API_BASE;
  }

  async generateCharacter(request: GenerateCharacterRequest): Promise<GenerateResult> {
    const w = request.width ?? 64;
    const h = request.height ?? 64;

    const requestBody = {
      description: request.description,
      image_size: { width: w, height: h },
      no_background: true,
    };

    const response = await this.postRequest('/create-image-pixen', requestBody);
    const data = await response.json();

    return {
      taskId: `pixellab-${Date.now()}`,
      status: 'completed',
      imageUrl: data.image?.base64,
    };
  }

  async generateAnimation(request: GenerateAnimationRequest): Promise<GenerateResult> {
    // This requires a reference frame image — caller must provide it via description
    // or characterId mapping. For now, we use animate-with-text-v3 which needs a first_frame.
    // The caller should provide the reference frame as a base64 data URL in the description field.
    if (!request.description) {
      return {
        taskId: `pixellab-anim-${Date.now()}`,
        status: 'failed',
        error: 'Animation generation requires a reference frame (provide as base64 data URL in description)',
      };
    }

    // Parse the description as a JSON object containing first_frame and action
    let firstFrame: string;
    let action: string;
    let frameCount: number = 4;

    try {
      const params = JSON.parse(request.description);
      firstFrame = params.first_frame;
      action = params.action;
      frameCount = params.frame_count ?? 4;
    } catch {
      return {
        taskId: `pixellab-anim-${Date.now()}`,
        status: 'failed',
        error: 'Description must be JSON with first_frame (base64), action (string), optional frame_count',
      };
    }

    if (!firstFrame) {
      return {
        taskId: `pixellab-anim-${Date.now()}`,
        status: 'failed',
        error: 'Description must include first_frame (base64 data URL)',
      };
    }

    const requestBody = {
      first_frame: { base64: firstFrame },
      action: action,
      frame_count: frameCount,
      no_background: true,
    };

    const response = await this.postRequest('/animate-with-text-v3', requestBody);
    const data = await response.json();
    const jobId = data.background_job_id;

    // Poll for completion
    const result = await this.pollJob(jobId);

    if (result.status !== 'completed') {
      return {
        taskId: jobId,
        status: 'failed',
        error: `Generation did not complete: ${result.status}`,
      };
    }

    const images = result.last_response?.images || [];
    const frames: string[] = [];
    for (const img of images) {
      const base64 = img.base64 || img.image?.base64;
      if (base64) frames.push(base64);
    }

    return {
      taskId: jobId,
      status: 'completed',
      frames,
    };
  }

  async editImage(request: EditImageRequest): Promise<GenerateResult> {
    // Use image-to-text for analysis, or edit-image-pixen for editing
    return {
      taskId: `pixellab-edit-${Date.now()}`,
      status: 'failed',
      error: 'Image editing not yet implemented for PixelLabProvider',
    };
  }

  async getTaskStatus(taskId: string): Promise<TaskStatus> {
    const result = await this.pollJob(taskId, 1);
    return {
      taskId,
      status: result.status === 'completed' ? 'completed' : 'processing',
      progress: result.status === 'completed' ? 1 : 0,
      result: result.status === 'completed' ? {
        taskId,
        status: 'completed',
        frames: (result.last_response?.images || []).map((img: { base64?: string; image?: { base64?: string } }) => img.base64 || img.image?.base64).filter(Boolean),
      } : undefined,
    };
  }

  private async postRequest(endpoint: string, body: unknown): Promise<Response> {
    const response = await fetch(`${this.apiBase}${endpoint}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (response.status === 401) {
      throw new Error('PixelLab API: Authentication failed (invalid API key)');
    }
    if (response.status === 402) {
      throw new Error('PixelLab API: Insufficient credits');
    }
    if (response.status === 429) {
      throw new Error('PixelLab API: Rate limit exceeded');
    }
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`PixelLab API: HTTP ${response.status} - ${errorText}`);
    }

    return response;
  }

  private async pollJob(jobId: string, maxPolls?: number): Promise<{ status: string; last_response?: { images?: { base64?: string; image?: { base64?: string } }[] } }> {
    const maxIterations = maxPolls ?? Math.floor(MAX_POLL_TIME_MS / POLL_INTERVAL_MS);
    let lastResult: { status: string; last_response?: { images?: { base64?: string; image?: { base64?: string } }[] } } = { status: 'processing' };

    for (let i = 0; i < maxIterations; i++) {
      await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL_MS));

      const response = await fetch(`${this.apiBase}/background-jobs/${jobId}`, {
        headers: { 'Authorization': `Bearer ${this.apiKey}` },
      });

      if (!response.ok) {
        if (response.status === 429) {
          // Rate limited — wait longer and retry
          await new Promise(resolve => setTimeout(resolve, 10000));
          continue;
        }
        continue;
      }

      lastResult = await response.json();

      if (lastResult.status === 'completed' || lastResult.status === 'failed') {
        return lastResult;
      }
    }

    return lastResult;
  }
}
