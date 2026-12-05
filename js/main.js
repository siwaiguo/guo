import { Renderer } from "./renderer.js";
import { FallbackRenderer } from "./fallback.js";
import { bindUI } from "./ui.js";

const canvas = document.getElementById("glCanvas");
const errorPanel = document.getElementById("webglError");

try {
  let renderer;
  try {
    renderer = new Renderer(canvas);
  } catch (webglError) {
    console.warn("WebGL 2.0 unavailable, using compatibility preview.", webglError);
    renderer = new FallbackRenderer(canvas);
  }
  bindUI(renderer);

  let lastFpsTime = performance.now(), frameCount = 0;
  function frame(time) {
    renderer.render(time);
    frameCount++;
    if (time - lastFpsTime > 600) {
      const fps = Math.round(frameCount * 1000 / (time - lastFpsTime));
      document.getElementById("fpsBadge").textContent = `${fps} FPS`;
      frameCount = 0; lastFpsTime = time;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // 演示或截图时可以在控制台直接使用：ap3.setPreset('ambient')。
  window.ap3 = {
    renderer,
    setPreset(name) {
      const button = document.querySelector(`[data-preset="${name}"]`);
      if (button) button.click();
    }
  };
} catch (error) {
  console.error(error);
  errorPanel.hidden = false;
  errorPanel.innerHTML = `<strong>场景初始化失败</strong><br><br>${error.message}`;
}
