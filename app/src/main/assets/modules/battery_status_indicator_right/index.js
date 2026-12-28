(function() {
  const HEADER_RIGHT_SELECTOR = '.header-right';
  const BADGE_ID = 'kainBatteryStatusBadge';

  function createBatteryBadge() {
    if (document.getElementById(BADGE_ID)) return;

    const headerRight = document.querySelector(HEADER_RIGHT_SELECTOR);
    if (!headerRight) return;

    const badge = document.createElement('div');
    badge.id = BADGE_ID;
    badge.style.display = 'inline-flex';
    badge.style.alignItems = 'center';
    badge.style.marginLeft = '8px';
    badge.style.padding = '3px 6px';
    badge.style.borderRadius = '4px';
    badge.style.background = 'rgba(255, 255, 255, 0.1)';
    badge.style.fontSize = '12px';
    badge.style.fontFamily = 'monospace';
    badge.style.color = '#fff';
    badge.style.gap = '4px';
    badge.style.cursor = 'default';
    badge.title = 'Akkumulátor állapota';

    const iconSpan = document.createElement('span');
    iconSpan.id = 'kainBatteryIcon';
    iconSpan.textContent = '🔋';

    const textSpan = document.createElement('span');
    textSpan.id = 'kainBatteryText';
    textSpan.textContent = '--%';

    badge.appendChild(iconSpan);
    badge.appendChild(textSpan);
    headerRight.insertBefore(badge, headerRight.firstChild);
  }

  async function updateBatteryStatus() {
    createBatteryBadge();
    const textSpan = document.getElementById('kainBatteryText');
    const iconSpan = document.getElementById('kainBatteryIcon');
    if (!textSpan || !iconSpan) return;

    let levelPercent = 100;
    let isCharging = false;

    if (navigator.getBattery) {
      try {
        const battery = await navigator.getBattery();
        levelPercent = Math.round(battery.level * 100);
        isCharging = battery.charging;
      } catch (e) {
        // Fallback ha a Battery API nem érhető el
      }
    } else if (window.KainAndroidBridge && typeof window.KainAndroidBridge.getBatteryLevel === 'function') {
      try {
        levelPercent = parseInt(window.KainAndroidBridge.getBatteryLevel(), 10) || 100;
      } catch (e) {}
    }

    textSpan.textContent = levelPercent + '%';

    if (isCharging) {
      iconSpan.textContent = '⚡';
      iconSpan.title = 'Töltés alatt (' + levelPercent + '%)';
    } else {
      if (levelPercent > 80) iconSpan.textContent = '🔋';
      else if (levelPercent > 50) iconSpan.textContent = '🔋';
      else if (levelPercent > 20) iconSpan.textContent = '🪫';
      else iconSpan.textContent = '🪫';
      iconSpan.title = 'Akkumulátor: ' + levelPercent + '%';
    }

    // Perzisztens mentés KainMemory-ba teszteléshez és állapoterősséghez
    if (typeof KainMemory !== 'undefined' && KainMemory.get && KainMemory.set) {
      try {
        const mem = KainMemory.get() || {};
        mem.battery_status = { level: levelPercent, charging: isCharging, timestamp: Date.now() };
        KainMemory.set(mem);
      } catch (e) {}
    }
  }

  createBatteryBadge();
  updateBatteryStatus();
  setInterval(updateBatteryStatus, 15000);
})();