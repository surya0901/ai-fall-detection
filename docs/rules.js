// The same rules as fall_rules.py, line for line. tests/test_rules.py runs both on the same falls.
export const ALARM_AFTER = 5;

export function bodyAngle([x1, y1], [x2, y2]) {
  const angle = Math.abs((Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI);
  return angle > 90 ? 180 - angle : angle;
}
const middle = ([a, b]) => [Math.floor((a[0] + b[0]) / 2), Math.floor((a[1] + b[1]) / 2)];

export class FallRules {
  height = null;
  noseY = null;
  frames = 0;
  fallen = false;
  since = null;
  called = false;

  /** One frame: points in pixels, `now` in seconds. */
  update({ nose, shoulders, hips, ankles }, now) {
    const angle = bodyAngle(middle(shoulders), middle(hips));
    const feet = middle(ankles);
    const height = Math.hypot(nose[0] - feet[0], nose[1] - feet[1]);
    const shorter = this.height !== null && height < this.height * 0.85;
    this.height = height;
    const drop = this.noseY === null ? 0 : nose[1] - this.noseY;
    const fast = drop > 25;
    this.noseY = nose[1];
    const flat = Math.abs(shoulders[0][1] - shoulders[1][1]) < 40 && Math.abs(hips[0][1] - hips[1][1]) < 40;

    // One odd frame is a glitch in the pose model. Five in a row is a fall.
    this.frames = (angle < 60 && shorter) || fast ? this.frames + 1 : 0;
    let status = "Normal";
    if (this.frames > 4) {
      this.fallen = true;
      status = "FALL DETECTED";
      this.since ??= now;
    } else if (flat && angle < 30) status = "Person Lying Down";

    // Back on their feet.
    if (angle > 70) {
      this.fallen = false;
      this.since = null;
      this.called = false;
    }
    let remaining = null;
    let call = false;
    if (this.since !== null) {
      remaining = Math.max(0, ALARM_AFTER - Math.floor(now - this.since));
      if (remaining === 0 && !this.called) this.called = call = true;
    }
    return { status, fallen: this.fallen, angle, drop, remaining, call };
  }
}
