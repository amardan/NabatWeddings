document.addEventListener('DOMContentLoaded', () => {

    // Pre-fill contact inquiry fields from URL query parameters (?package=... & ?location=...)
    function applyContactContextFromQuery(searchStr) {
        if (!searchStr) return;
        const params = new URLSearchParams(searchStr.includes('?') ? searchStr.split('?')[1].split('#')[0] : searchStr);
        const pkg = params.get('package');
        const loc = params.get('location');
        const locationInput = document.getElementById('wedding_location');
        const msgTextarea = document.getElementById('message');

        if (loc && locationInput && !locationInput.value) {
            locationInput.value = loc;
        }
        if (msgTextarea && !msgTextarea.value) {
            if (pkg && loc) {
                msgTextarea.value = `Hello Elmira, we are interested in ${pkg} for our wedding in ${loc}. `;
            } else if (pkg) {
                msgTextarea.value = `Hello Elmira, we are interested in ${pkg} collection for our upcoming wedding. `;
            } else if (loc) {
                msgTextarea.value = `Hello Elmira, we are planning our wedding in ${loc} and would love to check your availability. `;
            }
        }
    }

    applyContactContextFromQuery(window.location.search);

    // Lightweight AI Search & Referral Attribution (first-touch per session)
    (function initReferralAttribution() {
        const AI_SOURCES = new Set([
            'ChatGPT',
            'Perplexity',
            'Claude',
            'Google Gemini',
            'Bing / Copilot',
            'Meta AI',
            'Grok / X'
        ]);

        function classifySource(raw) {
            if (!raw) return null;
            const s = raw.toLowerCase();
            if (s.includes('chatgpt') || s.includes('openai')) return 'ChatGPT';
            if (s.includes('perplexity')) return 'Perplexity';
            if (s.includes('claude') || s.includes('anthropic')) return 'Claude';
            if (s.includes('gemini.google') || s === 'gemini' || s.includes('bard.google')) return 'Google Gemini';
            if (s.includes('copilot.microsoft') || s.includes('bing.com') || s === 'bing' || s === 'copilot') return 'Bing / Copilot';
            if (s.includes('meta.ai')) return 'Meta AI';
            if (s.includes('grok.com') || s.includes('x.ai') || s === 'grok') return 'Grok / X';
            if (s.includes('google.')) return 'Google Search';
            if (s.includes('instagram')) return 'Instagram';
            if (s.includes('reddit')) return 'Reddit';
            return null;
        }

        const params = new URLSearchParams(window.location.search);
        const utmSource = params.get('utm_source') || '';
        let referrerHost = '';
        if (document.referrer) {
            try {
                const refUrl = new URL(document.referrer);
                if (refUrl.hostname !== window.location.hostname) {
                    referrerHost = refUrl.hostname;
                }
            } catch (_) {
                referrerHost = '';
            }
        }

        const detectedFromUtm = classifySource(utmSource);
        const detectedFromRef = classifySource(referrerHost);
        const detectedSource = detectedFromUtm || detectedFromRef || (referrerHost ? referrerHost : null);

        let storedSource = '';
        let storedLanding = '';
        let alreadyLogged = false;

        try {
            storedSource = sessionStorage.getItem('nabat_referral_source') || '';
            storedLanding = sessionStorage.getItem('nabat_landing_page') || '';
            alreadyLogged = sessionStorage.getItem('nabat_ai_ref_logged') === '1';

            const shouldUpdateSource =
                !storedSource ||
                storedSource === 'Direct / Other' ||
                (detectedSource && (AI_SOURCES.has(detectedSource) || Boolean(detectedFromUtm)));

            if (shouldUpdateSource) {
                storedSource = detectedSource || 'Direct / Other';
                sessionStorage.setItem('nabat_referral_source', storedSource);
            }
            if (!storedLanding) {
                storedLanding = window.location.pathname + window.location.search;
                sessionStorage.setItem('nabat_landing_page', storedLanding);
            }
        } catch (_) {
            storedSource = detectedSource || 'Direct / Other';
            storedLanding = window.location.pathname + window.location.search;
        }

        if (AI_SOURCES.has(storedSource) && !alreadyLogged) {
            try {
                sessionStorage.setItem('nabat_ai_ref_logged', '1');
            } catch (_) {}
            if (typeof window.va === 'function') {
                window.va('event', {
                    name: 'ai_referral',
                    data: {
                        source: storedSource,
                        landing: window.location.pathname
                    }
                });
            }
        }

        const refInput = document.querySelector('input[name="referral_source"]');
        const landingInput = document.querySelector('input[name="landing_page"]');
        if (refInput) refInput.value = storedSource || 'Direct / Other';
        if (landingInput) landingInput.value = storedLanding || window.location.pathname;
    })();

    // Show success message if redirected back after form submission
    if (window.location.search.includes('sent=true')) {
        const form = document.querySelector('.luxury-form');
        const success = document.getElementById('form-success');
        if (form && success) {
            form.style.display = 'none';
            success.style.display = 'block';
            // Scroll to the contact section smoothly
            const contactSection = document.getElementById('contact');
            if (contactSection) {
                setTimeout(() => contactSection.scrollIntoView({ behavior: 'smooth' }), 200);
            }
            // Clean URL without reload
            window.history.replaceState(null, '', window.location.pathname);
        }
    }


    // Path routing map for homepage sections
    const pathToSectionMap = {
        '/about': 'about',
        '/process': 'process',
        '/experience': 'experience',
        '/collections': 'collections',
        '/packages': 'collections',
        '/locations': 'locations-preview',
        '/gallery': 'gallery',
        '/love-stories': 'testimonials',
        '/testimonials': 'testimonials',
        '/reviews': 'testimonials',
        '/blog': 'blog',
        '/faq': 'faq',
        '/contact': 'contact'
    };

    // Standalone hub pages have their own distinct HTML documents.
    // On the homepage, scrolling/clicking to their preview sections uses hash URLs
    // so that CTA links (like /collections/#local) and page refreshes work properly.
    const standaloneSectionIds = new Set(['collections', 'locations-preview', 'blog']);

    const hashToNavPath = {
        '#about': '/about',
        '#process': '/process',
        '#experience': '/experience',
        '#collections': '/collections',
        '#locations-preview': '/locations',
        '#gallery': '/gallery',
        '#testimonials': '/love-stories',
        '#blog': '/blog',
        '#faq': '/faq',
        '#contact': '/contact'
    };

    function getSectionIdFromPath(path, hash = '') {
        if (hash && hashToNavPath[hash]) {
            return hash.slice(1);
        }
        if (path === '/#locations-preview') {
            return 'locations-preview';
        }
        if (path && path.startsWith('/#')) {
            const h = path.slice(1);
            if (hashToNavPath[h]) return h.slice(1);
        }
        const cleanPath = (path || '').split('#')[0].split('?')[0].toLowerCase().replace(/\/$/, '');
        if (cleanPath === '' || cleanPath === '/' || cleanPath === '/index.html') {
            return 'home';
        }
        return pathToSectionMap[cleanPath] || null;
    }

    function getHistoryUrlForSection(sectionId, fallbackHref) {
        if (sectionId === 'home') return '/';
        if (standaloneSectionIds.has(sectionId)) {
            return '/#' + sectionId;
        }
        return fallbackHref || '/';
    }

    function getCanonicalNavPath(path, hash = '') {
        if (path === '/#locations-preview' || hash === '#locations-preview') {
            return '/locations';
        }
        if (path && path.startsWith('/#')) {
            const h = path.slice(1);
            if (hashToNavPath[h]) return hashToNavPath[h];
        }
        if (hash && hashToNavPath[hash]) {
            return hashToNavPath[hash];
        }
        const cleanPath = (path || '/').split('#')[0].split('?')[0].toLowerCase().replace(/\/$/, '') || '/';
        if (cleanPath === '/index.html') return '/';
        if (cleanPath === '/packages') return '/collections';
        if (cleanPath === '/testimonials' || cleanPath === '/reviews') return '/love-stories';
        if (cleanPath.startsWith('/blog/')) return '/blog';
        if (cleanPath.startsWith('/locations/')) return '/locations';
        return cleanPath;
    }

    function updateActiveNavLink(path, hash = '') {
        const activeTarget = getCanonicalNavPath(path, hash);
        const navLinks = document.querySelectorAll('.desktop-nav a');
        navLinks.forEach(link => {
            const linkTarget = getCanonicalNavPath(link.getAttribute('href') || '');
            if (linkTarget === activeTarget && activeTarget !== '/') {
                link.classList.add('active');
            } else {
                link.classList.remove('active');
            }
        });
    }

    // Scroll to section based on current path/hash on page load
    const isHomePage = !!document.getElementById('home');
    const initialPath = window.location.pathname;
    const initialHash = window.location.hash;
    const initialSectionId = getSectionIdFromPath(initialPath, initialHash);
    if (isHomePage && initialSectionId && initialSectionId !== 'home') {
        const targetElement = document.getElementById(initialSectionId);
        if (targetElement) {
            // Wait slightly for fonts and layout to settle before scrolling
            setTimeout(() => {
                targetElement.scrollIntoView({ behavior: 'auto' });
                updateActiveNavLink(initialPath, initialHash);
            }, 150);
        }
    } else {
        updateActiveNavLink(initialPath, initialHash);
    }

    // Intercept navigation link clicks on the homepage experience
    let isScrollingToTarget = false;
    document.querySelectorAll('.desktop-nav a, .btn-outline, .hero-content a').forEach(link => {
        const rawHref = link.getAttribute('href');
        if (rawHref && rawHref.startsWith('/')) {
            const isNavLink = !!link.closest('.desktop-nav');
            const sectionId = getSectionIdFromPath(rawHref);
            if (!isNavLink && sectionId && standaloneSectionIds.has(sectionId)) {
                return; // Let CTA buttons to standalone hub pages (/collections/, /locations/, /blog/) navigate normally
            }
            if (sectionId) {
                link.addEventListener('click', (e) => {
                    const targetExists = sectionId === 'home' ? isHomePage : (isHomePage && !!document.getElementById(sectionId));
                    if (!targetExists) {
                        return; // Let standard browser navigation happen on standalone pages
                    }
                    e.preventDefault();
                    
                    // Close mobile menu if active
                    const desktopNav = document.querySelector('.desktop-nav');
                    const mobileBtn = document.querySelector('.mobile-menu-btn');
                    if (desktopNav && desktopNav.classList.contains('active')) {
                        desktopNav.classList.remove('active');
                        if (mobileBtn) mobileBtn.setAttribute('aria-expanded', 'false');
                    }

                    if (rawHref.includes('?')) {
                        applyContactContextFromQuery(rawHref);
                    }
                    isScrollingToTarget = true;
                    if (sectionId === 'home') {
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                    } else {
                        const target = document.getElementById(sectionId);
                        if (target) {
                            target.scrollIntoView({ behavior: 'smooth' });
                        }
                    }
                    const historyUrl = getHistoryUrlForSection(sectionId, rawHref);
                    window.history.pushState(null, '', historyUrl);
                    updateActiveNavLink(rawHref);
                    
                    setTimeout(() => {
                        isScrollingToTarget = false;
                    }, 800);
                });
            }
        }
    });

    // Handle browser Back/Forward buttons
    window.addEventListener('popstate', () => {
        const path = window.location.pathname;
        const hash = window.location.hash;
        const sectionId = getSectionIdFromPath(path, hash);
        if (isHomePage && sectionId) {
            if (sectionId === 'home') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
            } else {
                const target = document.getElementById(sectionId);
                if (target) {
                    target.scrollIntoView({ behavior: 'smooth' });
                }
            }
            updateActiveNavLink(path, hash);
        } else {
            updateActiveNavLink(path, hash);
        }
    });

    // Highlight active section on scroll using IntersectionObserver (homepage only)
    const sectionObserverOptions = {
        root: null,
        rootMargin: '-40% 0px -50% 0px',
        threshold: 0
    };

    const sectionObserver = new IntersectionObserver((entries) => {
        if (isScrollingToTarget) return;
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const sectionId = entry.target.getAttribute('id');
                let navPath = '/';
                for (const [p, sId] of Object.entries(pathToSectionMap)) {
                    if (sId === sectionId) {
                        navPath = p + '/';
                        break;
                    }
                }
                const historyUrl = getHistoryUrlForSection(sectionId, navPath);
                const currentUrl = window.location.pathname + window.location.hash;
                if (currentUrl !== historyUrl) {
                    window.history.replaceState(null, '', historyUrl);
                }
                updateActiveNavLink(navPath);
            }
        });
    }, sectionObserverOptions);

    if (isHomePage) {
        Object.values(pathToSectionMap).forEach(id => {
            const el = document.getElementById(id);
            if (el) sectionObserver.observe(el);
        });
        const homeEl = document.getElementById('home');
        if (homeEl) sectionObserver.observe(homeEl);
    }

    // Header Scroll Effect
    const header = document.querySelector('.site-header');
    const hasDarkHero = !!document.querySelector('.hero, .page-hero, .error-page-container');

    function syncHeaderScrollState() {
        if (!header) return;
        if (!hasDarkHero || window.scrollY > 50) {
            header.classList.add('scrolled');
        } else {
            header.classList.remove('scrolled');
        }
    }

    syncHeaderScrollState();
    window.addEventListener('scroll', syncHeaderScrollState, { passive: true });

    // Intersection Observer for smooth reveal-on-scroll
    const observerOptions = {
        root: null,
        rootMargin: '0px 0px -24px 0px',
        threshold: 0.01 // Trigger as soon as the top of even a tall section enters the viewport
    };

    const observer = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.remove('will-reveal');
                entry.target.classList.add('is-visible');
                observer.unobserve(entry.target);
            }
        });
    }, observerOptions);

    // Select all elements with animation classes
    const animatedElements = document.querySelectorAll('.fade-in, .fade-in-up');
    let scrollRevealArmed = false;

    function armScrollReveal() {
        if (scrollRevealArmed) return;
        scrollRevealArmed = true;
        animatedElements.forEach(el => {
            const rect = el.getBoundingClientRect();
            if (rect.top >= window.innerHeight) {
                el.classList.add('will-reveal');
                observer.observe(el);
            } else {
                el.classList.add('is-visible');
            }
        });
    }

    window.addEventListener('scroll', armScrollReveal, { passive: true, once: true });

    // Mobile Menu Toggle
    const mobileBtn = document.querySelector('.mobile-menu-btn');
    const desktopNav = document.querySelector('.desktop-nav');
    
    if (mobileBtn && desktopNav) {
        const closeMobileMenu = (returnFocus = false) => {
            if (!desktopNav.classList.contains('active')) return;
            desktopNav.classList.remove('active');
            mobileBtn.setAttribute('aria-expanded', 'false');
            if (returnFocus) {
                mobileBtn.focus();
            }
        };

        mobileBtn.addEventListener('click', () => {
            const isActive = desktopNav.classList.toggle('active');
            mobileBtn.setAttribute('aria-expanded', String(isActive));
        });
        
        // Close menu when a link is clicked
        const navLinks = desktopNav.querySelectorAll('a');
        navLinks.forEach(link => {
            link.addEventListener('click', () => closeMobileMenu(false));
        });

        // Close mobile menu on Escape key or outside click
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && desktopNav.classList.contains('active')) {
                closeMobileMenu(true);
            }
        });

        document.addEventListener('click', (e) => {
            if (
                desktopNav.classList.contains('active') &&
                !desktopNav.contains(e.target) &&
                !mobileBtn.contains(e.target)
            ) {
                closeMobileMenu(false);
            }
        });
    }


    // Inline AJAX form submission (zero page redirect, with standard POST fallback)
    const luxuryForm = document.querySelector('.luxury-form');
    if (luxuryForm) {
        const submitBtn = luxuryForm.querySelector('button[type="submit"]');
        const successBox = document.getElementById('form-success');
        const errorBox = document.getElementById('form-error');
        const resetBtn = document.getElementById('form-reset-btn');
        const originalBtnText = submitBtn ? submitBtn.textContent : 'Send Inquiry';

        const restoreSubmitButton = () => {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = originalBtnText;
                submitBtn.style.opacity = '';
                submitBtn.style.cursor = '';
            }
        };

        if (resetBtn && successBox) {
            resetBtn.addEventListener('click', () => {
                luxuryForm.reset();
                successBox.style.display = 'none';
                luxuryForm.style.display = '';
                restoreSubmitButton();
            });
        }

        const showInquiryFallback = (formData, customNote) => {
            if (!errorBox) return;
            errorBox.textContent = '';

            const lead = document.createElement('span');
            lead.textContent = customNote || 'We could not send your inquiry automatically right now. Nothing you typed was lost — ';
            errorBox.appendChild(lead);

            const names = String(formData.name || '').trim();
            const email = String(formData.email || '').trim();
            const phone = String(formData.phone || '').trim();
            const weddingDate = String(formData.wedding_date || '').trim();
            const weddingLocation = String(formData.wedding_location || '').trim();
            const message = String(formData.message || '').trim();

            const subjectText = `Wedding Inquiry — ${names || 'Nabat Persian Weddings'}`;
            const bodyLines = [
                names ? `Names: ${names}` : '',
                email ? `Email: ${email}` : '',
                phone ? `Phone: ${phone}` : '',
                weddingDate ? `Wedding Date: ${weddingDate}` : '',
                weddingLocation ? `Location / Venue: ${weddingLocation}` : '',
                message ? `\nMessage:\n${message}` : ''
            ].filter(Boolean).join('\n');

            const mailtoHref = `mailto:elmira.jafari.media@gmail.com?subject=${encodeURIComponent(subjectText)}&body=${encodeURIComponent(bodyLines)}`;

            const mailLink = document.createElement('a');
            mailLink.href = mailtoHref;
            mailLink.textContent = 'click here to open your pre-filled email';
            mailLink.style.color = 'inherit';
            mailLink.style.fontWeight = '600';
            mailLink.style.textDecoration = 'underline';
            errorBox.appendChild(mailLink);

            const mid = document.createElement('span');
            mid.textContent = ' (elmira.jafari.media@gmail.com) or call/text ';
            errorBox.appendChild(mid);

            const phoneLink = document.createElement('a');
            phoneLink.href = 'tel:+17034239330';
            phoneLink.textContent = '(703) 423-9330';
            phoneLink.style.color = 'inherit';
            phoneLink.style.fontWeight = '600';
            phoneLink.style.textDecoration = 'underline';
            errorBox.appendChild(phoneLink);

            const end = document.createElement('span');
            end.textContent = '.';
            errorBox.appendChild(end);

            errorBox.style.display = 'block';
            restoreSubmitButton();
        };

        luxuryForm.addEventListener('submit', async (e) => {
            if (!window.fetch || !window.FormData) {
                return; // Let native form POST proceed to /api/contact/ on legacy browsers
            }
            e.preventDefault();

            if (errorBox) {
                errorBox.style.display = 'none';
                errorBox.textContent = '';
            }
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = 'Sending...';
                submitBtn.style.opacity = '0.75';
                submitBtn.style.cursor = 'wait';
            }

            const rawAction = luxuryForm.getAttribute('action') || '/api/contact/';
            const fd = new FormData(luxuryForm);
            const payload = {
                name: String(fd.get('name') || ''),
                email: String(fd.get('email') || ''),
                phone: String(fd.get('phone') || ''),
                wedding_date: String(fd.get('wedding_date') || ''),
                wedding_location: String(fd.get('wedding_location') || ''),
                message: String(fd.get('message') || ''),
                referral_source: String(fd.get('referral_source') || ''),
                landing_page: String(fd.get('landing_page') || ''),
                _honey: String(fd.get('_honey') || '')
            };

            try {
                const response = await fetch(rawAction, {
                    method: 'POST',
                    body: JSON.stringify(payload),
                    headers: {
                        'Content-Type': 'application/json',
                        'Accept': 'application/json'
                    }
                });

                if (response.ok) {
                    luxuryForm.style.display = 'none';
                    if (successBox) {
                        successBox.style.display = 'block';
                        successBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                    if (typeof window.va === 'function') {
                        window.va('event', { name: 'inquiry_submitted' });
                    }
                    return;
                }

                let serverMsg = '';
                try {
                    const errJson = await response.json();
                    if (errJson && typeof errJson.error === 'string' && response.status === 400) {
                        serverMsg = errJson.error;
                    }
                } catch (_) {
                    serverMsg = '';
                }

                if (serverMsg && errorBox) {
                    errorBox.textContent = serverMsg;
                    errorBox.style.display = 'block';
                    restoreSubmitButton();
                } else {
                    showInquiryFallback(payload);
                }
            } catch (_) {
                if (navigator.onLine === false) {
                    showInquiryFallback(payload, 'You appear to be offline, so we could not send your inquiry automatically. Nothing you typed was lost — ');
                } else {
                    showInquiryFallback(payload);
                }
            }
        });
    }

    // Top scroll progress indicator
    const scrollProgress = document.getElementById('scrollProgress');
    if (scrollProgress) {
        const updateProgress = () => {
            const scrollTop = window.scrollY;
            const docHeight = document.documentElement.scrollHeight - window.innerHeight;
            const pct = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0;
            scrollProgress.style.width = pct + '%';
        };
        window.addEventListener('scroll', updateProgress, { passive: true });
        updateProgress();
    }

    // Prevent selecting past dates on the wedding date input
    const weddingDateInput = document.getElementById('wedding_date');
    if (weddingDateInput && !weddingDateInput.min) {
        weddingDateInput.min = new Date().toISOString().split('T')[0];
    }

    // Back to top button (auto-suppressed over #contact and .site-footer to prevent mobile overlap)
    const backToTop = document.getElementById('backToTop');
    if (backToTop) {
        const contactSection = document.getElementById('contact');
        const siteFooter = document.querySelector('.site-footer');
        const toggleBackToTop = () => {
            const nearBottomZone = [contactSection, siteFooter].some((el) => {
                if (!el) return false;
                const rect = el.getBoundingClientRect();
                return rect.top < window.innerHeight - 72 && rect.bottom > 0;
            });
            if (window.scrollY > 600 && !nearBottomZone) {
                backToTop.classList.add('is-visible');
            } else {
                backToTop.classList.remove('is-visible');
            }
        };
        backToTop.addEventListener('click', () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
        window.addEventListener('scroll', toggleBackToTop, { passive: true });
        toggleBackToTop();
    }

    // Respect prefers-reduced-motion for background hero video
    const heroVideo = document.querySelector('.hero-video');
    if (heroVideo && window.matchMedia) {
        const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
        const handleMotionPreference = (mq) => {
            if (mq.matches) {
                heroVideo.pause();
                heroVideo.removeAttribute('autoplay');
            }
        };
        handleMotionPreference(motionQuery);
        if (typeof motionQuery.addEventListener === 'function') {
            motionQuery.addEventListener('change', handleMotionPreference);
        }
    }

    // Gallery Lightbox
    const galleryGrid = document.getElementById('galleryGrid');
    const lightbox = document.getElementById('lightbox');
    if (galleryGrid && lightbox) {
        const lightboxImg = document.getElementById('lightboxImg');
        const lightboxClose = document.getElementById('lightboxClose');
        const lightboxPrev = document.getElementById('lightboxPrev');
        const lightboxNext = document.getElementById('lightboxNext');
        const lightboxCounter = document.getElementById('lightboxCounter');
        const images = Array.from(galleryGrid.querySelectorAll('img'));
        const focusableControls = [lightboxClose, lightboxPrev, lightboxNext].filter(Boolean);
        let currentIndex = 0;
        let lastFocusedElement = null;

        const showImage = (index) => {
            currentIndex = (index + images.length) % images.length;
            const img = images[currentIndex];
            lightboxImg.src = img.src;
            lightboxImg.alt = img.alt;
            lightboxCounter.textContent = (currentIndex + 1) + ' / ' + images.length;
        };

        const openLightbox = (index) => {
            lastFocusedElement = document.activeElement;
            showImage(index);
            lightbox.classList.add('is-open');
            document.body.style.overflow = 'hidden';
            if (lightboxClose) {
                setTimeout(() => lightboxClose.focus(), 50);
            }
        };

        const closeLightbox = () => {
            lightbox.classList.remove('is-open');
            document.body.style.overflow = '';
            lightboxImg.src = '';
            if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
                lastFocusedElement.focus();
            } else if (images[currentIndex]) {
                images[currentIndex].focus();
            }
        };

        images.forEach((img, index) => {
            img.setAttribute('tabindex', '0');
            img.addEventListener('click', () => openLightbox(index));
            img.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openLightbox(index);
                }
            });
        });

        lightboxClose.addEventListener('click', closeLightbox);
        lightboxPrev.addEventListener('click', () => showImage(currentIndex - 1));
        lightboxNext.addEventListener('click', () => showImage(currentIndex + 1));

        lightbox.addEventListener('click', (e) => {
            if (e.target === lightbox) closeLightbox();
        });

        document.addEventListener('keydown', (e) => {
            if (!lightbox.classList.contains('is-open')) return;
            if (e.key === 'Escape') {
                closeLightbox();
            } else if (e.key === 'ArrowLeft') {
                showImage(currentIndex - 1);
            } else if (e.key === 'ArrowRight') {
                showImage(currentIndex + 1);
            } else if (e.key === 'Tab' && focusableControls.length > 0) {
                const first = focusableControls[0];
                const last = focusableControls[focusableControls.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first.focus();
                }
            }
        });
    }

});
