/* ==========================================================================
   UIU TOOLKITS — Blender 3D + Damped Harmonic Spring Physics Runtime
   ========================================================================== */
(function () {
    'use strict';

    const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js';
    const GLTF_CDN = 'https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/loaders/GLTFLoader.js';

    let threePromise = null;
    let inlineBundlePromise = null;
    const activeViewports = new Set();

    function prefersReducedMotion() {
        return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function canUseWebGL() {
        try {
            const canvas = document.createElement('canvas');
            return !!(window.WebGLRenderingContext && (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')));
        } catch (e) {
            return false;
        }
    }

    function loadScript(src) {
        return new Promise((resolve, reject) => {
            const existing = document.querySelector(`script[src="${src}"]`);
            if (existing) {
                if (existing.dataset.loaded === '1') return resolve();
                existing.addEventListener('load', resolve, { once: true });
                existing.addEventListener('error', reject, { once: true });
                return;
            }
            const s = document.createElement('script');
            s.src = src;
            s.async = true;
            s.crossOrigin = 'anonymous';
            s.onload = () => {
                s.dataset.loaded = '1';
                resolve();
            };
            s.onerror = () => reject(new Error('Failed to load ' + src));
            document.head.appendChild(s);
        });
    }

    function ensureThreeLoaded() {
        if (window.THREE && window.THREE.GLTFLoader) {
            return Promise.resolve(window.THREE);
        }
        if (!threePromise) {
            threePromise = loadScript(THREE_CDN)
                .then(() => loadScript(GLTF_CDN))
                .then(() => {
                    if (!window.THREE || !window.THREE.GLTFLoader) {
                        throw new Error('THREE.GLTFLoader unavailable');
                    }
                    return window.THREE;
                });
        }
        return threePromise;
    }

    function ensureInlineModelsLoaded() {
        if (window.UIU_GLB_DATA) return Promise.resolve(window.UIU_GLB_DATA);
        if (!inlineBundlePromise) {
            inlineBundlePromise = new Promise((resolve, reject) => {
                const s = document.createElement('script');
                s.src = 'assets/models-inline.js';
                s.async = true;
                s.onload = () => window.UIU_GLB_DATA ? resolve(window.UIU_GLB_DATA) : reject(new Error('Missing UIU_GLB_DATA'));
                s.onerror = () => reject(new Error('Failed to load offline GLB fallback'));
                document.head.appendChild(s);
            });
        }
        return inlineBundlePromise;
    }

    function base64ToArrayBuffer(b64) {
        const binary = atob(b64);
        const len = binary.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return bytes.buffer;
    }

    async function loadBlenderGLB(modelName) {
        const THREE = await ensureThreeLoaded();
        const loader = new THREE.GLTFLoader();

        // Try direct relative .glb over HTTP/HTTPS first (zero up-front inline cost)
        if (window.location.protocol !== 'file:') {
            try {
                const url = `assets/models/${modelName}.glb`;
                const gltf = await new Promise((resolve, reject) => {
                    loader.load(url, resolve, undefined, reject);
                });
                return gltf.scene;
            } catch (err) {
                // Fall through to offline inline bundle
            }
        }

        // Offline / file:// fallback: parse exact Blender GLB binary directly
        const dataMap = await ensureInlineModelsLoaded();
        const b64 = dataMap && dataMap[modelName];
        if (!b64) throw new Error('Unknown model: ' + modelName);
        const buf = base64ToArrayBuffer(b64);
        return await new Promise((resolve, reject) => {
            loader.parse(buf, '', (gltf) => resolve(gltf.scene), reject);
        });
    }

    // Damped Harmonic Spring Integrator: x'' = k*(target - x) - c*v
    function stepSpring(state, key, target, stiffness, damping, dt) {
        const val = state[key];
        const velKey = key + 'Vel';
        const vel = state[velKey] || 0;
        const accel = stiffness * (target - val) - damping * vel;
        const nextVel = vel + accel * dt;
        const nextVal = val + nextVel * dt;
        state[key] = nextVal;
        state[velKey] = nextVel;
    }

    function renderFallbackSVG(container, modelName) {
        const svgs = {
            'academic-orrery': `
                <svg viewBox="0 0 180 180" class="uiu-3d-fallback-svg" aria-hidden="true">
                    <defs>
                        <radialGradient id="orreryCore" cx="35%" cy="35%" r="65%">
                            <stop offset="0%" stop-color="#334155"/>
                            <stop offset="100%" stop-color="#0f172a"/>
                        </radialGradient>
                    </defs>
                    <g fill="none" stroke-linecap="round">
                        <ellipse cx="90" cy="90" rx="68" ry="26" transform="rotate(-28 90 90)" stroke="currentColor" stroke-opacity="0.35" stroke-width="2.5"/>
                        <ellipse cx="90" cy="90" rx="52" ry="20" transform="rotate(42 90 90)" stroke="#ea580c" stroke-opacity="0.88" stroke-width="3"/>
                        <circle cx="90" cy="90" r="24" fill="url(#orreryCore)" stroke="currentColor" stroke-opacity="0.25" stroke-width="1.5"/>
                        <ellipse cx="90" cy="90" rx="25" ry="7" stroke="#94a3b8" stroke-width="1.8"/>
                        <circle cx="144" cy="60" r="7" fill="#f97316"/>
                        <circle cx="53" cy="126" r="4.5" fill="#94a3b8"/>
                    </g>
                </svg>`,
            'schedule-stack': `
                <svg viewBox="0 0 160 120" class="uiu-3d-fallback-svg" aria-hidden="true">
                    <g transform="translate(80,60)">
                        <rect x="-46" y="10" width="92" height="22" rx="6" transform="skewX(-18)" fill="#291b12" stroke="#574032"/>
                        <rect x="-46" y="-8" width="92" height="22" rx="6" transform="skewX(-18)" fill="#432c1d" stroke="#ea580c"/>
                        <rect x="-46" y="-26" width="92" height="22" rx="6" transform="skewX(-18)" fill="#fff7ed" stroke="#fed7aa"/>
                        <rect x="-34" y="-19" width="38" height="4" rx="2" transform="skewX(-18)" fill="#ea580c"/>
                    </g>
                </svg>`,
            'chrono-prism': `
                <svg viewBox="0 0 140 140" class="uiu-3d-fallback-svg" aria-hidden="true">
                    <ellipse cx="70" cy="70" rx="54" ry="20" transform="rotate(-30 70 70)" fill="none" stroke="#ea580c" stroke-width="3"/>
                    <rect x="44" y="44" width="52" height="52" rx="14" fill="#291b12" stroke="#574032" stroke-width="2"/>
                    <circle cx="116" cy="43" r="5" fill="#f97316"/>
                </svg>`
        };
        const slot = container.querySelector('.uiu-3d-canvas-host');
        if (slot) {
            slot.innerHTML = svgs[modelName] || svgs['academic-orrery'];
        }
    }

    class Spring3DViewport {
        constructor(container) {
            this.container = container;
            this.modelName = container.dataset.model || 'academic-orrery';
            this.isLoaderStage = container.dataset.loader === 'true';
            this.host = container.querySelector('.uiu-3d-canvas-host');
            this.themeMode = document.body.classList.contains('dark-mode') ? 'dark' : (document.body.classList.contains('orange-mode') ? 'orange' : 'light');
            this.isVisible = false;
            this.isLoaded = false;
            this.isHovering = false;
            this.isDragging = false;
            this.dragMoved = false;
            this.disposed = false;
            this.rafId = null;
            this.lastTime = 0;
            this.elapsed = 0;

            // Default resting isometric orientation matching industrial aesthetic
            this.restX = this.modelName === 'schedule-stack' ? 0.42 : 0.28;
            this.restY = this.modelName === 'schedule-stack' ? -0.52 : -0.45;

            this.physics = {
                rotX: this.restX, rotXVel: 0,
                rotY: this.restY, rotYVel: 0,
                targetTiltX: 0,
                targetTiltY: 0,
                scale: 1, scaleVel: 0,
                appearScale: 1, appearScaleVel: 0,
                bounceY: 0, bounceYVel: 0,
                spread: 0, spreadVel: 0,
                orbitBoost: 0, orbitBoostVel: 0
            };

            this.parts = {};
            this.lastPointer = { x: 0, y: 0, t: 0 };

            this.setupAccessibilityAndInput();
        }

        setupAccessibilityAndInput() {
            this.container.setAttribute('tabindex', '0');
            if (!this.container.getAttribute('role')) {
                this.container.setAttribute('role', 'img');
            }

            this.container.addEventListener('pointerenter', () => {
                this.isHovering = true;
            });

            this.container.addEventListener('pointermove', (e) => {
                const rect = this.container.getBoundingClientRect();
                if (!rect.width || !rect.height) return;
                const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
                const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;

                if (this.isDragging) {
                    const dx = e.clientX - this.lastPointer.x;
                    const dy = e.clientY - this.lastPointer.y;
                    if (Math.abs(dx) + Math.abs(dy) > 2) this.dragMoved = true;

                    const dt = Math.max(0.008, (performance.now() - this.lastPointer.t) / 1000);
                    this.physics.rotY += dx * 0.011;
                    this.physics.rotX += dy * 0.011;
                    // Capture angular velocity for realistic inertia after release
                    this.physics.rotYVel = THREE_CLAMP((dx * 0.011) / dt, -10, 10);
                    this.physics.rotXVel = THREE_CLAMP((dy * 0.011) / dt, -8, 8);

                    this.lastPointer = { x: e.clientX, y: e.clientY, t: performance.now() };
                } else {
                    // Subtle cursor-following spring target
                    this.physics.targetTiltY = nx * 0.28;
                    this.physics.targetTiltX = ny * 0.22;
                }
            });

            this.container.addEventListener('pointerdown', (e) => {
                this.isDragging = true;
                this.dragMoved = false;
                this.lastPointer = { x: e.clientX, y: e.clientY, t: performance.now() };
                if (this.container.setPointerCapture) {
                    try { this.container.setPointerCapture(e.pointerId); } catch (_) {}
                }
                this.physics.scaleVel -= 0.9;
            });

            const endDrag = (e) => {
                if (!this.isDragging) return;
                this.isDragging = false;
                if (this.container.releasePointerCapture && e && e.pointerId !== undefined) {
                    try { this.container.releasePointerCapture(e.pointerId); } catch (_) {}
                }
                if (!this.dragMoved) {
                    this.triggerClickPulse();
                }
            };

            this.container.addEventListener('pointerup', endDrag);
            this.container.addEventListener('pointercancel', endDrag);

            this.container.addEventListener('pointerleave', () => {
                this.isHovering = false;
                this.isDragging = false;
                this.physics.targetTiltX = 0;
                this.physics.targetTiltY = 0;
            });

            this.container.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    this.triggerClickPulse();
                } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    this.physics.rotYVel -= 3.2;
                } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    this.physics.rotYVel += 3.2;
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    this.physics.rotXVel -= 2.4;
                } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    this.physics.rotXVel += 2.4;
                }
            });
        }

        triggerClickPulse() {
            // Controlled physical bounce + orbital velocity boost
            this.physics.bounceYVel += 1.65;
            this.physics.scaleVel += 1.35;
            this.physics.rotYVel += 2.8;
            this.physics.orbitBoost = Math.min(4.0, this.physics.orbitBoost + 2.4);
        }

        triggerAppearAnimation() {
            if (prefersReducedMotion()) {
                this.physics.appearScale = 1;
                this.physics.appearScaleVel = 0;
                return;
            }
            this.physics.appearScale = 0.44;
            this.physics.appearScaleVel = 2.4;
            this.physics.rotY = this.restY - 1.05;
            this.physics.rotYVel = 4.2;
            this.physics.rotX = this.restX + 0.35;
            this.physics.rotXVel = -1.2;
            this.physics.bounceY = -0.28;
            this.physics.bounceYVel = 1.65;
            this.physics.orbitBoost = Math.min(3.4, this.physics.orbitBoost + 2.2);
        }

        async init() {
            if (this.isLoaded || this.disposed) return;
            if (!canUseWebGL()) {
                renderFallbackSVG(this.container, this.modelName);
                return;
            }

            try {
                const THREE = await ensureThreeLoaded();
                if (this.disposed) return;

                const width = Math.max(80, this.host.clientWidth || 240);
                const height = Math.max(80, this.host.clientHeight || 200);

                this.renderer = new THREE.WebGLRenderer({
                    antialias: true,
                    alpha: true,
                    powerPreference: 'high-performance'
                });
                this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
                this.renderer.setSize(width, height, false);
                if (THREE.sRGBEncoding) this.renderer.outputEncoding = THREE.sRGBEncoding;
                if (THREE.ACESFilmicToneMapping) {
                    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
                    this.renderer.toneMappingExposure = 1.15;
                }

                this.host.innerHTML = '';
                this.renderer.domElement.className = 'uiu-3d-canvas';
                this.host.appendChild(this.renderer.domElement);

                this.scene = new THREE.Scene();
                this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
                this.camera.position.set(0, 0.25, this.isLoaderStage ? 4.7 : (this.modelName === 'academic-orrery' ? 5.6 : 4.2));
                this.camera.lookAt(0, 0, 0);

                // Three-point studio lighting calibrated for metallic + ceramic PBR
                this.ambientLight = new THREE.AmbientLight(0xffffff, 0.72);
                this.scene.add(this.ambientLight);

                this.keyLight = new THREE.DirectionalLight(0xffffff, 1.55);
                this.keyLight.position.set(4, 6, 5);
                this.scene.add(this.keyLight);

                this.fillLight = new THREE.DirectionalLight(0x93c5fd, 0.85);
                this.fillLight.position.set(-5, 1.5, 3);
                this.scene.add(this.fillLight);

                this.rimLight = new THREE.DirectionalLight(0x6366f1, 1.1);
                this.rimLight.position.set(-2, -3, -4);
                this.scene.add(this.rimLight);

                this.updateThemeLights(this.themeMode);

                const modelScene = await loadBlenderGLB(this.modelName);
                if (this.disposed) return;

                // Normalize scale & center cleanly
                const box = new THREE.Box3().setFromObject(modelScene);
                const size = new THREE.Vector3();
                const center = new THREE.Vector3();
                box.getSize(size);
                box.getCenter(center);
                modelScene.position.sub(center);

                const maxDim = Math.max(size.x, size.y, size.z) || 1;
                const targetSize = this.modelName === 'academic-orrery' ? 2.55 : 2.05;
                const normScale = targetSize / maxDim;

                this.pivotGroup = new THREE.Group();
                this.modelGroup = new THREE.Group();
                this.modelGroup.scale.setScalar(normScale);
                this.modelGroup.add(modelScene);
                this.pivotGroup.add(this.modelGroup);

                // Add outer architectural precision halo when running as the 3D Loader centerpiece
                if (this.isLoaderStage) {
                    const haloGeo = new THREE.TorusGeometry(1.52, 0.022, 14, 72);
                    const haloMat = new THREE.MeshStandardMaterial({
                        color: 0xea580c,
                        metalness: 0.85,
                        roughness: 0.22
                    });
                    this.loaderHaloMesh = new THREE.Mesh(haloGeo, haloMat);
                    this.loaderHaloMesh.rotation.set(Math.PI * 0.38, Math.PI * 0.16, 0);
                    this.pivotGroup.add(this.loaderHaloMesh);
                }

                this.scene.add(this.pivotGroup);

                // Index named Blender nodes for per-part orbital/stack physics
                modelScene.traverse((obj) => {
                    if (obj.name) {
                        this.parts[obj.name] = obj;
                        obj.userData.basePos = obj.position.clone();
                        obj.userData.baseRot = obj.rotation.clone();
                    }
                });

                this.isLoaded = true;
                this.container.classList.add('is-ready');
                const parentViewport = this.container.closest('.loader-3d-viewport');
                if (parentViewport) parentViewport.classList.add('has-webgl');
                this.resize();
                this.triggerAppearAnimation();
                this.renderFrame(0.016);
                if (this.isVisible && !prefersReducedMotion()) {
                    this.startLoop();
                }
            } catch (err) {
                console.warn('3D fallback active for ' + this.modelName + ':', err);
                renderFallbackSVG(this.container, this.modelName);
            }
        }

        updateThemeLights(themeMode) {
            const mode = typeof themeMode === 'string' ? themeMode : (themeMode ? 'dark' : 'light');
            this.themeMode = mode;
            if (!this.ambientLight) return;
            if (mode === 'dark') {
                this.ambientLight.intensity = 0.72;
                this.keyLight.intensity = 1.85;
                this.fillLight.color.setHex(0xfed7aa);
                this.fillLight.intensity = 0.92;
                this.rimLight.color.setHex(0xfb923c);
                this.rimLight.intensity = 1.45;
            } else {
                this.ambientLight.intensity = 0.88;
                this.keyLight.intensity = 1.58;
                this.fillLight.color.setHex(0xffedd5);
                this.fillLight.intensity = 0.94;
                this.rimLight.color.setHex(0xf97316);
                this.rimLight.intensity = 1.15;
            }
        }

        resize() {
            if (!this.renderer || !this.camera || !this.host) return;
            const w = this.host.clientWidth;
            const h = this.host.clientHeight;
            if (w <= 0 || h <= 0) return;
            this.camera.aspect = w / h;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(w, h, false);
        }

        setVisible(visible) {
            const wasVisible = this.isVisible;
            this.isVisible = visible;
            if (visible) {
                if (!this.isLoaded) {
                    this.init();
                } else {
                    this.resize();
                    if (!wasVisible) {
                        this.triggerAppearAnimation();
                    }
                    if (!prefersReducedMotion()) {
                        this.startLoop();
                    } else {
                        this.renderFrame(0.016);
                    }
                }
            } else {
                this.stopLoop();
            }
        }

        startLoop() {
            if (this.rafId || !this.isLoaded || document.hidden) return;
            this.lastTime = performance.now();
            const tick = (now) => {
                if (!this.isVisible || document.hidden || this.disposed) {
                    this.rafId = null;
                    return;
                }
                const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
                this.lastTime = now;
                this.renderFrame(dt);
                this.rafId = requestAnimationFrame(tick);
            };
            this.rafId = requestAnimationFrame(tick);
        }

        stopLoop() {
            if (this.rafId) {
                cancelAnimationFrame(this.rafId);
                this.rafId = null;
            }
        }

        renderFrame(dt) {
            if (!this.renderer || !this.scene || !this.camera || !this.pivotGroup) return;

            const reduced = prefersReducedMotion();
            if (!reduced) {
                this.elapsed += dt;
            }

            // Spring targets
            const idleSwayY = (!reduced && !this.isDragging) ? Math.sin(this.elapsed * 0.55) * 0.14 : 0;
            const idleSwayX = (!reduced && !this.isDragging) ? Math.cos(this.elapsed * 0.42) * 0.06 : 0;
            const targetRotX = this.restX + idleSwayX + this.physics.targetTiltX;
            const targetRotY = this.restY + idleSwayY + this.physics.targetTiltY;
            const targetScale = this.isHovering ? 1.05 : 1.0;
            const targetSpread = this.isHovering ? 1.0 : 0.0;

            if (!this.isDragging) {
                stepSpring(this.physics, 'rotX', targetRotX, 42, 7.5, dt);
                stepSpring(this.physics, 'rotY', targetRotY, 36, 6.2, dt);
            }
            stepSpring(this.physics, 'scale', targetScale, 190, 16, dt);
            stepSpring(this.physics, 'appearScale', 1.0, 110, 13, dt);
            stepSpring(this.physics, 'bounceY', 0, 140, 11, dt);
            stepSpring(this.physics, 'spread', targetSpread, 120, 14, dt);
            stepSpring(this.physics, 'orbitBoost', 0, 12, 5.5, dt);

            const microFloat = !reduced ? Math.sin(this.elapsed * 1.35) * 0.045 : 0;
            this.pivotGroup.rotation.x = this.physics.rotX;
            this.pivotGroup.rotation.y = this.physics.rotY;
            this.pivotGroup.position.y = microFloat + this.physics.bounceY;
            this.pivotGroup.scale.setScalar(Math.max(0.35, this.physics.scale * this.physics.appearScale));

            // Sub-part kinetic physics per Blender model
            const spinFactor = (this.isLoaderStage ? 1.85 : 1) + Math.max(0, this.physics.orbitBoost);
            if (!reduced) {
                if (this.loaderHaloMesh) {
                    this.loaderHaloMesh.rotation.z += dt * 1.15 * spinFactor;
                    this.loaderHaloMesh.rotation.y += dt * 0.45;
                }
                if (this.modelName === 'academic-orrery') {
                    if (this.parts.RingInner) {
                        this.parts.RingInner.rotation.z += dt * 0.48 * spinFactor;
                    }
                    if (this.parts.RingOuter) {
                        this.parts.RingOuter.rotation.z -= dt * 0.28 * spinFactor;
                    }
                    if (this.parts.SatellitePivot) {
                        this.parts.SatellitePivot.rotation.z += dt * 0.72 * spinFactor;
                    }
                    if (this.parts.CoreSphere) {
                        this.parts.CoreSphere.rotation.y += dt * 0.25 * spinFactor;
                    }
                } else if (this.modelName === 'schedule-stack') {
                    ['Slab_0', 'Slab_1', 'Slab_2'].forEach((name, idx) => {
                        const slab = this.parts[name];
                        if (!slab || !slab.userData.basePos) return;
                        const dir = idx - 1; // -1, 0, +1
                        const spreadOffset = dir * 0.16 * this.physics.spread;
                        const floatOffset = Math.sin(this.elapsed * 1.5 + idx * 0.9) * 0.025;
                        slab.position.z = slab.userData.basePos.z + spreadOffset + floatOffset;
                        slab.rotation.z = slab.userData.baseRot.z + dir * 0.14 * this.physics.spread;
                    });
                } else if (this.modelName === 'chrono-prism') {
                    if (this.parts.DialRing) {
                        this.parts.DialRing.rotation.z += dt * 0.52 * spinFactor;
                    }
                }
            }

            this.renderer.render(this.scene, this.camera);
        }
    }

    function THREE_CLAMP(v, min, max) {
        return Math.max(min, Math.min(max, v));
    }

    function initAllStages() {
        const stages = document.querySelectorAll('.uiu-3d-stage[data-model]');
        if (!stages.length) return;

        const io = ('IntersectionObserver' in window)
            ? new IntersectionObserver((entries) => {
                entries.forEach((entry) => {
                    const vp = entry.target._uiuViewport;
                    if (vp) vp.setVisible(entry.isIntersecting && entry.target.offsetParent !== null);
                });
            }, { threshold: 0.05 })
            : null;

        stages.forEach((stage) => {
            if (stage._uiuViewport) return;
            const vp = new Spring3DViewport(stage);
            stage._uiuViewport = vp;
            activeViewports.add(vp);
            if (vp.isLoaderStage) {
                vp.setVisible(true);
            } else if (io) {
                io.observe(stage);
            } else {
                vp.setVisible(stage.offsetParent !== null);
            }
        });

        // Trigger exit velocity burst on loader 3D stage right before dismiss
        window.uiuTriggerLoader3DExit = function () {
            activeViewports.forEach((vp) => {
                if (vp.isLoaderStage) {
                    vp.physics.orbitBoost = 4.5;
                    vp.physics.rotYVel += 6.0;
                    vp.physics.scaleVel += 2.2;
                }
            });
        };

        // Sync visibility on tab switch (when .tool-section toggles display)
        window.uiuRefresh3DViewports = function () {
            activeViewports.forEach((vp) => {
                const isActuallyShown = vp.container.offsetParent !== null;
                vp.setVisible(isActuallyShown);
            });
        };

        // Couple page scroll momentum to active Blender 3D objects
        window.uiuApplyScrollPhysics3D = function (deltaY) {
            if (prefersReducedMotion()) return;
            const impulse = THREE_CLAMP(deltaY * 0.015, -1.6, 1.6);
            activeViewports.forEach((vp) => {
                if (!vp.isVisible || !vp.isLoaded || vp.isDragging) return;
                vp.physics.rotXVel = THREE_CLAMP(vp.physics.rotXVel + impulse * 0.85, -4.5, 4.5);
                vp.physics.rotYVel = THREE_CLAMP(vp.physics.rotYVel + impulse * 0.45, -4.5, 4.5);
                vp.physics.orbitBoost = Math.min(2.2, vp.physics.orbitBoost + Math.abs(impulse) * 0.35);
            });
        };

        // Trigger physical 3D appearing animation for a specific container
        window.uiuTrigger3DAppear = function (stageEl) {
            if (stageEl && stageEl._uiuViewport) {
                stageEl._uiuViewport.triggerAppearAnimation();
            }
        };

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                activeViewports.forEach(vp => vp.stopLoop());
            } else {
                window.uiuRefresh3DViewports();
            }
        });

        window.addEventListener('resize', () => {
            activeViewports.forEach(vp => {
                if (vp.isVisible) vp.resize();
            });
        });

        // Watch body.dark-mode and body.orange-mode class changes to adapt 3D studio lighting
        const mo = new MutationObserver(() => {
            const mode = document.body.classList.contains('dark-mode')
                ? 'dark'
                : (document.body.classList.contains('orange-mode') ? 'orange' : 'light');
            activeViewports.forEach(vp => vp.updateThemeLights(mode));
        });
        mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initAllStages);
    } else {
        initAllStages();
    }
})();
