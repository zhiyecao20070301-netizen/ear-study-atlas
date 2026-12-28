(function () {
  'use strict';

  var canvas = document.getElementById('viewer');
  var statusEl = document.getElementById('status');
  var statusText = document.getElementById('status-text');
  var progressBar = document.getElementById('progress-bar');
  var retryBtn = document.getElementById('retry');
  var metaEl = document.getElementById('meta');
  var labelToggle = document.getElementById('labelToggle');
  var guideToggle = document.getElementById('guideToggle');
  var guidePanel = document.getElementById('guidePanel');
  var guideClose = document.getElementById('guideClose');
  var guideList = document.getElementById('guideList');
  var clearHLBtn = document.getElementById('clearHL');
  var infoCard = document.getElementById('infoCard');
  var infoTitle = document.getElementById('infoTitle');
  var infoEn = document.getElementById('infoEn');
  var infoDesc = document.getElementById('infoDesc');
  var focusBtn = document.getElementById('focusBtn');
  var dismissInfo = document.getElementById('dismissInfo');
  var labelsRoot = document.getElementById('labels');
  var leadersSvg = document.getElementById('leaders');
  var viewBtns = Array.prototype.slice.call(document.querySelectorAll('.views button'));
  var rotateBtn = document.getElementById('rotate');
  var resetBtn = document.getElementById('reset');
  var SVGNS = 'http://www.w3.org/2000/svg';
  var params = new URLSearchParams(window.location.search);

  var gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false }) ||
           canvas.getContext('experimental-webgl', { alpha: true, antialias: true, premultipliedAlpha: false });

  // 单一哑光暖灰素模 + 单一暖赭高亮色（仅用于当前选中的结构，非材质皮肤）
  var BASE_LINEAR = hexToLinear('#dad4c8');
  var HL_LINEAR = hexToLinear('#d86a3d');

  var STRUCTURES = [
    { zone: 1,  id: 'helix',   zh: '耳轮',     en: 'Helix', pos: [0.01805417266592906, 0.02080336970090866, -0.007739481847733259], focusZoom: 0.92,
      desc: '耳廓最外缘卷曲的弓状软骨缘，自耳轮脚向后上方拱起再沿耳廓后缘下行；是勾勒耳朵外轮廓的首要参照。' },
    { zone: 2,  id: 'crus',    zh: '耳轮脚',   en: 'Crus of helix', pos: [0.000718329783424025, 0.01180336970090866, 0.005760518152266741], focusZoom: 0.58,
      desc: '耳轮向前下方伸入耳甲的起始横嵴，横过耳甲上部，是分隔下方耳甲腔与上方耳甲艇的关键分界。' },
    { zone: 3,  id: 'antihel', zh: '对耳轮',   en: 'Antihelix', pos: [0.0009441822511213332, -0.002696630299091339, -0.00443948184773326], focusZoom: 0.78,
      desc: '位于耳轮内侧、与耳轮大致平行的弧形隆起；向上分叉形成上下脚，其间夹持三角窝。' },
    { zone: 4,  id: 'scapha',  zh: '耳舟',     en: 'Scapha', pos: [0.011315763908449242, 0.01230336970090866, -0.00803948184773326], focusZoom: 0.68,
      desc: '耳轮与对耳轮之间的狭长凹沟（舟状窝），沿耳廓上半部外缘内侧走行，凹沟深度直接影响外轮廓的体积转折。' },
    { zone: 5,  id: 'tria',    zh: '三角窝',   en: 'Triangular fossa', pos: [-0.0002522116474579548, 0.008603369700908662, 0.0033605181522667403], focusZoom: 0.55,
      desc: '对耳轮上、下脚分叉围成的小三角形凹陷，位于耳轮脚后上方；与耳舟相邻，是上部凹窝中的明显暗面。' },
    { zone: 6,  id: 'cymba',   zh: '耳甲艇',   en: 'Cymba conchae', pos: [7.237374215304726e-05, 0.005303369700908661, 0.00456051815226674], focusZoom: 0.52,
      desc: '耳轮脚上方的小凹陷，属于上耳甲部分，介于耳轮脚与对耳轮下脚之间；位置比耳甲腔更深更偏上。' },
    { zone: 7,  id: 'concha',  zh: '耳甲腔',   en: 'Concha cavity', pos: [-0.004822947710023584, -0.007396630299091339, 0.00456051815226674], focusZoom: 0.62,
      desc: '耳轮脚下方的深凹腔，围绕并通向外耳道口；耳屏位于其前方，对耳轮位于其后外侧。' },
    { zone: 8,  id: 'tragus',  zh: '耳屏',     en: 'Tragus', pos: [-0.0032238415505530895, -0.006396630299091339, 0.01226051815226674], focusZoom: 0.56,
      desc: '外耳道前方的片状软骨突起，自前方遮盖部分外耳道口；其内侧隆起面与耳甲腔前缘相接。' },
    { zone: 9,  id: 'antitrg', zh: '对耳屏',   en: 'Antitragus', pos: [0.0109902810433276, -0.01199663029909134, -0.0022394818477332592], focusZoom: 0.58,
      desc: '对耳轮向下延续形成的下端隆起，位于耳屏后下方，两者隔着屏间切迹相对，下方连接耳垂。' },
    { zone: 10, id: 'notch',   zh: '屏间切迹', en: 'Intertragic incisure', pos: [-0.0030798029040650762, -0.011396630299091338, 0.008560518152266742], focusZoom: 0.54,
      desc: '耳屏与对耳屏之间边缘形成的凹入切迹，正对耳甲腔下缘外侧；是从正面辨认耳屏—对耳屏间距的重要标志。' },
    { zone: 11, id: 'lobule',  zh: '耳垂',     en: 'Lobule', pos: [0.010209852236152017, -0.02169663029909134, 0.004760518152266741], focusZoom: 0.68,
      desc: '耳廓最下端柔软、无软骨支撑的脂肪纤维组织部分，向下垂成圆润体块，是对耳屏下方的延续收束。' },
    { zone: 12, id: 'meatus',  zh: '外耳道口', en: 'External acoustic meatus', pos: [-0.009964669660825081, -0.004996630299091339, 0.00916051815226674], focusZoom: 0.34,
      desc: '耳甲腔深部通向外耳道的入口。本模型保留短段耳道漏斗深度与椭圆管口方位，周围由耳屏与对耳轮前壁围合。' }
  ];

  var state = {
    labelsOn: params.get('labels') !== '0' && window.innerWidth >= 760,
    guideOpen: params.has('guide') ? params.get('guide') === '1' : window.innerWidth >= 1200,
    activeZone: params.has('zone') ? parseInt(params.get('zone'), 10) || 0 : 0,
    autoRotate: params.get('rotate') === '1',
    theta: Math.PI / 2,
    phi: 0.02,
    zoom: 1.0,
    fitDist: 0.15,
    radius: 0.035,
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
    camAnim: null,
    bvh: null,
    positions: null,
    indices: null,
    bounds: null,
    program: null, uniforms: null, attribs: null
  };
  if (params.get('ui') === '0') document.body.classList.add('ui-off');

  if (!gl) { showError('当前浏览器未启用 WebGL，无法显示三维模型。'); return; }
  gl.getExtension('OES_element_index_uint');

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function srgbToLinear(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function hexToLinear(hex) {
    var h = hex.replace('#', '');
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
    gl.bindAttribLocation(p, 2, 'aAO');
    gl.bindAttribLocation(p, 3, 'aHL');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'program link error');
    state.program = p;
    state.attribs = {
      pos: gl.getAttribLocation(p, 'aPosition'),
      nor: gl.getAttribLocation(p, 'aNormal'),
      ao: gl.getAttribLocation(p, 'aAO'),
      hl: gl.getAttribLocation(p, 'aHL')
    };
    state.uniforms = {};
    ['uProj', 'uView', 'uBase', 'uHLColor', 'uHLZone', 'uKeyDir', 'uFillDir', 'uRimDir', 'uCamPos'].forEach(function (n) {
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
    if (dv.getUint32(binStart + 4, true) !== 0x004E4942) throw new Error('GLB 缺少 BIN 块');
    var binBase = binStart + 8;
    function read(index) {
      var a = json.accessors[index], bv = json.bufferViews[a.bufferView];
      var off = binBase + (bv.byteOffset || 0) + (a.byteOffset || 0);
      var stride = bv.byteStride || 0;
      var comps = a.type === 'VEC3' ? 3 : (a.type === 'VEC2' ? 2 : 1);
      var bpe = a.componentType === 5126 || a.componentType === 5125 ? 4 : 2;
      var n = a.count * comps;
      if (stride && stride !== comps * bpe) {
        var arr = a.componentType === 5126 ? new Float32Array(n) : (a.componentType === 5125 ? new Uint32Array(n) : new Uint16Array(n));
        for (var i = 0; i < a.count; i++) for (var c = 0; c < comps; c++) {
          var o = off + i * stride + c * bpe;
          arr[i * comps + c] = a.componentType === 5126 ? dv.getFloat32(o, true) : (a.componentType === 5125 ? dv.getUint32(o, true) : dv.getUint16(o, true));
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
        var nv = read(prim.attributes.POSITION).length / 3;
        var indices = prim.indices !== undefined ? read(prim.indices) : null;
        out.push({
          positions: read(prim.attributes.POSITION),
          normals: read(prim.attributes.NORMAL),
          ao: prim.attributes._AO !== undefined ? read(prim.attributes._AO) : new Float32Array(nv).fill(1),
          zone: prim.attributes._ZONE !== undefined ? read(prim.attributes._ZONE) : new Float32Array(nv),
          indices: indices || (nv > 65535 ? new Uint32Array(Int32Array.from({ length: nv }, function (_, i) { return i; })) : Uint16Array.from({ length: nv }, function (_, i) { return i; })),
          indexType: indices ? json.accessors[prim.indices].componentType : (nv > 65535 ? 5125 : 5123)
        });
      });
    });
    if (!out.length) throw new Error('模型中没有可渲染网格');
    return out;
  }

  function uploadModel(primitives) {
    state.meshes.forEach(function (m) {
      gl.deleteBuffer(m.posBuf); gl.deleteBuffer(m.norBuf); gl.deleteBuffer(m.aoBuf); gl.deleteBuffer(m.hlBuf); gl.deleteBuffer(m.idxBuf);
    });
    state.meshes = primitives.map(function (p) {
      function mkBuf(target, data, usage) {
        var b = gl.createBuffer();
        gl.bindBuffer(target, b);
        gl.bufferData(target, data, usage || gl.STATIC_DRAW);
        return b;
      }
      var nv = p.positions.length / 3;
      var hlArr = new Float32Array(nv);
      if (state.activeZone > 0) {
        for (var i = 0; i < nv; i++) hlArr[i] = Math.round(p.zone[i]) === state.activeZone ? 1 : 0;
      }
      return {
        posBuf: mkBuf(gl.ARRAY_BUFFER, p.positions),
        norBuf: mkBuf(gl.ARRAY_BUFFER, p.normals),
        aoBuf: mkBuf(gl.ARRAY_BUFFER, p.ao),
        hlBuf: mkBuf(gl.ARRAY_BUFFER, hlArr, gl.DYNAMIC_DRAW),
        hlArr: hlArr,
        zoneData: p.zone,
        idxBuf: mkBuf(gl.ELEMENT_ARRAY_BUFFER, p.indices),
        count: p.indices.length,
        indexType: p.indexType === 5125 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT
      };
    });
  }

  function updateHighlightBuffers() {
    state.meshes.forEach(function (m) {
      if (!m.hlBuf) return;
      var z = m.zoneData, h = m.hlArr, az = state.activeZone;
      for (var i = 0; i < h.length; i++) h[i] = (az > 0 && Math.round(z[i]) === az) ? 1.0 : 0.0;
      gl.bindBuffer(gl.ARRAY_BUFFER, m.hlBuf);
      gl.bufferData(gl.ARRAY_BUFFER, h, gl.DYNAMIC_DRAW);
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
    state.fitDist = state.radius / Math.max(0.001, Math.sin(half)) * 1.18;
  }

  // ---------- BVH for label occlusion ----------
  function buildBVH(primitives) {
    var pos = primitives[0].positions, idx = primitives[0].indices;
    var nt = idx.length / 3;
    var order = new Uint32Array(nt);
    var cx = new Float32Array(nt), cy = new Float32Array(nt), cz = new Float32Array(nt);
    for (var t = 0; t < nt; t++) {
      order[t] = t;
      var ia = idx[3 * t] * 3, ib = idx[3 * t + 1] * 3, ic = idx[3 * t + 2] * 3;
      cx[t] = (pos[ia] + pos[ib] + pos[ic]) / 3;
      cy[t] = (pos[ia + 1] + pos[ib + 1] + pos[ic + 1]) / 3;
      cz[t] = (pos[ia + 2] + pos[ib + 2] + pos[ic + 2]) / 3;
    }
    var nodes = [];
    function build(start, end) {
      var nodeIdx = nodes.length;
      nodes.push(null);
      var mnX = Infinity, mnY = Infinity, mnZ = Infinity, mxX = -Infinity, mxY = -Infinity, mxZ = -Infinity;
      for (var i = start; i < end; i++) {
        var t = order[i];
        var a = idx[3 * t] * 3, b = idx[3 * t + 1] * 3, c = idx[3 * t + 2] * 3;
        mnX = Math.min(mnX, pos[a], pos[b], pos[c]); mxX = Math.max(mxX, pos[a], pos[b], pos[c]);
        mnY = Math.min(mnY, pos[a + 1], pos[b + 1], pos[c + 1]); mxY = Math.max(mxY, pos[a + 1], pos[b + 1], pos[c + 1]);
        mnZ = Math.min(mnZ, pos[a + 2], pos[b + 2], pos[c + 2]); mxZ = Math.max(mxZ, pos[a + 2], pos[b + 2], pos[c + 2]);
      }
      var count = end - start;
      if (count <= 6) {
        nodes[nodeIdx] = { mnX: mnX, mnY: mnY, mnZ: mnZ, mxX: mxX, mxY: mxY, mxZ: mxZ, start: start, count: count };
        return nodeIdx;
      }
      var sx = mxX - mnX, sy = mxY - mnY, sz = mxZ - mnZ;
      var axis = sx > sy ? (sx > sz ? 0 : 2) : (sy > sz ? 1 : 2);
      var arr = Array.prototype.slice.call(order.subarray(start, end));
      arr.sort(function (u, v) { return axis === 0 ? cx[u] - cx[v] : (axis === 1 ? cy[u] - cy[v] : cz[u] - cz[v]); });
      for (var j = 0; j < arr.length; j++) order[start + j] = arr[j];
      var mid = (start + end) >> 1;
      var left = build(start, mid);
      var right = build(mid, end);
      nodes[nodeIdx] = { mnX: mnX, mnY: mnY, mnZ: mnZ, mxX: mxX, mxY: mxY, mxZ: mxZ, left: left, right: right, count: 0 };
      return nodeIdx;
    }
    build(0, nt);
    state.bvh = { nodes: nodes, order: order, idx: idx, pos: pos };

    // Annotate landmark surface anchor slightly outward along ray? Keep exact surface anchor.
  }

  function rayHitsScene(ox, oy, oz, dx, dy, dz, tMax) {
    var b = state.bvh;
    if (!b) return false;
    var nodes = b.nodes, order = b.order, idx = b.idx, pos = b.pos;
    var invX = 1 / (dx || 1e-20), invY = 1 / (dy || 1e-20), invZ = 1 / (dz || 1e-20);
    var stack = [0];
    while (stack.length) {
      var ni = stack.pop(), nd = nodes[ni];
      var t0 = (nd.mnX - ox) * invX, t1 = (nd.mxX - ox) * invX;
      var tmin = Math.min(t0, t1), tmax = Math.max(t0, t1);
      t0 = (nd.mnY - oy) * invY; t1 = (nd.mxY - oy) * invY;
      tmin = Math.max(tmin, Math.min(t0, t1)); tmax = Math.min(tmax, Math.max(t0, t1));
      t0 = (nd.mnZ - oz) * invZ; t1 = (nd.mxZ - oz) * invZ;
      tmin = Math.max(tmin, Math.min(t0, t1)); tmax = Math.min(tmax, Math.max(t0, t1));
      if (tmax < Math.max(tmin, 0) || tmin > tMax) continue;
      if (nd.count > 0) {
        for (var i = nd.start; i < nd.start + nd.count; i++) {
          var t = order[i];
          var ia = idx[3 * t] * 3, ib = idx[3 * t + 1] * 3, ic = idx[3 * t + 2] * 3;
          var e1x = pos[ib] - pos[ia], e1y = pos[ib + 1] - pos[ia + 1], e1z = pos[ib + 2] - pos[ia + 2];
          var e2x = pos[ic] - pos[ia], e2y = pos[ic + 1] - pos[ia + 1], e2z = pos[ic + 2] - pos[ia + 2];
          var px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
          var det = e1x * px + e1y * py + e1z * pz;
          if (Math.abs(det) < 1e-14) continue;
          var invDet = 1 / det;
          var tx = ox - pos[ia], ty = oy - pos[ia + 1], tz = oz - pos[ia + 2];
          var u = (tx * px + ty * py + tz * pz) * invDet;
          if (u < -0.001 || u > 1.001) continue;
          var qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
          var v = (dx * qx + dy * qy + dz * qz) * invDet;
          if (v < -0.001 || u + v > 1.001) continue;
          var dist = (e2x * qx + e2y * qy + e2z * qz) * invDet;
          if (dist > 0.00025 && dist < tMax) return true;
        }
      } else {
        stack.push(nd.left, nd.right);
      }
    }
    return false;
  }

  function isAnchorOccluded(anchor) {
    var ex = state.eye[0] - anchor[0], ey = state.eye[1] - anchor[1], ez = state.eye[2] - anchor[2];
    var d = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1;
    var ux = ex / d, uy = ey / d, uz = ez / d;
    // Start 1.0 mm toward the camera from the anchor surface point
    var ox = anchor[0] + ux * 0.0010, oy = anchor[1] + uy * 0.0010, oz = anchor[2] + uz * 0.0010;
    return rayHitsScene(ox, oy, oz, ux, uy, uz, d - 0.005);
  }

  // ---------- Labels & guide UI ----------
  function buildStructureUI() {
    labelsRoot.innerHTML = '';
    leadersSvg.innerHTML = '';
    guideList.innerHTML = '';
    state.labelItems = [];
    STRUCTURES.forEach(function (S) {
      var el = document.createElement('button');
      el.type = 'button';
      el.className = 'label';
      el.setAttribute('aria-label', '高亮结构：' + S.zh);
      var dot = document.createElement('i');
      el.appendChild(dot);
      el.appendChild(document.createTextNode(S.zh));
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleZone(S.zone);
      });
      labelsRoot.appendChild(el);

      var line = document.createElementNS(SVGNS, 'polyline');
      line.setAttribute('class', 'leader');
      line.setAttribute('fill', 'none');
      leadersSvg.appendChild(line);
      var svgDot = document.createElementNS(SVGNS, 'circle');
      svgDot.setAttribute('class', 'leader-dot');
      svgDot.setAttribute('r', '2.8');
      leadersSvg.appendChild(svgDot);

      var itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.className = 'guide-item';
      itemBtn.setAttribute('aria-pressed', 'false');
      itemBtn.innerHTML = '<span class="guide-num">' + S.zone + '</span><span><span class="guide-name">' + S.zh + '</span><span class="guide-en">' + S.en + '</span></span>';
      itemBtn.addEventListener('click', function () { toggleZone(S.zone); });
      guideList.appendChild(itemBtn);

      state.labelItems.push({ S: S, el: el, line: line, dot: svgDot, guideBtn: itemBtn, anchor: S.pos, shown: false, occluded: false });
    });
  }

  function toggleZone(zone) {
    setActiveZone(state.activeZone === zone ? 0 : zone);
    if (window.innerWidth < 720 && state.activeZone > 0 && state.guideOpen) setGuideOpen(false);
  }

  function setActiveZone(zone) {
    if (zone < 0 || zone > 12) zone = 0;
    state.activeZone = zone;
    updateHighlightBuffers();
    STRUCTURES.forEach(function (S) {
      var on = S.zone === zone;
      if (state.labelItems[S.zone - 1]) {
        state.labelItems[S.zone - 1].el.classList.toggle('active', on);
        state.labelItems[S.zone - 1].line.classList.toggle('active', on);
        state.labelItems[S.zone - 1].dot.classList.toggle('active', on);
        state.labelItems[S.zone - 1].guideBtn.setAttribute('aria-pressed', String(on));
        if (on && state.guideOpen) {
          try { state.labelItems[S.zone - 1].guideBtn.scrollIntoView({ block: 'nearest' }); } catch (e) {}
        }
      }
    });
    clearHLBtn.disabled = zone === 0;
    if (zone > 0) {
      var S = STRUCTURES[zone - 1];
      infoTitle.textContent = S.zh;
      infoEn.textContent = S.en;
      infoDesc.textContent = S.desc;
      infoCard.hidden = false;
    } else {
      infoCard.hidden = true;
    }
  }

  function setGuideOpen(open) {
    state.guideOpen = !!open;
    guidePanel.hidden = !state.guideOpen;
    guideToggle.setAttribute('aria-pressed', String(state.guideOpen));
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

  function placeColumn(items, side, edgeX, minY, maxY) {
    items.sort(function (a, b) { return a.py - b.py; });
    var gap = window.innerWidth < 720 ? 29 : 33;
    var ys = items.map(function (it) { return it.py; });
    for (var i = 1; i < ys.length; i++) {
      if (ys[i] < ys[i - 1] + gap) ys[i] = ys[i - 1] + gap;
    }
    if (ys.length && ys[ys.length - 1] > maxY) {
      ys[ys.length - 1] = maxY;
      for (var k = ys.length - 2; k >= 0; k--) {
        if (ys[k] > ys[k + 1] - gap) ys[k] = ys[k + 1] - gap;
      }
    }
    for (var j = 0; j < items.length; j++) {
      if (ys[j] < minY) ys[j] = minY;
      var it = items[j];
      var ly = ys[j];
      it.el.style.left = edgeX + 'px';
      it.el.style.transform = side === 'left' ? 'translate(-100%, -50%)' : 'translate(0, -50%)';
      it.el.style.top = ly + 'px';
      var trunkX = side === 'left' ? edgeX + 14 : edgeX - 14;
      it.line.setAttribute('points', it.px.toFixed(1) + ',' + it.py.toFixed(1) + ' ' + trunkX.toFixed(1) + ',' + it.py.toFixed(1) + ' ' + edgeX.toFixed(1) + ',' + ly.toFixed(1));
      it.dot.setAttribute('cx', it.px.toFixed(1));
      it.dot.setAttribute('cy', it.py.toFixed(1));
    }
  }

  function updateLabels() {
    if (!state.ready) return;
    var compact = window.innerWidth < 720;
    var dockH = document.getElementById('dock').offsetHeight || 100;
    var minY = compact ? 100 : 76, maxY = state.cssH - dockH - 24;
    var leftVisible = [], rightVisible = [];
    var meanX = 0;

    // First pass: occlusion + projection
    var tmp = [];
    for (var i = 0; i < state.labelItems.length; i++) {
      var it = state.labelItems[i];
      var p = projectPoint(it.anchor);
      var onScreen = p.visible && p.x > 18 && p.x < state.cssW - 18 && p.y > minY - 16 && p.y < maxY + 16;
      var vis = state.labelsOn && onScreen && !isAnchorOccluded(it.anchor);
      tmp.push({ it: it, vis: vis, px: p.x || 0, py: p.y || 0 });
      if (vis) meanX += (p.x || 0);
    }
    meanX = tmp.filter(function (o) { return o.vis; }).length ? meanX / tmp.filter(function (o) { return o.vis; }).length : state.cssW * 0.5;
    tmp.forEach(function (o) {
      if (o.vis) { if (o.px < meanX) leftVisible.push(o); else rightVisible.push(o); }
      else hideLabel(o.it);
    });

    var regionLeft = 0, regionRight = state.cssW;
    if (!compact && state.guideOpen) regionLeft = guidePanel.offsetWidth + 28;
    if (!compact && state.activeZone > 0 && !infoCard.hidden) regionRight = state.cssW - infoCard.offsetWidth - 30;

    if (leftVisible.length) {
      leftVisible.sort(function (a, b) { return a.px - b.px; });
      var minLAnchor = leftVisible[0].px;
      var leftEdge = clamp(minLAnchor - 16, regionLeft + (compact ? 84 : 106), meanX - 24);
      leftVisible.forEach(function (o) { showLabel(o.it); o.it.px = o.px; o.it.py = o.py; });
      placeColumn(leftVisible.map(function (o) { return o.it; }), 'left', leftEdge, minY, maxY);
    }
    if (rightVisible.length) {
      rightVisible.sort(function (a, b) { return a.px - b.px; });
      var maxRAnchor = rightVisible[rightVisible.length - 1].px;
      var rightEdge = clamp(maxRAnchor + 16, meanX + 24, regionRight - (compact ? 84 : 106));
      rightVisible.forEach(function (o) { showLabel(o.it); o.it.px = o.px; o.it.py = o.py; });
      placeColumn(rightVisible.map(function (o) { return o.it; }), 'right', rightEdge, minY, maxY);
    }
  }

  function showLabel(it) {
    if (!it.shown) {
      it.el.classList.add('show');
      it.line.style.display = 'block';
      it.dot.style.display = 'block';
      it.shown = true;
    }
  }
  function hideLabel(it) {
    if (it.shown) {
      it.el.classList.remove('show');
      it.line.style.display = 'none';
      it.dot.style.display = 'none';
      it.shown = false;
    }
  }

  // ---------- Camera ----------
  function resize() {
    var rect = canvas.getBoundingClientRect();
    var cssW = Math.max(1, rect.width), cssH = Math.max(1, rect.height);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var pxW = Math.max(1, Math.round(cssW * dpr)), pxH = Math.max(1, Math.round(cssH * dpr));
    state.cssW = cssW; state.cssH = cssH;
    if (canvas.width !== pxW || canvas.height !== pxH) { canvas.width = pxW; canvas.height = pxH; }
    computeFit();
  }

  function computeCamera() {
    var cp = Math.cos(state.phi), sp = Math.sin(state.phi);
    var dir = [Math.sin(state.theta) * cp, sp, Math.cos(state.theta) * cp];
    var dist = Math.max(0.006, state.fitDist * state.zoom);
    var eye = [state.target[0] + dir[0] * dist, state.target[1] + dir[1] * dist, state.target[2] + dir[2] * dist];
    state.eye = eye;
    state.view = lookAt(eye, state.target, [0, 1, 0]);
    state.proj = perspective(state.fov, state.cssW / state.cssH, 0.0012, 3.0);
    var fwd = norm(sub(state.target, eye));
    var right = norm(cross(fwd, [0, 1, 0]));
    var up = cross(right, fwd);
    state.keyDir = norm(add(add(mul(fwd, -0.90), mul(right, -0.42)), mul(up, 0.78)));
    state.fillDir = norm(add(add(mul(fwd, -0.35), mul(right, 0.75)), mul(up, 0.18)));
    state.rimDir = norm(add(add(mul(fwd, 0.55), mul(right, -0.32)), mul(up, 0.55)));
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
    gl.uniform3fv(u.uBase, BASE_LINEAR);
    gl.uniform3fv(u.uHLColor, HL_LINEAR);
    gl.uniform1f(u.uHLZone, state.activeZone);

    gl.enableVertexAttribArray(state.attribs.pos);
    gl.enableVertexAttribArray(state.attribs.nor);
    gl.enableVertexAttribArray(state.attribs.ao);
    gl.enableVertexAttribArray(state.attribs.hl);
    for (var i = 0; i < state.meshes.length; i++) {
      var m = state.meshes[i];
      gl.bindBuffer(gl.ARRAY_BUFFER, m.posBuf);
      gl.vertexAttribPointer(state.attribs.pos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.norBuf);
      gl.vertexAttribPointer(state.attribs.nor, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.aoBuf);
      gl.vertexAttribPointer(state.attribs.ao, 1, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.hlBuf);
      gl.vertexAttribPointer(state.attribs.hl, 1, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.idxBuf);
      gl.drawElements(gl.TRIANGLES, m.count, m.indexType, 0);
    }
  }

  function viewPreset(name) {
    if (name === 'lateral') return { theta: Math.PI / 2, phi: 0.02, zoom: 1.0, target: [0, 0, 0] };
    if (name === 'frontOblique') return { theta: Math.atan2(1, 0.62), phi: 0.05, zoom: 1.0, target: [0, 0, 0] };
    if (name === 'posterior') return { theta: Math.atan2(-1, -0.28), phi: 0.06, zoom: 1.0, target: [0, 0, 0] };
    if (name === 'meatus') {
      var mp = STRUCTURES[11].pos;
      return { theta: Math.PI / 2 - 0.03, phi: 0.05, zoom: 0.34, target: [mp[0] + 0.0038, mp[1], mp[2]] };
    }
    return null;
  }

  function animateCameraTo(preset, markBtn) {
    state.autoRotate = false;
    rotateBtn.setAttribute('aria-pressed', 'false');
    state.camAnim = {
      t0: performance.now(),
      dur: 360,
      from: { theta: state.theta, phi: state.phi, zoom: state.zoom, target: state.target.slice() },
      to: preset
    };
    viewBtns.forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === markBtn));
    });
  }

  function stepCameraAnimation(now) {
    var a = state.camAnim;
    if (!a) return;
    var t = clamp((now - a.t0) / a.dur, 0, 1);
    var e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    var dTheta = ((a.to.theta - a.from.theta + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    state.theta = a.from.theta + dTheta * e;
    state.phi = a.from.phi + (a.to.phi - a.from.phi) * e;
    state.zoom = a.from.zoom + (a.to.zoom - a.from.zoom) * e;
    state.target = [
      a.from.target[0] + (a.to.target[0] - a.from.target[0]) * e,
      a.from.target[1] + (a.to.target[1] - a.from.target[1]) * e,
      a.from.target[2] + (a.to.target[2] - a.from.target[2]) * e
    ];
    if (t >= 1) state.camAnim = null;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = state.lastNow ? Math.min(0.05, (now - state.lastNow) / 1000) : 0.016;
    state.lastNow = now;
    if (state.camAnim) stepCameraAnimation(now);
    else if (state.autoRotate && !state.dragging) state.theta += dt * 0.16;
    computeCamera();
    draw();
    updateLabels();
  }

  function updateMeta(bounds) {
    var hmm = (bounds.size[1] * 1000).toFixed(1);
    var wmm = (bounds.size[2] * 1000).toFixed(1);
    var dmm = (bounds.size[0] * 1000).toFixed(1);
    metaEl.textContent = '尺寸 ' + hmm + ' × ' + wmm + ' × ' + dmm + ' mm（高×前后×内外） · ' + Math.round(bounds.tris).toLocaleString('en-US') + ' 三角面';
  }

  function setupModel(arrayBuffer) {
    var primitives = parseGLB(arrayBuffer);
    var bounds = computeBounds(primitives);
    uploadModel(primitives);
    buildBVH(primitives);
    state.positions = primitives[0].positions;
    state.indices = primitives[0].indices;
    state.bounds = bounds;
    state.radius = bounds.radius;
    state.target = bounds.center.slice();
    computeFit();
    buildStructureUI();
    updateMeta(bounds);
    setGuideOpen(state.guideOpen);
    labelToggle.setAttribute('aria-pressed', String(state.labelsOn));
    if (state.activeZone > 0 && state.activeZone <= 12) setActiveZone(state.activeZone);
    if (params.has('view')) {
      var vp = viewPreset(params.get('view'));
      if (vp) {
        state.theta = vp.theta; state.phi = vp.phi; state.zoom = vp.zoom; state.target = vp.target.slice();
        viewBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === params.get('view'))); });
      }
    } else {
      state.target = bounds.center.slice();
    }
    state.ready = true;
  }

  function loadModel() {
    statusEl.dataset.state = 'loading';
    statusText.textContent = '正在加载人耳模型…';
    progressBar.style.width = '0%';
    retryBtn.hidden = true;
    labelToggle.disabled = true;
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

  function markManualCamera() {
    state.camAnim = null;
    viewBtns.forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
  }

  function initInteraction() {
    canvas.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (state.pointers.size === 1) {
        state.dragging = true;
        state.camAnim = null;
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
        markManualCamera();
      } else if (state.pointers.size === 2 && state.pinch) {
        var pts = Array.from(state.pointers.values());
        var d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (d > 1) { state.zoom = clamp(state.pinch.zoom * state.pinch.d / d, 0.22, 2.6); markManualCamera(); }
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
      state.camAnim = null;
      state.zoom = clamp(state.zoom * Math.exp(e.deltaY * 0.0012), 0.22, 2.6);
    }, { passive: false });

    viewBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        var name = b.getAttribute('data-view');
        animateCameraTo(viewPreset(name), name);
      });
    });
    rotateBtn.addEventListener('click', function () {
      state.autoRotate = !state.autoRotate;
      if (state.autoRotate) state.camAnim = null;
      rotateBtn.setAttribute('aria-pressed', String(state.autoRotate));
    });
    resetBtn.addEventListener('click', function () {
      setActiveZone(0);
      animateCameraTo(viewPreset('lateral'), 'lateral');
    });
    labelToggle.addEventListener('click', function () {
      state.labelsOn = !state.labelsOn;
      labelToggle.setAttribute('aria-pressed', String(state.labelsOn));
    });
    guideToggle.addEventListener('click', function () { setGuideOpen(!state.guideOpen); });
    guideClose.addEventListener('click', function () { setGuideOpen(false); });
    clearHLBtn.addEventListener('click', function () { setActiveZone(0); });
    dismissInfo.addEventListener('click', function () { setActiveZone(0); });
    focusBtn.addEventListener('click', function () {
      if (state.activeZone <= 0) return;
      var S = STRUCTURES[state.activeZone - 1];
      var target = S.pos.slice();
      if (S.zone === 12) target = viewPreset('meatus').target;
      var preset = { theta: Math.PI / 2 - (S.zone === 8 || S.zone === 10 ? 0.12 : 0.03), phi: 0.04, zoom: S.focusZoom, target: target };
      animateCameraTo(preset, S.zone === 12 ? 'meatus' : 'lateral');
      // Set pressed only on meatus or lateral if matches; otherwise clear manual marks after call
      if (S.zone !== 12 && S.focusZoom < 0.95) viewBtns.forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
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
  rotateBtn.setAttribute('aria-pressed', String(state.autoRotate));
  setGuideOpen(state.guideOpen);
  labelToggle.setAttribute('aria-pressed', String(state.labelsOn));
  resize();
  initInteraction();
  requestAnimationFrame(frame);
  loadModel();

  window.__earViewer = {
    state: state,
    setActiveZone: setActiveZone,
    setGuideOpen: setGuideOpen,
    setLabelsOn: function (on) { state.labelsOn = !!on; labelToggle.setAttribute('aria-pressed', String(state.labelsOn)); },
    viewPreset: function (name) { var v = viewPreset(name); if (v) animateCameraTo(v, name); }
  };
})();
