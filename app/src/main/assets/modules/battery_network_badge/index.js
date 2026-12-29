(function() {
    const moduleId = "battery_network_badge";
    let memory = KainMemory.get() || {};
    
    if (!memory[moduleId]) {
        memory[moduleId] = {
            position: { top: "10px", right: "10px" },
            visible: true
        };
        KainMemory.set(memory);
    }
    
    const modData = memory[moduleId];
    
    // Stílusok injektálása
    const style = document.createElement('style');
    style.innerHTML = `
        #kain-battery-badge {
            position: fixed;
            top: ${modData.position.top};
            right: ${modData.position.right};
            background: rgba(0, 0, 0, 0.7);
            border: 1px solid rgba(0, 255, 204, 0.4);
            color: #00ffcc;
            padding: 4px 8px;
            border-radius: 4px;
            font-size: 12px;
            font-family: monospace;
            z-index: 99999;
            display: ${modData.visible ? 'flex' : 'none'};
            align-items: center;
            gap: 6px;
            cursor: pointer;
            box-shadow: 0 0 10px rgba(0, 255, 204, 0.2);
            transition: all 0.3s ease;
        }
        #kain-battery-badge:hover {
            border-color: #00ffcc;
            box-shadow: 0 0 15px rgba(0, 255, 204, 0.5);
        }
    `;
    document.head.appendChild(style);
    
    // Elem létrehozása
    const badge = document.createElement('div');
    badge.id = 'kain-battery-badge';
    badge.innerHTML = `<span>🔋</span><span id="kain-bat-level">--%</span>`;
    document.body.appendChild(badge);
    
    // Akkumulátor állapot frissítése
    async function updateBattery() {
        if ('getBattery' in navigator) {
            try {
                const batt = await navigator.getBattery();
                const level = Math.round(batt.level * 100);
                const charging = batt.charging ? '⚡' : '';
                const lvlSpan = document.getElementById('kain-bat-level');
                if (lvlSpan) {
                    lvlSpan.textContent = `${level}% ${charging}`;
                }
            } catch(e) {
                console.error("Battery API hiba:", e);
            }
        }
    }
    
    updateBattery();
    setInterval(updateBattery, 30000);
    
    // Kattintásra pozíció váltás vagy beállítás
    badge.addEventListener('click', () => {
        let currentMem = KainMemory.get() || {};
        if (currentMem[moduleId]) {
            // Például áthelyezés bal felső sarokba teszteléshez
            if (currentMem[moduleId].position.right === "10px") {
                currentMem[moduleId].position = { top: "10px", left: "10px", right: "auto" };
                badge.style.right = "auto";
                badge.style.left = "10px";
            } else {
                currentMem[moduleId].position = { top: "10px", right: "10px", left: "auto" };
                badge.style.left = "auto";
                badge.style.right = "10px";
            }
            KainMemory.set(currentMem);
        }
    });
})();