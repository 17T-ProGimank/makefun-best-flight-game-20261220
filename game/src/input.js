// Keyboard and mouse flight controls. Held keys become smooth pitch/roll
// axes; single presses become commands the main loop consumes once.
export class FlightInput {
  constructor(canvas) {
    this.keys = new Set();
    this.commands = [];
    this.mouseSteer = false;
    this.mouseX = 0.5; this.mouseY = 0.5;
    this.canvas = canvas;
    window.addEventListener("keydown", (event) => {
      const key = event.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
      if (!event.repeat) this.commands.push(key);
      this.keys.add(key);
    });
    window.addEventListener("keyup", (event) => this.keys.delete(event.key.toLowerCase()));
    canvas.addEventListener("pointermove", (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = (event.clientX - rect.left) / rect.width;
      this.mouseY = (event.clientY - rect.top) / rect.height;
    });
    canvas.addEventListener("pointerdown", () => { this.mouseSteer = true; this.commands.push("pointer"); });
    window.addEventListener("pointerup", () => { this.mouseSteer = false; });
    canvas.addEventListener("wheel", (event) => {
      event.preventDefault();
      this.commands.push(event.deltaY < 0 ? "throttle-up" : "throttle-down");
    }, { passive: false });
  }
  held(...names) { return names.some((n) => this.keys.has(n)); }
  takeCommands() { const out = this.commands; this.commands = []; return out; }
  axes() {
    let pitch = 0, roll = 0, throttleDelta = 0;
    if (this.held("arrowup", "w")) pitch -= 1;        // push: nose down
    if (this.held("arrowdown", "s")) pitch += 1;      // pull: nose up
    if (this.held("arrowleft", "a")) roll -= 1;
    if (this.held("arrowright", "d")) roll += 1;
    if (this.held("shift", "e", "=")) throttleDelta += 0.55;
    if (this.held("control", "q", "-")) throttleDelta -= 0.55;
    if (this.mouseSteer) {
      roll += (this.mouseX - 0.5) * 2.4;
      pitch += (this.mouseY - 0.5) * 2.2;
    }
    const clampAxis = (v) => Math.max(-1, Math.min(1, v));
    return { pitch: clampAxis(pitch), roll: clampAxis(roll), throttleDelta,
      brake: this.held("b") };
  }
}
export const CONTROL_LINES = [
  ["↑ / W · ↓ / S", "Push / pull the nose"],
  ["← → / A D", "Bank left and right (bank turns you)"],
  ["Shift / E · Ctrl / Q", "Throttle up / down (or mouse wheel)"],
  ["Hold mouse + move", "Mouse steering"],
  ["SPACE", "Drop cargo / water"],
  ["C", "Chase ⇄ cockpit view"],
  ["B", "Wheel brakes on the ground"],
  ["P / Esc", "Pause"], ["H", "Help"], ["M", "Mute"],
  ["R", "Respawn after a crash"],
];
