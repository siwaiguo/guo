import { hexToRgb, rgbToHex } from "./math.js";

const $ = id => document.getElementById(id);

export function bindUI(renderer) {
  const canvas = renderer.canvas;
  const controls = {
    ambientOn: $("ambientOn"), diffuseOn: $("diffuseOn"), specularOn: $("specularOn"),
    ambientStrength: $("ambientStrength"), specularStrength: $("specularStrength"),
    shininess: $("shininess"), diffuseColor: $("diffuseColor"),
    pointIntensity: $("pointIntensity"), shadowArea: $("shadowArea"),
    shadowBias: $("shadowBias"), lightAngle: $("lightAngle"),
    shadowOn: $("shadowOn"), blinnOn: $("blinnOn"), animateOn: $("animateOn")
  };

  const setOutput = (id, value) => { $(id).value = value; };
  const updateMaterialPanel = () => {
    const object = renderer.selectedObject, m = object.material;
    $("selectedName").textContent = object.name;
    $("selectedFooter").textContent = object.name;
    controls.diffuseColor.value = rgbToHex(m.diffuse);
    controls.ambientStrength.value = m.ambient;
    controls.specularStrength.value = m.specularStrength;
    controls.shininess.value = m.shininess;
    setOutput("ambientValue", Number(m.ambient).toFixed(2));
    setOutput("specularValue", Number(m.specularStrength).toFixed(2));
    setOutput("shininessValue", Math.round(m.shininess));
  };

  const applyPreset = preset => {
    const values = {
      ambient:[true,false,false], diffuse:[false,true,false], specular:[false,false,true], all:[true,true,true]
    }[preset];
    [renderer.settings.ambientOn, renderer.settings.diffuseOn, renderer.settings.specularOn] = values;
    [controls.ambientOn.checked, controls.diffuseOn.checked, controls.specularOn.checked] = values;
    document.querySelectorAll("[data-preset]").forEach(b => b.classList.toggle("active", b.dataset.preset === preset));
  };

  controls.ambientOn.onchange = e => { renderer.settings.ambientOn = e.target.checked; markCustomPreset(); };
  controls.diffuseOn.onchange = e => { renderer.settings.diffuseOn = e.target.checked; markCustomPreset(); };
  controls.specularOn.onchange = e => { renderer.settings.specularOn = e.target.checked; markCustomPreset(); };
  document.querySelectorAll("[data-preset]").forEach(button => button.onclick = () => applyPreset(button.dataset.preset));
  function markCustomPreset() {
    const key = `${+controls.ambientOn.checked}${+controls.diffuseOn.checked}${+controls.specularOn.checked}`;
    const preset = {"100":"ambient","010":"diffuse","001":"specular","111":"all"}[key];
    document.querySelectorAll("[data-preset]").forEach(b => b.classList.toggle("active", b.dataset.preset === preset));
  }

  controls.diffuseColor.oninput = e => renderer.selectedObject.material.diffuse = hexToRgb(e.target.value);
  controls.ambientStrength.oninput = e => {
    renderer.selectedObject.material.ambient = Number(e.target.value); setOutput("ambientValue", Number(e.target.value).toFixed(2));
  };
  controls.specularStrength.oninput = e => {
    renderer.selectedObject.material.specularStrength = Number(e.target.value); setOutput("specularValue", Number(e.target.value).toFixed(2));
  };
  controls.shininess.oninput = e => {
    renderer.selectedObject.material.shininess = Number(e.target.value); setOutput("shininessValue", e.target.value);
  };
  controls.pointIntensity.oninput = e => {
    renderer.settings.pointIntensity = Number(e.target.value); setOutput("pointValue", Number(e.target.value).toFixed(2));
  };
  controls.shadowArea.oninput = e => {
    renderer.settings.shadowArea = Number(e.target.value); setOutput("shadowAreaValue", Number(e.target.value).toFixed(1));
  };
  controls.shadowBias.oninput = e => {
    renderer.settings.shadowBias = Number(e.target.value); setOutput("biasValue", Number(e.target.value).toFixed(4));
  };
  controls.lightAngle.oninput = e => {
    renderer.settings.lightAngle = Number(e.target.value); setOutput("lightAngleValue", `${e.target.value}°`);
  };
  controls.shadowOn.onchange = e => renderer.settings.shadowOn = e.target.checked;
  controls.blinnOn.onchange = e => renderer.settings.blinn = e.target.checked;
  controls.animateOn.onchange = e => renderer.settings.animate = e.target.checked;

  $("resetCamera").onclick = () => renderer.resetCamera();
  $("saveShot").onclick = () => {
    renderer.render(performance.now());
    const link = document.createElement("a");
    const mode = renderer.settings.ambientOn && renderer.settings.diffuseOn && renderer.settings.specularOn ? "all" :
      renderer.settings.ambientOn && !renderer.settings.diffuseOn && !renderer.settings.specularOn ? "ambient" :
      !renderer.settings.ambientOn && renderer.settings.diffuseOn && !renderer.settings.specularOn ? "diffuse" :
      !renderer.settings.ambientOn && !renderer.settings.diffuseOn && renderer.settings.specularOn ? "specular" : "custom";
    link.download = `ap3-${mode}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };
  $("togglePanel").onclick = () => {
    const body = $("panelBody"), hidden = body.hidden;
    body.hidden = !hidden; $("togglePanel").textContent = hidden ? "−" : "+";
  };

  let dragging = false, moved = false, lastX = 0, lastY = 0;
  canvas.addEventListener("pointerdown", e => {
    dragging = true; moved = false; lastX = e.clientX; lastY = e.clientY; canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", e => {
    if (!dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
    renderer.camera.yaw -= dx * 0.007;
    renderer.camera.pitch = Math.max(-0.1, Math.min(1.15, renderer.camera.pitch + dy * 0.006));
    lastX = e.clientX; lastY = e.clientY;
  });
  canvas.addEventListener("pointerup", e => {
    if (!moved) { renderer.pick(e.clientX, e.clientY); updateMaterialPanel(); }
    dragging = false;
  });
  canvas.addEventListener("wheel", e => {
    e.preventDefault(); renderer.camera.distance = Math.max(6, Math.min(23, renderer.camera.distance + e.deltaY * 0.012));
  }, { passive:false });

  window.addEventListener("keydown", e => {
    if (["1","2","3","4"].includes(e.key)) applyPreset(["ambient","diffuse","specular","all"][Number(e.key)-1]);
    if (e.key.toLowerCase() === "r") renderer.resetCamera();
    if (e.key.toLowerCase() === "b") {
      renderer.settings.blinn = !renderer.settings.blinn; controls.blinnOn.checked = renderer.settings.blinn;
    }
  });

  updateMaterialPanel();
  return { updateMaterialPanel };
}
