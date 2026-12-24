import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PixelLabProvider } from '../src/PixelLabProvider';

describe('PixelLabProvider', () => {
  let provider: PixelLabProvider;
  let mockFetch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    mockFetch = vi.fn();
    vi.stubGlobal('fetch', mockFetch);
    provider = new PixelLabProvider({ apiKey: 'test-api-key' });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  // Helper: advance fake timers past the poll interval and await pending microtasks
  async function advancePoll() {
    await vi.advanceTimersByTimeAsync(5000);
  }

  describe('constructor', () => {
    it('uses default API base when not provided', () => {
      const p = new PixelLabProvider({ apiKey: 'key' });
      expect((p as any).apiBase).toBe('https://api.pixellab.ai/v2');
    });

    it('uses custom API base when provided', () => {
      const p = new PixelLabProvider({ apiKey: 'key', apiBase: 'https://custom.api/v1' });
      expect((p as any).apiBase).toBe('https://custom.api/v1');
    });
  });

  describe('generateCharacter', () => {
    it('sends request with correct parameters', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ image: { base64: 'iVBORw0KGgo=' } }),
        text: async () => '',
      });

      const result = await provider.generateCharacter({
        description: 'a cute yellow mouse',
        width: 64,
        height: 64,
      });

      expect(result.status).toBe('completed');
      expect(result.imageUrl).toBe('iVBORw0KGgo=');
      expect(mockFetch).toHaveBeenCalledTimes(1);
      const [url, options] = mockFetch.mock.calls[0];
      expect(url).toBe('https://api.pixellab.ai/v2/create-image-pixen');
      expect(options.method).toBe('POST');
      expect(options.headers['Authorization']).toBe('Bearer test-api-key');
      const body = JSON.parse(options.body);
      expect(body.description).toBe('a cute yellow mouse');
      expect(body.image_size).toEqual({ width: 64, height: 64 });
      expect(body.no_background).toBe(true);
    });

    it('uses default 64x64 when dimensions not provided', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ image: { base64: 'abc' } }),
        text: async () => '',
      });

      await provider.generateCharacter({ description: 'test' });

      const [, options] = mockFetch.mock.calls[0];
      const body = JSON.parse(options.body);
      expect(body.image_size).toEqual({ width: 64, height: 64 });
    });

    it('throws on 401 authentication failure', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        text: async () => 'Unauthorized',
      });

      await expect(provider.generateCharacter({ description: 'test' }))
        .rejects.toThrow('Authentication failed');
    });

    it('throws on 402 insufficient credits', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 402,
        text: async () => 'Payment Required',
      });

      await expect(provider.generateCharacter({ description: 'test' }))
        .rejects.toThrow('Insufficient credits');
    });

    it('throws on 429 rate limit', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 429,
        text: async () => 'Too Many Requests',
      });

      await expect(provider.generateCharacter({ description: 'test' }))
        .rejects.toThrow('Rate limit exceeded');
    });

    it('throws on other HTTP errors with status code', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: async () => 'Internal Server Error',
      });

      await expect(provider.generateCharacter({ description: 'test' }))
        .rejects.toThrow('HTTP 500');
    });
  });

  describe('generateAnimation', () => {
    it('fails when description is empty', async () => {
      const result = await provider.generateAnimation({
        characterId: 'pikachu',
        animationType: 'idle',
      });

      expect(result.status).toBe('failed');
      expect(result.error).toContain('reference frame');
    });

    it('fails when description is not valid JSON', async () => {
      const result = await provider.generateAnimation({
        characterId: 'pikachu',
        animationType: 'idle',
        description: 'not-json',
      });

      expect(result.status).toBe('failed');
      expect(result.error).toContain('JSON');
    });

    it('fails when JSON description lacks first_frame', async () => {
      const result = await provider.generateAnimation({
        characterId: 'pikachu',
        animationType: 'idle',
        description: JSON.stringify({ action: 'walking' }),
      });

      expect(result.status).toBe('failed');
      expect(result.error).toContain('first_frame');
    });

    it('sends correct request and polls for completion', async () => {
      // POST /animate-with-text-v3
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ background_job_id: 'job-123' }),
        text: async () => '',
      });

      // Poll: GET /background-jobs/job-123 — completed
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          status: 'completed',
          last_response: {
            images: [
              { base64: 'frame0-base64' },
              { base64: 'frame1-base64' },
            ],
          },
        }),
        text: async () => '',
      });

      const promise = provider.generateAnimation({
        characterId: 'pikachu',
        animationType: 'idle',
        description: JSON.stringify({
          first_frame: 'base64-data',
          action: 'idle breathing',
          frame_count: 4,
        }),
      });

      // Advance past the poll interval
      await advancePoll();

      const result = await promise;

      expect(result.status).toBe('completed');
      expect(result.taskId).toBe('job-123');
      expect(result.frames).toEqual(['frame0-base64', 'frame1-base64']);

      // Verify POST request
      const [postUrl, postOptions] = mockFetch.mock.calls[0];
      expect(postUrl).toBe('https://api.pixellab.ai/v2/animate-with-text-v3');
      expect(postOptions.method).toBe('POST');
      const postBody = JSON.parse(postOptions.body);
      expect(postBody.first_frame).toEqual({ base64: 'base64-data' });
      expect(postBody.action).toBe('idle breathing');
      expect(postBody.frame_count).toBe(4);
      expect(postBody.no_background).toBe(true);

      // Verify polling request
      const [pollUrl] = mockFetch.mock.calls[1];
      expect(pollUrl).toBe('https://api.pixellab.ai/v2/background-jobs/job-123');
    });

    it('uses default frame_count of 4 when not specified', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ background_job_id: 'job-456' }),
        text: async () => '',
      });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          status: 'completed',
          last_response: { images: [{ base64: 'f0' }] },
        }),
        text: async () => '',
      });

      const promise = provider.generateAnimation({
        characterId: 'pikachu',
        animationType: 'idle',
        description: JSON.stringify({
          first_frame: 'base64-data',
          action: 'idle',
        }),
      });

      await advancePoll();
      await promise;

      const [, options] = mockFetch.mock.calls[0];
      const body = JSON.parse(options.body);
      expect(body.frame_count).toBe(4);
    });

    it('returns failed when job does not complete', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ background_job_id: 'job-fail' }),
        text: async () => '',
      });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ status: 'failed' }),
        text: async () => '',
      });

      const promise = provider.generateAnimation({
        characterId: 'pikachu',
        animationType: 'idle',
        description: JSON.stringify({
          first_frame: 'base64-data',
          action: 'idle',
        }),
      });

      await advancePoll();
      const result = await promise;

      expect(result.status).toBe('failed');
      expect(result.error).toContain('did not complete');
    });

    it('handles images with nested image.base64 format', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ background_job_id: 'job-nested' }),
        text: async () => '',
      });
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          status: 'completed',
          last_response: {
            images: [
              { image: { base64: 'nested-base64-0' } },
              { base64: 'flat-base64-1' },
            ],
          },
        }),
        text: async () => '',
      });

      const promise = provider.generateAnimation({
        characterId: 'pikachu',
        animationType: 'idle',
        description: JSON.stringify({
          first_frame: 'base64-data',
          action: 'idle',
        }),
      });

      await advancePoll();
      const result = await promise;

      expect(result.frames).toEqual(['nested-base64-0', 'flat-base64-1']);
    });
  });

  describe('editImage', () => {
    it('returns failed status (not yet implemented)', async () => {
      const result = await provider.editImage({
        imageUrl: 'data:image/png;base64,abc',
        instruction: 'make it red',
      });

      expect(result.status).toBe('failed');
      expect(result.error).toContain('not yet implemented');
    });
  });

  describe('getTaskStatus', () => {
    it('returns completed when job is done', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          status: 'completed',
          last_response: {
            images: [{ base64: 'frame-data' }],
          },
        }),
        text: async () => '',
      });

      const promise = provider.getTaskStatus('job-123');
      await advancePoll();
      const status = await promise;

      expect(status.taskId).toBe('job-123');
      expect(status.status).toBe('completed');
      expect(status.progress).toBe(1);
      expect(status.result?.frames).toEqual(['frame-data']);
    });

    it('returns processing when job is not done', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ status: 'processing' }),
        text: async () => '',
      });

      const promise = provider.getTaskStatus('job-123');
      await advancePoll();
      const status = await promise;

      expect(status.status).toBe('processing');
      expect(status.progress).toBe(0);
    });
  });

  describe('API key handling', () => {
    it('sends API key as Bearer token in Authorization header', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ image: { base64: 'abc' } }),
        text: async () => '',
      });

      await provider.generateCharacter({ description: 'test' });

      const [, options] = mockFetch.mock.calls[0];
      expect(options.headers['Authorization']).toBe('Bearer test-api-key');
      expect(options.headers['Content-Type']).toBe('application/json');
    });

    it('does not include API key in request body', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ image: { base64: 'abc' } }),
        text: async () => '',
      });

      await provider.generateCharacter({ description: 'test' });

      const [, options] = mockFetch.mock.calls[0];
      const body = JSON.parse(options.body);
      expect(body).not.toHaveProperty('apiKey');
      expect(body).not.toHaveProperty('api_key');
      expect(JSON.stringify(body)).not.toContain('test-api-key');
    });
  });
});
