/*
 * Opening cardboard box, drawn with raw WebGL (no dependencies).
 *
 * HTML:   <canvas class="box-canvas" role="img" aria-label="A cardboard box opening"></canvas>
 * Script: <script src="box.js"></script>   (any position; it waits for the DOM)
 *
 * The canvas is transparent, so the page background shows through. Size it
 * with CSS only; the drawing buffer follows its size and the device pixel ratio.
 */
(() => {
    'use strict';

    // ---------- Scene description (pure, no GL) ----------

    const W = 1; // box footprint is W x W, centred on the origin
    const H = 0.9; // box height
    const OPEN = (150 * Math.PI) / 180; // final flap angle (0 = closed, 90 = upright)
    const DURATION = 0.85; // seconds per flap

    // Hinge sits on the top rim. `u` runs along the hinge, `inward` points across the opening.
    // Major flaps (front/back) lie on top of the minor ones, so they open first.
    const FLAPS = [
        {
            hinge: [-0.48, H, 0.5],
            u: [1, 0, 0],
            inward: [0, 0, -1],
            len: 0.5,
            color: '#f0cc94',
            delay: 0,
            lift: 0.012,
        },
        {
            hinge: [0.5, H, -0.48],
            u: [-1, 0, 0],
            inward: [0, 0, 1],
            len: 0.5,
            color: '#e4b475',
            delay: 0.35,
            lift: 0.012,
        },
        {
            hinge: [0.5, H, 0.5],
            u: [0, 0, -1],
            inward: [-1, 0, 0],
            len: 0.46,
            color: '#e8bd83',
            delay: 0.75,
            lift: 0.004,
        },
        {
            hinge: [-0.49, H, -0.5],
            u: [0, 0, 1],
            inward: [1, 0, 0],
            len: 0.46,
            color: '#eac08a',
            delay: 1.1,
            lift: 0.004,
        },
    ];
    const TOTAL = FLAPS[FLAPS.length - 1].delay + DURATION;

    const hex = (h, a = 1) => [
        parseInt(h.slice(1, 3), 16) / 255,
        parseInt(h.slice(3, 5), 16) / 255,
        parseInt(h.slice(5, 7), 16) / 255,
        a,
    ];
    const clamp01 = (x) => Math.min(1, Math.max(0, x));
    const easeInOutCubic = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

    // Every surface is a unit quad placed by an origin and two edge vectors.
    function buildScene(t) {
        const quads = [];
        const add = (o, u, v, color, extra) =>
            quads.push(
                Object.assign(
                    {
                        o,
                        u,
                        v,
                        color,
                        border: [0, 0, 0, 0],
                        thick: [0, 0],
                        mode: 0,
                        depthWrite: true,
                    },
                    extra,
                ),
            );

        // Soft contact shadow on the ground (radial fade, no depth write).
        add([-0.95, 0, 0.95], [1.9, 0, 0], [0, 0, -1.9], hex('#79502f', 0.28), {
            mode: 1,
            depthWrite: false,
        });

        // Inside of the box: floor and the two far walls.
        add([-0.5, 0.02, 0.5], [1, 0, 0], [0, 0, -1], hex('#885832'));
        add([-0.5, 0, 0.5], [0, 0, -1], [0, H, 0], hex('#9b683c')); // back-left wall
        add([0.5, 0, -0.5], [-1, 0, 0], [0, H, 0], hex('#71472b')); // back-right wall

        // Outside walls facing the camera.
        add([-0.5, 0, 0.5], [1, 0, 0], [0, H, 0], hex('#c88a49'), {
            border: hex('#b67a3e'),
            thick: [0.01, 0.011],
        });
        add([0.5, 0, 0.5], [0, 0, -1], [0, H, 0], hex('#b77a3e'), {
            border: hex('#a96e36'),
            thick: [0.01, 0.011],
        });

        // Two little marks on the left wall.
        const blue = hex('#1e4d78');
        add([-0.38, 0.18, 0.503], [0.22, 0, 0], [0, 0.035, 0], blue);
        add([-0.38, 0.12, 0.503], [0.15, 0, 0], [0, 0.035, 0], blue);

        // Flaps.
        for (const f of FLAPS) {
            const a = easeInOutCubic(clamp01((t - f.delay) / DURATION)) * OPEN;
            const c = Math.cos(a),
                s = Math.sin(a);
            const v = [
                f.len * c * f.inward[0],
                f.len * (c * f.inward[1] + s),
                f.len * c * f.inward[2],
            ];
            add([f.hinge[0], f.hinge[1] + f.lift, f.hinge[2]], f.u, v, hex(f.color), {
                border: hex('#c88a49'),
                thick: [0.012, 0.012 / (f.len / W)],
            });
        }
        return quads;
    }

    // ---------- Tiny matrix helpers (column-major, like GL) ----------

    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cross = (a, b) => [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ];
    const norm = (a) => {
        const l = Math.hypot(a[0], a[1], a[2]);
        return [a[0] / l, a[1] / l, a[2] / l];
    };

    function mul(a, b) {
        const o = new Array(16).fill(0);
        for (let c = 0; c < 4; c++)
            for (let r = 0; r < 4; r++) {
                let s = 0;
                for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
                o[c * 4 + r] = s;
            }
        return o;
    }

    function lookAt(eye, center, up) {
        const z = norm(sub(eye, center));
        const x = norm(cross(up, z));
        const y = cross(z, x);
        return [
            x[0],
            y[0],
            z[0],
            0,
            x[1],
            y[1],
            z[1],
            0,
            x[2],
            y[2],
            z[2],
            0,
            -dot(x, eye),
            -dot(y, eye),
            -dot(z, eye),
            1,
        ];
    }

    function ortho(hw, hh, n, f) {
        return [
            1 / hw,
            0,
            0,
            0,
            0,
            1 / hh,
            0,
            0,
            0,
            0,
            -2 / (f - n),
            0,
            0,
            0,
            -(f + n) / (f - n),
            1,
        ];
    }

    // Isometric-style camera: 45 degree azimuth, 30 degree elevation.
    const TARGET = [0, 0.55, 0];
    const DIR = [Math.cos(Math.PI / 6) * Math.SQRT1_2, 0.5, Math.cos(Math.PI / 6) * Math.SQRT1_2];
    const FIT_W = 2.3,
        FIT_H = 2.2; // world-space area that must always stay in view

    function viewProj(aspect) {
        let hw, hh;
        if (aspect > FIT_W / FIT_H) {
            hh = FIT_H / 2;
            hw = hh * aspect;
        } else {
            hw = FIT_W / 2;
            hh = hw / aspect;
        }
        const eye = [TARGET[0] + DIR[0] * 5, TARGET[1] + DIR[1] * 5, TARGET[2] + DIR[2] * 5];
        return mul(ortho(hw, hh, 0.1, 20), lookAt(eye, TARGET, [0, 1, 0]));
    }

    // ---------- WebGL ----------

    const VERT = `
    attribute vec2 aPos;
    uniform mat4 uMVP;
    varying vec2 vUv;
    void main() {
      vUv = aPos;
      gl_Position = uMVP * vec4(aPos, 0.0, 1.0);
    }`;

    const FRAG = `
    precision mediump float;
    uniform vec4 uColor;
    uniform vec4 uBorder;
    uniform vec2 uThick;
    uniform float uMode;
    varying vec2 vUv;
    void main() {
      vec4 c = uColor;
      if (uMode > 0.5) {
        c.a *= 1.0 - smoothstep(0.0, 1.0, length(vUv * 2.0 - 1.0));
      } else if (uThick.x > 0.0) {
        vec2 e = min(vUv, 1.0 - vUv);
        if (e.x < uThick.x || e.y < uThick.y) c = uBorder;
      }
      gl_FragColor = vec4(c.rgb * c.a, c.a); // premultiplied alpha
    }`;

    function compile(gl, type, src) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
    }

    function createBox(canvas) {
        const gl = canvas.getContext('webgl', {
            alpha: true,
            antialias: true,
            premultipliedAlpha: true,
        });
        if (!gl) {
            canvas.dataset.webgl = 'unsupported';
            return null;
        }

        let prog,
            loc,
            lastT = 0,
            raf = 0,
            start = null;

        function setup() {
            prog = gl.createProgram();
            gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
            gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
            gl.linkProgram(prog);
            if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
                throw new Error(gl.getProgramInfoLog(prog));
            gl.useProgram(prog);

            const buf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buf);
            gl.bufferData(
                gl.ARRAY_BUFFER,
                new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
                gl.STATIC_DRAW,
            );
            const aPos = gl.getAttribLocation(prog, 'aPos');
            gl.enableVertexAttribArray(aPos);
            gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

            loc = {};
            for (const n of ['uMVP', 'uColor', 'uBorder', 'uThick', 'uMode'])
                loc[n] = gl.getUniformLocation(prog, n);

            gl.enable(gl.DEPTH_TEST);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        }

        function resize() {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
            const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
            if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
            }
            gl.viewport(0, 0, w, h);
        }

        function render(t) {
            lastT = t;
            resize();
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            const vp = viewProj(canvas.width / canvas.height);

            for (const q of buildScene(t)) {
                const n = cross(q.u, q.v);
                const m = [
                    q.u[0],
                    q.u[1],
                    q.u[2],
                    0,
                    q.v[0],
                    q.v[1],
                    q.v[2],
                    0,
                    n[0],
                    n[1],
                    n[2],
                    0,
                    q.o[0],
                    q.o[1],
                    q.o[2],
                    1,
                ];
                gl.uniformMatrix4fv(loc.uMVP, false, new Float32Array(mul(vp, m)));
                gl.uniform4fv(loc.uColor, q.color);
                gl.uniform4fv(loc.uBorder, q.border);
                gl.uniform2fv(loc.uThick, q.thick);
                gl.uniform1f(loc.uMode, q.mode);
                gl.depthMask(q.depthWrite);
                gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            }
            gl.depthMask(true);
        }

        function frame(now) {
            if (start === null) start = now;
            const t = (now - start) / 1000;
            render(Math.min(t, TOTAL));
            raf = t < TOTAL ? requestAnimationFrame(frame) : 0;
        }

        function play() {
            cancelAnimationFrame(raf);
            start = null;
            raf = requestAnimationFrame(frame);
        }

        canvas.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            cancelAnimationFrame(raf);
            raf = 0;
        });
        canvas.addEventListener('webglcontextrestored', () => {
            setup();
            render(lastT);
        });
        if (typeof ResizeObserver !== 'undefined')
            new ResizeObserver(() => {
                if (!raf) render(lastT);
            }).observe(canvas);

        setup();
        return { play, render, TOTAL };
    }

    function init(canvas) {
        const box = createBox(canvas);
        if (!box) return;
        canvas.boxAnimation = box; // canvas.boxAnimation.play() replays it

        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            box.render(TOTAL); // show the open box, no motion
            return;
        }

        box.render(0); // closed box until it scrolls into view
        if (typeof IntersectionObserver === 'undefined') {
            box.play();
            return;
        }
        const io = new IntersectionObserver(
            (entries) => {
                if (entries.some((e) => e.isIntersecting)) {
                    io.disconnect();
                    box.play();
                }
            },
            { threshold: 0.4 },
        );
        io.observe(canvas);
    }

    if (typeof document !== 'undefined') {
        const go = () => document.querySelectorAll('canvas.box-canvas').forEach(init);
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);
        else go();
    }

    // Lets the geometry be checked from Node.
    if (typeof module !== 'undefined') module.exports = { buildScene, viewProj, TOTAL };
})();
