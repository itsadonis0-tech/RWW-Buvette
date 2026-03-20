document.addEventListener('DOMContentLoaded', async () => {
  const nav = document.getElementById('nav-scroll');
  const menu = document.getElementById('menu');

  const res = await fetch('/api/products');
  const categories = await res.json();

  let isClickScrolling = false;

  // Build nav buttons
  categories.forEach(cat => {
    const btn = document.createElement('button');
    btn.className = 'nav-btn';
    btn.innerHTML = `<span class="nav-emoji">${cat.emoji || ''}</span><span>${escapeHtml(cat.name)}</span>`;
    btn.dataset.catId = cat.id;
    btn.addEventListener('click', () => {
      const section = document.getElementById('cat-' + cat.id);
      if (!section) return;

      isClickScrolling = true;
      setActiveNav(String(cat.id));

      const stickyEl = document.getElementById('sticky-top');
      const offset = stickyEl ? stickyEl.offsetHeight + 12 : 200;
      const targetY = section.getBoundingClientRect().top + window.pageYOffset - offset;

      window.scrollTo({ top: targetY, behavior: 'smooth' });

      clearTimeout(window._scrollTimer);
      window._scrollTimer = setTimeout(() => {
        isClickScrolling = false;
        updateActiveOnScroll();
      }, 1000);
    });
    nav.appendChild(btn);
  });

  // Build menu sections
  categories.forEach(cat => {
    const section = document.createElement('section');
    section.className = 'menu-section';
    section.id = 'cat-' + cat.id;

    let html = `<h2 class="section-title">${cat.name}</h2><div class="section-line"></div>`;

    cat.products.forEach(p => {
      const priceStr = p.price.toFixed(2).replace('.', ',') + ' \u20AC';
      html += `<div class="menu-item">
        <span class="item-name">${escapeHtml(p.name)}</span>
        <span class="item-dots"></span>
        <span class="item-price">${priceStr}</span>
      </div>`;
      if (p.note) {
        html += `<span class="item-note">${escapeHtml(p.note)}</span>`;
      }
    });

    section.innerHTML = html;
    menu.appendChild(section);
  });

  // Measure sticky header
  const stickyTop = document.getElementById('sticky-top');
  const stickyHeight = stickyTop ? stickyTop.offsetHeight : 200;
  document.documentElement.style.setProperty('--sticky-height', stickyHeight + 'px');

  function setActiveNav(catId) {
    const navContainer = document.getElementById('nav-scroll');
    document.querySelectorAll('.nav-btn').forEach(btn => {
      const isActive = btn.dataset.catId === catId;
      btn.classList.toggle('active', isActive);
      if (isActive && navContainer) {
        // Scroll nav horizontally without affecting page scroll
        const btnLeft = btn.offsetLeft;
        const btnWidth = btn.offsetWidth;
        const containerWidth = navContainer.offsetWidth;
        const scrollTarget = btnLeft - (containerWidth / 2) + (btnWidth / 2);
        navContainer.scrollTo({ left: scrollTarget, behavior: 'smooth' });
      }
    });
  }

  // Scroll-based active section detection
  const allSections = Array.from(document.querySelectorAll('.menu-section'));
  let lastActiveId = null;

  function updateActiveOnScroll() {
    if (isClickScrolling) return;

    // If at bottom of page, activate last section
    const atBottom = (window.innerHeight + window.scrollY) >= (document.body.scrollHeight - 5);
    if (atBottom && allSections.length > 0) {
      const lastId = allSections[allSections.length - 1].id.replace('cat-', '');
      if (lastId !== lastActiveId) {
        lastActiveId = lastId;
        setActiveNav(lastId);
      }
      return;
    }

    const triggerLine = stickyHeight + 40;
    let currentId = null;

    for (let i = 0; i < allSections.length; i++) {
      const rect = allSections[i].getBoundingClientRect();
      if (rect.top <= triggerLine) {
        currentId = allSections[i].id.replace('cat-', '');
      } else {
        break;
      }
    }

    if (!currentId && allSections.length > 0) {
      currentId = allSections[0].id.replace('cat-', '');
    }

    if (currentId && currentId !== lastActiveId) {
      lastActiveId = currentId;
      setActiveNav(currentId);
    }
  }

  window.addEventListener('scroll', updateActiveOnScroll, { passive: true });
  updateActiveOnScroll();
});

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
