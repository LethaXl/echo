import type { ProgressSaveInput } from "./model";

type Snapshot = Omit<ProgressSaveInput, "clientUpdatedAt">;

// A queue belongs to one keyed player. Once complete, the resume point is zero
// regardless of how much of the credits the viewer watches.
function sameProgress(a: Snapshot | null, b: Snapshot) {
  return a?.completed === b.completed && (b.completed || a.positionSeconds === b.positionSeconds);
}

export class ProgressQueue {
  private acknowledged: Snapshot | null = null;
  private sending: ProgressSaveInput | null = null;
  private pending: ProgressSaveInput | null = null;
  private timestamp = 0;
  private send: (input: ProgressSaveInput) => Promise<boolean>;

  constructor(send: (input: ProgressSaveInput) => Promise<boolean>) {
    this.send = send;
  }

  save(snapshot: Snapshot) {
    if (sameProgress(this.sending, snapshot)) {
      this.pending = null;
      return;
    }
    if (!this.sending && !this.pending && sameProgress(this.acknowledged, snapshot)) return;

    if (!sameProgress(this.pending, snapshot)) {
      this.timestamp = Math.max(Date.now(), this.timestamp + 1);
      this.pending = { ...snapshot, clientUpdatedAt: new Date(this.timestamp).toISOString() };
    }
    this.retry();
  }

  retry() {
    if (!this.sending && this.pending) void this.drain();
  }

  private async drain() {
    while (this.pending) {
      const input: ProgressSaveInput = this.pending;
      this.pending = null;
      this.sending = input;
      let accepted = false;
      try {
        accepted = await this.send(input);
      } catch {
        // An interrupted response may have committed. Preserve its timestamp.
      }
      this.sending = null;
      if (accepted) {
        this.acknowledged = input;
      } else if (!this.pending) {
        this.pending = input;
        return; // Wait for a checkpoint, explicit flush or network recovery.
      }
    }
  }
}
