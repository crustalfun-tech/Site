/* ============================================================
   Aura Launcher — landing page scripts
   ============================================================ */
(() => {
  'use strict';

  /* ----------------------------------------------------------
     Настройки
     ---------------------------------------------------------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Скачивание через сервер сайта */
  const downloadDialog = $('#downloadDialog');
  if (downloadDialog) {
    const version = $('#downloadVersion');
    const file = $('#downloadFile');
    const link = $('#downloadLink');
    const retry = $('#downloadRetry');
    let request = null;
    let opener = null;

    const loadRelease = async () => {
      if (request) request.abort();
      const current = new AbortController();
      request = current;
      version.textContent = 'Проверяем версию…';
      file.textContent = '';
      link.hidden = true;
      link.removeAttribute('href');
      retry.hidden = true;
      try {
        const response = await fetch('/api/launcher', { signal: current.signal, cache: 'no-store' });
        if (!response.ok) throw new Error('Release unavailable');
        const release = await response.json();
        if (typeof release.version !== 'string' || typeof release.file !== 'string' ||
            !Number.isSafeInteger(release.assetId) || release.assetId <= 0) throw new Error('Invalid release');
        if (current.signal.aborted) return;
        version.textContent = release.version;
        file.textContent = release.file;
        link.href = '/api/launcher/download?asset=' + release.assetId;
        link.download = release.file;
        link.hidden = false;
      } catch {
        if (current.signal.aborted) return;
        version.textContent = 'Версия недоступна';
        file.textContent = 'Не удалось получить релиз. Попробуйте ещё раз.';
        retry.hidden = false;
      }
    };

    $$('[data-download]').forEach((button) => {
      button.setAttribute('aria-haspopup', 'dialog');
      button.addEventListener('click', () => {
        opener = button;
        if (navWrap && navWrap.classList.contains('open')) setMenu(false);
        downloadDialog.showModal();
        loadRelease();
      });
    });
    $('[data-download-close]').addEventListener('click', () => downloadDialog.close());
    retry.addEventListener('click', loadRelease);
    downloadDialog.addEventListener('click', (event) => {
      if (event.target === downloadDialog) downloadDialog.close();
    });
    downloadDialog.addEventListener('close', () => {
      if (request) request.abort();
      if (opener && opener.getClientRects().length) opener.focus();
      else if (burger) burger.focus();
    });
  }

  /* ----------------------------------------------------------
     Навигация: фон при скролле, мобильное меню, scrollspy
     ---------------------------------------------------------- */
  const navWrap = $('.nav-wrap');
  const nav = $('#nav');
  const burger = $('#burger');
  const mobileMenu = $('#mobileMenu');

  const onScroll = () => {
    if (nav) nav.classList.toggle('scrolled', window.scrollY > 24);
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  let menuTimer = null;
  const setMenu = (open) => {
    if (!navWrap || !mobileMenu || !burger) return;
    clearTimeout(menuTimer);
    if (open) {
      mobileMenu.hidden = false;
      requestAnimationFrame(() => navWrap.classList.add('open'));
    } else {
      navWrap.classList.remove('open');
      menuTimer = setTimeout(() => {
        if (!navWrap.classList.contains('open')) mobileMenu.hidden = true;
      }, 260);
    }
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
  };

  if (burger) {
    burger.addEventListener('click', (e) => {
      e.stopPropagation();
      setMenu(!navWrap.classList.contains('open'));
    });
  }
  if (mobileMenu) {
    $$('a', mobileMenu).forEach((a) => a.addEventListener('click', () => setMenu(false)));
  }
  document.addEventListener('click', (e) => {
    if (navWrap && navWrap.classList.contains('open') && !e.target.closest('.nav-wrap')) setMenu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && navWrap && navWrap.classList.contains('open')) {
      setMenu(false);
      burger && burger.focus();
    }
  });
  window.addEventListener('resize', () => {
    if (window.innerWidth > 900 && navWrap && navWrap.classList.contains('open')) setMenu(false);
  });

  // Scrollspy для ссылок в шапке
  const spyLinks = $$('[data-spy]');
  const spySections = spyLinks
    .map((a) => document.getElementById(a.getAttribute('href').slice(1)))
    .filter(Boolean);

  if ('IntersectionObserver' in window && spySections.length) {
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        spyLinks.forEach((a) => {
          a.classList.toggle('active', a.getAttribute('href') === '#' + entry.target.id);
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });
    spySections.forEach((s) => spy.observe(s));
  }

  /* ----------------------------------------------------------
     Появление блоков при прокрутке
     ---------------------------------------------------------- */
  const revealEls = $$('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
    revealEls.forEach((el) => {
      if (el.classList.contains('in')) { io.unobserve(el); return; }
      io.observe(el);
    });
  } else {
    revealEls.forEach((el) => el.classList.add('in'));
  }

  /* ----------------------------------------------------------
     Косметика: вкладки и сетка предметов
     ---------------------------------------------------------- */
  const COSMETICS = {
    wings: {
      label: 'Крылья',
      items: [
        ['aurora_wings', 'Аврора'],
        ['phoenix_wings', 'Феникс'],
        ['sakura_wings', 'Сакура'],
        ['void_wings', 'Бездна'],
        ['galaxy_wings', 'Галактика'],
        ['frost_wings', 'Иней'],
        ['angel_wings', 'Серафим'],
        ['demon_wings', 'Инферно'],
        ['moon_wings', 'Лунная принцесса'],
        ['sunset_wings', 'Закат'],
        ['emerald_wings', 'Изумрудный дракон'],
        ['cyber_wings', 'Нейрон']
      ]
    },
    pet: {
      label: 'Питомцы',
      items: [
        ['dragon_pet', 'Дракоша'],
        ['kitsune_pet', 'Кицунэ'],
        ['cat_pet', 'Пушок'],
        ['jelly_pet', 'Медуза'],
        ['spark_pet', 'Искорка'],
        ['owl_pet', 'Совушка'],
        ['whale_pet', 'Небесный кит'],
        ['cinnamoroll_pet', 'Синнаморолл']
      ]
    },
    hat: {
      label: 'Шапки',
      items: [
        ['crown_hat', 'Корона'],
        ['witch_hat', 'Ведьма'],
        ['fox_mask', 'Маска кицунэ'],
        ['halo_hat', 'Нимб'],
        ['neko_ears', 'Неко'],
        ['flower_crown', 'Венок сакуры'],
        ['cat_headphones', 'Кошачьи наушники'],
        ['top_hat', 'Цилиндр']
      ]
    },
    back: {
      label: 'Рюкзаки',
      items: [
        ['frog_pack', 'Лягушонок'],
        ['teddy_pack', 'Мишка-обнимашка'],
        ['bunny_pack', 'Плюшевый кролик'],
        ['jetpack', 'Джетпак'],
        ['treasure_pack', 'Сундук сокровищ'],
        ['guitar_pack', 'Гитара']
      ]
    }
  };

  const cosGrid = $('#cosGrid');
  const cosTabs = $$('#cosTabs .tab');

  const renderCos = (cat) => {
    if (!cosGrid || !COSMETICS[cat]) return;
    const { label, items } = COSMETICS[cat];
    const frag = document.createDocumentFragment();

    items.forEach(([id, name], i) => {
      // Все узлы создаются через DOM API и textContent — пользовательский HTML
      // никогда не вставляется в страницу (защита от XSS, совместимость с Trusted Types).
      const item = document.createElement('article');
      item.className = `cos-item i-${Math.min(i, 11)}`;

      const thumb = document.createElement('div');
      thumb.className = 'cos-thumb';

      const img = document.createElement('img');
      img.src = `assets/cosmetics/${id}.png`;
      img.alt = name;
      img.width = 128;
      img.height = 128;
      img.loading = 'lazy';
      img.draggable = false;
      thumb.appendChild(img);

      const title = document.createElement('b');
      title.textContent = name;

      const catLabel = document.createElement('span');
      catLabel.textContent = label;

      item.append(thumb, title, catLabel);
      frag.appendChild(item);
    });

    cosGrid.replaceChildren(frag);
  };

  cosTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const cat = tab.dataset.cat;
      if (tab.classList.contains('on')) return;
      cosTabs.forEach((t) => {
        const on = t === tab;
        t.classList.toggle('on', on);
        t.setAttribute('aria-selected', String(on));
      });
      renderCos(cat);
    });
  });
  renderCos('wings');

  /* ----------------------------------------------------------
     FAQ: одновременно открыт только один вопрос
     ---------------------------------------------------------- */
  const faqItems = $$('.faq details');
  faqItems.forEach((d) => {
    d.addEventListener('toggle', () => {
      if (!d.open) return;
      faqItems.forEach((other) => { if (other !== d && other.open) other.open = false; });
    });
  });

  /* ----------------------------------------------------------
     Лепестки сакуры в hero
     ---------------------------------------------------------- */
  const hero = $('#hero');
  const canvas = $('#petals');
  if (hero && canvas && !reduceMotion) {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const COLORS = [
        '255, 190, 210',
        '255, 214, 228',
        '255, 150, 175',
        '255, 120, 150',
        '255, 228, 236'
      ];
      const COUNT = 26;
      let W = 0, H = 0, dpr = 1;
      let particles = [];
      let running = false;
      let visible = true;
      let rafId = 0;
      let last = 0;

      const rand = (a, b) => a + Math.random() * (b - a);

      const spawn = (initial) => {
        const size = rand(4, 9);
        return {
          x: rand(-40, W + 40),
          y: initial ? rand(-20, H) : rand(-60, -10),
          size,
          vy: rand(0.35, 1.05) * (size / 7),
          vx: rand(-0.25, 0.45),
          phase: rand(0, Math.PI * 2),
          sway: rand(0.4, 1.2),
          rot: rand(0, Math.PI * 2),
          vr: rand(-0.02, 0.02),
          alpha: rand(0.28, 0.72),
          color: COLORS[Math.floor(Math.random() * COLORS.length)]
        };
      };

      const resize = () => {
        const rect = hero.getBoundingClientRect();
        W = Math.max(1, rect.width);
        H = Math.max(1, rect.height);
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (!particles.length) particles = Array.from({ length: COUNT }, () => spawn(true));
      };

      const drawPetal = (p) => {
        const s = p.size;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.max(0.35, Math.abs(Math.cos(p.phase * 1.4))));
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.bezierCurveTo(s * 0.95, -s * 0.55, s * 0.85, s * 0.55, 0, s);
        ctx.bezierCurveTo(-s * 0.85, s * 0.55, -s * 0.95, -s * 0.55, 0, -s);
        ctx.fillStyle = `rgba(${p.color}, ${p.alpha})`;
        ctx.fill();
        ctx.restore();
      };

      const frame = (now) => {
        if (!running) return;
        const dt = Math.min(48, now - (last || now)) / 16.667;
        last = now;
        ctx.clearRect(0, 0, W, H);
        for (const p of particles) {
          p.phase += 0.018 * dt;
          p.x += (p.vx + Math.sin(p.phase) * p.sway * 0.55) * dt;
          p.y += p.vy * dt;
          p.rot += p.vr * dt;
          if (p.y > H + 24) {
            Object.assign(p, spawn(false));
          }
          if (p.x < -70) p.x = W + 50;
          if (p.x > W + 70) p.x = -50;
          drawPetal(p);
        }
        rafId = requestAnimationFrame(frame);
      };

      const start = () => {
        if (running || reduceMotion) return;
        running = true;
        last = 0;
        rafId = requestAnimationFrame(frame);
      };
      const stop = () => {
        running = false;
        cancelAnimationFrame(rafId);
      };

      resize();
      window.addEventListener('resize', resize, { passive: true });

      if ('IntersectionObserver' in window) {
        const vis = new IntersectionObserver((entries) => {
          visible = entries[0].isIntersecting;
          if (visible && !document.hidden) start(); else stop();
        }, { threshold: 0.02 });
        vis.observe(hero);
      } else {
        start();
      }

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) stop();
        else if (visible) start();
      });
    }
  }
})();
