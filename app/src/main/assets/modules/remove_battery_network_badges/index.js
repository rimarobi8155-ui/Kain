(function() {
  function removeBadges() {
    // Keresés a jobb oldali elemekben vagy bárhol az oldalon, aminek az azonosítója vagy osztálya erre utal
    const selectors = [
      '#batteryNetworkBadge',
      '.battery-network-badge',
      '[id*="battery"]',
      '[id*="network"]',
      '.badge-container'
    ];
    
    // Konkrétan a battery_network_badge modul által létrehozott elemek
    const badges = document.querySelectorAll('#batteryNetworkBadge, .battery-network-badge, .battery-badge, .network-badge');
    badges.forEach(el => el.remove());

    // Fejléc jobb oldalának tisztítása, ha ott maradtak
    const headerRight = document.querySelector('.header-right');
    if (headerRight) {
      const children = headerRight.children;
      for (let i = children.length - 1; i >= 0; i--) {
        const child = children[i];
        const text = child.innerText || '';
        const idClass = (child.id + ' ' + child.className).toLowerCase();
        if (idClass.includes('battery') || idClass.includes('network') || idClass.includes('badge') || text.includes('🔋') || text.includes('📶')) {
          child.remove();
        }
      }
    }
  }

  // Azonnali futtatás
  removeBadges();

  // Megfigyelő a dinamikusan betöltődő elemek ellen
  const observer = new MutationObserver((mutations) => {
    removeBadges();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });

  // Mentés a KainMemory-be az állapot rögzítéséhez
  if (window.KainMemory) {
    let mem = KainMemory.get() || {};
    mem.battery_network_badge_removed = true;
    KainMemory.set(mem);
  }
})();