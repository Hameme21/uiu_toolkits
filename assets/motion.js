/* ==========================================================================
   UIU TOOLKITS — Transition & Scroll Motion Engine
   Smooth Scroll Progress · IntersectionObserver Stagger Reveals · Scroll-3D Sync
   ========================================================================== */
(function () {
    'use strict';

    function prefersReducedMotion() {
        return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    let scrollObserver = null;
    let lastScrollY = window.scrollY || 0;
    let progressBarEl = null;
    let scrollTopBtnEl = null;
    let rafPending = false;

    const REVEAL_SELECTOR = [
        '.page-header',
        '.uiu-3d-stage',
        '.today-section-card',
        '.dash-hero',
        '.dash-kpi-strip .kpi-tile',
        '.card',
        '.section-box',
        '.trimester-planner-card',
        '.dash-card',
        '.tri-card',
        '.course-plan-item',
        '.multi-sem-row',
        '.table-scroll',
        '.calendar-wrapper',
        '.disclaimer-box'
    ].join(', ');

    function setupScrollProgressAndBackToTop() {
        const topbar = document.querySelector('.app-topbar');
        if (topbar && !document.getElementById('scrollProgressBar')) {
            progressBarEl = document.createElement('div');
            progressBarEl.id = 'scrollProgressBar';
            progressBarEl.className = 'scroll-progress-bar';
            progressBarEl.setAttribute('aria-hidden', 'true');
            topbar.appendChild(progressBarEl);
        } else {
            progressBarEl = document.getElementById('scrollProgressBar');
        }

        if (!document.getElementById('scrollTopPill')) {
            scrollTopBtnEl = document.createElement('button');
            scrollTopBtnEl.id = 'scrollTopPill';
            scrollTopBtnEl.type = 'button';
            scrollTopBtnEl.className = 'scroll-top-pill';
            scrollTopBtnEl.setAttribute('aria-label', 'Back to top');
            scrollTopBtnEl.title = 'Back to top';
            scrollTopBtnEl.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="18 15 12 9 6 15"/></svg><span>Top</span>';
            scrollTopBtnEl.addEventListener('click', () => {
                window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
            });
            document.body.appendChild(scrollTopBtnEl);
        } else {
            scrollTopBtnEl = document.getElementById('scrollTopPill');
        }
    }

    function updateScrollUI() {
        rafPending = false;
        const y = window.scrollY || window.pageYOffset || 0;
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const progress = Math.min(1, Math.max(0, y / maxScroll));

        if (progressBarEl) {
            progressBarEl.style.transform = `scaleX(${progress.toFixed(4)})`;
            progressBarEl.style.opacity = y > 8 ? '1' : '0';
        }

        if (scrollTopBtnEl) {
            scrollTopBtnEl.classList.toggle('is-visible', y > 340);
        }

        // Physical scroll-velocity coupling to active Blender 3D stages
        const deltaY = y - lastScrollY;
        lastScrollY = y;
        if (!prefersReducedMotion() && Math.abs(deltaY) > 1 && typeof window.uiuApplyScrollPhysics3D === 'function') {
            window.uiuApplyScrollPhysics3D(deltaY);
        }
    }

    function onWindowScroll() {
        if (!rafPending) {
            rafPending = true;
            requestAnimationFrame(updateScrollUI);
        }
    }

    function ensureObserver() {
        if (scrollObserver || !('IntersectionObserver' in window)) return scrollObserver;
        scrollObserver = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    const el = entry.target;
                    el.classList.add('is-revealed');
                    if (el.classList.contains('uiu-3d-stage') && typeof window.uiuTrigger3DAppear === 'function') {
                        window.uiuTrigger3DAppear(el);
                    }
                    scrollObserver.unobserve(el);
                }
            });
        }, {
            threshold: 0.06,
            rootMargin: '0px 0px -24px 0px'
        });
        return scrollObserver;
    }

    function refreshScrollAnimations() {
        const activeSection = document.querySelector('.tool-section.active');
        if (!activeSection) return;

        const reduced = prefersReducedMotion();
        const nodes = activeSection.querySelectorAll(REVEAL_SELECTOR);
        const obs = ensureObserver();
        const viewportH = window.innerHeight || 800;

        let staggerIdx = 0;
        nodes.forEach((el) => {
            if (reduced || !obs || el.classList.contains('roadmap-sem-card')) {
                el.classList.add('scroll-reveal', 'is-revealed');
                el.style.removeProperty('--reveal-delay');
                return;
            }

            // Reset when switching back into view cleanly so tab transitions feel fresh
            const rect = el.getBoundingClientRect();
            el.classList.add('scroll-reveal');

            if (rect.top < viewportH * 0.94 && rect.bottom > 0) {
                // In viewport at tab open: brisk staggered reveal
                const delayMs = Math.min(staggerIdx * 36, 200);
                el.style.setProperty('--reveal-delay', `${delayMs}ms`);
                staggerIdx++;
                el.classList.remove('is-revealed');
                requestAnimationFrame(() => {
                    requestAnimationFrame(() => {
                        el.classList.add('is-revealed');
                    });
                });
            } else {
                // Below the fold: animate smoothly on scroll entry
                el.classList.remove('is-revealed');
                const delayMs = Math.min((staggerIdx % 4) * 40, 140);
                el.style.setProperty('--reveal-delay', `${delayMs}ms`);
                staggerIdx++;
                obs.observe(el);
            }
        });

        // Reset scroll bar on view switch
        requestAnimationFrame(updateScrollUI);
    }

    function prepareBlankRevealState() {
        const activeSection = document.querySelector('.tool-section.active');
        if (!activeSection || prefersReducedMotion()) return;
        const nodes = activeSection.querySelectorAll(REVEAL_SELECTOR);
        nodes.forEach((el) => {
            el.classList.add('scroll-reveal');
            el.classList.remove('is-revealed');
            el.style.removeProperty('--reveal-delay');
        });
    }

    function releaseBlankRevealGate() {
        if (window.__uiuRevealFailsafe) {
            clearTimeout(window.__uiuRevealFailsafe);
            window.__uiuRevealFailsafe = null;
        }

        // Pre-mark reveal targets cleanly while page is still blank so nothing flashes visible
        prepareBlankRevealState();

        const activeSection = document.querySelector('.tool-section.active');
        if (activeSection && !prefersReducedMotion()) {
            activeSection.style.animation = 'none';
            void activeSection.offsetHeight;
            activeSection.style.animation = '';
        }

        document.body.classList.remove('uiu-await-reveal');

        if (typeof window.uiuRefresh3DViewports === 'function') {
            window.uiuRefresh3DViewports();
        }
        refreshScrollAnimations();
    }

    function init3DLoader() {
        const overlay = document.getElementById('uiu-3d-loader');
        if (!overlay) {
            releaseBlankRevealGate();
            return;
        }

        const fillEl = document.getElementById('loaderProgressFill');
        const pctEl = document.getElementById('loaderProgressPct');
        const statusEl = document.getElementById('loaderStatusText');
        const skipBtn = document.getElementById('loaderSkipBtn');

        let dismissed = false;
        let rafId = null;

        function finishLoader(immediate = false) {
            if (dismissed) return;
            dismissed = true;
            if (rafId) cancelAnimationFrame(rafId);

            if (fillEl) fillEl.style.width = '100%';
            if (pctEl) pctEl.textContent = '100%';
            if (statusEl) statusEl.textContent = 'Workspace ready';

            if (!prefersReducedMotion() && typeof window.uiuTriggerLoader3DExit === 'function') {
                window.uiuTriggerLoader3DExit();
            }

            const preDelay = (immediate || prefersReducedMotion()) ? 0 : 70;
            const exitDelay = prefersReducedMotion() ? 30 : 340;
            const blankBeatDelay = (immediate || prefersReducedMotion()) ? 0 : 50;

            setTimeout(() => {
                overlay.classList.add('is-exiting');
                setTimeout(() => {
                    overlay.classList.add('is-hidden');
                    const loaderStage = overlay.querySelector('.uiu-3d-stage[data-loader="true"]');
                    if (loaderStage && loaderStage._uiuViewport) {
                        loaderStage._uiuViewport.setVisible(false);
                    }
                    // Brief full-blank-page beat before cards & shell animate in from opacity: 0
                    setTimeout(releaseBlankRevealGate, blankBeatDelay);
                }, exitDelay);
            }, preDelay);
        }

        function runSequence() {
            dismissed = false;
            if (!prefersReducedMotion()) {
                document.body.classList.add('uiu-await-reveal');
                prepareBlankRevealState();
            }
            overlay.classList.remove('is-hidden', 'is-exiting');

            const loaderStage = overlay.querySelector('.uiu-3d-stage[data-loader="true"]');
            if (loaderStage && loaderStage._uiuViewport) {
                loaderStage._uiuViewport.setVisible(true);
            }

            const duration = prefersReducedMotion() ? 140 : 1150;
            const start = performance.now();

            function step(now) {
                if (dismissed) return;
                const elapsed = now - start;
                const raw = Math.min(1, elapsed / duration);
                const eased = 1 - Math.pow(1 - raw, 3);
                const pct = Math.min(100, Math.round(eased * 100));

                if (fillEl) fillEl.style.width = pct + '%';
                if (pctEl) pctEl.textContent = pct + '%';
                if (statusEl) {
                    if (pct < 38) statusEl.textContent = 'Loading Fall 2026 schedule...';
                    else if (pct < 82) statusEl.textContent = 'Calibrating 3D physics...';
                    else statusEl.textContent = 'Workspace ready';
                }

                if (raw < 1) {
                    rafId = requestAnimationFrame(step);
                } else {
                    finishLoader();
                }
            }
            rafId = requestAnimationFrame(step);
        }

        if (skipBtn) {
            skipBtn.onclick = () => finishLoader(true);
        }
        window.replay3DLoader = runSequence;
        runSequence();
    }

    function init() {
        init3DLoader();
        setupScrollProgressAndBackToTop();
        window.addEventListener('scroll', onWindowScroll, { passive: true });
        window.addEventListener('resize', onWindowScroll, { passive: true });
        window.uiuRefreshScrollAnimations = refreshScrollAnimations;

        // Observe dynamic children inserted inside active views (e.g., Search results, Most Used Tools, Course Planner cards)
        const mainContainer = document.querySelector('.container');
        if (mainContainer && 'MutationObserver' in window) {
            let debounceTimer = null;
            const domWatcher = new MutationObserver((mutations) => {
                const hasAddedElements = mutations.some(m => m.addedNodes && m.addedNodes.length > 0);
                if (!hasAddedElements) return;
                clearTimeout(debounceTimer);
                debounceTimer = setTimeout(() => {
                    if (document.body.classList.contains('uiu-await-reveal')) return;
                    const active = document.querySelector('.tool-section.active');
                    if (!active) return;
                    const unrevealed = active.querySelectorAll(`${REVEAL_SELECTOR}`);
                    const obs = ensureObserver();
                    unrevealed.forEach((el, i) => {
                        if (el.classList.contains('scroll-reveal')) return;
                        el.classList.add('scroll-reveal');
                        if (prefersReducedMotion() || !obs) {
                            el.classList.add('is-revealed');
                            return;
                        }
                        const rect = el.getBoundingClientRect();
                        el.style.setProperty('--reveal-delay', `${Math.min((i % 5) * 35, 160)}ms`);
                        if (rect.top < (window.innerHeight || 800) * 0.96) {
                            requestAnimationFrame(() => el.classList.add('is-revealed'));
                        } else {
                            obs.observe(el);
                        }
                    });
                }, 40);
            });
            domWatcher.observe(mainContainer, { childList: true, subtree: true });
        }

        if (!document.getElementById('uiu-3d-loader') || prefersReducedMotion()) {
            refreshScrollAnimations();
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
