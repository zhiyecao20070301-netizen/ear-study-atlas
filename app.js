(function () {
  'use strict';

  var canvas = document.getElementById('viewer');
  var statusEl = document.getElementById('status');
  var statusText = document.getElementById('status-text');
  var progressBar = document.getElementById('progress-bar');
  var retryBtn = document.getElementById('retry');
  var metaEl = document.getElementById('meta');
  var labelToggle = document.getElementById('labelToggle');
  var labelsRoot = document.getElementById('labels');
  var leadersSvg = document.getElementById('leaders');
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tabs button'));
  var rotateBtn = document.getElementById('rotate');
  var resetBtn = document.getElementById('reset');
  var SVGNS = 'http://www.w3.org/2000/svg';
  var params = new URLSearchParams(window.location.search);

  var gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false }) || canvas.getContext('experimental-webgl', { alpha: true, antialias: true, premultipliedAlpha: false });

  var THEMES = {
    celadon: { paper: 0, base: '#a8bdb6', rough: 0.58, light: '#e3ebe6', mid: '#b7cdc6', shadow: '#7f9c96', ink: '#20302d' },
    plaster: { paper: 0, base: '#e6dac4', rough: 0.55, light: '#e3ebe6', mid: '#b7cdc6', shadow: '#7f9c96', ink: '#20302d' },
    paper: { paper: 1, base: '#a8bdb6', rough: 0.70, light: '#e4ebe7', mid: '#bdd2cb', shadow: '#8ca8a2', ink: '#22302d' }
  };

  var LABELS = [
    { zh: '耳轮', en: 'Helix', z: -11, y: 14, off: [46, -30] },
    { zh: '对耳轮', en: 'Antihelix', z: -5, y: 14, off: [-72, -22] },
    { zh: '三角窝', en: 'Triangular fossa', z: 1.5, y: 16, off: [-56, -34] },
    { zh: '耳甲', en: 'Concha', z: 2, y: 0, off: [-62, 8] },
    { zh: '外耳道口', en: 'Meatus', z: 5, y: -4, off: [58, 14] },
    { zh: '对耳屏', en: 'Antitragus', z: 3, y: -12, off: [52, 18] },
    { zh: '耳垂', en: 'Lobule', z: 4, y: -28.5, off: [-52, 24] }
  ];

  var state = {
    theme: 'celadon',
    paper: false,
    autoRotate: params.get('still') === '1' ? false : true,
    labelsOn: params.get('labels') === '1',
    theta: params.has('theta') ? parseFloat(params.get('theta')) : 0.14,
    phi: params.has('phi') ? parseFloat(params.get('phi')) : 0.10,
    zoom: params.has('zoom') ? parseFloat(params.get('zoom')) : 1,
    fitDist: 0.14,
    radius: 0.034,
    target: [0, 0, 0],
    fov: 32 * Math.PI / 180,
    cssW: 1, cssH: 1,
    eye: [0, 0, 0],
    view: null, proj: null,
    keyDir: [0, 1, 0], fillDir: [0, 1, 0], rimDir: [0, 1, 0],
    meshes: [],
    labelItems: [],
    ready: false,
    dragging: false,
    lastX: 0, lastY: 0,
    pointers: new Map(),
    pinch: null,
    lastNow: 0,
    program: null, uniforms: null, attribs: null,
    themeLinear: {}
  };

  if (params.has('theme') && THEMES[params.get('theme')]) state.theme = params.get('theme');
  if (params.get('ui') === '0') document.body.classList.add('ui-off');

  if (!gl) { showError('当前浏览器未启用 WebGL，无法显示三维模型。'); return; }
  gl.getExtension('OES_element_index_uint');

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function srgbToLinear(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function hexToLinear(hex) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [srgbToLinear(parseInt(h.slice(0, 2), 16) / 255), srgbToLinear(parseInt(h.slice(2, 4), 16) / 255), srgbToLinear(parseInt(h.slice(4, 6), 16) / 255)];
  }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function mul(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function norm(a) { var l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function perspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
  }
  function lookAt(eye, target, up) {
    var z = norm(sub(eye, target));
    var x = norm(cross(up, z));
    var y = cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
  }

  Object.keys(THEMES).forEach(function (k) {
    var t = THEMES[k];
    state.themeLinear[k] = { paper: t.paper, base: hexToLinear(t.base), light: hexToLinear(t.light), mid: hexToLinear(t.mid), shadow: hexToLinear(t.shadow), ink: hexToLinear(t.ink), rough: t.rough };
  });

  function startLoading() {
    statusEl.dataset.state = 'loading';
    statusText.textContent = '正在加载人耳模型…';
    progressBar.style.width = '0%';
    retryBtn.hidden = true;
    labelToggle.disabled = true;
  }
  function showError(message) {
    statusEl.dataset.state = 'error';
    statusText.textContent = message;
    retryBtn.hidden = false;
    labelToggle.disabled = true;
  }

  function compile(type, source) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader error');
    return sh;
  }
  function initGL() {
    var vs = compile(gl.VERTEX_SHADER, document.getElementById('main-vs').textContent);
    var fs = compile(gl.FRAGMENT_SHADER, document.getElementById('main-fs').textContent);
    var p = gl.createProgram();
    gl.attachShader(p, vs); gl.attachShader(p, fs);
    gl.bindAttribLocation(p, 0, 'aPosition');
    gl.bindAttribLocation(p, 1, 'aNormal');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'program link error');
    state.program = p;
    state.attribs = { pos: gl.getAttribLocation(p, 'aPosition'), nor: gl.getAttribLocation(p, 'aNormal') };
    state.uniforms = {};
    ['uProj', 'uView', 'uBase', 'uRough', 'uPaper', 'uKeyDir', 'uFillDir', 'uRimDir', 'uCamPos', 'uPaperLight', 'uPaperMid', 'uPaperShadow', 'uPaperInk'].forEach(function (n) {
      state.uniforms[n] = gl.getUniformLocation(p, n);
    });
  }

  function parseGLB(arrayBuffer) {
    var dv = new DataView(arrayBuffer);
    if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('不是有效的 GLB 文件');
    if (dv.getUint32(16, true) !== 0x4E4F534A) throw new Error('GLB 缺少 JSON 块');
    var jsonLen = dv.getUint32(12, true);
    var json = JSON.parse(new TextDecoder().decode(new Uint8Array(arrayBuffer, 20, jsonLen)));
    var binStart = 20 + jsonLen;
    var binLen = dv.getUint32(binStart, true);
    if (dv.getUint32(binStart + 4, true) !== 0x004E4942) throw new Error('GLB 缺少 BIN 块');
    var binBase = binStart + 8;
    function read(index) {
      var a = json.accessors[index], bv = json.bufferViews[a.bufferView];
      var off = binBase + (bv.byteOffset || 0) + (a.byteOffset || 0);
      var stride = bv.byteStride || 0;
      var comps = a.type === 'VEC3' ? 3 : (a.type === 'VEC2' ? 2 : 1);
      var n = a.count * comps;
      if (stride && stride !== comps * (a.componentType === 5126 ? 4 : (a.componentType === 5125 ? 4 : 2))) {
        var arr = a.componentType === 5126 ? new Float32Array(n) : (a.componentType === 5125 ? new Uint32Array(n) : new Uint16Array(n));
        var vdv = new DataView(arrayBuffer);
        for (var i = 0; i < a.count; i++) for (var c = 0; c < comps; c++) {
          var o = off + i * stride + c * (a.componentType === 5126 ? 4 : (a.componentType === 5125 ? 4 : 2));
          arr[i * comps + c] = a.componentType === 5126 ? vdv.getFloat32(o, true) : (a.componentType === 5125 ? vdv.getUint32(o, true) : vdv.getUint16(o, true));
        }
        return arr;
      }
      if (a.componentType === 5126) return new Float32Array(arrayBuffer, off, n);
      if (a.componentType === 5123) return new Uint16Array(arrayBuffer, off, a.count);
      if (a.componentType === 5125) return new Uint32Array(arrayBuffer, off, a.count);
      throw new Error('不支持的 accessor 类型 ' + a.componentType);
    }
    var out = [];
    (json.nodes || []).forEach(function (node) {
      if (node.mesh === undefined) return;
      var mesh = json.meshes[node.mesh];
      (mesh.primitives || []).forEach(function (prim) {
        out.push({
          positions: read(prim.attributes.POSITION),
          normals: read(prim.attributes.NORMAL),
          indices: read(prim.indices),
          indexType: prim.indices !== undefined ? json.accessors[prim.indices].componentType : 0
        });
      });
    });
    if (!out.length) throw new Error('模型中没有可渲染网格');
    return out;
  }

  function uploadModel(primitives) {
    state.meshes.forEach(function (m) {
      gl.deleteBuffer(m.posBuf); gl.deleteBuffer(m.norBuf); gl.deleteBuffer(m.idxBuf);
    });
    state.meshes = primitives.map(function (p) {
      var posBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, p.positions, gl.STATIC_DRAW);
      var norBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, norBuf);
      gl.bufferData(gl.ARRAY_BUFFER, p.normals, gl.STATIC_DRAW);
      var idxBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, p.indices, gl.STATIC_DRAW);
      return {
        posBuf: posBuf, norBuf: norBuf, idxBuf: idxBuf,
        count: p.indices.length,
        indexType: p.indexType === 5125 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
        positions: p.positions, indices: p.indices
      };
    });
  }

  function computeBounds(primitives) {
    var min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    var verts = 0, tris = 0;
    primitives.forEach(function (p) {
      verts += p.positions.length / 3;
      tris += p.indices.length / 3;
      for (var i = 0; i < p.positions.length; i += 3) {
        for (var k = 0; k < 3; k++) {
          var v = p.positions[i + k];
          if (v < min[k]) min[k] = v;
          if (v > max[k]) max[k] = v;
        }
      }
    });
    var size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
    var center = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
    var radius = 0.5 * Math.sqrt(size[0] * size[0] + size[1] * size[1] + size[2] * size[2]);
    return { min: min, max: max, size: size, center: center, radius: radius, verts: verts, tris: tris };
  }

  function computeFit() {
    var aspect = state.cssW / state.cssH;
    var vHalf = state.fov / 2;
    var hHalf = Math.atan(Math.tan(vHalf) * aspect);
    var half = Math.min(vHalf, hHalf);
    state.fitDist = state.radius / Math.max(0.001, Math.sin(half)) * 1.12;
  }

  function updateMeta(bounds) {
    var hmm = Math.round(bounds.size[1] * 1000);
    var wmm = Math.round(bounds.size[2] * 1000);
    metaEl.textContent = '左耳耳廓模型 · ' + hmm + ' × ' + wmm + ' mm · ' + bounds.tris.toLocaleString('en-US') + ' 三角面';
  }

  function hitX(primitives, y, z) {
    var best = -Infinity;
    primitives.forEach(function (p) {
      var pos = p.positions, idx = p.indices;
      for (var t = 0; t < idx.length; t += 3) {
        var ia = idx[t] * 3, ib = idx[t + 1] * 3, ic = idx[t + 2] * 3;
        var ay = pos[ia + 1], az = pos[ia + 2], by = pos[ib + 1], bz = pos[ib + 2], cy = pos[ic + 1], cz = pos[ic + 2];
        if (y < Math.min(ay, by, cy) || y > Math.max(ay, by, cy) || z < Math.min(az, bz, cz) || z > Math.max(az, bz, cz)) continue;
        var d = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
        if (Math.abs(d) < 1e-15) continue;
        var u = ((y - ay) * (cz - az) - (cy - ay) * (z - az)) / d;
        var v = ((by - ay) * (z - az) - (y - ay) * (bz - az)) / d;
        if (u < 0 || v < 0 || u + v > 1) continue;
        var x = pos[ia] + u * (pos[ib] - pos[ia]) + v * (pos[ic] - pos[ia]);
        if (x > best) best = x;
      }
    });
    return best;
  }

  function buildLabels(primitives) {
    labelsRoot.innerHTML = '';
    leadersSvg.innerHTML = '';
    state.labelItems = [];
    LABELS.forEach(function (L) {
      var ym = L.y / 1000, zm = L.z / 1000;
      var x = hitX(primitives, ym, zm);
      if (!isFinite(x)) return;
      var el = document.createElement('div');
      el.className = 'label';
      var dot = document.createElement('i');
      el.appendChild(dot);
      el.appendChild(document.createTextNode(L.zh));
      var small = document.createElement('small');
      small.textContent = L.en;
      el.appendChild(small);
      el.title = L.zh + ' · ' + L.en;
      labelsRoot.appendChild(el);
      var line = document.createElementNS(SVGNS, 'line');
      line.setAttribute('class', 'leader');
      leadersSvg.appendChild(line);
      var svgDot = document.createElementNS(SVGNS, 'circle');
      svgDot.setAttribute('class', 'leader-dot');
      svgDot.setAttribute('r', '2.5');
      leadersSvg.appendChild(svgDot);
      state.labelItems.push({ el: el, line: line, dot: svgDot, anchor: [x, ym, zm], off: L.off, shown: false });
    });
  }

  function projectPoint(p) {
    var V = state.view, P = state.proj;
    if (!V || !P) return { visible: false };
    var x = p[0], y = p[1], z = p[2];
    var vx = V[0] * x + V[4] * y + V[8] * z + V[12];
    var vy = V[1] * x + V[5] * y + V[9] * z + V[13];
    var vz = V[2] * x + V[6] * y + V[10] * z + V[14];
    var cx = P[0] * vx + P[4] * vy + P[8] * vz + P[12];
    var cy = P[1] * vx + P[5] * vy + P[9] * vz + P[13];
    var cw = P[3] * vx + P[7] * vy + P[11] * vz + P[15];
    if (cw <= 0.0001) return { visible: false };
    var nx = cx / cw, ny = cy / cw, nz = (P[2] * vx + P[6] * vy + P[10] * vz + P[14]) / cw;
    return { visible: nz > -1 && nz < 1, x: (nx * 0.5 + 0.5) * state.cssW, y: (1 - (ny * 0.5 + 0.5)) * state.cssH };
  }

  function updateLabels() {
    var compact = window.innerWidth < 720;
    var maxX = state.cssW - 64, minX = 64;
    var minY = 70, maxY = state.cssH - (compact ? 178 : 140);
    for (var i = 0; i < state.labelItems.length; i++) {
      var it = state.labelItems[i];
      var show = state.labelsOn && state.ready;
      var p = show ? projectPoint(it.anchor) : { visible: false };
      if (!p.visible || p.x < -100 || p.x > state.cssW + 100 || p.y < -100 || p.y > state.cssH + 100) {
        if (it.shown) {
          it.el.classList.remove('show');
          it.line.style.display = 'none';
          it.dot.style.display = 'none';
          it.shown = false;
        }
        continue;
      }
      var lx = clamp(p.x + it.off[0], minX, Math.max(minX, maxX));
      var ly = clamp(p.y + it.off[1], minY, Math.max(minY, maxY));
      it.el.style.left = lx + 'px';
      it.el.style.top = ly + 'px';
      it.el.classList.add('show');
      it.line.setAttribute('x1', p.x); it.line.setAttribute('y1', p.y);
      it.line.setAttribute('x2', lx); it.line.setAttribute('y2', ly);
      it.dot.setAttribute('cx', p.x); it.dot.setAttribute('cy', p.y);
      if (!it.shown) {
        it.line.style.display = '';
        it.dot.style.display = '';
        it.shown = true;
      }
    }
  }

  function resize() {
    var rect = canvas.getBoundingClientRect();
    var cssW = Math.max(1, rect.width), cssH = Math.max(1, rect.height);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var pxW = Math.max(1, Math.round(cssW * dpr)), pxH = Math.max(1, Math.round(cssH * dpr));
    state.cssW = cssW; state.cssH = cssH;
    if (canvas.width !== pxW || canvas.height !== pxH) { canvas.width = pxW; canvas.height = pxH; }
    computeFit();
  }

  function setTheme(name) {
    if (!THEMES[name]) return;
    state.theme = name;
    state.paper = !!THEMES[name].paper;
    document.body.setAttribute('data-theme', state.paper ? 'paper' : 'dark');
    tabs.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-theme') === name)); });
  }

  function computeCamera() {
    var cp = Math.cos(state.phi), sp = Math.sin(state.phi);
    var dir = [Math.sin(state.theta) * cp, sp, Math.cos(state.theta) * cp];
    var dist = Math.max(0.01, state.fitDist * state.zoom);
    var eye = [state.target[0] + dir[0] * dist, state.target[1] + dir[1] * dist, state.target[2] + dir[2] * dist];
    state.eye = eye;
    state.view = lookAt(eye, state.target, [0, 1, 0]);
    state.proj = perspective(state.fov, state.cssW / state.cssH, 0.002, 2.0);
    var fwd = norm(sub(state.target, eye));
    var right = norm(cross(fwd, [0, 1, 0]));
    var up = cross(right, fwd);
    state.keyDir = norm(add(add(mul(fwd, -0.90), mul(right, -0.45)), mul(up, 0.75)));
    state.fillDir = norm(add(add(mul(fwd, -0.35), mul(right, 0.75)), mul(up, 0.15)));
    state.rimDir = norm(add(add(mul(fwd, 0.50), mul(right, -0.35)), mul(up, 0.55)));
  }

  function draw() {
    if (!state.ready) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.useProgram(state.program);
    var u = state.uniforms;
    gl.uniformMatrix4fv(u.uProj, false, state.proj);
    gl.uniformMatrix4fv(u.uView, false, state.view);
    gl.uniform3fv(u.uCamPos, state.eye);
    gl.uniform3fv(u.uKeyDir, state.keyDir);
    gl.uniform3fv(u.uFillDir, state.fillDir);
    gl.uniform3fv(u.uRimDir, state.rimDir);
    var th = state.themeLinear[state.theme];
    gl.uniform3fv(u.uBase, th.base);
    gl.uniform1f(u.uRough, th.rough);
    gl.uniform1f(u.uPaper, th.paper);
    gl.uniform3fv(u.uPaperLight, th.light);
    gl.uniform3fv(u.uPaperMid, th.mid);
    gl.uniform3fv(u.uPaperShadow, th.shadow);
    gl.uniform3fv(u.uPaperInk, th.ink);
    gl.enableVertexAttribArray(state.attribs.pos);
    gl.enableVertexAttribArray(state.attribs.nor);
    for (var i = 0; i < state.meshes.length; i++) {
      var m = state.meshes[i];
      gl.bindBuffer(gl.ARRAY_BUFFER, m.posBuf);
      gl.vertexAttribPointer(state.attribs.pos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.norBuf);
      gl.vertexAttribPointer(state.attribs.nor, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.idxBuf);
      gl.drawElements(gl.TRIANGLES, m.count, m.indexType, 0);
    }
  }

  function frame(now) {
    var dt = state.lastNow ? Math.min(0.05, (now - state.lastNow) / 1000) : 0.016;
    state.lastNow = now;
    if (state.autoRotate && !state.dragging) state.theta += dt * 0.16;
    computeCamera();
    draw();
    updateLabels();
    requestAnimationFrame(frame);
  }

  function setupModel(arrayBuffer) {
    var primitives = parseGLB(arrayBuffer);
    var bounds = computeBounds(primitives);
    uploadModel(primitives);
    state.radius = bounds.radius;
    state.target = bounds.center.slice();
    computeFit();
    buildLabels(primitives);
    updateMeta(bounds);
    state.ready = true;
  }

  function loadModel() {
    startLoading();
    fetch('ear_anatomy.glb', { cache: 'no-store' }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var total = parseInt(res.headers.get('content-length') || '0', 10);
      if (!res.body || !res.body.getReader) { progressBar.style.width = '100%'; return res.arrayBuffer(); }
      var reader = res.body.getReader();
      var chunks = [], received = 0;
      function pump() {
        return reader.read().then(function (r) {
          if (r.done) {
            var out = new Uint8Array(received), off = 0;
            for (var i = 0; i < chunks.length; i++) { out.set(chunks[i], off); off += chunks[i].length; }
            return out.buffer;
          }
          chunks.push(r.value);
          received += r.value.length;
          if (total) progressBar.style.width = Math.min(100, Math.round(received / total * 100)) + '%';
          return pump();
        });
      }
      return pump();
    }).then(function (buffer) {
      setupModel(buffer);
      progressBar.style.width = '100%';
      statusEl.dataset.state = 'idle';
      labelToggle.disabled = false;
    }).catch(function (err) {
      state.ready = false;
      showError('模型加载失败，请重试。' + (err && err.message ? '（' + err.message + '）' : ''));
    });
  }

  function initInteraction() {
    canvas.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (state.pointers.size === 1) {
        state.dragging = true;
        state.lastX = e.clientX; state.lastY = e.clientY;
        canvas.classList.add('dragging');
      } else if (state.pointers.size === 2) {
        var pts = Array.from(state.pointers.values());
        state.pinch = { d: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), zoom: state.zoom };
      }
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!state.pointers.has(e.pointerId)) return;
      state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (state.pointers.size === 1) {
        var dx = e.clientX - state.lastX, dy = e.clientY - state.lastY;
        state.lastX = e.clientX; state.lastY = e.clientY;
        state.theta -= dx * 0.0072;
        state.phi = clamp(state.phi + dy * 0.0062, -1.25, 1.35);
      } else if (state.pointers.size === 2 && state.pinch) {
        var pts = Array.from(state.pointers.values());
        var d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (d > 1) state.zoom = clamp(state.pinch.zoom * state.pinch.d / d, 0.55, 2.4);
      }
    });
    function up(e) {
      if (!state.pointers.has(e.pointerId)) return;
      state.pointers.delete(e.pointerId);
      if (state.pointers.size === 0) {
        state.dragging = false;
        state.pinch = null;
        canvas.classList.remove('dragging');
      } else if (state.pointers.size === 1) {
        var p = state.pointers.values().next().value;
        state.lastX = p.x; state.lastY = p.y;
        state.pinch = null;
      }
    }
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      state.zoom = clamp(state.zoom * Math.exp(e.deltaY * 0.0012), 0.55, 2.4);
    }, { passive: false });

    tabs.forEach(function (b) {
      b.addEventListener('click', function () { setTheme(b.getAttribute('data-theme')); });
    });
    rotateBtn.addEventListener('click', function () {
      state.autoRotate = !state.autoRotate;
      rotateBtn.setAttribute('aria-pressed', String(state.autoRotate));
    });
    resetBtn.addEventListener('click', function () {
      state.theta = 0.14; state.phi = 0.10; state.zoom = 1;
    });
    labelToggle.addEventListener('click', function () {
      state.labelsOn = !state.labelsOn;
      labelToggle.setAttribute('aria-pressed', String(state.labelsOn));
    });
    retryBtn.addEventListener('click', loadModel);
    window.addEventListener('resize', resize);
    if (window.ResizeObserver) {
      try { new ResizeObserver(function () { resize(); }).observe(document.getElementById('stage')); } catch (e) {}
    }
  }

  try {
    initGL();
  } catch (err) {
    showError('渲染初始化失败：' + (err && err.message ? err.message : String(err)));
    return;
  }
  setTheme(state.theme);
  rotateBtn.setAttribute('aria-pressed', String(state.autoRotate));
  labelToggle.setAttribute('aria-pressed', String(state.labelsOn));
  resize();
  initInteraction();
  requestAnimationFrame(frame);
  loadModel();
})();
