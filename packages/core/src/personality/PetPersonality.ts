import { DEFAULT_PERSONALITY } from '@pocket-pet/shared';
import type { PetPersonality as IPetPersonality } from '@pocket-pet/shared';

export class PetPersonality implements IPetPersonality {
  courage: number;
  activity: number;
  curiosity: number;
  sensitivity: number;
  attachment: number;

  constructor(initial?: Partial<IPetPersonality>) {
    this.courage = initial?.courage ?? DEFAULT_PERSONALITY.courage;
    this.activity = initial?.activity ?? DEFAULT_PERSONALITY.activity;
    this.curiosity = initial?.curiosity ?? DEFAULT_PERSONALITY.curiosity;
    this.sensitivity = initial?.sensitivity ?? DEFAULT_PERSONALITY.sensitivity;
    this.attachment = initial?.attachment ?? DEFAULT_PERSONALITY.attachment;
  }

  static fromJSON(json: IPetPersonality): PetPersonality {
    return new PetPersonality(json);
  }

  toSnapshot(): IPetPersonality {
    return {
      courage: this.courage,
      activity: this.activity,
      curiosity: this.curiosity,
      sensitivity: this.sensitivity,
      attachment: this.attachment,
    };
  }
}
