(function() {
    try {
        const headerRight = document.querySelector('.header-right');
        if (!headerRight) return;

        let badge = document.getElementById('kainBatteryNetworkBadge');
        if (!badge) {
            badge = document.createElement('div');
            badge.id = 'kainBatteryNetworkBadge';
            badge.style.display = 'inline-flex';
            badge.style.alignItems = 'center';
            badge.style.gap = '6px';
            badge.style.marginLeft = '10px';
            badge.style.padding = '3px 8px';
            badge.style.background = 'rgba(0, 0, 0, 0.3)';
            badge.style.borderRadius = '12px';
            badge.style.fontSize = '12px';
            badge.style.color = '#fff';
            badge.style.fontFamily = 'monospace';
            badge.style.border = '1px solid rgba(255, 255, 255, 0.1)';

            const netSpan = document.createElement('span');
            netSpan.id = 'kainNetStatus';
            netSpan.textContent = navigator.onLine ? '🌐' : '❌';
            badge.appendChild(netSpan);

            const batSpan = document.createElement('span');
            batSpan.id = 'kainBatStatus';
            batSpan.textContent = '⚡ --%';
            badge.appendChild(batSpan);

            headerRight.appendChild(badge);
        }

        async function updateStatus() {
            const netSpan = document.getElementById('kainNetStatus');
            const batSpan = document.getElementById('kainBatStatus');
            
            if (netSpan) {
                netSpan.textContent = navigator.onLine ? '🌐' : '❌';
                netSpan.title = navigator.onLine ? 'Online' : 'Offline';
            }

            if (batSpan && navigator.getBattery) {
                try {
                    const battery = await navigator.getBattery();
                    const level = Math.round(battery.level * 100);
                    const charging = battery.charging ? '🔌' : '🔋';
                    batSpan.textContent = `${charging} ${level}%`;
                    batSpan.title = battery.charging ? `Töltődik (${level}%)` : `Akkumulátor (${level}%)`;
                } catch (e) {
                    batSpan.textContent = '🔋 N/A';
                }
            } else if (batSpan) {
                batSpan.textContent = '🔋 N/A';
            }

            const state = { online: navigator.onLine, timestamp: Date.now() };
            if (typeof KainMemory !== 'undefined' && KainMemory.set) {
                KainMemory.set(state);
            }
        }

        window.addEventListener('online', updateStatus);
        window.addEventListener('offline', updateStatus);

        updateStatus();
        setInterval(updateStatus, 15000);
    } catch (e) {
        console.error('Hiba az akkumulátor és hálózati jelvény modulban:', e);
    }
})();