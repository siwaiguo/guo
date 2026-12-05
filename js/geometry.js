function pushVertex(target, p, n, uv) { target.push(...p, ...n, ...uv); }

export function createCube() {
  const v = [];
  const faces = [
    [[0, 0, 1],  [[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]]],
    [[0, 0,-1],  [[1,-1,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1]]],
    [[1, 0, 0],  [[1,-1,1],[1,-1,-1],[1,1,-1],[1,1,1]]],
    [[-1,0, 0],  [[-1,-1,-1],[-1,-1,1],[-1,1,1],[-1,1,-1]]],
    [[0, 1, 0],  [[-1,1,1],[1,1,1],[1,1,-1],[-1,1,-1]]],
    [[0,-1, 0],  [[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]]]
  ];
  const uv = [[0,0],[1,0],[1,1],[0,1]];
  for (const [n, p] of faces) {
    for (const i of [0,1,2,0,2,3]) pushVertex(v, p[i], n, uv[i]);
  }
  return new Float32Array(v);
}

export function createPlane(size = 1, uvRepeat = 1) {
  const v = [];
  const p = [[-size,0,-size],[size,0,-size],[size,0,size],[-size,0,size]];
  const uv = [[0,0],[uvRepeat,0],[uvRepeat,uvRepeat],[0,uvRepeat]];
  for (const i of [0,2,1,0,3,2]) pushVertex(v, p[i], [0,1,0], uv[i]);
  return new Float32Array(v);
}

export function createSphere(segments = 40, rings = 24) {
  const v = [];
  for (let y = 0; y < rings; y++) {
    const v0 = y / rings, v1 = (y + 1) / rings;
    const t0 = v0 * Math.PI, t1 = v1 * Math.PI;
    for (let x = 0; x < segments; x++) {
      const u0 = x / segments, u1 = (x + 1) / segments;
      const p0 = spherePoint(u0, t0), p1 = spherePoint(u1, t0);
      const p2 = spherePoint(u1, t1), p3 = spherePoint(u0, t1);
      for (const [p, uv] of [[p0,[u0,1-v0]],[p2,[u1,1-v1]],[p1,[u1,1-v0]], [p0,[u0,1-v0]],[p3,[u0,1-v1]],[p2,[u1,1-v1]]]) {
        pushVertex(v, p, p, uv);
      }
    }
  }
  return new Float32Array(v);
}

function spherePoint(u, theta) {
  const phi = u * Math.PI * 2, s = Math.sin(theta);
  return [s * Math.cos(phi), Math.cos(theta), s * Math.sin(phi)];
}

export function createMesh(gl, data) {
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const stride = 8 * 4;
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 3 * 4);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 6 * 4);
  gl.bindVertexArray(null);
  return { vao, vbo, count: data.length / 8 };
}
