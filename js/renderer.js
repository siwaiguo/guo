import { Mat4, compose, normalize } from "./math.js";
import { createCube, createPlane, createSphere, createMesh } from "./geometry.js";
import { sceneVertex, sceneFragment, depthVertex, depthFragment, pickVertex, pickFragment } from "./shaders.js";

const DEFAULT_MATERIAL = {
  diffuse: [0.65, 0.65, 0.65], specular: [1, 1, 1],
  ambient: 0.2, specularStrength: 0.35, shininess: 32
};

function material(options = {}) { return { ...DEFAULT_MATERIAL, ...options }; }

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext("webgl2", { antialias: true, preserveDrawingBuffer: true });
    if (!this.gl) throw new Error("浏览器没有提供 WebGL 2.0，上机演示时建议使用最新版 Chrome 或 Edge。");

    const gl = this.gl;
    this.programs = {
      scene: createProgram(gl, sceneVertex, sceneFragment),
      depth: createProgram(gl, depthVertex, depthFragment),
      pick: createProgram(gl, pickVertex, pickFragment)
    };
    this.locations = {
      scene: getLocations(gl, this.programs.scene, [
        "uModel","uView","uProjection","uLightVP","uViewPos","uDiffuseColor","uSpecularColor",
        "uAmbientStrength","uSpecularStrength","uShininess","uAmbientOn","uDiffuseOn","uSpecularOn",
        "uUseTexture","uUseCube","uSelected","uShadowOn","uBlinn","uTexture","uCubeMap","uShadowMap",
        "uShadowTexel","uShadowBias","uDirLightDir","uDirLightColor","uPointPos","uPointColor","uPointIntensity"
      ]),
      depth: getLocations(gl, this.programs.depth, ["uModel","uLightVP"]),
      pick: getLocations(gl, this.programs.pick, ["uModel","uView","uProjection","uIdColor"])
    };

    this.meshes = {
      cube: createMesh(gl, createCube()),
      plane: createMesh(gl, createPlane(1, 6)),
      sphere: createMesh(gl, createSphere())
    };
    this.texture2D = createCheckerTexture(gl);
    this.cubeMap = createCubeMap(gl);
    this.shadowSize = 1536;
    this.createShadowTarget();
    this.createPickTarget();

    this.objects = createScene(this.meshes);
    this.selectedId = 5;
    this.settings = {
      ambientOn: true, diffuseOn: true, specularOn: true,
      shadowOn: true, blinn: false, animate: true,
      pointIntensity: 1.25, shadowArea: 9, shadowBias: 0.0025, lightAngle: 42
    };
    this.camera = { yaw: -0.55, pitch: 0.28, distance: 13.5, target: [0, 1.5, -0.4] };
    this.light = { dirColor: [1.0, 0.9, 0.72], pointColor: [1.0, 0.47, 0.28], pointPos: [2.7, 3.65, 1.2] };

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.clearColor(0.028, 0.038, 0.06, 1);
  }

  createShadowTarget() {
    const gl = this.gl;
    this.shadowFbo = gl.createFramebuffer();
    this.shadowDepth = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowDepth);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, this.shadowSize, this.shadowSize, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowDepth, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("阴影帧缓冲创建失败。");
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  createPickTarget() {
    const gl = this.gl;
    this.pickFbo = gl.createFramebuffer();
    this.pickColor = gl.createTexture();
    this.pickDepth = gl.createRenderbuffer();
    this.pickWidth = 0;
    this.pickHeight = 0;
  }

  resize() {
    const gl = this.gl;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const height = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width === width && this.canvas.height === height) return;
    this.canvas.width = width; this.canvas.height = height;
    this.pickWidth = width; this.pickHeight = height;
    gl.bindTexture(gl.TEXTURE_2D, this.pickColor);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.pickDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pickFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.pickColor, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.pickDepth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  getCameraMatrices() {
    const { yaw, pitch, distance, target } = this.camera;
    const eye = [
      target[0] + distance * Math.cos(pitch) * Math.sin(yaw),
      target[1] + distance * Math.sin(pitch),
      target[2] + distance * Math.cos(pitch) * Math.cos(yaw)
    ];
    return {
      eye,
      view: Mat4.lookAt(eye, target, [0, 1, 0]),
      projection: Mat4.perspective(Math.PI / 4, this.canvas.width / this.canvas.height, 0.1, 60)
    };
  }

  getLightMatrices() {
    const angle = this.settings.lightAngle * Math.PI / 180;
    const lightPos = [7.5 * Math.cos(angle), 9.5, 7.5 * Math.sin(angle)];
    const dir = normalize([-lightPos[0], -lightPos[1] + 1.2, -lightPos[2]]);
    const view = Mat4.lookAt(lightPos, [0, 1.2, 0], [0, 1, 0]);
    const a = this.settings.shadowArea;
    const projection = Mat4.ortho(-a, a, -a, a, 0.5, 32);
    return { vp: Mat4.multiply(projection, view), dir };
  }

  updateAnimation(time) {
    const mirror = this.objects.find(o => o.key === "mirror");
    const blueBox = this.objects.find(o => o.key === "blueBox");
    if (this.settings.animate) {
      mirror.position[1] = 1.25 + Math.sin(time * 0.0012) * 0.07;
      blueBox.rotation[1] = -0.35 + Math.sin(time * 0.00055) * 0.16;
    }
  }

  render(time = 0) {
    this.resize();
    this.updateAnimation(time);
    const gl = this.gl;
    const camera = this.getCameraMatrices();
    const sunlight = this.getLightMatrices();

    // 第一遍：从方向光视角只写入深度纹理。
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.viewport(0, 0, this.shadowSize, this.shadowSize);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.programs.depth);
    gl.uniformMatrix4fv(this.locations.depth.uLightVP, false, sunlight.vp);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.1, 3.0);
    for (const object of this.objects) this.drawDepthObject(object);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // 第二遍：正常相机渲染，片元着色器读取深度纹理判断遮挡。
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.programs.scene);
    const u = this.locations.scene;
    gl.uniformMatrix4fv(u.uView, false, camera.view);
    gl.uniformMatrix4fv(u.uProjection, false, camera.projection);
    gl.uniformMatrix4fv(u.uLightVP, false, sunlight.vp);
    gl.uniform3fv(u.uViewPos, camera.eye);
    gl.uniform3fv(u.uDirLightDir, sunlight.dir);
    gl.uniform3fv(u.uDirLightColor, this.light.dirColor);
    gl.uniform3fv(u.uPointPos, this.light.pointPos);
    gl.uniform3fv(u.uPointColor, this.light.pointColor);
    gl.uniform1f(u.uPointIntensity, this.settings.pointIntensity);
    gl.uniform1i(u.uAmbientOn, this.settings.ambientOn);
    gl.uniform1i(u.uDiffuseOn, this.settings.diffuseOn);
    gl.uniform1i(u.uSpecularOn, this.settings.specularOn);
    gl.uniform1i(u.uShadowOn, this.settings.shadowOn);
    gl.uniform1i(u.uBlinn, this.settings.blinn);
    gl.uniform1f(u.uShadowBias, this.settings.shadowBias);
    gl.uniform2f(u.uShadowTexel, 1 / this.shadowSize, 1 / this.shadowSize);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texture2D); gl.uniform1i(u.uTexture, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.cubeMap); gl.uniform1i(u.uCubeMap, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.shadowDepth); gl.uniform1i(u.uShadowMap, 2);
    for (const object of this.objects) this.drawSceneObject(object);
  }

  drawDepthObject(object) {
    const gl = this.gl;
    gl.uniformMatrix4fv(this.locations.depth.uModel, false, compose(object.position, object.rotation, object.scale));
    gl.bindVertexArray(object.mesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, object.mesh.count);
  }

  drawSceneObject(object) {
    const gl = this.gl, u = this.locations.scene, m = object.material;
    gl.uniformMatrix4fv(u.uModel, false, compose(object.position, object.rotation, object.scale));
    gl.uniform3fv(u.uDiffuseColor, m.diffuse);
    gl.uniform3fv(u.uSpecularColor, m.specular);
    gl.uniform1f(u.uAmbientStrength, m.ambient);
    gl.uniform1f(u.uSpecularStrength, m.specularStrength);
    gl.uniform1f(u.uShininess, m.shininess);
    gl.uniform1i(u.uUseTexture, object.texture === true);
    gl.uniform1i(u.uUseCube, object.cubeMap === true);
    gl.uniform1i(u.uSelected, object.id === this.selectedId);
    gl.bindVertexArray(object.mesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, object.mesh.count);
  }

  pick(clientX, clientY) {
    this.resize();
    const gl = this.gl;
    const rect = this.canvas.getBoundingClientRect();
    const px = Math.floor((clientX - rect.left) / rect.width * this.canvas.width);
    const py = Math.floor((rect.bottom - clientY) / rect.height * this.canvas.height);
    const camera = this.getCameraMatrices();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pickFbo);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.programs.pick);
    const u = this.locations.pick;
    gl.uniformMatrix4fv(u.uView, false, camera.view);
    gl.uniformMatrix4fv(u.uProjection, false, camera.projection);
    for (const object of this.objects) {
      gl.uniformMatrix4fv(u.uModel, false, compose(object.position, object.rotation, object.scale));
      gl.uniform3f(u.uIdColor, object.id / 255, 0, 0);
      gl.bindVertexArray(object.mesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, object.mesh.count);
    }
    const pixel = new Uint8Array(4);
    gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clearColor(0.028, 0.038, 0.06, 1);
    if (pixel[0] > 0 && this.objects.some(o => o.id === pixel[0])) this.selectedId = pixel[0];
    return this.selectedObject;
  }

  get selectedObject() { return this.objects.find(o => o.id === this.selectedId); }

  resetCamera() { Object.assign(this.camera, { yaw: -0.55, pitch: 0.28, distance: 13.5 }); }
}

function createScene(meshes) {
  let id = 1;
  const object = (key, name, mesh, position, scale, options = {}) => ({
    id: id++, key, name, mesh, position, scale, rotation: options.rotation || [0,0,0],
    material: material(options.material), texture: options.texture || false, cubeMap: options.cubeMap || false
  });
  const wood = { diffuse: [0.66, 0.36, 0.16], ambient: 0.2, specularStrength: 0.28, shininess: 24 };
  const wall = { diffuse: [0.39, 0.43, 0.52], ambient: 0.23, specularStrength: 0.08, shininess: 10 };
  return [
    object("floor", "纹理地面", meshes.plane, [0,0,0], [6.2,1,5.2], { texture:true, material:{ diffuse:[0.72,0.72,0.70], ambient:0.19, specularStrength:0.12, shininess:18 }}),
    object("backWall", "后墙", meshes.cube, [0,3.1,-5.15], [6.2,3.1,0.12], { material:wall }),
    object("leftWall", "左墙", meshes.cube, [-6.12,3.1,0], [0.12,3.1,5.1], { material:{...wall, diffuse:[0.31,0.36,0.44]} }),
    object("table", "展示台", meshes.cube, [-0.4,0.95,-1.15], [2.65,0.16,1.18], { material:{ diffuse:[0.22,0.24,0.28], ambient:0.18, specularStrength:0.55, shininess:54 }}),
    object("crate", "木箱", meshes.cube, [-1.78,1.7,-1.17], [0.62,0.62,0.62], { rotation:[0,0.28,0], texture:true, material:wood }),
    object("blueBox", "蓝色方块", meshes.cube, [0.05,1.58,-1.2], [0.5,0.5,0.5], { rotation:[0,-0.35,0], material:{ diffuse:[0.16,0.39,0.72], ambient:0.2, specularStrength:0.65, shininess:70 }}),
    object("vase", "红色花瓶", meshes.sphere, [1.35,1.85,-1.2], [0.48,0.95,0.48], { material:{ diffuse:[0.68,0.12,0.12], ambient:0.2, specularStrength:0.9, shininess:90 }}),
    object("mirror", "环境反射球", meshes.sphere, [2.85,1.25,0.65], [1.05,1.05,1.05], { cubeMap:true, material:{ diffuse:[0.24,0.29,0.34], ambient:0.11, specularStrength:1.2, shininess:110 }}),
    object("pedestal", "反射球底座", meshes.cube, [2.85,0.25,0.65], [0.72,0.25,0.72], { material:{ diffuse:[0.12,0.14,0.18], ambient:0.16, specularStrength:0.5, shininess:45 }}),
    object("lampStand", "灯架", meshes.cube, [2.7,1.72,1.2], [0.10,1.72,0.10], { material:{ diffuse:[0.13,0.14,0.17], ambient:0.2, specularStrength:0.8, shininess:80 }}),
    object("lamp", "点光源灯罩", meshes.sphere, [2.7,3.62,1.2], [0.42,0.42,0.42], { material:{ diffuse:[1.0,0.42,0.19], ambient:0.95, specularStrength:0.55, shininess:40 }}),
    object("seat", "长凳", meshes.cube, [-3.55,0.55,1.6], [1.45,0.18,0.58], { material:{ diffuse:[0.28,0.48,0.35], ambient:0.2, specularStrength:0.2, shininess:20 }})
  ];
}

function createProgram(gl, vsSource, fsSource) {
  const compile = (type, source) => {
    const shader = gl.createShader(type); gl.shaderSource(shader, source); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vsSource));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fsSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

function getLocations(gl, program, names) {
  const result = {};
  for (const name of names) result[name] = gl.getUniformLocation(program, name);
  return result;
}

function createCheckerTexture(gl) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#baa47e"; ctx.fillRect(0,0,128,128);
  for (let y=0; y<8; y++) for (let x=0; x<8; x++) {
    ctx.fillStyle = (x+y)%2 ? "#75634e" : "#c6b187";
    ctx.fillRect(x*16,y*16,16,16);
    ctx.strokeStyle = "rgba(40,28,20,.18)"; ctx.strokeRect(x*16,y*16,16,16);
  }
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  return texture;
}

function createCubeMap(gl) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, texture);
  const faces = [
    [gl.TEXTURE_CUBE_MAP_POSITIVE_X, "#df9b66", "#536b8f"], [gl.TEXTURE_CUBE_MAP_NEGATIVE_X, "#5f7ca8", "#263853"],
    [gl.TEXTURE_CUBE_MAP_POSITIVE_Y, "#8eb7d9", "#e6c790"], [gl.TEXTURE_CUBE_MAP_NEGATIVE_Y, "#675343", "#1c242f"],
    [gl.TEXTURE_CUBE_MAP_POSITIVE_Z, "#89a4c2", "#334760"], [gl.TEXTURE_CUBE_MAP_NEGATIVE_Z, "#c6835c", "#3d4f6a"]
  ];
  for (const [target, top, bottom] of faces) {
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d"), gradient = ctx.createLinearGradient(0,0,0,128);
    gradient.addColorStop(0,top); gradient.addColorStop(1,bottom); ctx.fillStyle=gradient; ctx.fillRect(0,0,128,128);
    ctx.fillStyle="rgba(255,255,255,.18)"; ctx.beginPath(); ctx.arc(28,28,11,0,Math.PI*2); ctx.fill();
    gl.texImage2D(target, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  }
  gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
  return texture;
}
