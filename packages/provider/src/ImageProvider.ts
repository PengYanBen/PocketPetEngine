export interface GenerateCharacterRequest {
  description: string;
  width?: number;
  height?: number;
  styleImage?: string;
}

export interface GenerateAnimationRequest {
  characterId: string;
  animationType: string;
  description?: string;
}

export interface EditImageRequest {
  imageUrl: string;
  instruction: string;
}

export interface GenerateResult {
  taskId: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  imageUrl?: string;
  frames?: string[];
  error?: string;
}

export interface TaskStatus {
  taskId: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number; // [0, 1]
  result?: GenerateResult;
}

export interface ImageProvider {
  generateCharacter(request: GenerateCharacterRequest): Promise<GenerateResult>;
  generateAnimation(request: GenerateAnimationRequest): Promise<GenerateResult>;
  editImage(request: EditImageRequest): Promise<GenerateResult>;
  getTaskStatus(taskId: string): Promise<TaskStatus>;
}
