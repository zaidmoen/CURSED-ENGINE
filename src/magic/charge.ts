export const MIN_CHARGE = 0.22;
export const COOLDOWN = 1.15;

export type SpellState = 'IDLE' | 'CHARGING' | 'ARMED' | 'CASTING' | 'COOLDOWN';
export type ChargeInput =
  | { type: 'hold' | 'release' | 'cancel' }
  | { type: 'gesture'; charge: number; fire: boolean };

export class SpellCharge {
  state: SpellState = 'IDLE';
  charge = 0;
  remaining = 0;

  update(dt: number, input: ChargeInput): number | null {
    if (this.state === 'CASTING' || this.state === 'COOLDOWN') {
      this.remaining = Math.max(0, this.remaining - dt);
      this.state = this.remaining > 0 ? 'COOLDOWN' : 'IDLE';
      return null;
    }

    if (input.type === 'gesture') {
      this.charge = Math.min(1, Math.max(0, input.charge));
      if (input.fire && this.charge >= MIN_CHARGE) return this.cast();
    } else if (input.type === 'hold') {
      this.charge = Math.min(1, this.charge + dt / 1.15);
    } else if (input.type === 'release' && this.charge >= MIN_CHARGE) {
      return this.cast();
    } else {
      this.charge = 0;
    }
    this.state = this.charge >= MIN_CHARGE ? 'ARMED' : this.charge > 0 ? 'CHARGING' : 'IDLE';
    return null;
  }

  private cast() {
    const power = this.charge;
    this.charge = 0;
    this.remaining = COOLDOWN;
    this.state = 'CASTING';
    return power;
  }

  reset() {
    this.state = 'IDLE';
    this.charge = 0;
    this.remaining = 0;
  }
}
