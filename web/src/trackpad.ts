// A two-finger scroll on a trackpad (an iPad's Magic Keyboard, touch audit T29) or a mouse wheel: both arrive as `wheel` events. render/camera.ts pans for the
// first and zooms for the second on a touch device.

/** A trackpad scroll rather than a mouse wheel's notch: pixel steps that are sideways, fractional or small. */
export const trackpadScroll = (dx: number, dy: number, mode: number) => mode === 0 && (dx !== 0 || !Number.isInteger(dy) || Math.abs(dy) < 30);
