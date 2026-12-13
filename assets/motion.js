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
            if (reduced || !obs) {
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

    function init() {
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

        refreshScrollAnimations();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
