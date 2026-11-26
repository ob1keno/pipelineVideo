// Обложка 020 — из drawCover.
import * as scene from './scene.mjs';
export const meta = { W: 1080, H: 1920, FPS: 30, DURATION: 1 };
export function draw(ctx) { scene.drawCover(ctx); }
