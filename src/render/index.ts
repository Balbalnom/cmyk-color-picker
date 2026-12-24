import type { CMYK, RGB, Scene, Stage } from '../types';
import {
  FRAME,
  MARKER_OUTLINE,
  MARKER_PAPER,
  MARKER_RADIUS,
  MARKER_SIZE,
  SPOT,
  SPOT_PAPER,
  type Spot,
  type Vec3,
  type View,
  blobPosition,
  pickSpot,
  pickSuggestion,
  viewAxes,
} from './layout';
import { regionMeshes, roundedBoxMesh } from './regions';
import { DOT_GLSL, PLATE_OFFSETS, SCREEN_ANGLES } from './screen';

const SPIN_SPEED = 0.25; // radians per second
const DRAG_SPEED = 0.008; // radians per CSS pixel
const CLICK_SLOP = 8; // CSS pixels

const INK_VERTEX = `#version 300 es
in vec3 position;
uniform mat3 viewAxes;
uniform vec2 viewScale;
uniform vec3 centre;
uniform float size;
uniform float layer;
void main() {
  // The axes are the columns, so multiplying from the left projects onto them.
  vec3 p = (centre + position * size) * viewAxes;
  gl_Position = vec4(p.xy * viewScale, layer, 1.0);
}`;

const INK_FRAGMENT = `#version 300 es
precision highp float;
uniform vec4 ink;
out vec4 amounts;
void main() { amounts = ink; }`;

const PRINT_VERTEX = `#version 300 es
void main() {
  gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0);
}`;

const PRINT_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D inkAmounts;
uniform vec3 paper;
uniform vec3 inkColours[4];
uniform float angles[4];
uniform vec2 offsets[4];
uniform float pixelRatio;
uniform float dotPitch;
uniform float grain;
uniform float misregister;
out vec4 colour;
${DOT_GLSL}

float noise(uvec2 p) {
  uint h = p.x * 1664525u + p.y * 1013904223u;
  h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u;
  h = (h ^ (h >> 15u)) * 2246822519u;
  return float((h ^ (h >> 13u)) >> 8u) / 16777216.0;
}

void main() {
  vec3 print = paper;
  for (int i = 0; i < 4; i++) {
    vec2 p = gl_FragCoord.xy - offsets[i] * misregister * pixelRatio;
    float amount = texelFetch(inkAmounts, ivec2(p), 0)[i];
    print *= mix(vec3(1), inkColours[i], dotCoverage(amount, p, angles[i], dotPitch * pixelRatio));
  }
  uvec2 cssPixel = uvec2(gl_FragCoord.xy / pixelRatio);
  print += (noise(cssPixel) - 0.5) * 0.1 * grain;
  // Specks are mid grey, so they show on both bare paper and heavy ink.
  float speck = step(1.0 - 0.004 * grain, noise(cssPixel + 7919u));
  colour = vec4(mix(print, paper * 0.65, speck), 1);
}`;

const unitRgb = ({ r, g, b }: RGB) => [r / 255, g / 255, b / 255];

function createProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader); // Freed together with the program.
  }
  gl.linkProgram(program);
  return { program, uniform: (name: string) => gl.getUniformLocation(program, name) };
}

export function createStage(canvas: HTMLCanvasElement): Stage {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  if (!gl) {
    const message = document.createElement('p');
    message.textContent = 'This picture needs WebGL2, which this browser does not support or has turned off.';
    canvas.replaceWith(message);
    const toPng = () =>
      Promise.reject(
        new Error('The picture cannot be saved: it needs WebGL2, which this browser does not support or has turned off.'),
      );
    return { setScene() {}, onPick() {}, toPng, dispose: () => message.replaceWith(canvas) };
  }

  const inkPass = createProgram(gl, INK_VERTEX, INK_FRAGMENT);
  const printPass = createProgram(gl, PRINT_VERTEX, PRINT_FRAGMENT);

  const markerMesh = roundedBoxMesh(MARKER_SIZE, MARKER_RADIUS);
  /** One mesh per swatch, in order. */
  let regions: number[][] = [];
  let regionsKey = '';
  const meshBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, meshBuffer);
  const position = gl.getAttribLocation(inkPass.program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);

  const inkTexture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, inkTexture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  const inkTarget = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, inkTarget);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, inkTexture, 0);
  const layers = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, layers);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, layers);

  // Each shape gets its own layer in front of the last one, so it passes the depth test once per pixel.
  gl.enable(gl.DEPTH_TEST);
  // C, M and Y add up. K, in the alpha channel, only inks the paper that earlier shapes left bare.
  gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  gl.useProgram(printPass.program);
  gl.uniform1fv(printPass.uniform('angles'), SCREEN_ANGLES);
  gl.uniform2fv(printPass.uniform('offsets'), PLATE_OFFSETS.flat());

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const view: View = { yaw: 2.2, pitch: 0.5 };
  let scene: Scene | null = null;
  let pick = (_cmyk: CMYK) => {};
  /** The last clicked spot, for as long as its colour stays the current one. */
  let picked: Spot | null = null;
  let needsDraw = false;

  /** withMarks is false for the saved picture, which shows neither the marker nor the suggestion spots. */
  const draw = ({ swatches, current, settings, inks, suggestions }: Scene, withMarks: boolean) => {
    const { width, height } = canvas;
    gl.viewport(0, 0, width, height);

    gl.bindFramebuffer(gl.FRAMEBUFFER, inkTarget);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.useProgram(inkPass.program);
    const scale = Math.min(width, height) / FRAME;
    gl.uniform2f(inkPass.uniform('viewScale'), scale / width, scale / height);
    gl.uniformMatrix3fv(inkPass.uniform('viewAxes'), false, viewAxes(view).flat());
    gl.uniform3f(inkPass.uniform('centre'), 0, 0, 0);
    gl.uniform1f(inkPass.uniform('size'), 1);
    let layer = 1;
    const drawShape = (ink: number[], start: number, mesh: number[]) => {
      layer -= 2 / (regions.length + 2 * suggestions.length + 4);
      gl.uniform1f(inkPass.uniform('layer'), layer);
      gl.uniform4fv(inkPass.uniform('ink'), ink);
      gl.drawArrays(gl.TRIANGLES, start / 3, mesh.length / 3);
    };
    let start = markerMesh.length;
    swatches.forEach(({ cmyk: { c, m, y, k } }, i) => {
      drawShape([c, m, y, k], start, regions[i]);
      start += regions[i].length;
    });

    // Without blending, a mark replaces the inks under it.
    gl.disable(gl.BLEND);
    const drawMark = (centre: Vec3, size: number, ink: number[]) => {
      gl.uniform3fv(inkPass.uniform('centre'), centre);
      gl.uniform1f(inkPass.uniform('size'), size);
      drawShape(ink, 0, markerMesh);
    };
    if (withMarks) {
      // A dark outline, a rim of bare paper, then the marker's own inks.
      const centre = picked?.point ?? blobPosition(current);
      drawMark(centre, MARKER_OUTLINE, [0, 0, 0, 1]);
      drawMark(centre, MARKER_PAPER, [0, 0, 0, 0]);
      drawMark(centre, 1, [current.c, current.m, current.y, current.k]);
      // Over the marker, which is larger, so every spot can be seen and clicked.
      for (const suggestion of suggestions) {
        const { c, m, y, k } = suggestion;
        drawMark(blobPosition(suggestion), SPOT_PAPER, [0, 0, 0, 0]);
        drawMark(blobPosition(suggestion), SPOT, [c, m, y, k]);
      }
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(printPass.program);
    gl.uniform3fv(printPass.uniform('paper'), unitRgb(inks.paper));
    // An ink that is switched off prints white, which leaves the paper as it is.
    const inkColours = (['c', 'm', 'y', 'k'] as const).flatMap((ink) =>
      settings.layers[ink] ? unitRgb(inks[ink]) : [1, 1, 1],
    );
    gl.uniform3fv(printPass.uniform('inkColours'), inkColours);
    gl.uniform1f(printPass.uniform('pixelRatio'), devicePixelRatio);
    gl.uniform1f(printPass.uniform('dotPitch'), settings.dotPitch);
    gl.uniform1f(printPass.uniform('grain'), settings.grain);
    gl.uniform1f(printPass.uniform('misregister'), settings.misregister);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  canvas.width = 0; // Never a real size, so the first frame always allocates the ink target.
  let lastTime = 0;
  const tick = (time: number) => {
    frame = requestAnimationFrame(tick);
    // The cap stops a jump after the tab has been in the background.
    const seconds = Math.min(0.1, (time - lastTime) / 1000);
    lastTime = time;
    if (!scene) return;

    const width = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio));
    const height = Math.max(1, Math.round(canvas.clientHeight * devicePixelRatio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, height);
      needsDraw = true;
    }
    if (scene.settings.spin && !hovering && !drag && !reducedMotion.matches) {
      view.yaw += SPIN_SPEED * seconds;
      needsDraw = true;
    }
    if (needsDraw) draw(scene, true);
    needsDraw = false;
  };
  let frame = requestAnimationFrame(tick);

  let hovering = false;
  /** `spot` is what the button went down on. */
  let drag: {
    startX: number;
    startY: number;
    x: number;
    y: number;
    turning: boolean;
    spot: Spot | null;
  } | null = null;
  const listeners = new AbortController();
  const listen = (
    type: 'pointerenter' | 'pointerleave' | 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
    handle: (e: PointerEvent) => void,
  ) => canvas.addEventListener(type, handle, { signal: listeners.signal });

  const endDrag = () => {
    drag = null;
    canvas.style.cursor = 'crosshair';
  };

  // Sideways swipes turn the cube; vertical ones still scroll the page on a phone.
  canvas.style.touchAction = 'pan-y';
  canvas.style.cursor = 'crosshair';
  listen('pointerenter', (e) => {
    if (e.pointerType !== 'touch') hovering = true;
  });
  listen('pointerleave', (e) => {
    if (e.pointerType !== 'touch') hovering = false;
  });
  listen('pointerdown', (e) => {
    if (!scene || !e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    const box = canvas.getBoundingClientRect();
    const unit = (2 * FRAME) / Math.min(box.width, box.height);
    const x = (e.clientX - box.left - box.width / 2) * unit;
    const y = (box.top + box.height / 2 - e.clientY) * unit;
    const spot =
      pickSuggestion(scene.suggestions, view, x, y) ??
      pickSpot(regions, scene.swatches.map(({ cmyk }) => cmyk), view, x, y);
    drag = { startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, turning: false, spot };
  });
  listen('pointermove', (e) => {
    if (!drag || !e.isPrimary) return;
    drag.turning ||= Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > CLICK_SLOP;
    if (!drag.turning) return;
    canvas.style.cursor = 'grabbing';
    view.yaw += (e.clientX - drag.x) * DRAG_SPEED;
    const pitch = view.pitch + (e.clientY - drag.y) * DRAG_SPEED;
    view.pitch = Math.min(Math.PI / 2, Math.max(-Math.PI / 2, pitch));
    drag.x = e.clientX;
    drag.y = e.clientY;
    needsDraw = true;
  });
  listen('pointerup', (e) => {
    if (!drag || !e.isPrimary) return;
    const { turning, spot } = drag;
    endDrag();
    if (turning || !spot) return;
    picked = spot;
    pick(spot.cmyk);
  });
  listen('pointercancel', endDrag);

  return {
    setScene(next) {
      scene = next;
      if (next.current !== picked?.cmyk) picked = null;
      const positions = next.swatches.map(({ cmyk }) => blobPosition(cmyk));
      const key = positions.join();
      if (key !== regionsKey) {
        regionsKey = key;
        regions = regionMeshes(positions);
        // The marker comes first and the regions follow in order: draw works out its offsets from that.
        const meshes = [markerMesh, ...regions];
        const vertices = new Float32Array(meshes.reduce((length, mesh) => length + mesh.length, 0));
        let start = 0;
        for (const mesh of meshes) {
          vertices.set(mesh, start);
          start += mesh.length;
        }
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
      }
      needsDraw = true;
    },
    onPick(cb) {
      pick = cb;
    },
    toPng: () =>
      new Promise((resolve, reject) => {
        if (scene) draw(scene, false);
        // toBlob copies the canvas before it returns, so the marks are back before the browser shows a frame.
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be saved.'))));
        if (scene) draw(scene, true);
      }),
    dispose() {
      cancelAnimationFrame(frame);
      listeners.abort();
      gl.deleteProgram(inkPass.program);
      gl.deleteProgram(printPass.program);
      gl.deleteBuffer(meshBuffer);
      gl.deleteTexture(inkTexture);
      gl.deleteRenderbuffer(layers);
      gl.deleteFramebuffer(inkTarget);
    },
  };
}
